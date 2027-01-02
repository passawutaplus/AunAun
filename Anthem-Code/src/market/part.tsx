import { useState } from "react";
import { feeBack } from "./bill";
import type { Row } from "./market";
import { CARRIERS } from "./parcel";
import { PhotoInput, SAMPLE } from "./photos";
import { Ask, BackBtn, Btn, Field, Sheet, useApp, useRows } from "./ui";
import { CarrierFields } from "./order";
import { baht, copyNo, day, tx } from "./words";

export const LEVELS = [10, 30, 50] as const;
const WORDS: Record<number, [string, string, string]> = {
  10: ["Outside the picture", "ขอบ กรอบ หรือกล่อง ตัวภาพไม่เป็นไร", "The edge, frame or box. The picture is fine"],
  30: ["On the picture, up close", "มีรอยบนภาพ เห็นเมื่อดูใกล้", "A mark you see only when you look closely"],
  50: ["Plain to see", "เห็นชัดจากระยะ 1 เมตร", "You see it from a metre away"],
};
export const levelName = (n: number) => WORDS[n][0];

/** What each level looks like: a print with a bent edge, a small mark, a tear through it. */
const Harm = ({ level }: { level: number }) => (
  <svg viewBox="0 0 48 60" className="harm" aria-hidden="true">
    <rect x="1" y="1" width="46" height="58" fill="#fff" stroke="#a3a3a0" />
    <rect x="7" y="7" width="34" height="46" fill="#e8ddd0" /><circle cx="24" cy="24" r="8" fill="#e0633f" /><path d="M7 44q9-8 17-3t17-4v16H7z" fill="#5d7c8a" />
    {level === 10 && <path d="M47 46v13H34z" fill="#c9c9c5" stroke="#b3261a" strokeWidth="1.500" />}
    {level === 30 && <path d="M29 33l4 3-1 4 4 2" fill="none" stroke="#b3261a" strokeWidth="1.500" />}
    {level === 50 && <path d="M7 14l9 7-3 7 12 6-2 8 14 11" fill="none" stroke="#b3261a" strokeWidth="2.500" />}
  </svg>
);
/** 10, 30 or 50 per cent, with a picture and the amount each means. */
export const Levels = ({ value, onPick, amount, without }: { value: number | null; onPick: (n: number) => void; amount: (n: number) => number; without?: number }) => (
  <div className="roles levels">
    {LEVELS.filter((n) => n !== without).map((n) => (
      <button type="button" key={n} aria-pressed={value === n} onClick={() => onPick(n)}>
        <Harm level={n} /><span><b>{WORDS[n][0]}</b><small>{tx(WORDS[n][1], WORDS[n][2])}</small></span><span className="amount"><b>{baht(amount(n))}</b><small>{n}%</small></span>
      </button>
    ))}
  </div>
);

/** What `level` per cent of the pieces in a claim comes to. */
const worth = (o: Row, d: Row) => (level: number) => Math.round((d.pieces as { id: string; qty: number }[]).reduce((n, p) => n + (o.items.find((i: Row) => i.id === p.id)?.unit ?? 0) * p.qty, 0) * level / 100);
export const named = (o: Row, d: Row) => (d.pieces as { id: string; qty: number; nos?: number[] }[]).map((p) => { const i = o.items.find((x: Row) => x.id === p.id); return `${i?.title}${i?.qty > 1 ? ` × ${p.qty}` : ""}${p.nos?.length ? ` (No. ${p.nos.join(", ")})` : ""}`; }).join(", ");

