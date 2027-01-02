import { useState, type ReactNode } from "react";
import { addressArgs, ShipToFields, splitAddress, useShipTo, wrongAddress } from "./address";
import { chatWithShop } from "./chat";
import { OrderBill } from "./bill";
import { Docs } from "./docs";
import { Download } from "./files";
import { GiftNote, useExtra } from "./extra";
import { MARKET_LINKS } from "./flag";
import type { Row } from "./market";
import { CARRIERS, Lines, Parcel, sets } from "./parcel";
import { Levels, missingSum, named, Part, Pieces, useQuote } from "./part";
import { PhotoInput, Pics, SAMPLE } from "./photos";
import { Review, ReviewSheet } from "./reviews";
import { Ask, Back, BackBtn, BankFields, Btn, Card, Copy, Field, Gone, Help, Icon, Info, KV, Sheet, Status, useApp, useRows } from "./ui";
import { baht, copyNo, day, dayTime, FILES, pick, REASONS, said, statusLine, tx } from "./words";

/** Everything in an order, on one line. */
export const namesOf = (o: Row) => sets(o.items).map((g) => { const n = g.items.reduce((x, i) => x + i.qty, 0); return `${g.title}${n > 1 ? ` × ${n}` : ""}`; }).join(", ");

/** What it is about, at the top of its page: up to four pictures and the names. */
export const Glance = ({ o }: { o: Row }) => <div className="glance"><span>{o.items.slice(0, 4).map((i: Row) => <img key={i.id} src={i.image} alt="" />)}{o.items.length > 4 && <i>+{o.items.length - 4}</i>}</span><b>{namesOf(o)}</b></div>;

/** `late` = the line under the title is a warning. */
export const OrderRow = ({ o, who, to, late }: { o: Row; who: string; to: string; late?: boolean }) => {
  const { go } = useApp();
  return (
    <button type="button" className="line order row" onClick={() => go(to)}>
      <img src={o.items[0].image} alt="" />
      <div><b>{namesOf(o)}</b><small className={late ? "warn" : ""}>{o.no} · {who}</small></div>
      <small className="when">{o.paid_at && day(o.paid_at)}</small>
      {o.owed ? <span className="tag s-paid">Needs your account</span> : o.refund === "pending" ? <span className="tag s-paid">Refund on its way</span> : <Status s={o.status} />}
      <span>{o.buyer && !o.shop ? <><small className="only-phone">You get </small>{baht(o.money === "refunded" ? 0 : o.net_satang)}</> : baht(o.paid_satang)}</span>
    </button>
  );
};
/** A list of orders. Computers show it as a table, so it gets a head there. */
export const OrderTable = ({ children, sum = "Total" }: { children: ReactNode; sum?: string }) => (
  <div className="orders"><div className="cols" aria-hidden="true"><span>Work</span><span>Paid</span><span>Status</span><span>{sum}</span></div>{children}</div>
);

/** Where the order is, step by step, and what happens next. The same for both sides. */
export function Track({ o, as = "buyer" }: { o: Row; as?: "buyer" | "shop" | "admin" }) {
  if (["cancelled", "refunded"].includes(o.status)) return <p className="box">{said(o.closed_reason)}</p>;
  const mine = as === "buyer", shop = as === "shop";
  type Step = [icon: string, name: string, at: string | null, done: string, next: string];
  const paid: Step = ["wallet", "Paid", o.paid_at, tx("จ่ายเงินแล้ว", "Payment is in"), ""];
  const reviewed: Step = ["star", "Reviewed", o.reviewed_at, tx("รีวิวแล้ว", "The review is up"), mine ? tx("ให้ดาวงานนี้", "Rate this work") : tx("รอลูกค้ารีวิว", "Waiting for the buyer's review")];
  const steps: Step[] = o.digital ? [paid,
    ["save", "File ready", o.paid_at, tx("ดาวน์โหลดได้เลย", "Ready to download"), ""],
    reviewed,
  ] : [paid,
    ["check", "Accepted", o.accepted_at, tx("ศิลปินรับออเดอร์แล้ว", "The artist said yes"), shop ? tx("กดรับออเดอร์", "Accept it") : tx("รอศิลปินรับออเดอร์", "Waiting for the artist")],
    ["box", "Packed", o.packed_at, tx("แพ็กเสร็จแล้ว", "It is in its box"), shop ? tx("แพ็กของ", "Pack it") : tx("ศิลปินกำลังแพ็กของ", "The artist is packing")],
    ["truck", "Shipped", o.shipped_at, o.carrier || tx("ส่งแล้ว", "On its way"), shop ? tx("ส่งแล้วใส่เลขพัสดุ", "Send it, add the number") : tx("รอเข้าขนส่ง", "Going to the carrier next")],
    ["home", "Arrived", o.delivered_at ?? o.received_at ?? o.completed_at, tx("ของถึงแล้ว", "It is there"), tx("กำลังเดินทาง", "On its way")],
    ["badge", o.received_at || !o.completed_at ? "Received" : "Closed", o.received_at ?? o.completed_at, !o.received_at ? tx("จบเรื่องที่แจ้งแล้ว", "The report is settled") : o.received_by === "auto" ? tx("ระบบรับให้", "Confirmed for the buyer") : tx("กดรับของแล้ว", "Confirmed"), mine ? tx("ตรวจของแล้วกดรับ", "Check it, then confirm") : tx("รอลูกค้ากดรับ", "Waiting for the buyer")],
    reviewed,
  ];
  // The buyer can confirm before the carrier says it arrived; a reported order waits where it is.
  const now = o.status === "disputed" ? -1 : steps.findIndex(([, , at]) => !at);
  return (
    <ol className={`path n${steps.length}`}>{steps.map(([icon, name, at, done, next], i) => (
      <li key={name} className={at ? "done" : i === now ? "next" : ""} aria-current={i === now ? "step" : undefined}>
        <i><Icon name={at && i !== steps.length - 1 && icon !== "badge" ? "check" : icon === "check" ? "clock" : icon} /></i>
        <div><b>{name}</b><small>{at ? done : i === now ? next : ""}</small></div>
        <time>{at ? dayTime(at) : ""}</time>
      </li>
    ))}</ol>
  );
}

