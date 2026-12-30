import { useEffect, useRef, useState } from "react";
import { useLang } from "@/lib/i18n";
import { OrderRow } from "./order";
import { ChatPhoto, shrink } from "./photos";
import { MARKET_LINKS } from "./flag";
import type { Row } from "./market";
import { Ask, Back, BackBtn, Btn, Card, Empty, Field, Icon, Info, Sheet, useApp, useRows } from "./ui";
import { baht, day, dayTime, num, toSatang, tx } from "./words";

/** Where a conversation is, for the buyer and for the shop. `work` = the piece it is about. */
export const chatWithShop = (shop: string, work?: string) => `${MARKET_LINKS.my}/messages/${shop}${work ? `?work=${work}` : ""}`;
export const chatWithBuyer = (buyer: string) => `${MARKET_LINKS.studio}/messages/${buyer}`;

/** Words that come before money leaves the shop: an account, a transfer, another app, a phone number. */
const RISKY = /โอน(?!ย)|เลขบัญชี|พร้อมเพย์|ไลน์|แอดไลน์|\bline\b|whatsapp|telegram|bank account|bank transfer|promptpay|paypal|(?:\d[\s-]?){9,}/i;

/** Written in letters this reader's language does not use. A Thai message with an English word in it counts as Thai. */
export function foreign(text: string, lang: "th" | "en" | "zh") {
  const thai = /[\u0E01-\u0E5B]/.test(text), han = /[\u4E00-\u9FFF]/.test(text), latin = /[A-Za-z]{3,}/.test(text.replace(/https?:\S+/g, ""));
  return lang === "th" ? !thai && (han || latin) : lang === "en" ? thai || han : !han && (thai || latin);
}
const OFF = "mkt-original";
const isOff = () => { try { return localStorage.getItem(OFF) === "1"; } catch { return false; } };

/** Their messages in the reader's language, by id. Asked for once; the answer comes a few seconds later. */
function useTranslated(rows: Row[] | null, buyer: string, shop: string) {
  const { m, me } = useApp();
  const lang = useLang();
  const [off, setOff] = useState(isOff);
  const [got, setGot] = useState<{ lang: string; by: Record<string, string> }>({ lang, by: {} });
  const by = got.lang === lang ? got.by : {};
  const theirs = rows?.filter((r) => r.sender !== me && !r.offer && r.body && foreign(r.body, lang)).slice(0, 30) ?? [];
  const missing = off ? "" : theirs.filter((r) => !by[r.id]).map((r) => r.id).join();
  useEffect(() => {
    if (!missing) return;
    let live = true, left = 8;
    const read = async () => {
      const list = await m.q(me, "translations", [buyer, shop, lang]);
      if (!live) return;
      setGot({ lang, by: Object.fromEntries(list.map((t) => [t.id, t.body])) });
      if (left--) timer = window.setTimeout(() => read().catch(console.error), 2000);
    };
    let timer = 0;
    // Known ones first, so nothing already translated is asked for again. No answer: the original stays.
    read().then(() => live && m.call(me, "translate_ask", missing.split(",").map(Number), lang)).catch(console.error);
    return () => { live = false; clearTimeout(timer); };
  }, [m, me, buyer, shop, lang, missing]);
  const flip = () => { try { localStorage.setItem(OFF, off ? "0" : "1"); } catch { /* private window: for this visit only */ } setOff(!off); };
  return { by: off ? {} : by, off, flip, any: theirs.length > 0 };
}

type Which = { side: "buyer" | "shop" };
const none = (side: Which["side"]) => side === "buyer" ? tx("ยังไม่มีข้อความ กด Ask the artist ในหน้างานเพื่อถามศิลปิน", "No messages yet. Press Ask the artist on a work") : tx("ยังไม่มีข้อความ ลูกค้าที่ถามเรื่องงานจะอยู่ที่นี่", "No messages yet. Buyers who ask about your works show up here");

/**
 * Messages of a buyer (with shops) or of a shop (with buyers).
 * Phones show the list or one conversation; computers show list, conversation and orders side by side, like the main site's chat.
 */
export function Messages({ side }: Which) {
  const { me, path } = useApp();
  const rows = useRows("threads", [me, side === "buyer"]);
  const other = path[1];
  if (!rows) return null;
  if (!rows.length && !other) return <Empty text={none(side)} />;
  const [buyer, shop] = side === "buyer" ? [me!, other] : [other, me!];
  return (
    <div className={other ? "chats open" : "chats"}>
      <Card title="Messages" look="chats-list">
        {rows.map((t) => <ThreadRow key={t.id} t={t} side={side} on={other === (side === "buyer" ? t.shop_id : t.buyer_id)} />)}
        {!rows.length && <p className="th">{tx("บทสนทนาแรกของคุณ", "Your first conversation")}</p>}
      </Card>
      {other ? <Thread key={other} buyer={buyer} shop={shop} side={side} /> : <p className="chats-none">{tx("เลือกบทสนทนาทางซ้าย", "Pick a conversation on the left")}</p>}
      {other && <Together other={other} side={side} />}
    </div>
  );
}