/** The amount on the table, whose turn it is, and what they can press. */
export function Part({ d, o, as }: { d: Row; o: Row; as: "buyer" | "shop" | "admin" }) {
  const { m, me } = useApp();
  const at = d.part_state as string;
  if (!d.pieces?.length) return null;
  const reply = (what: string) => () => m.call(me, "part_reply", o.id, what);
  const by = d.answer_until && day(d.answer_until);
  // What it ended with: our team's level, else the artist's, else what was asked.
  const level = (d.outcome === "part" && d.paid_level) || d.offer_level || d.part_level;
  const paid = d.outcome === "part";
  const full = String(d.outcome).startsWith("refund");
  const [title, amount] = d.outcome ? ["Refund", paid ? o.back_satang : full ? o.paid_satang : 0] : at === "offered" ? ["The artist offers", d.part_satang] : at === "back" ? ["Full refund, once it is back", o.paid_satang] : ["Asked for", d.asked_satang || d.part_satang];
  const asked = d.asked_satang || d.part_satang;
  // What the card fee adds, for the one who paid it. Before 022_pay_popup.sql there is none.
  const more = as === "buyer" && m.turns && !full && at !== "back" ? feeBack(o, amount) : 0;
  const say = {
    asked: as === "shop" ? tx(`ตอบภายใน ${by} ${d.part_auto ? "ไม่ตอบ ระบบคืนให้เอง" : "ไม่ตอบ ทีมงานตัดสินให้"}`, `Answer by ${by}. After that ${d.part_auto ? "it is refunded by itself" : "our team decides"}`) : tx(`ศิลปินตอบภายใน ${by} ไม่ตอบ ${d.part_auto ? "คุณได้เงินคืนเอง" : "ทีมงานตัดสินให้"}`, `The artist answers by ${by}. After that ${d.part_auto ? "you get it by itself" : "our team decides"}`),
    offered: as === "buyer" ? tx(`ตอบภายใน ${by} ไม่ตอบ คุณได้ยอดนี้`, `Answer by ${by}. After that you get this amount`) : tx(`รอลูกค้าตอบภายใน ${by}`, `The buyer answers by ${by}`),
    resent: as === "buyer" ? tx(`ชิ้นที่ขาดกำลังมา ถ้ายังไม่ได้ กดบอกก่อน ${by} เลยแล้วเราถือว่าได้รับ`, `The missing piece is on its way. Not there by ${by}? Tell us, or we take it that you have it`) : tx(`ชิ้นที่ขาดกำลังไป ลูกค้าเงียบถึง ${by} ถือว่าได้รับ`, `The missing piece is on its way. No word from the buyer by ${by} means it arrived`),
    back: d.return_state ? "" : as === "shop" ? tx("ลูกค้าเลือกส่งคืน ใส่ที่อยู่ของคุณ", "The buyer sends it back. Add your address") : tx("รอศิลปินให้ที่อยู่ส่งคืน", "Waiting for the artist's address"),
    team: tx(`ทีมงานตัดสินภายใน ${day(d.decide_by)}`, `Our team decides by ${day(d.decide_by)}`),
  }[at] ?? "";
  return (
    <div className="box part">
      <div><span className="lab">{title}</span><b className="big">{baht(amount)}</b>{more > 0 && amount > 0 && <small>{tx(`+ ค่าบัตรส่วนนี้ ${baht(more)} = ${baht(amount + more)}`, `+ ${baht(more)} of the card fee = ${baht(amount + more)}`)}</small>}{amount !== asked && asked > 0 && <small>{tx("ขอไว้", "Asked for")} {baht(asked)}</small>}{at === "back" && !d.outcome && !!d.offer_level && <small>{tx(`ศิลปินเสนอ ${baht(d.part_satang)} ลูกค้าไม่รับ`, `The artist offered ${baht(d.part_satang)}, not taken`)}</small>}</div>
      <p>{named(o, d)}<small>{d.reason === "missing" ? missingSum(d.asked_satang || d.part_satang, d.part_ship_satang) : `${level}% · ${levelName(level)}${level !== d.part_level ? tx(` (ลูกค้าเลือก ${d.part_level}%)`, ` (the buyer chose ${d.part_level}%)`) : ""}`}</small></p>
      {d.offer_why && <p>“{d.offer_why}”</p>}
      {d.part_tracking && <p>{d.part_carrier} <span className="num">{d.part_tracking}</span></p>}
      {!d.outcome && say && <p className={at === (as === "shop" ? "asked" : "offered") ? "turn" : "th"}>{say}</p>}
      {as === "admin" && !!d.claims && <p className="warn">{tx(`ลูกค้าคนนี้เคยขอคืนบางส่วน ${d.claims} ครั้ง`, `This buyer asked for part refunds ${d.claims} times before`)}</p>}
      {!d.outcome && as === "buyer" && at === "offered" && (
        <div className="acts">
          <Ask kind="main" label={`Take ${baht(d.part_satang)}`} title={`Take ${baht(d.part_satang)} and keep the work?`} sub={tx("เรื่องนี้จบ และแจ้งซ้ำไม่ได้", "This closes the report for good")} ok="Yes, take it" run={reply("accept")} done={tx("ตกลงแล้ว กำลังคืนเงิน", "Agreed. Your refund has started")} />
          <Ask label="Send it back" title="Send it back?" sub={tx(`ได้คืนเต็ม ${baht(o.paid_satang)} เมื่อศิลปินได้ของ ส่งภายใน 10 วัน เก็บใบเสร็จค่าส่งไว้ขอคืนจากศิลปินในแชท`, `You get all ${baht(o.paid_satang)} once the artist has it. Send it within 10 days, and keep the postage receipt to ask the artist for`)} ok="Yes, send it back" run={reply("return")} done={tx("บอกศิลปินแล้ว", "The artist knows")} />
          <Ask label="Let SAMECOR decide" title="Let our team decide?" sub={tx("เราดูรูปทั้งสองฝ่าย แล้วเลือก 10, 30 หรือ 50% ผลนี้เป็นที่สุด", "We look at both sides' photos and pick 10, 30 or 50%. That is final")} ok="Yes, decide" run={reply("team")} done={tx("ส่งให้ทีมงานแล้ว", "With our team now")} />
        </div>
      )}
      {!d.outcome && as === "buyer" && at === "resent" && (
        <div className="acts">
          <Ask kind="main" label="I have it" title="You have the missing piece?" sub={tx("ออเดอร์จะจบ และเงินเป็นของศิลปิน", "The order closes and the artist is paid")} ok="Yes, I have it" run={reply("have")} done={tx("ขอบคุณ ครบแล้ว", "Thank you, all done")} />
          <Ask label="It didn't come" title="It didn't come?" sub={tx("ทีมงานรับเรื่องต่อ", "Our team takes over")} ok="Tell our team" run={reply("team")} done={tx("ส่งให้ทีมงานแล้ว", "With our team now")} />
        </div>
      )}
      {!d.outcome && as === "buyer" && at === "back" && d.return_state !== "sent" && !!d.offer_level && <Ask label={`Take ${baht(d.part_satang)} instead`} title={`Take ${baht(d.part_satang)} and keep the work?`} sub={tx("ไม่ต้องส่งคืน เรื่องนี้จบ และแจ้งซ้ำไม่ได้", "Nothing to send back. This closes the report for good")} ok="Yes, take it" run={reply("accept")} done={tx("ตกลงแล้ว กำลังคืนเงิน", "Agreed. Your refund has started")} />}
      {!d.outcome && as === "buyer" && at === "back" && d.return_state !== "sent" && <Ask link label="I want to keep it: let SAMECOR decide" title="Let our team decide?" sub={tx("เราดูรูปทั้งสองฝ่าย แล้วสรุปให้", "We look at both sides' photos and decide")} ok="Yes, decide" run={reply("team")} done={tx("ส่งให้ทีมงานแล้ว", "With our team now")} />}
      {!d.outcome && as === "shop" && at === "asked" && <Answer d={d} o={o} />}
    </div>
  );
}