export const Money = ({ o }: { o: Row }) => o.money === "refunded" ? <p>{tx("เงินคืนให้ลูกค้า ไม่มียอดเข้ากระเป๋า", "The money goes back to the buyer, nothing reaches your wallet")}</p> : <OrderBill o={o} as="shop" />;

/** A reported order: what each side says, the way back of the work, and what was decided. */
export function Problem({ d, o, as }: { d: Row; o: Row; as: "buyer" | "shop" | "admin" }) {
  const { m, me, go } = useApp();
  const open = !d.outcome;
  // Only some of the pieces: what goes back is about those.
  const some = useQuote(o.id, d.pieces ?? [], null, open && !!d.whole).back;
  const all = d.whole ? some : o.paid_satang;
  return (
    <Card title="Reported problem" info={as === "admin" ? undefined : d.part_state ? "part" : as === "shop" ? "reported" : "returns"} side={<span className="tag">{open ? tx("พักเงินไว้", "Money on hold") : `${tx("สรุปแล้ว", "Decided")} ${day(d.resolved_at)}`}</span>}>
      {d.outcome && <p className="box"><b>{d.outcome === "release" ? tx("จ่ายให้ศิลปิน ไม่คืนเงิน", "The artist is paid, no refund") : d.outcome === "part" ? d.whole ? tx("คืนเงินเฉพาะชิ้นที่แจ้ง", "Refund for the pieces reported") : d.reason === "missing" ? tx("คืนเงินค่าชิ้นที่ขาด", "Refund for what was missing") : tx("คืนเงินบางส่วน ลูกค้าเก็บงานไว้", "Part refund, the buyer keeps the work") : tx("คืนเงินเต็มจำนวน", "Full refund")}</b><br />{said(d.note)}</p>}
      {as === "shop" && d.outcome === "part" && d.reason === "missing" && <button type="button" className="link" onClick={() => go("works?view=stock")}>{tx("ชิ้นที่ขาดยังอยู่กับคุณ? คืนเข้าสต๊อก", "Still have the missing piece? Put it back in stock")}</button>}
      {open && d.note && <p className="box"><b>{d.return_state ? tx("SAMECOR ตัดสินให้ส่งคืน", "SAMECOR decided: send it back") : "SAMECOR"}</b><br />{d.note}</p>}
      <div className="sides">
        <div><span className="lab">{as === "buyer" ? "You" : o.buyer ?? "Buyer"}</span><b>{pick(REASONS[d.reason])}</b><p>{d.detail}</p><Pics list={d.photos} label="Photo of the problem" /></div>
        <div><span className="lab">{as === "shop" ? "You" : o.shop ?? "Artist"}</span>{d.shop_reply ? <p>{d.shop_reply}</p> : <p className="th">{d.part_tracking ? tx("ส่งชิ้นที่ขาดมาแล้ว", "Sent the missing piece") : d.offer_level ? tx(`เสนอคืน ${d.offer_level}%`, `Offered ${d.offer_level}%`) : d.outcome === "part" ? "–" : d.return_state || d.asked_back ? tx("ขอให้ส่งของคืน", "Asked for it back") : open ? tx("ยังไม่ตอบ", "No answer yet") : tx("ไม่ได้ตอบ", "Did not answer")}</p>}<Pics list={d.shop_photos} label="Photo from the artist" /></div>
      </div>
      {d.whole ? (
        <div className="box part">
          <div><span className="lab">{open ? "If it goes back" : "Refund"}</span><b className="big">{baht(open ? some : d.outcome === "part" ? o.back_satang : 0)}</b></div>
          <p>{named(o, d)}<small>{tx("เฉพาะชิ้นนี้ ชิ้นอื่นในออเดอร์ไม่เกี่ยว", "Only this. The rest of the order isn't affected")}</small></p>
        </div>
      ) : <Part d={d} o={o} as={as} />}
      {open && d.file_at && (as === "buyer" ? (
        <div className="box part">
          <p><b>{tx("ศิลปินส่งไฟล์ใหม่แล้ว", "The artist sent a new file")}</b><small>{dayTime(d.file_at)}</small></p>
          <Download items={o.items} />
          <div className="acts">
            <Ask kind="main" label="The file works now" title="Close your report?" sub={tx("เงินเป็นของศิลปิน และแจ้งซ้ำไม่ได้", "The artist is paid, and you can't report it again")} ok="Yes, it works" run={() => m.call(me, "dispute_drop", o.id)} done={tx("ปิดเรื่องแล้ว ขอบคุณ", "Closed. Thank you")} />
            <Ask label="Still broken" title="Still broken?" sub={tx("ศิลปินและทีมงานจะเห็น เงินยังพักไว้", "The artist and our team see this. The money stays on hold")} field="What happens now" least={5} ok="Send" run={(t) => m.call(me, "file_broken", o.id, t)} done={tx("บอกศิลปินแล้ว", "The artist knows")} />
          </div>
        </div>
      ) : <p className="box">{tx(`ส่งไฟล์ใหม่แล้ว ${dayTime(d.file_at)} รอลูกค้าลอง`, `New file sent ${dayTime(d.file_at)}. Waiting for the buyer to try it`)}</p>)}
      {!!d.more?.length && <ul className="notes">{d.more.map((x: Row) => <li key={x.at}><b>{x.by === as ? "You" : x.by === "shop" ? o.shop ?? "Artist" : o.buyer ?? "Buyer"}</b><span>{x.text}</span><Pics list={x.photos} label="Added photo" /><small>{dayTime(x.at)}</small></li>)}</ul>}
      {!!d.return_state && (
        <div className="box back-way">
          <span className="lab">Sending it back</span>
          {as !== "admin" && d.return_state === "asked" && <p>{as === "buyer" ? tx("ร้านขอให้ส่งคืนมาที่", "The shop asks you to send it to") : tx("รอลูกค้าส่งคืนมาที่", "Waiting for the buyer to send it to")}</p>}
          <p className="pre">{d.return_address}</p>
          {d.return_tracking && <p>{d.return_carrier} <Copy text={d.return_tracking} /></p>}
          {open && d.return_state === "asked" && d.answer_until && <p className={as === "buyer" ? "turn" : ""}>{tx(`ส่งภายใน ${day(d.answer_until)} ไม่ส่ง ทีมงานตัดสินให้`, `Send it by ${day(d.answer_until)}, or our team decides`)}</p>}
          {open && as !== "admin" && <p className="th">{d.reason === "changed_mind" ? tx("ลูกค้าออกค่าส่งคืน", "The buyer pays the postage back") : tx("ศิลปินออกค่าส่งคืน เก็บใบเสร็จไว้คุยในแชท", "The artist pays the postage back. Keep the receipt and settle it in chat")}</p>}
          {open && <p>{tx(`ถึงมือศิลปินแล้ว ลูกค้าได้คืน ${baht(all)}`, `Once the artist has it, ${baht(all)} goes back to the buyer`)}</p>}
          {d.return_state === "back" && <p>{tx("ร้านได้ของคืนแล้ว", "The shop has it back")}</p>}
        </div>
      )}
      {open && as === "buyer" && ["asked", "sent"].includes(d.return_state) && <div className="acts"><SendBack o={o} d={d} /></div>}
      {open && as === "shop" && (!d.part_state || d.part_state === "asked" || d.part_state === "back") && <ShopAnswers o={o} d={d} back={all} />}
      {open && !d.return_state && !d.part_state && <p className="th">{!d.shop_reply && `${tx("ศิลปินตอบภายใน", "The artist answers by")} ${day(d.answer_by)} · `}{tx("ทีมงานสรุปภายใน", "Our team decides by")} {day(d.decide_by)}</p>}
      {open && as !== "admin" && <AddMore o={o} />}
      {open && as === "buyer" && !d.file_at && d.return_state !== "sent" && d.part_state !== "offered" && d.part_state !== "resent" && <Ask link label={o.digital ? "The file works now" : "It's solved, close this"} title="Close your report?" sub={tx("เงินเป็นของศิลปิน และแจ้งซ้ำไม่ได้", "The artist is paid, and you can't report it again")} ok="Yes, close it" run={() => m.call(me, "dispute_drop", o.id)} done={tx("ปิดเรื่องแล้ว ขอบคุณ", "Closed. Thank you")} />}
      {open && as === "shop" && d.return_state && (
        <div className="acts">
          {!o.digital && <HaveItBack back={all} good={d.reason !== "damaged"} onPick={(sale) => m.call(me, "return_confirm", o.id, sale)} />}
        </div>
      )}
    </Card>
  );
}