function ThreadRow({ t, side, on }: Which & { t: Row; on?: boolean }) {
  const { me, go } = useApp();
  return (
    <button type="button" className="line order" aria-current={on || undefined} onClick={() => go(`messages/${side === "buyer" ? t.shop_id : t.buyer_id}`)}>
      <div><b>{t.name}</b><small className="cut">{t.sender === me && tx("คุณ: ", "You: ")}{t.body || tx("ส่งรูป", "Photo")}</small><small>{dayTime(t.at)}</small></div>
      {!!t.unread && <span className="tag s-paid" aria-label={`${t.unread} unread`}>{t.unread}</span>}
    </button>
  );
}

/** The newest conversations, on an overview. */
export function Latest({ side }: Which) {
  const { me, go } = useApp();
  const rows = useRows("threads", [me, side === "buyer"]);
  if (!rows?.length) return null;
  return <Card title="Latest messages" side={<button type="button" className="link" onClick={() => go("messages")}>See all</button>}>{rows.slice(0, 3).map((t) => <ThreadRow key={t.id} t={t} side={side} />)}</Card>;
}

/** Computers: the orders these two have, beside the conversation. */
function Together({ other, side }: Which & { other: string }) {
  const { me } = useApp();
  const rows = useRows(side === "buyer" ? "buyerOrders" : "sellerOrders", [me])?.filter((o) => other === (side === "buyer" ? o.shop_id : o.buyer_id));
  return (
    <Card title="Orders" look="chats-orders">
      {rows?.map((o) => <OrderRow key={o.id} o={o} who={day(o.paid_at)} to={`orders/${o.id}`} />)}
      {rows && !rows.length && <p className="th">{side === "buyer" ? tx("ยังไม่เคยซื้อจากร้านนี้", "Nothing bought here yet") : tx("ลูกค้าคนนี้ยังไม่เคยซื้อ", "They have not bought yet")}</p>}
    </Card>
  );
}

