import { useMemo, useState, type ReactNode } from "react";
import { needsText, useSetText } from "./cart";
import type { Row } from "./market";
import { Btn, Card, Copy, Field, Icon, Sheet, BackBtn, useApp, useRows } from "./ui";
import { tx } from "./words";

/** An order with what 019_decide_and_tools.sql adds: the gift card, the shop's code, the buyer's texts, prices before the code. */
export function useExtra(o?: Row): Row | undefined {
  const x = useRows(o ? "orderExtra" : null, [o?.id])?.[0]?.v;
  return useMemo(() => (o && x ? ({ ...o, gift: x.gift, sale: x.sale, sale_code: x.sale_code, ship_sale: x.ship_sale, ship_code: x.ship_code, items: o.items.map((i: Row) => ({ ...i, ...x.items?.[i.id] })) } as Row) : o), [o, x]);
}

/** Sold, out of stock or being paid for: one press and we say when it is free again. */
export function Notify({ l, say }: { l: Row; say: string }) {
  const { m, me, act, login } = useApp();
  const on = useRows(me ? "waiting" : null, [me])?.some((x) => x.id === l.id);
  if (on) return <Btn kind="line" onClick={() => act(() => m.call(me, "wait_set", l.id, false), tx("ไม่แจ้งเตือนแล้ว", "We won't tell you any more"))}><span className="with-icon"><Icon name="check" />We'll tell you · Stop</span></Btn>;
  return <Btn onClick={() => (me ? act(() => m.call(me, "wait_set", l.id, true), tx("กลับมาเมื่อไรเราบอกทันที", "We tell you the moment it is back")) : login(location.pathname))}><span className="with-icon"><Icon name="bell" />{say.length < 14 ? `${say} · ` : ""}Notify me</span></Btn>;
}

/** What this buyer waits for, under their likes. */
export function Waits({ grid }: { grid: (rows: Row[]) => ReactNode }) {
  const { me } = useApp();
  const rows = useRows("myWaits", [me]);
  const works = rows && [...new Map(rows.map((l) => [l.id, l])).values()];
  return works?.length ? <Card title="Waiting for" info="back">{grid(works)}</Card> : null;
}

/** What the artist asks the buyer to write, before it goes in the cart. */
export const AskText = ({ ask, value, onChange, bad }: { ask: Row; value: string; onChange: (t: string) => void; bad?: boolean }) => (
  <div className="ask-text">
    <Field label={`${ask.ask}${ask.ask_must ?? ask.must ? " *" : ""}`} info="text" bad={bad && tx("พิมพ์ข้อความก่อน", "Write something first")} hint={`${value.length} / ${ask.ask_max ?? ask.max}`}>
      <input value={value} maxLength={ask.ask_max ?? ask.max} onChange={(e) => onChange(e.target.value)} autoComplete="off" />
    </Field>
  </div>
);

/** In the cart: the words, and a way to change them. */
export function CartText({ l, bad }: { l: Row; bad: boolean }) {
  const { act } = useApp();
  const save = useSetText();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  if (!l.ask) return null;
  const edit = () => { setText(l.text); setOpen(true); };
  return (
    <>
      <p className={needsText(l) && bad ? "ask-line bad" : "ask-line"} data-needed={needsText(l) ? "" : undefined}>
        <small>{l.ask.ask}</small>{l.text ? <b>{l.text}</b> : <span>{l.ask.must ? tx("ยังไม่ได้ใส่", "Still needed") : tx("ไม่ใส่ก็ได้", "Optional")}</span>}<button type="button" className="link" onClick={edit}>{l.text ? "Edit" : "Add"}</button>
      </p>
      {open && <Sheet title="Your text" sub={l.title} info="text" dirty={text !== l.text} onClose={() => setOpen(false)}>
        <AskText ask={l.ask} value={text} onChange={setText} />
        {l.qty > 1 && <p className="th">{tx(`ทั้ง ${l.qty} ชิ้นใช้ข้อความเดียวกัน`, `The same on all ${l.qty}`)}</p>}
        <div className="acts"><BackBtn /><Btn disabled={l.ask.must && !text.trim()} onClick={async () => { if (await act(() => save(l.id, text), tx("บันทึกแล้ว", "Saved"))) setOpen(false); }}>Save</Btn></div>
      </Sheet>}
    </>
  );
}

/** For the artist: exactly what to write, ready to copy. */
export const TheirText = ({ i }: { i: Row }) => i.text ? <div className="their-text"><small>Write this{i.qty > 1 && ` × ${i.qty}`}</small><Copy text={i.text} /></div> : null;

/** A card to cut out and put in the box: the buyer's words, no price. */
function printCard(text: string) {
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;width:0;height:0;border:0";
  document.body.append(frame);
  const d = frame.contentDocument!;
  d.open(); d.write(`<style>@page{size:A6 landscape;margin:0}body{margin:0;height:104mm;display:grid;place-items:center;font:300 ${text.length > 120 ? 13 : 18}pt/1.6 'IBM Plex Sans Thai','Sarabun',sans-serif;color:#222}p{margin:0;padding:12mm;max-width:118mm;text-align:center;white-space:pre-wrap;overflow-wrap:anywhere}</style><p></p>`); d.close();
  d.querySelector("p")!.textContent = text;
  d.title = "gift-card";
  frame.contentWindow!.focus(); frame.contentWindow!.print();
  setTimeout(() => frame.remove(), 60_000);
}
export function GiftNote({ o, shop }: { o: Row; shop?: boolean }) {
  if (o.gift == null) return null;
  return (
    <Card title="Gift" info="gift">
      {shop && <p>{tx("เป็นของขวัญ อย่าใส่ใบเสร็จหรือราคาในกล่อง", "It is a gift: no receipt and no price in the box")}</p>}
      {o.gift ? <blockquote className="gift-words" lang={/[ก-๙]/.test(o.gift) ? "th" : undefined}>{o.gift}</blockquote> : <p className="th">{tx("ไม่มีข้อความ", "No message")}</p>}
      {shop && o.gift && <div className="acts"><Btn kind="line" onClick={() => printCard(o.gift)}>Print the card</Btn></div>}
    </Card>
  );
}