/** More words and photos for a report that is still open, from either side. */
function AddMore({ o }: { o: Row }) {
  const { m, me, act } = useApp();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  return (
    <>
      <button type="button" className="link" onClick={() => { setText(""); setPhotos([]); setOpen(true); }}>Add details or photos</button>
      {open && (
        <Sheet title="Add to this report" sub={tx("อีกฝ่ายและทีมงานเห็น", "The other side and our team see it")} dirty={!!text || !!photos.length} onClose={() => setOpen(false)}>
          <Field label="Details"><textarea rows={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} /></Field>
          <PhotoInput label="Photos" value={photos} onChange={setPhotos} sample={SAMPLE.damage} />
          <div className="acts"><BackBtn /><Btn onClick={async () => { if (await act(() => m.call(me, "dispute_add", o.id, text, photos), tx("เพิ่มแล้ว", "Added"))) setOpen(false); }}>Send</Btn></div>
        </Sheet>
      )}
    </>
  );
}

function SendBack({ o, d }: { o: Row; d: Row }) {
  const { m, me, act } = useApp();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ carrier: d.return_carrier || Object.keys(CARRIERS)[0], tracking: d.return_tracking });
  return (
    <>
      <Btn kind={d.return_state === "sent" ? "line" : "main"} onClick={() => setOpen(true)}>{d.return_state === "sent" ? "Fix tracking number" : "I sent it back"}</Btn>
      {open && (
        <Sheet title="Sent back" info="returns" dirty={f.tracking !== d.return_tracking} onClose={() => setOpen(false)}>
          <CarrierFields f={f} setF={setF} />
          <div className="acts"><BackBtn /><Btn onClick={async () => { if (await act(() => m.call(me, "return_send", o.id, f.carrier, f.tracking), tx("บอกร้านแล้ว", "The shop knows"))) setOpen(false); }}>Save</Btn></div>
        </Sheet>
      )}
    </>
  );
}
export const CarrierFields = ({ f, setF, bad }: { f: { carrier: string; tracking: string }; setF: (f: any) => void; bad?: string | false }) => (
  <>
    <Field label="Carrier"><select value={f.carrier} onChange={(e) => setF({ ...f, carrier: e.target.value })}>{Object.keys(CARRIERS).map((c) => <option key={c}>{c}</option>)}</select></Field>
    <Field label="Tracking number" bad={bad}><input value={f.tracking} onChange={(e) => setF({ ...f, tracking: e.target.value.trim().toUpperCase() })} placeholder="TH0123456789" autoComplete="off" /></Field>
  </>
);