function Thread({ buyer, shop, side }: { buyer: string; shop: string; side: "buyer" | "shop" }) {
  const { m, me, act, go, version } = useApp();
  const asked = new URLSearchParams(location.search).get("work");
  const [rows, setRows] = useState<Row[] | null>(null);
  // From a question the work's page left open.
  const [text, setText] = useState(() => { const what = new URLSearchParams(location.search).get("ask"); return what ? tx(`อยากทราบเรื่อง "${what.slice(0, 80)}" ของงานนี้`, `Could you tell me about "${what.slice(0, 80)}" for this work?`) : ""; });
  const [photo, setPhoto] = useState("");
  const [offer, setOffer] = useState(false);
  const [about, setAbout] = useState(asked);
  const who = useRows(side === "buyer" ? "shop" : "person", [side === "buyer" ? shop : buyer]);
  const work = useRows(about ? "work" : null, [about])?.[0];
  const reported = useRows("myReport", [buyer, shop, me])?.length;
  const words = useTranslated(rows, buyer, shop);
  const [plain, setPlain] = useState<Record<string, boolean>>({});
  const talk = useRef<HTMLOListElement>(null);
  const last = rows?.[0]?.id;

  useEffect(() => {
    let live = true;
    const read = () => void m.q(me, "thread", [buyer, shop]).then((r) => live && setRows(r), console.error);
    read();
    // New messages show up by themselves while the conversation is open.
    const t = setInterval(() => document.hidden || read(), 5000);
    return () => { live = false; clearInterval(t); };
  }, [m, me, buyer, shop, version]);
  const unread = rows?.some((r) => r.sender !== me && !r.read);
  useEffect(() => { if (unread) void act(() => m.call(me, "messages_read", buyer, shop)); }, [unread, last]);
  // Braces: newer browsers answer scrollTo with a promise, which an effect must not return.
  const down = () => { talk.current?.scrollTo(0, talk.current.scrollHeight); };
  // The newest message is at the bottom; `who` too, because the list is drawn only once both are here.
  useEffect(down, [last, !who]);

  if (!rows || !who) return null;
  if (!who[0]) return <Empty text={tx("ไม่พบคนนี้", "Nobody here")} action={<Btn onClick={() => go("messages")}>Messages</Btn>} />;
  const send = async () => {
    if (!text.trim() && !photo) return;
    if (await act(() => m.call(me, "message_send", buyer, shop, text, about, photo))) { setText(""); setPhoto(""); setAbout(null); }
  };
  const risky = RISKY.test(text) || rows.slice(0, 12).some((r) => !r.offer && RISKY.test(r.body));
  const buy = (listing: string) => act(async () => { await m.call(me, "cart_set", listing, 1); go(`${MARKET_LINKS.shop}/cart`); });
  return (
    <div className="chat">
      <Back to="messages" label="Messages" />
      <Card title={who[0].name} info={side === "buyer" ? "chat" : "shopChat"}
        side={side === "buyer" ? <button type="button" className="link" onClick={() => go(`${MARKET_LINKS.shop}/shop/${shop}`)}>View shop</button> : <Btn kind="line" onClick={() => setOffer(true)}>Make an offer</Btn>}>
        {side === "buyer" && who[0].away && <p className="box">{tx("ร้านพักร้อน อาจตอบช้า เปิดอีกครั้ง", "On vacation, answers may be slow. Open again")} {day(who[0].vacation_until)}{who[0].vacation_note && <small>“{who[0].vacation_note}”</small>}</p>}
        {words.any && <p className="lingo"><Icon name="globe" /><span>{words.off ? tx("แสดงข้อความต้นฉบับ", "Showing the original") : tx("แปลให้อัตโนมัติ อาจไม่ตรงทุกคำ", "Translated for you, may not be exact")}</span><button type="button" className="link" onClick={words.flip}>{words.off ? "Translate" : "Turn off"}</button></p>}
        <ol className="talk" ref={talk} aria-label="Conversation" onLoadCapture={down}>
          {[...rows].reverse().map((r) => (
            <li key={r.id} className={r.sender === me ? "mine" : ""}>
              {r.offer ? (
                <div className="offer-card"><img src={r.image} alt="" /><div><span className="lab">Offer</span><b>{r.title}</b><span>{baht(r.price_satang)} {r.shipping_satang > 0 ? `+ ${baht(r.shipping_satang)} ${tx("ค่าส่ง", "shipping")}` : tx("ส่งฟรี", "free shipping")}</span>{r.usual > r.price_satang && <small>{tx("ปกติ", "Usually")} <s>{baht(r.usual)}</s></small>}</div>
                  {r.bought ? <span className="tag ok">Bought</span> : r.gone ? <span className="tag">Sold</span> : !r.open ? <span className="tag">Closed</span> : side === "buyer" ? <Btn onClick={() => buy(r.listing_id)}>Buy</Btn> : <span className="tag">Waiting</span>}</div>
              ) : <>
                {r.title && <button type="button" className="about" onClick={() => go(`${MARKET_LINKS.shop}/work/${r.listing_id}`)}><img src={r.image} alt="" /><span>{r.title}<small>{baht(r.price_satang)}</small></span></button>}
                {r.has_photo && <ChatPhoto id={r.id} />}
                {r.body && <p>{(!plain[r.id] && words.by[r.id]) || r.body}</p>}
              </>}
              <small>{dayTime(r.at)}{r.sender === me && r.read && " · Read"}{words.by[r.id] && <> · <button type="button" className="link" aria-pressed={!!plain[r.id]} onClick={() => setPlain({ ...plain, [r.id]: !plain[r.id] })}>{plain[r.id] ? "Translation" : "Original"}</button></>}</small>
            </li>
          ))}
        </ol>
        {!rows.length && <p className="th">{tx("ถามเรื่องขนาด สี กรอบ หรือการส่งได้เลย", "Ask about size, colour, framing or shipping")}</p>}
        {work && <p className="box asking"><img src={work.image} alt="" /><span>{work.title}</span><button type="button" className="link" onClick={() => setAbout(null)}>Remove</button></p>}
        {photo && <p className="box asking"><img src={photo} alt="" /><span>{tx("รูปที่จะส่ง", "Photo to send")}</span><button type="button" className="link" onClick={() => setPhoto("")}>Remove</button></p>}
        <div className={risky ? "safe risky" : "safe"}><Icon name="lock" /><span>{risky ? tx("จ่ายผ่านตะกร้าเท่านั้น โอนตรงแล้วเราตามเงินให้ไม่ได้", "Pay through the cart only. We can't get back money sent directly") : tx("จ่ายผ่านตะกร้าเท่านั้น", "Pay through the cart only")}</span>
          {reported ? <span className="tag">Reported</span> : !!rows.length && <Ask link label="Report" title="Report this conversation?" sub={tx("ทีมงานจะอ่านบทสนทนานี้ได้ อีกฝ่ายไม่รู้", "Our team can then read it. The other person isn't told")} field="What is wrong" run={(t) => m.call(me, "chat_report", buyer, shop, t)} done={tx("ส่งเรื่องแล้ว ทีมงานจะดูให้", "Sent. Our team will look")} />}</div>
        <form className="write" onSubmit={(e) => { e.preventDefault(); void send(); }}>
          <label className="round soft" aria-label="Add a photo"><Icon name="camera" /><input type="file" accept="image/*" aria-label="Add a photo" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void act(async () => setPhoto(await shrink(file))); }} /></label>
          <textarea rows={1} aria-label="Message" placeholder={tx("พิมพ์ข้อความ", "Write a message")} value={text} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }} />
          <Btn onClick={send} disabled={(!text.trim() && !photo) || text.length > 1000}>Send</Btn>
        </form>
        {text.length > 800 && <small className={text.length > 1000 ? "count-left warn" : "count-left"}>{text.length.toLocaleString("en-US")} / 1,000{text.length > 1000 && tx(" ยาวเกินไป แบ่งส่ง", " Too long, send it in parts")}</small>}
      </Card>
      {offer && <OfferSheet buyer={buyer} name={who[0].name} rows={rows} onClose={() => setOffer(false)} />}
    </div>
  );
}

