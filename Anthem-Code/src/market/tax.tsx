import { useState } from "react";
import { signed } from "./docs";
import type { Row } from "./market";
import { Btn, Card, Field, KV, Sheet, useApp, useRows } from "./ui";
import { baht, tx } from "./words";

const COLS: [string, string][] = [["orders", "Orders"], ["sales", "Sold"], ["refunds", "Refunded sales"], ["net", "Net sales"], ["commission", "Our income"], ["stripe", "Payment fees"], ["codes", "Shipping codes"], ["left", "Left for us"], ["payouts", "To artists"], ["cash", "Refunds sent"]];
const show = (k: string, n: number) => (k === "orders" ? String(n) : baht(n));

/** Rows as a file Excel opens, Thai included. A cell can hold a name somebody typed: quoted, and never read as a formula. */
export function save(name: string, rows: unknown[][]) {
  const cell = (v: unknown) => { const t = String(v); return `"${(/^[=+\-@\t]/.test(t) && !/^-?[\d.]+$/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"`; };
  const blob = new Blob(["\ufeff" + rows.map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

/** The platform's own side: income, how near VAT is, what to file and when. */
export function Tax() {
  const { now } = useApp();
  const thisYear = Number(now.toLocaleDateString("en-GB", { year: "numeric", timeZone: "Asia/Bangkok" }));
  const [picked, setYear] = useState(0);
  const year = picked || thisYear;
  const v = useRows("taxYear", [year])?.[0]?.v;
  const who = useRows("platform")?.[0];
  if (!v || !who) return null;
  const withLeft = (x: Row) => ({ ...x, left: x.commission - x.stripe - x.codes }) as Row;
  const total = withLeft(v.total), months = (v.months as Row[]).map(withLeft);
  const near = total.commission / v.vat_from;
  const person = who.form === "person";
  const csv = () => {
    const rows = [["Month", ...COLS.map((c) => c[1])], ...months.map((x) => [x.from.slice(0, 7), ...COLS.map(([k]) => (k === "orders" ? x[k] : (x[k] / 100).toFixed(2)))])];
    save(`samecor-shop-${year}.csv`, rows);
  };
  return (
    <div className="stack">
      <div className="two wide">
        <Card title={`Income ${year}`} info="tax"
          side={<span className="chips">{[thisYear - 1, thisYear].map((y) => <button type="button" key={y} aria-pressed={y === year} onClick={() => setYear(y)}>{y}</button>)}</span>}>
          <p className="big">{baht(total.commission)}</p>
          <KV rows={[["Payment fees", signed(-total.stripe)], ["Shipping codes", signed(-total.codes)], ["Left before tax", signed(total.left)]]} />
          <span className="lab">VAT line ฿1.8 million</span>
          <div className={near > 0.8 ? "meter near" : "meter"}><i style={{ width: `${Math.min(100, near * 100)}%` }} /></div>
          <p className="th">{near >= 1 ? tx("เกินแล้ว ต้องจด VAT ภายใน 30 วัน", "Over it. Register for VAT within 30 days") : `${(near * 100).toFixed(near < 0.1 ? 1 : 0)}%`}</p>
        </Card>
        <Card title="What to file" info="tax">
          <KV rows={person
            ? [["ภ.ง.ด.94 ครึ่งปีแรก", "ภายใน 30 ก.ย."], ["ภ.ง.ด.90 ทั้งปี", "ภายใน 31 มี.ค. ปีถัดไป"], ["จด VAT (ภ.พ.01)", "ภายใน 30 วันเมื่อเกิน ฿1.8 ล้าน"]]
            : [["ภาษีนิติบุคคล", "ให้นักบัญชียื่นตามรอบบัญชี"], ["จด VAT (ภ.พ.01)", "ภายใน 30 วันเมื่อเกิน ฿1.8 ล้าน"]]} />
        </Card>
      </div>
      <Card title="Month by month" side={<Btn kind="line" onClick={csv}>Download CSV</Btn>}>
        <div className="scroll">
          <table className="months">
            <thead><tr><th>Month</th>{COLS.map(([k, l]) => <th key={k}>{l}</th>)}</tr></thead>
            <tbody>{months.filter((x) => COLS.some(([k]) => x[k])).map((x) => <tr key={x.from}><td>{new Date(x.from).toLocaleDateString("en-GB", { month: "short" })}</td>{COLS.map(([k]) => <td key={k}>{show(k, x[k])}</td>)}</tr>)}</tbody>
            <tfoot><tr><td>Total</td>{COLS.map(([k]) => <td key={k}>{show(k, total[k])}</td>)}</tr></tfoot>
          </table>
        </div>
        <p className="th">{tx("รายได้เรานับเมื่อออเดอร์เสร็จ ค่ารับเงินนับวันที่ลูกค้าจ่าย เดือนที่ออเดอร์ยังไม่จบจึงติดลบได้", "Our income counts when an order completes, payment fees on the day of payment, so a month can be negative while orders are open")}</p>
      </Card>
      <Issuer who={who} />
    </div>
  );
}

/** The last digit of a Thai tax ID follows from the other twelve, so a slip of the finger shows. */
const idWrong = (id: string) => {
  const d = id.replace(/\D/g, "");
  return d.length === 13 && (11 - ([...d].slice(0, 12).reduce((n, x, i) => n + Number(x) * (13 - i), 0) % 11)) % 10 !== Number(d[12]);
};

function Issuer({ who }: { who: Row }) {
  const { m, me, act } = useApp();
  const [f, setF] = useState({ legal_name: who.legal_name, tax_id: who.tax_id, address: who.address, form: who.form });
  const on = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <Card title="Name on receipts">
      <div className="form-2"><Field label="Registered as"><select value={f.form} onChange={on("form")}><option value="person">บุคคลธรรมดา</option><option value="company">บริษัท</option></select></Field>
      <Field label="Name"><input value={f.legal_name} onChange={on("legal_name")} /></Field>
      <Field label="Tax ID" hint={tx("13 หลัก", "13 digits")} bad={idWrong(f.tax_id) && tx("เลขนี้ไม่ผ่านการตรวจ อาจพิมพ์ผิดหนึ่งหลัก", "This number doesn't add up. Check each digit")}><input inputMode="numeric" value={f.tax_id} onChange={on("tax_id")} /></Field>
      </div><Field label="Address"><textarea rows={2} value={f.address} onChange={on("address")} /></Field>
      <div className="acts"><Btn onClick={() => act(() => m.call(me, "platform_save", f), tx("บันทึกแล้ว", "Saved"))}>Save</Btn></div>
    </Card>
  );
}

/** The preview's bank accounts are made up, so nobody can transfer to them: this draws a slip to send to LINE instead. */
export function TestSlip({ amount, account, name }: { amount: number; account: string; name: string }) {
  const [src, setSrc] = useState("");
  const draw = () => {
    const c = Object.assign(document.createElement("canvas"), { width: 720, height: 960 });
    const g = c.getContext("2d")!;
    const last4 = account.slice(-4);
    g.fillStyle = "#fff"; g.fillRect(0, 0, 720, 960);
    g.fillStyle = "#c92f1d"; g.fillRect(0, 0, 720, 90);
    const put = (t: string, y: number, size = 30, color = "#111") => { g.fillStyle = color; g.font = `${size}px sans-serif`; g.fillText(t, 48, y); };
    put("TEST SLIP · SAMECOR PREVIEW", 58, 32, "#fff");
    put("โอนเงินสำเร็จ (ทดสอบ)", 170, 40);
    [["วันที่", new Date().toLocaleString("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "medium", timeStyle: "short" })], ["จาก", "SAMECOR"], ["ไปยัง", name], ["บัญชีผู้รับ", `xxx-x-x${last4.slice(0, 3)}-${last4[3]}`],
      ["จำนวนเงิน", `${(amount / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })} บาท`], ["เลขที่รายการ", `TEST${Date.now()}`]]
      .forEach(([k, v], i) => { put(k, 250 + i * 105, 24, "#777"); put(v, 288 + i * 105, 34); });
    put("สลิปทดสอบ ไม่มีการโอนเงินจริง", 920, 24, "#c92f1d");
    setSrc(c.toDataURL("image/png"));
  };
  return (
    <>
      <button type="button" className="link" onClick={draw}>Test slip</button>
      {src && (
        <Sheet title="Test slip" info="slip" sub={tx("บันทึกรูปแล้วส่งในกลุ่มไลน์", "Save it and send it to the LINE group")} onClose={() => setSrc("")}>
          <img className="full" src={src} alt="Test slip" />
          <div className="acts"><a className="btn main" href={src} download="test-slip.png">Save picture</a></div>
        </Sheet>
      )}
    </>
  );
}