/** The work is back with the artist: the refund starts at once, and the work may go on sale again. */
function HaveItBack({ onPick, good, back }: { back: number; good: boolean; onPick: (sale: boolean) => Promise<unknown> }) {
  const { act } = useApp();
  const [open, setOpen] = useState(false);
  const [sale, setSale] = useState(good);
  return (
    <>
      <Btn onClick={() => setOpen(true)}>I have it back</Btn>
      {open && (
        <Sheet title="You have the work back?" sub={tx(`ลูกค้าจะได้เงินคืน ${baht(back)} ทันที`, `The buyer gets ${baht(back)} back at once`)} info="returnsShop" onClose={() => setOpen(false)}>
          <div className="roles">
            <button type="button" aria-pressed={sale} onClick={() => setSale(true)}><b>Put it back on sale</b><small>{tx("ของสมบูรณ์ ขายต่อได้", "It is in good shape")}</small></button>
            <button type="button" aria-pressed={!sale} onClick={() => setSale(false)}><b>Don't sell it again</b><small>{tx("ของเสียหาย", "It is damaged")}</small></button>
          </div>
          <div className="acts"><BackBtn /><Btn onClick={async () => { if (await act(() => onPick(sale), tx("เริ่มคืนเงินให้ลูกค้าแล้ว", "Refund started"))) setOpen(false); }}>Yes, refund</Btn></div>
        </Sheet>
      )}
    </>
  );
}

/** What an artist can do about a report: answer, ask for the work back, or just refund. */
function ShopAnswers({ o, d, back }: { o: Row; d: Row; back: number }) {
  const { m, me, act } = useApp();
  const bank = useRows("bank", [me])?.[0];
  const [open, setOpen] = useState<"" | "reply" | "return">("");
  const senders = useRows(open === "return" ? "addresses" : null, [me, "shop"]);
  const [text, setText] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const show = (what: "reply" | "return") => { setText(what === "reply" ? d.shop_reply : d.return_address || bank?.return_address || ""); setPhotos(d.shop_photos); setOpen(what); };
  const close = () => setOpen("");
  return (
    <>
      <div className="acts">
        {!d.part_state && <Btn kind={d.shop_reply || o.digital ? "line" : "main"} onClick={() => show("reply")}>{d.shop_reply ? "Edit answer" : "Answer"}</Btn>}
        {!o.digital && ["", "asked"].includes(d.return_state) && <Btn kind={d.part_state === "back" && !d.return_state ? "main" : "line"} onClick={() => show("return")}>{d.return_state ? "Edit address" : "Ask for it back"}</Btn>}
        {o.digital && ["file_problem", "not_as_described"].includes(d.reason) && o.items.map((i: Row) => (
          <label className="btn main file-btn" key={i.id}>{d.file_at ? "Send another file" : "Send a new file"}{o.items.length > 1 && ` · ${i.title}`}<input type="file" aria-label={`New file for ${i.title}`} onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void act(async () => { if (!FILES.test(file.name)) throw new Error("file_type"); await m.call(me, "file_send", o.id, i.listing_id, file.name.slice(-200)); }, tx("ส่งไฟล์แล้ว รอลูกค้าลอง", "Sent. The buyer will try it")); }} /></label>
        ))}
        {!d.part_state && <Ask label="Refund now" title="Refund without a return?" sub={tx(`ลูกค้าได้คืน ${baht(back)} และเก็บของไว้ ย้อนกลับไม่ได้`, `The buyer gets ${baht(back)} back and keeps the work. This can't be undone`)} run={() => m.call(me, "shop_refund", o.id)} done={tx("เริ่มคืนเงินแล้ว", "Refund started")} ok="Yes, refund" />}
      </div>
      {open === "reply" && (
        <Sheet title="Your side" sub={tx("ลูกค้าและทีมงานจะเห็น", "The buyer and our team will see it")} dirty={text !== d.shop_reply} onClose={close}>
          <Field label="What happened, what you offer"><textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} /></Field>
          <PhotoInput label="Photos" value={photos} onChange={setPhotos} sample={SAMPLE.pack} />
          <div className="acts"><BackBtn /><Btn onClick={async () => { if (await act(() => m.call(me, "dispute_reply", o.id, text, photos), tx("ส่งคำตอบแล้ว", "Answer sent"))) close(); }}>Send</Btn></div>
        </Sheet>
      )}
      {open === "return" && (
        <Sheet title="Ask for it back" info="returnsShop" onClose={close}>
          {!!senders?.length && <div className="roles pick" role="group" aria-label="Saved addresses">{senders.map((a) => { const t = `${a.name}\n${a.phone}\n${a.address}`; return <button type="button" key={a.id} aria-pressed={text === t} onClick={() => setText(t)}><b>{a.name}</b><small>{a.address}</small></button>; })}</div>}
          <Field label="Return address"><textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder={tx("ชื่อ ที่อยู่ เบอร์โทร", "Name, address, phone")} /></Field>
          <div className="acts"><BackBtn /><Btn onClick={async () => { if (await act(() => m.call(me, "return_ask", o.id, text), tx("บอกลูกค้าแล้ว", "The buyer knows"))) close(); }}>Send</Btn></div>
        </Sheet>
      )}
    </>
  );
}

