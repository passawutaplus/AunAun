import { useState } from "react";
import type { Row } from "./market";
import { save } from "./tax";
import { Ask, BackBtn, Btn, Field, Sheet, useApp, useRows } from "./ui";
import { copyNo, day, dayTime, KIND, num, tx } from "./words";

/** Copies that can still be sold now. Null = no limit. */
export const free = (l: Row): number | null => (l.edition_total == null ? null : l.edition_total - l.sold - l.reserved);
const REASON: Record<string, [string, string]> = { elsewhere: ["Sold elsewhere", "ขายที่อื่น"], kept: ["Kept or gifted", "เก็บไว้หรือให้คนอื่น"], broken: ["Damaged", "เสียหาย"] };
const MOVE: Record<string, string> = { ...Object.fromEntries(Object.entries(REASON).map(([k, v]) => [k, v[0]])), here: "Sold here", returned: "Back in stock", missing: "Missing from a parcel", count: "Stock counted" };
const LOOKS: [string, string][] = [["no", "No."], ["slash", "4/50"], ["zero", "004/050"], ["none", "None"]];
const whole = (v: string, from: number) => Number.isInteger(num(v)) && num(v) >= from && num(v) <= 10000;

/** Every piece an artist can still sell, whatever went where. */
export function Stock() {
  const { me } = useApp();
  const rows = useRows("myStock", [me]);
  const [find, setFind] = useState("");
  const [show, setShow] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  if (!rows) return null;
  const things = rows.filter((l) => l.kind !== "digital");
  const kinds: [string, string, (l: Row) => boolean][] = [["", "All", () => true], ["low", "Almost gone", (l) => { const n = free(l); return l.kind === "print" && n !== null && n > 0 && n <= 2; }], ["out", "None left", (l) => free(l) === 0]];
  const words = find.trim().toLowerCase();
  const seen = things.filter((l) => kinds.find((k) => k[0] === show)![2](l) && `${l.title} ${l.sku}`.toLowerCase().includes(words));
  const csv = () => save("samecor-stock.csv", [["Code", "Work", "Type", "Edition", "Sold here", "Gone elsewhere", "Being paid", "Left", "Price"], ...seen.map((l) => [l.sku, l.title, KIND[l.kind], l.edition_size ?? "Open", l.sold - l.away, l.away, l.reserved, free(l) ?? "No limit", (l.price_satang / 100).toFixed(2)])]);
  const l = rows.find((x) => x.id === open);
  return (
    <>
      <div className="stock-tools"><input type="search" aria-label="Search stock" placeholder="Work or code" value={find} onChange={(e) => setFind(e.target.value)} />
        <div className="chips">{kinds.map(([k, name, is]) => <button type="button" key={k} aria-pressed={show === k} onClick={() => setShow(k)}>{name} · {things.filter(is).length}</button>)}</div>
        <button type="button" className="link" onClick={csv}>Download CSV</button></div>
      {!!seen.length && <div className="stock-cols" aria-hidden="true"><span>Work</span><span>Sold here</span><span>Elsewhere</span><span>Being paid</span><span>Left</span></div>}
      {seen.map((x) => {
        const n = free(x);
        return (
          <button type="button" className="line stock" key={x.id} onClick={() => setOpen(x.id)}>
            <img src={x.image} alt="" />
            <div><b>{x.title}</b><small><span className="num">{x.sku}</span> · {x.kind === "original" ? "1 of 1" : x.edition_size ? `Edition of ${x.edition_size}` : "Open edition"}</small>
              <small className="stock-say">{tx("ขายที่นี่", "Here")} {x.sold - x.away} · {tx("ที่อื่น", "Elsewhere")} {x.away}{x.reserved > 0 && ` · ${tx("กำลังจ่าย", "being paid")} ${x.reserved}`}</small></div>
            {[x.sold - x.away, x.away, x.reserved].map((v, i) => <span className="stock-n" key={i}>{v}</span>)}
            <span className={n === 0 ? "left none" : n !== null && n <= 2 && x.kind === "print" ? "left low" : "left"}><b>{n ?? "∞"}</b><small>left</small></span>
          </button>
        );
      })}
      {!seen.length && <p className="th">{things.length ? tx("ไม่พบงานที่ตรง", "Nothing matches") : tx("ลงงานต้นฉบับหรือพริ้นท์ก่อน", "Add an original or a print first")}</p>}
      {l && <StockSheet key={l.id} l={l} onClose={() => setOpen(null)} />}
    </>
  );
}

/** Numbers that are taken, and the ones that come next. */
const useNumbers = (l: Row) => { const r = useRows(l.kind === "print" ? "stockNumbers" : null, [l.listing_id ?? l.id])?.[0]; return { taken: (r?.taken ?? []) as number[], next: (r?.next ?? []) as number[] }; };
const usedNo = (ns: number[]) => tx(`เลข ${[...new Set(ns)].join(", ")} ใช้ไปแล้ว`, `No. ${[...new Set(ns)].join(", ")} ${ns.length > 1 ? "are" : "is"} taken`);

