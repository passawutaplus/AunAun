import { useState, type ReactNode } from "react";
import type { Query, Row } from "./market";
import { Bill } from "./bill";
import { BackBtn, Btn, Card, Field, KV, Sheet, useApp, useRows } from "./ui";
import { baht, dayTime, DOCS, tx } from "./words";

const date = (d: string) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok" });
export const signed = (n: number) => (n < 0 ? `−${baht(-n)}` : baht(n));

/** Receipts and statements. Shows nothing while there are none, unless there is something to say about that. */
export function Docs({ name, args = [], title, empty, tools, match }: { name: Query; args?: unknown[]; title: string; empty?: string; tools?: ReactNode; match?: (d: Row) => boolean }) {
  const all = useRows(name, args);
  const rows = all && (match ? all.filter(match) : all);
  const [open, setOpen] = useState<Row | null>(null);
  if (!rows || (!rows.length && !empty && name !== "allDocs")) return null;
  return (
    <Card title={title}>
      {tools}
      {rows.map((d) => (
        <button type="button" className="line order" key={d.id} onClick={() => setOpen(d)}>
          <div><b>{DOCS[d.kind][0]}</b><small>{d.no} · {d.kind === "statement" ? new Date(d.data.to_day).toLocaleDateString("en-GB", { month: "long", year: "numeric" }) : date(d.issued_at)}{name === "allDocs" && ` · ${d.data.to}`}</small></div>
          <span>{baht(d.total_satang)}</span>
        </button>
      ))}
      {!rows.length && <p className="th">{empty ?? tx("ไม่มีใบที่ตรง", "Nothing here")}</p>}
      {open && <Paper d={open} onClose={() => setOpen(null)} />}
    </Card>
  );
}

/** Lines of a paper under their headings, in the order they came. */
const grouped = (lines: [string, number, string][]) => [...new Set(lines.map((l) => l[2]))].map((title) => { const own = lines.filter((l) => l[2] === title); const sum = own.reduce((n, l) => n + l[1], 0); return { title, sum, free: !sum, lines: own.length > 1 || own[0][0] !== title ? own.map(([k, n]) => [k, n] as [string, number]) : undefined }; });

function Paper({ d, onClose }: { d: Row; onClose: () => void }) {
  const x = d.data;
  const { me } = useApp();
  const [name, setName] = useState(false);
  const back = useRows(d.kind === "receipt" ? "refundsOfReceipt" : null, [d.no]) ?? [];
  const facts: [string, string][] = [
    ["No.", d.no], ["Date", date(d.issued_at)], ["For", x.to], ...((x.to_address ? [["Address", x.to_address]] : []) as [string, string][]), ...((x.to_tax_id ? [["Tax ID", x.to_tax_id]] : []) as [string, string][]),
    ...([["Sold by", x.seller], ["Order", x.order], ["Period", x.from_day && `${date(x.from_day)} – ${date(x.to_day)}`], ["Works", x.works], ["Why", x.why], ["Paid with", x.method], ["Paid on", x.paid_at && dayTime(x.paid_at)], ["To account", x.bank], [d.kind === "receipt" ? "Payment reference" : "Bank reference", x.reference], ["Refers to", x.cancels]]
      .filter(([, v]) => v) as [string, string][]),
  ];
  return (
    <Sheet title={DOCS[d.kind][0]} sub={tx(DOCS[d.kind][1], "")} onClose={onClose}>
      <div className="paper">
        <address><b>{x.from.name}</b>{x.from.tax_id && `\nTax ID ${x.from.tax_id}`}{x.from.address && `\n${x.from.address}`}</address>
        <KV rows={facts} />
        {x.lines[0]?.[2] ? <Bill open total={d.total_satang} groups={grouped(x.lines)} />
          : <KV rows={[...x.lines.map(([k, n]: [string, number]) => [k, signed(n)] as [string, string]), [d.kind === "statement" ? "Balance" : "Total", <b>{baht(d.total_satang)}</b>]]} />}
        {!!back.length && <KV rows={[...back.map((r) => [`Refunded · ${r.no}`, signed(-r.total_satang)] as [string, string]), ["You paid in the end", <b>{baht(d.total_satang - back.reduce((n, r) => n + r.total_satang, 0))}</b>]]} />}
        <p className="th">{tx("เอกสารทดสอบ ไม่ใช่ใบกำกับภาษี ส่งสำเนาทางเมลแล้ว", "Test paper, not a tax invoice. A copy went to your mail")}</p>
      </div>
      <div className="acts">{d.kind === "receipt" && d.user_id === me && !x.renamed_at && <Btn kind="line" onClick={() => setName(true)}>Change name</Btn>}<Btn onClick={() => window.print()}>Print or save PDF</Btn></div>
      {name && <ReceiptName doc={d} onClose={(saved) => { setName(false); if (saved) onClose(); }} />}
    </Sheet>
  );
}

/** The name on receipts: a person, a school, a company. With `doc`, that receipt gets it too, once. */
export function ReceiptName({ doc, onClose }: { doc?: Row; onClose: (saved?: boolean) => void }) {
  const { me } = useApp();
  const now = useRows("receiptTo", [me]);
  return now ? <NameForm was={now[0]} doc={doc} onClose={onClose} /> : null;
}
function NameForm({ was, doc, onClose }: { was?: Row; doc?: Row; onClose: (saved?: boolean) => void }) {
  const { m, me, act } = useApp();
  const start = { name: was?.name ?? "", address: was?.address ?? "", tax: was?.tax_id ?? "" };
  const [f, setF] = useState(start);
  const on = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const digits = f.tax.replace(/[\s-]/g, "");
  const save = async () => {
    if (await act(async () => { await m.call(me, "receipt_to_save", f.name, f.address, f.tax); if (doc) await m.call(me, "receipt_rename", doc.id); }, tx("บันทึกแล้ว ใช้กับใบต่อไปด้วย", "Saved, for the next receipts too"))) onClose(true);
  };
  return (
    <Sheet title="Name on receipts" sub={doc ? tx(`ใบ ${doc.no} เปลี่ยนได้ครั้งเดียว`, `${doc.no} can change once`) : tx("ใช้กับใบเสร็จต่อไปทุกใบ", "For every receipt from now on")} dirty={JSON.stringify(f) !== JSON.stringify(start)} onClose={() => onClose()}>
      <Field label="Name" hint={tx("คุณ โรงเรียน หรือบริษัท", "You, a school or a company")}><input value={f.name} maxLength={160} onChange={on("name")} autoComplete="organization" /></Field>
      <Field label="Address"><textarea rows={2} maxLength={300} value={f.address} onChange={on("address")} /></Field>
      <Field label="Tax ID" bad={!!digits && !/^\d{13}$/.test(digits) && tx("13 หลัก", "13 digits")} hint={tx("ไม่มีเว้นว่างได้", "Leave it empty if there is none")}><input inputMode="numeric" value={f.tax} onChange={on("tax")} /></Field>
      <div className="acts"><BackBtn /><Btn disabled={doc ? f.name.trim().length < 2 : f.name.trim().length === 1} onClick={save}>Save</Btn></div>
    </Sheet>
  );
}