/** A price for this one person: a frame, another size, two pieces together. Only they can see and buy it. */
function OfferSheet({ buyer, name, rows, onClose }: { buyer: string; name: string; rows: Row[]; onClose: () => void }) {
  const { m, me, act } = useApp();
  const about = rows.find((r) => r.listing_id && !r.offer);
  // A work with options: the offer is about one of them.
  const variants = (useRows(about ? "work" : null, [about?.listing_id])?.[0]?.variants ?? []) as Row[];
  const [which, setWhich] = useState<string>("");
  const one = variants.find((v) => v.id === (which || about?.listing_id));
  const start = { title: about ? `${about.title}, ` : "", price: about ? String(about.price_satang / 100) : "", ship: about?.shipping_satang ? String(about.shipping_satang / 100) : "" };
  const [f, setF] = useState(start);
  const [tried, setTried] = useState(false);
  const noShip = tried && !(num(f.ship) >= 0) && tx("ต้องกรอก ส่งฟรีใส่ 0", "Needed. Free shipping is 0");
  return (
    <Sheet title={`Offer for ${name}`} sub={tx("เห็นและซื้อได้คนเดียว ในแชทนี้", "Only they can see and buy it, right in this chat")} info="shopChat" dirty={JSON.stringify(f) !== JSON.stringify(start)} onClose={onClose}>
      {variants.length > 0 && <Field label="Option"><select value={one?.id ?? ""} onChange={(e) => { const v = variants.find((x) => x.id === e.target.value)!; setWhich(v.id); setF({ title: `${about!.title.split(" · ")[0]} · ${v.pick.join(", ")}, `, price: String(v.price_satang / 100), ship: String(v.shipping_satang / 100) }); }}><option value="" disabled>{tx("เลือก", "Choose")}</option>{variants.map((v) => <option key={v.id} value={v.id}>{v.pick.join(", ")} · {baht(v.price_satang)}</option>)}</select></Field>}
      <Field label="What it is"><input value={f.title} maxLength={120} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Seven Suns, oak frame" /></Field>
      <div className="two-up">
        <Field label="Price (THB)" info="commission"><input inputMode="decimal" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></Field>
        <Field label="Shipping (THB)" info="shipPrice" bad={noShip}><input inputMode="decimal" value={f.ship} onChange={(e) => setF({ ...f, ship: e.target.value })} /></Field>
      </div>
      <div className="acts"><BackBtn /><Btn onClick={async () => { setTried(true); if (await act(() => m.call(me, "offer_send", buyer, f.title.replace(/[,\s]+$/, ""), toSatang(f.price), num(f.ship) >= 0 ? toSatang(f.ship) : null, one?.id ?? about?.listing_id ?? null), tx("ส่งข้อเสนอแล้ว", "Offer sent"))) onClose(); }}>Send offer</Btn></div>
    </Sheet>
  );
}

/** Our team, on a reported order: what the two said to each other. */
export function Talk({ o, bare }: { o: Row; bare?: boolean }) {
  const rows = useRows("thread", [o.buyer_id, o.shop_id]);
  if (!rows?.length) return null;
  const list = (
      <ol className="talk">{[...rows].reverse().map((r) => <li key={r.id} className={r.sender === o.shop_id ? "mine" : ""}>{r.has_photo && <ChatPhoto id={r.id} />}{r.body && <p>{r.body}</p>}<small>{r.sender === o.shop_id ? o.shop : o.buyer} · {dayTime(r.at)}</small></li>)}</ol>
  );
  return bare ? list : <Card title="Their messages">{list}</Card>;
}