/** The artist's side of a claim: pay it, change the level once, send the piece, or say it isn't so. */
function Answer({ d, o }: { d: Row; o: Row }) {
  const { m, me, act } = useApp();
  const [open, setOpen] = useState<"" | "change" | "deny" | "send">("");
  const [level, setLevel] = useState<number | null>(null);
  const [text, setText] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [ship, setShip] = useState({ carrier: Object.keys(CARRIERS)[0], tracking: "" });
  const missing = d.reason === "missing";
  const amount = worth(o, d);
  const go = async (work: () => Promise<unknown>, done: string) => { if (await act(work, done)) setOpen(""); };
  const less = level !== null && level < d.part_level;
  // Our 10% of what is refunded comes back too.
  const keep = (back: number) => o.net_satang - (back - Math.round((o.commission_satang * (back - d.part_ship_satang)) / o.goods_satang));
  const left = keep(d.part_satang);
  return (
    <>
      <div className="acts">
        <Ask kind="main" label={`Refund ${baht(d.part_satang)}`} title={`Refund ${baht(d.part_satang)}?`} sub={tx(`ลูกค้าเก็บงานไว้ คุณได้รับ ${baht(left)}`, `The buyer keeps the work. You get ${baht(left)}`)} ok="Yes, refund" run={() => m.call(me, "part_answer", o.id, "accept")} done={tx("ตกลงแล้ว กำลังคืนเงินลูกค้า", "Agreed. The refund has started")} />
        {missing ? <Btn kind="line" onClick={() => setOpen("send")}>Send the missing piece</Btn> : <Btn kind="line" onClick={() => setOpen("change")}>Change amount</Btn>}
        <Btn kind="line" onClick={() => setOpen("deny")}>{missing ? "It was in the box" : "It wasn't damaged"}</Btn>
      </div>
      {open === "change" && (
        <Sheet title="Change amount" sub={tx("ปรับได้ครั้งเดียว ลูกค้าเห็นเหตุผลของคุณ", "Once only. The buyer sees your reason")} info="part" dirty={!!text} onClose={() => setOpen("")}>
          <Levels value={level} onPick={setLevel} amount={amount} without={d.part_level} />
          <Field label="Why"><textarea rows={2} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} placeholder={tx("เช่น รอยอยู่ที่ขอบ ไม่โดนภาพ", "For example: the mark is on the edge, not the picture")} /></Field>
          {level !== null && <p className="th">{less ? tx("ลูกค้าเลือกได้ว่าจะรับ ส่งคืน หรือให้ทีมงานตัดสิน", "The buyer may take it, send the work back, or let our team decide") : tx("มากกว่าที่ขอ คืนให้ลูกค้าทันที", "More than they asked for, so it is refunded at once")} · {tx("คุณได้รับ", "You get")} {baht(keep(amount(level)))}</p>}
          <div className="acts"><BackBtn /><Btn disabled={level === null || text.trim().length < 5} onClick={() => go(() => m.call(me, "part_answer", o.id, "change", level, text), less ? tx("ส่งข้อเสนอแล้ว", "Offer sent") : tx("กำลังคืนเงินลูกค้า", "The refund has started"))}>{level === null ? "Send offer" : less ? `Offer ${baht(amount(level))}` : `Refund ${baht(amount(level))}`}</Btn></div>
        </Sheet>
      )}
      {open === "deny" && (
        <Sheet title={missing ? "It was in the box" : "It wasn't damaged"} sub={tx("ทีมงานดูหลักฐานของทั้งสองฝ่ายแล้วตัดสิน", "Our team looks at both sides' proof and decides")} dirty={!!text} onClose={() => setOpen("")}>
          <Field label="What you know"><textarea rows={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} /></Field>
          <PhotoInput label="Your photos" value={photos} onChange={setPhotos} sample={SAMPLE.pack} />
          <div className="acts"><BackBtn /><Btn disabled={text.trim().length < 5} onClick={() => go(() => m.call(me, "part_answer", o.id, "deny", null, text, photos), tx("ส่งให้ทีมงานแล้ว", "With our team now"))}>Send to our team</Btn></div>
        </Sheet>
      )}
      {open === "send" && (
        <Sheet title="Send the missing piece" sub={tx("ส่งก่อน แล้วใส่เลขพัสดุ ไม่ต้องคืนเงิน", "Send it, then add the number. No refund needed")} dirty={!!ship.tracking} onClose={() => setOpen("")}>
          <CarrierFields f={ship} setF={setShip} />
          <div className="acts"><BackBtn /><Btn disabled={ship.tracking.length < 4} onClick={() => go(() => m.call(me, "part_answer", o.id, "resend", null, `${ship.carrier} ${ship.tracking}`), tx("บอกลูกค้าแล้ว", "The buyer knows"))}>Save</Btn></div>
        </Sheet>
      )}
    </>
  );
}