/** The buyer's money on its way back, and the account it goes to. */
function Refund({ r, twice }: { r: Row; twice?: boolean }) {
  const { m, me, act, now } = useApp();
  const [edit, setEdit] = useState(false);
  const [f, setF] = useState({ bank: r.to_bank || "KBank", holder: r.to_name, account: r.to_account });
  const sent = r.status === "sent";
  if (r.to_card) return (
    <Card title={`Refund ${baht(r.amount_satang)}`} info="refunds" side={<span className="tag">{sent ? "Sent" : "On its way"}</span>}>
      <KV rows={[["To", tx("บัตรใบที่จ่าย", "The card you paid with")], sent ? ["Reference", <span className="num">{r.reference}</span>] : ["Sent by", tx("ระบบส่งให้เอง", "By itself")]]} />
      <p className="th">{tx("ธนาคารใช้เวลาราว 5–10 วันทำการ", "Banks take about 5 to 10 business days")}</p>
    </Card>
  );
  const ask = !sent && (!r.to_account || edit);
  return (
    <Card title={twice ? `Paid twice: ${baht(r.amount_satang)} back` : `Refund ${baht(r.amount_satang)}`} info="refunds" look={ask ? "now" : undefined} side={<span className="tag">{sent ? "Sent" : r.to_account ? "On its way" : "Needs your account"}</span>}>
      {ask ? <>
        <p>{tx("โอนคืนเข้าบัญชีไหนดี ใช้บัญชีธนาคารไทยเท่านั้น", "Which account should it go to? Thai banks only")}</p>
        <div className="form-2"><BankFields f={f} setF={setF} /></div>
        <div className="acts"><Btn onClick={async () => { if (await act(() => m.call(me, twice ? "overpaid_to" : "refund_to", twice ? r.id : r.order_id, f.bank, f.holder, f.account), tx("บันทึกแล้ว เราโอนภายใน 3 วันทำการ", "Saved. We transfer within 3 business days"))) setEdit(false); }}>Send it here</Btn></div>
      </> : <KV rows={[["To", `${r.to_bank} ••${r.to_account.slice(-4)} ${r.to_name}`], sent ? ["Reference", r.reference] : ["Sent by", r.due_at ? day(r.due_at) : tx("ภายใน 3 วันทำการ", "Within 3 business days")]]} />}
      {!sent && r.due_at && new Date(r.due_at) < now && <p className="warn">{tx("เราโอนช้ากว่ากำหนด ขอโทษด้วย ทีมงานได้รับแจ้งแล้ว", "We are late, sorry. Our team has been told")}</p>}
      {!sent && !ask && <div className="acts"><Btn kind="line" onClick={() => setEdit(true)}>Change account</Btn></div>}
    </Card>
  );
}

