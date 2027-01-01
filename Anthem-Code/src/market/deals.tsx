import { useState } from "react";
import type { Row } from "./market";
import { Ask, BackBtn, Btn, Card, Field, Icon, Sheet, useApp, useRows } from "./ui";
import { baht, day, num, toSatang, tx } from "./words";

/** What a code makes of a price: cut_price() in the database counts the same. */
export const cutPrice = (satang: number, pct: number) => Math.min(satang, Math.max(Math.round((satang * (100 - pct)) / 10000) * 100, 1000));

/** The shop's own codes a buyer can use here. `work` = on the page of a work, whose price is `price`. */
export function Codes({ shop, work, price }: { shop: string; work?: string; price?: number }) {
  const { m, me, act, login } = useApp();
  const rows = useRows("codesFor", [shop, work ?? null]);
  if (!rows?.length) return null;
  return (
    <ul className="codes">{rows.slice(0, 3).map((c) => (
      <li key={c.code}><Icon name="tag" />
        <span><b>−{c.pct}%{price && price >= c.min_satang ? ` · ${baht(cutPrice(price, c.pct))}` : ""}</b><small>{[c.likers ? tx("ส่งให้คุณ เพราะคุณถูกใจงานนี้", "For you, because you like this work") : c.code, c.min_satang > (price ?? 0) && tx(`ครบ ${baht(c.min_satang)}`, `from ${baht(c.min_satang)}`), `${tx("ถึง", "until")} ${day(c.ends_at)}`].filter(Boolean).join(" · ")}</small></span>
        {c.used ? <span className="tag">In your cart</span> : <button type="button" className="link" aria-label={`Use ${c.code}`} onClick={() => (me ? act(() => m.call(me, "shop_code_use", c.code), tx("ใช้โค้ดแล้ว ลดให้ในตะกร้า", "Done. The cart shows the new price")) : login(location.pathname))}>Use</button>}
      </li>
    ))}</ul>
  );
}

/** My Store › Discounts. */
export function Discounts() {
  const { m, me } = useApp();
  const rows = useRows("shopCodes", [me]);
  const works = useRows("myWorks", [me]);
  const [edit, setEdit] = useState<Row | null>(null);
  const [send, setSend] = useState<Row | null>(null);
  if (!rows || !works) return null;
  const on = (c: Row) => c.active && !c.ended && !(c.uses && c.used >= c.uses);
  const liked = works.filter((l) => l.likes > 0 && l.status === "active").sort((a, b) => b.likes - a.likes);
  return (
    <div className="stack">
      <Card title="Codes" info="discounts" side={<Btn onClick={() => setEdit({})}>New code</Btn>}>
        {rows.map((c) => (
          <div className="line code-row" key={c.code} data-off={on(c) ? undefined : ""}>
            <div><b className="num">{c.code}</b><small>{[c.likers ? tx("คนที่ถูกใจงานนี้", "People who liked it") : c.shown ? tx("แสดงหน้าร้าน", "On your shop's page") : tx("เฉพาะคนที่คุณบอก", "Only who you tell"), c.title ?? tx("ทุกงาน", "Every work"), c.min_satang > 0 && tx(`ครบ ${baht(c.min_satang)}`, `from ${baht(c.min_satang)}`)].filter(Boolean).join(" · ")}</small></div>
            <b className="pct">−{c.pct}%</b>
            <small>{tx("ใช้แล้ว", "Used")} {c.used}{c.uses ? ` / ${c.uses}` : ""}{c.given > 0 && <><br />{tx("ลดไป", "Given")} {baht(c.given)}</>}</small>
            <small>{on(c) ? `${tx("ถึง", "Until")} ${day(c.ends_at)}` : !c.active ? "Stopped" : c.ended ? "Ended" : "Used up"}</small>
            <span className="qty">{!c.likers && <button type="button" className="link" onClick={() => setEdit(c)}>{on(c) ? "Edit" : "Use again"}</button>}{on(c) && <Ask link label="Stop" title={`Stop ${c.code}?`} sub={tx("ใครใช้ไปแล้วไม่เปลี่ยน", "Orders already paid stay as they are")} ok="Stop it" run={() => m.call(me, "shop_code_stop", c.code)} done={tx("หยุดแล้ว", "Stopped")} />}</span>
          </div>
        ))}
        {!rows.length && <p className="th">{tx("ยังไม่มีโค้ด ลูกค้าจ่ายราคาเต็ม", "No codes. Everyone pays the full price")}</p>}
      </Card>
      <Card title="Send to people who liked a work" info="discounts">
        {liked.map((l) => {
          const last = rows.find((c) => c.likers && c.listing_id === l.id);
          return <div className="line thin" key={l.id}><img src={l.image} alt="" /><div><b>{l.title}</b><small className="likes"><Icon name="heart" />{l.likes} {tx("คนถูกใจ", l.likes > 1 ? "people" : "person")}{last && ` · ${tx("ส่งล่าสุด", "sent")} ${day(last.created_at)}`}</small></div><Btn kind="line" onClick={() => setSend(l)}>Send</Btn></div>;
        })}
        {!liked.length && <p className="th">{tx("เมื่อมีคนถูกใจงาน คุณส่งส่วนลดให้เขาได้ที่นี่", "Once somebody likes a work, you can send them a discount here")}</p>}
      </Card>
      {edit && <CodeForm c={edit} works={works} onClose={() => setEdit(null)} />}
      {send && <SendForm l={send} onClose={() => setSend(null)} />}
    </div>
  );
}