/** Works and shipping of what is missing, apart. */
export const missingSum = (all: number, ship: number) => `${tx("งาน", "Works")} ${baht(all - ship)} · ${tx("ค่าส่ง", "Shipping")} ${baht(ship)}`;

/** Which pieces a claim is about. One piece needs no question. Copies with a number are picked by it: `nos` = missing numbers of each line. */
export function Pieces({ o, value, onChange, label, certs, nos, onNos }: { o: Row; value: Record<string, number>; onChange: (v: Record<string, number>) => void; label: string; certs?: Row[]; nos?: Record<string, number[]>; onNos?: (v: Record<string, number[]>) => void }) {
  const copies = (i: Row) => (onNos && i.qty > 1 ? (certs ?? []).filter((c) => c.order_item_id === i.id && c.status !== "void" && copyNo(c)) : []);
  const flip = (i: Row, n: number) => { const was = nos?.[i.id] ?? [], now = was.includes(n) ? was.filter((x) => x !== n) : [...was, n].sort((a, b) => a - b); onNos!({ ...nos, [i.id]: now }); onChange({ ...value, [i.id]: now.length }); };
  return (
    <div><span className="lab">{label}</span>
      {o.items.map((i: Row) => (
        <div className="line thin" key={i.id}><img src={i.image} alt="" /><div><b>{i.title}</b><small>{baht(i.unit)}{i.qty > 1 && ` · ${tx("สั่ง", "ordered")} ${i.qty}`}</small></div>
          {copies(i).length ? <div className="chips small">{copies(i).map((c) => <button type="button" key={c.id} aria-pressed={!!nos?.[i.id]?.includes(c.edition_no)} onClick={() => flip(i, c.edition_no)}>{copyNo(c)}</button>)}</div> : <span className="qty"><button type="button" aria-label={`Less ${i.title}`} disabled={!value[i.id]} onClick={() => onChange({ ...value, [i.id]: value[i.id] - 1 })}>−</button><span>{value[i.id] ?? 0}</span><button type="button" aria-label={`More ${i.title}`} disabled={(value[i.id] ?? 0) >= i.qty} onClick={() => onChange({ ...value, [i.id]: (value[i.id] ?? 0) + 1 })}>+</button></span>}</div>
      ))}
    </div>
  );
}

/** What the database says a claim is worth. */
export const useQuote = (id: string, pieces: { id: string; qty: number }[], level: number | null, on: boolean) => (useRows(on && pieces.length ? "partQuote" : null, [id, JSON.stringify(pieces), level])?.[0] ?? { back: 0, ship: 0 }) as { back: number; ship: number };