export function OrderPage({ id }: { id: string }) {
  const { m, me, act, go, now } = useApp();
  const found = useRows("buyerOrder", [id]), o = useExtra(found?.[0]);
  const d = useRows("disputeOf", [id])?.[0];
  const refund = useRows("refundOf", [id])?.[0];
  const extra = useRows("overpaidIn", [id])?.filter((x) => x.status !== "none");
  const to = useRows(o && !o.digital ? "shipTo" : null, [id])?.[0];
  const certs = useRows("certificatesOf", [id])?.filter((c) => c.edition_size || o?.items.some((i: Row) => i.id === c.order_item_id && i.kind === "original"));
  const reviewed = useRows("reviewedIn", [id]);
  const [report, setReport] = useState(false);
  const [move, setMove] = useState(false);
  const saved = useRows(move ? "addresses" : null, [me, "buyer"]);
  // After "received": rate each work, one after the other.
  const [rate, setRate] = useState<{ left: Row[][]; like?: any } | null>(null);
  if (!o) return found && <Gone to="orders" />;
  const works = sets(o.items).map((g) => g.items);
  const problem = d && <Problem d={d} o={{ ...o, shop: o.shop }} as="buyer" />;
  const overdue = o.ship_by && new Date(o.ship_by) < now;
  const waiting = ["paid", "preparing"].includes(o.status);
  const canReport = ["shipped", "delivered", "received"].includes(o.status) && (!o.guard_until || new Date(o.guard_until) > now);
  const auto = o.delivered_at && new Date(+new Date(o.delivered_at) + 7 * 864e5);
  return (
    <>
      <Back to="orders" label="Orders" />
      <div className="two wide">
        <div className="stack">
          {!!d && !d.outcome && problem}
          <Card title={o.no} sub={o.status === "completed" && d?.outcome ? tx("จบแล้ว ดูผลด้านล่าง", "Finished. See the result below") : waiting ? (overdue ? tx("ศิลปินส่งไม่ทันกำหนด", "The artist is late") : `${tx("ศิลปินส่งภายใน", "Ships by")} ${day(o.ship_by)}`) : o.status === "received" ? `${tx("แจ้งปัญหาได้ถึง", "You can report a problem until")} ${dayTime(o.guard_until)}` : o.status === "disputed" && d?.return_state === "asked" ? tx("ถึงตาคุณ ส่งของคืนแล้วใส่เลขพัสดุด้านล่าง", "Your turn: send it back and add the tracking number below") : o.status === "disputed" && d?.return_state === "sent" ? tx("ของกำลังกลับไปหาศิลปิน", "It is on its way back to the artist") : statusLine(o.status)} side={<Status s={o.status} />}>
            <Glance o={o} />
            {o.status === "delivered" && <p className="note-i">{tx("ตรวจของก่อนกดรับ ระบบรับให้เอง", "Check it first. We confirm for you on")} {day(auto)}<Info about="receiving" /></p>}
            <div className="acts">
              {["paid", "preparing"].includes(o.status) && <Btn kind="line" onClick={() => go(chatWithShop(o.shop_id))}>Message {o.shop}</Btn>}
              {["shipped", "delivered"].includes(o.status) &&
                <Ask kind={o.status === "delivered" ? "main" : "line"} label="Confirm received" title="Opened it, and all is good?" sub={tx("กดแล้วเราเริ่มปล่อยเงินให้ศิลปิน แจ้งปัญหาย้อนหลังไม่ได้ ยังไม่ได้แกะกล่อง อย่าเพิ่งกด", "This releases the money to the artist and closes the order: no reports afterwards. Not opened yet? Wait")} info="receiving" run={() => m.call(me, "order_receive", id).then(() => setRate({ left: works }))} done={tx("ขอบคุณ รับของเรียบร้อย", "Thank you, all done")} ok="Yes, received" />}
              {canReport && <Btn kind="line" onClick={() => setReport(true)}>Report a problem</Btn>}
              {(o.status === "paid" || (o.status === "preparing" && overdue)) &&
                <Ask link ok="Cancel order" label="Cancel order" title="Cancel this order?" sub={o.method === "card" ? tx(`คืน ${baht(o.paid_satang)} เต็มจำนวน เข้าบัตรใบเดิม`, `You get all ${baht(o.paid_satang)} back, to the same card`) : tx(`คืน ${baht(o.paid_satang)} เต็มจำนวน เข้าบัญชีธนาคารไทยของคุณ`, `You get all ${baht(o.paid_satang)} back, to a Thai bank account`)} info="refunds" run={() => m.call(me, "order_cancel", id)} done={tx("ยกเลิกแล้ว กำลังคืนเงิน", "Cancelled. Your refund has started")} />}
            </div>
            {o.digital && o.money !== "refunded" && <Download items={o.items} />}
            {["received", "completed"].includes(o.status) && !o.reviewed_at && <div className="acts"><Btn kind={o.digital ? "line" : "main"} onClick={() => setRate({ left: works })}>Write a review</Btn></div>}
            <Track o={o} />
            {o.status === "completed" && !d && <p className="th">{tx("เลยช่วงแจ้งปัญหาแล้ว มีอะไรผิดปกติทักทีมงานได้", "The time to report is over. If something is wrong, ask our team")}</p>}
            {!o.digital && o.money !== "refunded" && <Download items={o.items} />}
          </Card>
          {extra?.map((x) => <Refund key={x.id + x.to_account} r={x} twice />)}
          {refund && <Refund key={refund.id + refund.to_account} r={refund} />}
          {!!d?.outcome && problem}
          <Parcel o={o} />
          <GiftNote o={o} />
          <Card title="Works">
            <Lines items={o.items}
              extra={(i) => <>{i.text && <p className="their-text"><small>Your text</small>{i.text}</p>}{["completed", "cancelled"].includes(o.status) && i.kind === "print" && <button type="button" className="link" onClick={() => go(`${MARKET_LINKS.shop}/work/${i.listing_id}`)}>Buy again</button>}</>}
              after={(own) => {
                // Nothing to rate when every copy went back.
                const kept = own.filter((i) => !(certs?.some((c) => c.order_item_id === i.id) && certs.every((c) => c.order_item_id !== i.id || c.status === "void")));
                return ["received", "completed"].includes(o.status) && reviewed && !!kept.length && <Review item={kept[0]} also={kept.slice(1)} mine={reviewed.find((r) => r.order_item_id === kept[0].id)} />;
              }} />
          </Card>
          {!!certs?.length && (
            <Card title="Certificates" info="certificate">
              {certs.map((c) => (
                <button type="button" className="line order" key={c.id} onClick={() => go(`${MARKET_LINKS.shop}/certificate/${c.code}`)}>
                  <div><b>{[c.title, copyNo(c)].filter(Boolean).join(" · ")}</b><small className="num">{c.code}</small>{c.status === "void" && <small>{o.money === "refunded" ? tx("ออเดอร์นี้คืนเงินแล้ว", "This order was refunded") : tx("ชิ้นนี้คืนเงินแล้ว", "This piece was refunded")}</small>}</div><span className="tag">{c.status === "valid" ? "Valid" : c.status === "void" ? "Ended" : "Pending"}</span>
                </button>
              ))}
            </Card>
          )}
        </div>
        <div className="stack">
          <Card title="Payment" info="protection"><OrderBill o={o} as="buyer" /><p className="th">{o.method === "card" ? "Visa / Mastercard" : "PromptPay"} · {tx("อ้างอิง", "Reference")} <span className="num">{o.checkout_id.slice(0, 8).toUpperCase()}</span></p></Card>
          <Card title={o.shop}><div className="acts"><Btn kind="line" onClick={() => go(chatWithShop(o.shop_id))}>Message</Btn><Btn kind="line" onClick={() => go(`${MARKET_LINKS.shop}/shop/${o.shop_id}`)}>View shop</Btn></div></Card>
          {to && <Card title="Ship to"><p>{to.name}<br />{to.phone}<br />{to.address}</p>{waiting && <div className="acts"><Btn kind="line" onClick={() => setMove(true)}>Change address</Btn></div>}</Card>}
          <Docs name="orderDocs" args={[id, me]} title="Receipts" />
          <Help about={o.no} />
        </div>
      </div>
      {move && to && saved && <Move id={id} to={to} saved={saved} onClose={() => setMove(false)} />}
      {report && <Report o={o} onClose={() => setReport(false)} />}
      {rate && reviewed && <ReviewSheet key={rate.left[0][0].id} item={rate.left[0][0]} also={rate.left[0].slice(1)} mine={reviewed.find((r) => r.order_item_id === rate.left[0][0].id)} like={rate.like} onClose={() => setRate(null)} onPosted={(like) => setRate(rate.left.length > 1 ? { left: rate.left.slice(1), like } : null)} />}
    </>
  );
}