type Tab = "out" | "count" | "numbers" | "log";
/** One work: take copies out, count again, how copies are numbered, and everything that happened. */
export function StockSheet({ l, onClose }: { l: Row; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>(free(l) === 0 && l.kind === "print" ? "count" : "out");
  const tabs: [Tab, string][] = [["out", "Take out"], ...(l.kind === "print" ? [["count", "Count"] as [Tab, string]] : []), ["numbers", l.kind === "print" ? "Numbers" : "Code"], ["log", "History"]];
  const n = free(l);
  return (
    <Sheet title={l.title} sub={`${l.sku} · ${l.kind === "original" ? "1 of 1" : l.edition_size ? `Edition of ${l.edition_size}` : "Open edition"}`} info="stock" onClose={onClose}>
      <dl className="stock-sum">{([["Left", n ?? "∞"], ["Sold here", l.sold - l.away], ["Elsewhere", l.away], ["Being paid", l.reserved]] as [string, number | string][]).map(([k, v]) => <div key={k}><dd>{v}</dd><dt>{k}</dt></div>)}</dl>
      <div className="seg-tabs">{tabs.map(([k, name]) => <button type="button" key={k} aria-pressed={tab === k} onClick={() => setTab(k)}>{name}</button>)}</div>
      {tab === "out" ? <TakeOut l={l} onDone={() => setTab("log")} /> : tab === "count" ? <Count l={l} onDone={() => setTab("log")} /> : tab === "numbers" ? <Numbers l={l} onDone={onClose} /> : <Log l={l} />}
    </Sheet>
  );
}

function TakeOut({ l, onDone }: { l: Row; onDone: () => void }) {
  const { m, me, act } = useApp();
  const [f, setF] = useState({ kind: "elsewhere", qty: 1, place: "", numbers: "" });
  const left = free(l);
  const numbers = f.numbers.split(/[\s,]+/).filter(Boolean).map(Number);
  const known = useNumbers(l);
  const twice = numbers.filter((n, i) => known.taken.includes(n) || numbers.indexOf(n) !== i);
  const over = numbers.filter((n) => l.edition_size && n > l.edition_size);
  const bad = !!numbers.length && (twice.length ? usedNo(twice) : over.length ? tx(`งานนี้มีเลข 1 ถึง ${l.edition_size}`, `This edition goes from 1 to ${l.edition_size}`) : (numbers.some((n) => !Number.isInteger(n) || n < 1) || numbers.length !== f.qty) && tx(`ใส่ ${f.qty} เลข คั่นด้วยจุลภาค`, `${f.qty} ${f.qty > 1 ? "numbers" : "number"}, with commas between`));
  if (left === 0) return <p className="box">{l.reserved ? tx("มีคนกำลังจ่ายชิ้นสุดท้ายอยู่ รอสูงสุด 30 นาที", "Someone is paying for the last one. Wait up to 30 minutes") : tx("ไม่มีของเหลือให้ตัดแล้ว", "There is nothing left to take out")}</p>;
  return (
    <>
      <div className="chips">{Object.entries(REASON).map(([k, [name]]) => <button type="button" key={k} aria-pressed={f.kind === k} onClick={() => setF({ ...f, kind: k })}>{name}</button>)}</div>
      {l.kind === "print" && <div className="line thin"><div><b>How many</b></div><span className="qty"><button type="button" aria-label="Less" disabled={f.qty < 2} onClick={() => setF({ ...f, qty: f.qty - 1 })}>−</button><input inputMode="numeric" aria-label="How many" value={f.qty || ""} onChange={(e) => setF({ ...f, qty: Math.min(left ?? 10000, Number(e.target.value.replace(/\D/g, "")) || 0) })} /><button type="button" aria-label="More" disabled={left !== null && f.qty >= left} onClick={() => setF({ ...f, qty: f.qty + 1 })}>+</button>{left !== null && left > 1 && <button type="button" className="link" onClick={() => setF({ ...f, qty: left })}>All {left}</button>}</span></div>}
      <Field label={f.kind === "elsewhere" ? "Where" : "Note"}><input list="mk-places" maxLength={60} value={f.place} onChange={(e) => setF({ ...f, place: e.target.value })} placeholder={f.kind === "elsewhere" ? tx("เช่น งานแฟร์ แกลเลอรี Instagram", "For example: art fair, gallery, Instagram") : tx("ไม่ใส่ก็ได้", "Optional")} /></Field>
      <datalist id="mk-places">{["Art fair", "Gallery", "Instagram", "Shopee", "Own website"].map((x) => <option key={x} value={x} />)}</datalist>
      {l.kind === "print" && l.number_look !== "none" && <Field label="Their numbers" bad={bad} hint={known.next.length >= f.qty && f.qty ? tx(`เว้นว่าง = เลข ${known.next.slice(0, f.qty).join(", ")}`, `Empty = No. ${known.next.slice(0, f.qty).join(", ")}`) : tx("เว้นว่าง = ระบบเลือกให้", "Empty = we choose")}><input inputMode="numeric" value={f.numbers} onChange={(e) => setF({ ...f, numbers: e.target.value })} placeholder="7, 12" /></Field>}
      <div className="acts"><BackBtn /><Btn disabled={!!bad || !f.qty} onClick={async () => { if (await act(() => m.call(me, "stock_out", l.id, f.kind, f.qty, numbers, f.place), tx("ตัดสต๊อกแล้ว ไม่คิดค่าคอม", "Taken out. No commission on it"))) onDone(); }}>Take out {f.qty}{left !== null && ` · ${left - f.qty} left`}</Btn></div>
    </>
  );
}

function Count({ l, onDone }: { l: Row; onDone: () => void }) {
  const { m, me, act } = useApp();
  const now = free(l);
  const most = l.edition_size == null ? 10000 : l.edition_size - l.sold - l.reserved;
  const [text, setText] = useState(now === null ? "" : String(now));
  const none = !text.trim() && l.edition_size == null;
  const bad = !none && !(whole(text, 0) && num(text) <= most) && tx(`0 ถึง ${most}`, `0 to ${most}`);
  return (
    <>
      <Field label="Ready to sell here" bad={bad} hint={l.edition_size == null ? tx("ว่าง = ไม่จำกัด พิมพ์เพิ่มเมื่อมีคนสั่ง", "Empty = no limit, you print on demand") : tx(`ใส่ได้สูงสุด ${most} (ทั้งหมด ${l.edition_size} ออกไปแล้ว ${l.sold + l.reserved})`, `Up to ${most} (${l.edition_size} in all, ${l.sold + l.reserved} gone)`)}><input inputMode="numeric" value={text} onChange={(e) => setText(e.target.value)} /></Field>
      <div className="acts"><BackBtn /><Btn disabled={!!bad || (none ? now === null : num(text) === now)} onClick={async () => { if (await act(() => m.call(me, "stock_set", l.id, none ? null : num(text)), tx("บันทึกสต๊อกแล้ว", "Stock saved"))) onDone(); }}>Save</Btn></div>
    </>
  );
}

function Numbers({ l, onDone }: { l: Row; onDone: () => void }) {
  const { m, me, act } = useApp();
  const [f, setF] = useState({ sku: l.sku as string, order: l.number_order as string, from: String(l.number_from), look: l.number_look as string });
  const print = l.kind === "print";
  const locked = l.sold + l.reserved > 0;
  const bad = !(whole(f.from, 1) && num(f.from) <= (l.edition_size ?? 10000)) && tx(`1 ถึง ${l.edition_size ?? 10000}`, `1 to ${l.edition_size ?? 10000}`);
  const shown = (n: number) => copyNo({ edition_no: n, edition_size: l.edition_size, number_look: f.look });
  return (
    <>
      <Field label="Your code" hint={tx("ใช้รหัสเดียวกับร้านอื่นของคุณได้ ลูกค้าไม่เห็น", "Use the same one as in your other shops. Buyers don't see it")}><input value={f.sku} maxLength={30} autoComplete="off" onChange={(e) => setF({ ...f, sku: e.target.value.toUpperCase() })} /></Field>
      {print && <>
        <div><span className="lab">How it looks</span><div className="chips">{LOOKS.filter(([k]) => k !== "none" || l.edition_size == null).map(([k]) => <button type="button" key={k} disabled={locked && f.look !== k} aria-pressed={f.look === k} onClick={() => setF({ ...f, look: k })}>{k === "none" ? "No number" : copyNo({ edition_no: 4, edition_size: l.edition_size, number_look: k })}</button>)}</div>
          {locked && <small className="th">{tx("ขายไปแล้ว หน้าตาเลขจึงคงเดิม", "A copy is sold, so this stays")}</small>}</div>
        {f.look !== "none" && <>
          <div><span className="lab">Which number goes next</span><div className="roles two-up">
            <button type="button" aria-pressed={f.order === "next"} onClick={() => setF({ ...f, order: "next" })}><b>In order</b><small>{tx("เลขน้อยสุดที่ว่าง", "The lowest that is free")}</small></button>
            <button type="button" aria-pressed={f.order === "random"} disabled={l.edition_size == null} onClick={() => setF({ ...f, order: "random" })}><b>Random</b><small>{l.edition_size == null ? tx("เฉพาะงานจำกัดจำนวน", "Limited editions only") : tx("สุ่มจากเลขที่ว่าง", "Any that is free")}</small></button>
          </div></div>
          <Field label="Start at" bad={bad} hint={!bad && tx(`ใบแรก ${shown(num(f.from))}`, `The first is ${shown(num(f.from))}`) || undefined}><input inputMode="numeric" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /></Field>
        </>}
      </>}
      <div className="acts"><BackBtn /><Btn disabled={print && !!bad} onClick={async () => { if (await act(() => m.call(me, "stock_rules", l.id, f.sku, f.order, num(f.from) || 1, f.look), tx("บันทึกแล้ว", "Saved"))) onDone(); }}>Save</Btn></div>
    </>
  );
}

function Log({ l }: { l: Row }) {
  const { m, me, go } = useApp();
  const rows = useRows("stockLog", [l.id]);
  if (!rows) return null;
  const nos = (r: Row) => (l.number_look === "none" || !r.numbers?.length ? "" : `${tx("เลข", "No.")} ${r.numbers.join(", ")}`);
  return (
    <ul className="notes stock-log">{rows.map((r) => (
      <li key={r.kind + r.id} className={r.undone_at ? "undone" : ""}>
        <b>{MOVE[r.kind]}<span>{r.kind === "count" ? `${r.free_after ?? "∞"} left` : `${r.kind === "returned" ? "+" : "−"}${r.qty}`}</span></b>
        <small>{[dayTime(r.at), r.place, nos(r), r.undone_at && tx(`ยกเลิกแล้ว ${day(r.undone_at)}`, `Undone ${day(r.undone_at)}`)].filter(Boolean).join(" · ")}</small>
        {r.order_id ? <><button type="button" className="link" onClick={() => go(`orders/${r.order_id}`)}>View order</button>{r.kind === "missing" && <Ask link label="I still have it" title="Still with you?" sub={tx("ไม่ได้อยู่ในกล่อง ของและเลขกลับมาขายได้", "It never went into the parcel. The copy and its number can be sold again")} ok="Yes, put back" run={() => m.call(me, "stock_found", r.id)} done={tx("คืนสต๊อกแล้ว", "Back in stock")} />}</>
          : r.kind !== "count" && !r.undone_at && <Ask link label="Undo" title="Put them back?" sub={tx("ของและเลขกลับมาขายได้อีกครั้ง", "The copies and their numbers can be sold again")} ok="Yes, put back" run={() => m.call(me, "stock_undo", r.id)} done={tx("คืนสต๊อกแล้ว", "Back in stock")} />}
      </li>
    ))}{rows.length > 1 && <li><button type="button" className="link" onClick={() => save(`samecor-${l.sku || "work"}-history.csv`, [["Date", "What", "How many", "Numbers", "Where"], ...rows.map((r) => [dayTime(r.at), MOVE[r.kind] + (r.undone_at ? " (undone)" : ""), r.qty, (r.numbers ?? []).join(" "), r.place])])}>Download CSV</button></li>}{!rows.length && <li className="th">{tx("ยังไม่มีอะไรเปลี่ยน", "Nothing has changed yet")}</li>}</ul>
  );
}

/** Until it ships: the number written on the copy that is really in the box. */
export function SignAs({ c }: { c: Row }) {
  const { m, me, act } = useApp();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(String(c.edition_no));
  const known = useNumbers(open ? { kind: "print", id: c.listing_id } : { kind: "" });
  const used = num(text) !== c.edition_no && known.taken.includes(num(text));
  const name = copyNo(c);
  if (!name) return null;
  return (
    <small>{tx("เซ็นเลข", "Sign as")} {name} {c.status === "reserved" && c.edition_size !== 1 && <button type="button" className="link" onClick={() => setOpen(true)}>Change</button>}
      {open && <Sheet title="Another number" sub={tx("ใส่เลขบนใบที่คุณแพ็กจริง ใบรับรองเปลี่ยนตาม และเราบอกลูกค้าให้", "The one on the copy you pack. The certificate follows, and we tell the buyer")} onClose={() => setOpen(false)}>
        <Field label="Number" bad={!whole(text, 1) ? tx("เลขเต็ม 1 ขึ้นไป", "A whole number from 1") : used && usedNo([num(text)])}><input inputMode="numeric" value={text} onChange={(e) => setText(e.target.value)} autoFocus /></Field>
        <div className="acts"><BackBtn /><Btn disabled={!whole(text, 1) || used} onClick={async () => { if (await act(() => m.call(me, "certificate_number", c.code, num(text)), tx("เปลี่ยนเลขแล้ว", "Number changed"))) setOpen(false); }}>Save</Btn></div>
      </Sheet>}
    </small>
  );
}