const PCTS = [5, 10, 15, 20, 30, 50];
const Pct = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
  <div><span className="lab">Discount</span><div className="chips">{PCTS.map((n) => <button type="button" key={n} aria-pressed={value === String(n)} onClick={() => onChange(String(n))}>{n}%</button>)}
    <label className="pct-own"><input inputMode="numeric" aria-label="Another percentage" placeholder="5–70" value={PCTS.includes(Number(value)) ? "" : value} onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 2))} />%</label></div></div>
);
const okPct = (v: string) => num(v) >= 5 && num(v) <= 70;
/** Who pays for it, in baht. */
const Sum = ({ price, pct }: { price: number; pct: string }) => {
  if (!okPct(pct)) return <p className="box">{tx("ลดได้ 5 ถึง 70%", "From 5 to 70%")}</p>;
  const now = cutPrice(price, num(pct));
  return <p className="box">{tx(`งาน ${baht(price)} ลูกค้าจ่าย ${baht(now)} คุณได้ ${baht(now - Math.round(now / 10))}`, `A work of ${baht(price)}: the buyer pays ${baht(now)}, you get ${baht(now - Math.round(now / 10))}`)}</p>;
};

function CodeForm({ c, works, onClose }: { c: Row; works: Row[]; onClose: () => void }) {
  const { m, me, act } = useApp();
  const start = { code: c.code ?? "", pct: String(c.pct ?? 10), min: c.min_satang ? String(c.min_satang / 100) : "", work: c.listing_id ?? "", shown: c.shown ?? true, uses: c.uses ? String(c.uses) : "", days: "30" };
  const [f, setF] = useState(start);
  const on = (k: "code" | "min" | "work" | "uses" | "days") => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const code = f.code.replace(/\s/g, "").toUpperCase();
  const price = works.find((l) => l.id === f.work)?.price_satang ?? 100000;
  return (
    <Sheet title={c.code ? `Edit ${c.code}` : "New code"} info="discounts" dirty={JSON.stringify(f) !== JSON.stringify(start)} onClose={onClose}>
      {!c.code && <Field label="Code" bad={!!f.code && !/^[A-Z0-9]{3,20}$/.test(code) && tx("อังกฤษหรือตัวเลข 3–20 ตัว", "3 to 20 letters or numbers")}><input value={f.code} maxLength={20} onChange={on("code")} placeholder="NEWYEAR10" autoComplete="off" autoCapitalize="characters" /></Field>}
      <Pct value={f.pct} onChange={(pct) => setF({ ...f, pct })} />
      <Sum price={price} pct={f.pct} />
      <Field label="For"><select value={f.work} onChange={on("work")}><option value="">Every work</option>{works.filter((l) => l.status !== "removed").map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}</select></Field>
      <div className="form-2">
        <Field label="From (THB)" hint={tx("ว่าง = ไม่มีขั้นต่ำ", "Empty = any total")}><input inputMode="decimal" value={f.min} onChange={on("min")} /></Field>
        <Field label="How many people" hint={tx("ว่าง = ไม่จำกัด คนละครั้ง", "Empty = no limit. Once each")}><input inputMode="numeric" value={f.uses} onChange={on("uses")} /></Field>
      </div>
      <Field label="Ends in"><select value={f.days} onChange={on("days")}>{[["3", "3 days"], ["7", "7 days"], ["14", "14 days"], ["30", "30 days"], ["90", "90 days"], ["365", "1 year"]].map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
      <label className="check"><input type="checkbox" checked={f.shown} onChange={(e) => setF({ ...f, shown: e.target.checked })} />Show it on my shop and works</label>
      <div className="acts"><BackBtn /><Btn disabled={!okPct(f.pct) || !/^[A-Z0-9]{3,20}$/.test(code)} onClick={async () => {
        if (await act(() => m.call(me, "shop_code_save", { code, pct: num(f.pct), min_satang: f.min.trim() ? toSatang(f.min) : 0, listing_id: f.work || null, shown: f.shown, uses: f.uses.trim() ? num(f.uses) : null, days: num(f.days) }, !!c.code), tx("บันทึกแล้ว", "Saved"))) onClose();
      }}>Save</Btn></div>
    </Sheet>
  );
}

function SendForm({ l, onClose }: { l: Row; onClose: () => void }) {
  const { m, me, act, toast } = useApp();
  const [pct, setPct] = useState("10");
  const [days, setDays] = useState("7");
  return (
    <Sheet title={`Send to ${l.likes} ${l.likes > 1 ? "people" : "person"}`} sub={l.title} info="discounts" onClose={onClose}>
      <Pct value={pct} onChange={setPct} />
      <Sum price={l.price_satang} pct={pct} />
      <Field label="Good for"><select value={days} onChange={(e) => setDays(e.target.value)}>{["3", "7", "14", "30"].map((d) => <option key={d} value={d}>{d} days</option>)}</select></Field>
      <p className="th">{tx("ส่งแล้วแก้ไม่ได้ ส่งได้สัปดาห์ละครั้งต่องาน คุณเห็นแค่จำนวนคน", "It can't be taken back. Once a week for each work. You see how many, never who")}</p>
      <div className="acts"><BackBtn /><Btn disabled={!okPct(pct)} onClick={async () => { let n = 0; if (await act(async () => { n = await m.call(me, "shop_code_send", l.id, num(pct), num(days)); })) { toast(tx(`ส่งให้ ${n} คนแล้ว`, `Sent to ${n}`)); onClose(); } }}>Send</Btn></div>
    </Sheet>
  );
}