/** The parcel hasn't left yet: another address. */
function Move({ id, to, saved, onClose }: { id: string; to: Row; saved: Row[]; onClose: () => void }) {
  const { m, me, act } = useApp();
  const s = useShipTo(saved, splitAddress(to as { name: string; phone: string; address: string }));
  const f = s.f;
  const [first] = useState(s.row?.id);
  const [tried, setTried] = useState(false);
  return (
    <Sheet title="Change address" sub={tx("ร้านได้ที่อยู่ใหม่ทันที", "The shop gets it at once")} dirty={s.row?.id !== first || !!s.typed.street && !s.row} onClose={onClose}>
      <ShipToFields s={s} tried={tried} />
      <div className="acts"><BackBtn /><Btn onClick={async () => {
        setTried(true);
        if (Object.values(wrongAddress(f)).some(Boolean)) return;
        if (await act(async () => { if (s.keep) await m.call(me, "address_save", null, "buyer", ...addressArgs(f), false); await m.call(me, "order_address", id, ...addressArgs(f)); }, tx("เปลี่ยนที่อยู่แล้ว", "Address changed"))) onClose();
      }}>Save</Btn></div>
    </Sheet>
  );
}

function Report({ o, onClose }: { o: Row; onClose: () => void }) {
  const { m, me, act } = useApp();
  const count = o.items.reduce((n: number, i: Row) => n + i.qty, 0);
  const options = o.digital ? ["file_problem", "not_as_described"] : ["damaged", ...(count > 1 ? ["missing"] : []), "not_as_described", "not_arrived", ...(o.items.some((i: Row) => !i.text) ? ["changed_mind"] : [])];
  const [reason, setReason] = useState("");
  // Damaged: keep the work and get part of the money, or send it back.
  const [wish, setWish] = useState<"" | "keep" | "return">("");
  const [level, setLevel] = useState<number | null>(null);
  const [picked, setPicked] = useState<Record<string, number>>(count === 1 ? { [o.items[0].id]: 1 } : {});
  const [text, setText] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [tried, setTried] = useState(false);
  const missing = reason === "missing";
  // It goes back whole. With several pieces in the order, the buyer says which.
  const whole = !o.digital && ((reason === "damaged" && wish === "return") || reason === "not_as_described" || reason === "changed_mind");
  const part = missing || (reason === "damaged" && wish === "keep");
  const certs = useRows(o.digital ? null : "certificatesOf", [o.id]);
  const [nos, setNos] = useState<Record<string, number[]>>({});
  const pieces = Object.entries(picked).filter(([, n]) => n > 0).map(([id, qty]) => ({ id, qty, ...((missing || whole) && nos[id]?.length ? { nos: nos[id] } : {}) }));
  const { back, ship } = useQuote(o.id, pieces, missing || whole ? null : level, whole || (part && (missing || level !== null)));
  const picks = pieces.reduce((n, p) => n + p.qty, 0);
  const all = !whole || picks >= count ? o.paid_satang : back;
  const need = part && !missing ? 3 : !o.digital && ["damaged", "missing", "not_as_described"].includes(reason) ? 1 : 0;
  const goods = pieces.reduce((n, p) => n + o.items.find((i: Row) => i.id === p.id).unit * p.qty, 0);
  const wait = !reason || (whole && !picks) || (reason === "damaged" && !wish) || (part && !missing && level === null);
  const send = async () => {
    setTried(true);
    if (await act(() => part ? m.call(me, "part_ask", o.id, missing ? null : level, JSON.stringify(pieces), text, photos) : whole && count > 1 && picks < count ? m.call(me, "dispute_open_pieces", o.id, reason, text, photos, JSON.stringify(pieces))
      : m.call(me, "dispute_open", o.id, reason, text, photos), tx("ส่งเรื่องแล้ว", "Report sent"))) onClose();
  };
  return (
    <Sheet title="Report a problem" sub={tx("เงินหยุดทันที จนกว่าจะสรุปผล", "The money stops until this is settled")} info={part ? "part" : "returns"} dirty={!!text || !!photos.length} onClose={onClose}>
      <div className="roles two-up">{options.map((r) => <button type="button" key={r} aria-pressed={r === reason} onClick={() => { setReason(r); setNos({}); if (count > 1) setPicked({}); }}><b>{pick(REASONS[r])}</b></button>)}</div>
      {reason === "damaged" && (
        <div><span className="lab">What would you like</span><div className="roles two-up">
          <button type="button" aria-pressed={wish === "keep"} onClick={() => setWish("keep")}><b>Keep it, get part back</b><small>{tx("คืน 10–50% ของราคางาน", "10 to 50% of the work's price")}</small></button>
          <button type="button" aria-pressed={wish === "return"} onClick={() => setWish("return")}><b>Send it back</b><small>{count > 1 ? tx("คืนเต็มราคาของชิ้นที่ส่งคืน", "The full price of what you send back") : tx(`คืนเต็ม ${baht(o.paid_satang)}`, `All ${baht(o.paid_satang)} back`)}</small></button>
        </div></div>
      )}
      {reason === "changed_mind" && o.items.some((i: Row) => i.text) && <p className="box">{tx("งานที่ใส่ข้อความของคุณแล้ว คืนเพราะเปลี่ยนใจไม่ได้", "Works with your text on them can't go back for a change of mind")}</p>}
      {(part || whole) && count > 1 && <Pieces o={reason === "changed_mind" ? { ...o, items: o.items.filter((i: Row) => !i.text) } : o} value={picked} onChange={setPicked} label={missing ? certs?.some((c) => copyNo(c)) ? "Which are missing" : "How many are missing" : reason === "damaged" ? "Which are damaged" : "Which go back"} {...(missing || whole ? { certs, nos, onNos: setNos } : {})} />}
      {missing && back > 0 && <p className="box"><b>{baht(back)}</b><br /><small>{missingSum(back, ship)}</small></p>}
      {whole && count > 1 && picks > 0 && <p className="box"><b>{baht(all)}</b><br /><small>{picks >= count ? tx("ทั้งออเดอร์", "The whole order") : missingSum(back, ship)}</small></p>}
      {part && !missing && <div><span className="lab">How bad is it</span><Levels value={level} onPick={setLevel} amount={(n) => Math.round((goods * n) / 100)} /></div>}
      {reason === "not_as_described" && !o.digital && <p className="box">{tx("ส่งคืน แล้วได้เงินเต็มราคา เก็บใบเสร็จค่าส่งไว้ขอคืนจากศิลปินในแชท", "Send it back for its full price. Keep the postage receipt and ask the artist for it in the chat")}</p>}
      {reason === "changed_mind" && <p className="box">{tx("ถ้าศิลปินรับคืน คุณได้เงินคืน และออกค่าส่งกลับเอง ถ้าไม่ตกลงกัน ทีมงานตัดสิน", "If the artist takes it back, you get your money and pay to send it. If the two of you disagree, our team decides")}</p>}
      {o.digital && !!reason && <p className="box">{tx("ไฟล์คืนบางส่วนไม่ได้ ศิลปินส่งไฟล์ใหม่ หรือคืนเต็มจำนวน", "Files have no part refund: the artist sends a new file, or you get everything back")}</p>}
      {part && o.method === "card" && <p className="th">{tx("ค่าธรรมเนียมบัตรไม่ได้คืนเมื่อคืนบางส่วน", "A part refund doesn't include the card fee")}</p>}
      {missing && pieces.reduce((n, p) => n + p.qty, 0) >= count && <p className="box warn">{tx("ไม่ได้ของเลยสักชิ้น ให้เลือก “ของยังไม่ถึง” ด้านบน", "Nothing came at all? Choose “It never arrived” above")}</p>}
      {!wait && <>
        <Field label="What happened" bad={tried && text.trim().length < 5 && tx("เล่าสั้น ๆ สักหน่อย", "A few words, please")}><textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder={tx("เช่น มุมขวาบนยับ กล่องบุบ", "For example: top right corner is creased")} /></Field>
        <PhotoInput label={need === 3 ? "3 photos: whole work, close-up, box" : need ? missing ? "Photo of what came" : "Photos (needed)" : "Photos"} value={photos} onChange={setPhotos} sample={SAMPLE.damage} />
        {tried && photos.length < need && <p className="warn">{need === 3 ? tx("แนบรูปให้ครบ 3 รูป", "Add all three photos") : tx("แนบรูปอย่างน้อย 1 รูป", "Add at least one photo")}</p>}
      </>}
      <div className="acts"><BackBtn /><Btn disabled={wait || (part && !back) || (missing && pieces.reduce((n, p) => n + p.qty, 0) >= count)} onClick={send}>{part && back ? `Ask for ${baht(back)}` : "Send"}</Btn></div>
    </Sheet>
  );
}

export const Stars = ({ n }: { n: number }) => <span className="stars" role="img" aria-label={`${Number(n.toFixed(1))} of 5`}>{[1, 2, 3, 4, 5].map((i) => <span key={i}><Icon name="star" />{n > i - 1 && <i style={{ width: `${Math.min(1, n - i + 1) * 100}%` }}><Icon name="star" /></i>}</span>)}</span>;

