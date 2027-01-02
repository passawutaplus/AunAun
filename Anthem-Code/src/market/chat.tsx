import { useEffect, useRef, useState, type ReactNode } from "react";
import { useLang } from "@/lib/i18n";
import { OrderRow } from "./order";
import { ChatPhoto } from "./photos";
import { ChatCard, SendSheet } from "./send";
import "./chat.css";
import { useDeals } from "./deals";
import { Face } from "./face";
import { MARKET_LINKS } from "./flag";
import type { Row } from "./market";
import { Ask, BackBtn, Btn, Card, Empty, Field, Icon, Info, Sheet, useApp, useRows } from "./ui";
import { baht, day, dayTime, num, timeOnly, toSatang, tx } from "./words";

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
  const theirs = rows?.filter((r) => r.sender !== me && !r.offer && !r.card && r.body && foreign(r.body, lang)).slice(0, 30) ?? [];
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
const none = (side: Which["side"]) => side === "buyer" ? tx("ยังไม่มีข้อความ กดไอคอนแชทในหน้างานเพื่อถามศิลปิน", "No messages yet. Press the chat icon on a work") : tx("ยังไม่มีข้อความ ลูกค้าที่ถามเรื่องงานจะอยู่ที่นี่", "No messages yet. Buyers who ask about your works show up here");

/**
 * Messages of a buyer (with shops) or of a shop (with buyers), in the look of the main site's chat. The conversations are the marketplace's own.
 * Phones show the list, or one conversation over the whole screen; larger screens show both, and what the two bought from each other.
 */
export function Messages({ side }: Which) {
  const { me, path } = useApp();
  const rows = useRows("threads", [me, side === "buyer"]);
  const [find, setFind] = useState("");
  const [only, setOnly] = useState<"all" | "unread">("all");
  const other = path[1];
  if (!rows) return null;
  if (!rows.length && !other) return <Empty text={none(side)} />;
  const [buyer, shop] = side === "buyer" ? [me!, other] : [other, me!];
  const word = find.trim().toLowerCase();
  const shown = rows.filter((t) => (only === "all" || t.unread) && (!word || `${t.name} ${t.body}`.toLowerCase().includes(word)));
  const unread = rows.filter((t) => t.unread).length;
  return (
    <div className="mch" data-view={other ? "conv" : "list"}>
      <section className="mch-list" aria-label="Messages">
        <h2>Messages</h2>
        <label className="mch-q"><Icon name="search" /><input type="search" aria-label="Search messages" placeholder={tx("ค้นหาชื่อหรือข้อความ", "Name or message")} value={find} onChange={(e) => setFind(e.target.value)} /></label>
        <div className="mch-chips" role="group" aria-label="Show">
          <button type="button" aria-pressed={only === "all"} onClick={() => setOnly("all")}>All</button>
          <button type="button" aria-pressed={only === "unread"} onClick={() => setOnly("unread")}>Unread{!!unread && <i>{unread}</i>}</button>
        </div>
        <div className="mch-rows">
          {shown.map((t) => <ThreadRow key={t.id} t={t} side={side} on={other === (side === "buyer" ? t.shop_id : t.buyer_id)} />)}
          {!shown.length && <p className="th">{rows.length ? tx("ไม่พบบทสนทนา", "Nothing found") : tx("บทสนทนาแรกของคุณ", "Your first conversation")}</p>}
        </div>
      </section>
      {other ? <Thread key={other} buyer={buyer} shop={shop} side={side} /> : <p className="mch-none">{tx("เลือกบทสนทนาทางซ้าย", "Pick a conversation on the left")}</p>}
    </div>
  );
}

function ThreadRow({ t: row, side, on }: Which & { t: Row; on?: boolean }) {
  const { me, go, now } = useApp();
  // The automatic first answer doesn't hide what the buyer asked.
  const hello = useRows(side === "shop" ? "replies" : null)?.[0]?.hello;
  const t: Row = hello && row.sender === me && row.body === hello && row.theirs ? { ...row, sender: null, body: row.theirs } : row;
  return (
    <button type="button" className="mch-row order" aria-current={on || undefined} onClick={() => go(`messages/${side === "buyer" ? t.shop_id : t.buyer_id}`)}>
      <Face src={t.avatar} name={t.name} />
      <span className="mch-rt">
        <span><b data-unread={!!t.unread || undefined}>{t.name}</b><small>{day(t.at) === day(now) ? timeOnly(t.at) : day(t.at)}</small></span>
        <span><small data-unread={!!t.unread || undefined}>{t.sender === me && tx("คุณ: ", "You: ")}{t.body || tx("ส่งรูป", "Photo")}</small>{!!t.unread && <i aria-label={`${t.unread} unread`}>{t.unread}</i>}</span>
      </span>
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

/** Beside the conversation: who this is, and the orders the two have. */
function Together({ who, buyer, shop, side, children }: Which & { who: Row; buyer: string; shop: string; children?: ReactNode }) {
  const { me, go } = useApp();
  const rows = useRows(side === "buyer" ? "buyerOrders" : "sellerOrders", [me])?.filter((o) => (side === "buyer" ? o.shop_id === shop : o.buyer_id === buyer));
  return (
    <aside className="mch-info" aria-label="Details">
      <div className="mch-id"><Face src={who.avatar} name={who.name} /><b>{who.name}</b><small>{side === "buyer" ? "Shop" : "Buyer"}</small>
        {side === "buyer" && <button type="button" className="mch-act" onClick={() => go(`${MARKET_LINKS.shop}/shop/${shop}`)}><i><Icon name="shop" /></i>View shop</button>}</div>
      <div className="mch-sec"><b>Orders</b>
        {rows?.map((o) => <OrderRow key={o.id} o={o} who={day(o.paid_at)} to={`orders/${o.id}`} />)}
        {rows && !rows.length && <p className="th">{side === "buyer" ? tx("ยังไม่เคยซื้อจากร้านนี้", "Nothing bought here yet") : tx("ลูกค้าคนนี้ยังไม่เคยซื้อ", "They have not bought yet")}</p>}
      </div>
      {children}
    </aside>
  );
}

function Thread({ buyer, shop, side }: { buyer: string; shop: string; side: "buyer" | "shop" }) {
  const { m, me, now, act, go, version } = useApp();
  const asked = new URLSearchParams(location.search).get("work");
  const [rows, setRows] = useState<Row[] | null>(null);
  // From a question the work's page left open.
  const [text, setText] = useState(() => { const what = new URLSearchParams(location.search).get("ask"); return what ? tx(`อยากทราบเรื่อง "${what.slice(0, 80)}" ของงานนี้`, `Could you tell me about "${what.slice(0, 80)}" for this work?`) : ""; });
  const [photo, setPhoto] = useState("");
  const [offer, setOffer] = useState(false), [more, setMore] = useState(false);
  const cards = (k: string) => !!rows?.some((r) => r.card?.kind === k);
  const onSale = useRows(cards("works") ? "worksOfShop" : null, [shop]), codes = useRows(cards("code") ? "chatCodes" : null, [buyer, shop]);
  const [about, setAbout] = useState(asked);
  const who = useRows(side === "buyer" ? "shop" : "person", [side === "buyer" ? shop : buyer]);
  const work = useRows(about ? "work" : null, [about])?.[0];
  const reported = useRows("myReport", [buyer, shop, me])?.length;
  const words = useTranslated(rows, buyer, shop);
  const [plain, setPlain] = useState<Record<string, boolean>>({});
  const talk = useRef<HTMLOListElement>(null), plus = useRef<HTMLButtonElement>(null), sending = useRef(false);
  const [busy, setBusy] = useState(false), deals = useDeals();
  // A work on a deal costs more on other days: that is its usual price.
  const usual = (r: Row): number => { for (const d of deals?.values() ?? []) if (r.offer_of && d.was[r.offer_of]) return d.was[r.offer_of]; return r.usual; };
  // The box grows with what is written, up to five lines.
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { const el = box.current; if (el) { el.style.height = ""; el.style.height = `${Math.min(140, el.scrollHeight)}px`; } }, [text]);
  const last = rows?.[0]?.id;
  // Wide computers have room for it from the start.
  const [info, setInfo] = useState(() => innerWidth >= 1400);

  useEffect(() => {
    let live = true;
    const read = () => void m.q(me, "thread", [buyer, shop]).then((r) => live && setRows(r), console.error);
    read();
    // New messages show up by themselves while the conversation is open.
    const t = setInterval(() => document.hidden || read(), 5000);
    return () => { live = false; clearInterval(t); };
  }, [m, me, buyer, shop, version]);
  const hello = useRows(side === "shop" ? "replies" : null)?.[0]?.hello;
  const unread = rows?.some((r) => r.sender !== me && !r.read);
  useEffect(() => { if (unread) void act(() => m.call(me, "messages_read", buyer, shop)); }, [unread, last]);
  // Braces: newer browsers answer scrollTo with a promise, which an effect must not return.
  const down = () => { talk.current?.scrollTo(0, talk.current.scrollHeight); };
  // The newest message is at the bottom; `who` too, because the list is drawn only once both are here.
  useEffect(down, [last, !who]);

  if (!rows || !who) return null;
  if (!who[0]) return <Empty text={tx("ไม่พบคนนี้", "Nobody here")} action={<Btn onClick={() => go("messages")}>Messages</Btn>} />;
  // One at a time: a second tap is not a second message, and what is typed meanwhile stays.
  const send = async () => {
    if (sending.current || (!text.trim() && !photo)) return;
    sending.current = true;
    setBusy(true);
    if (await act(() => m.call(me, "message_send", buyer, shop, text, about, photo))) { setText((t) => (t === text ? "" : t.startsWith(text) ? t.slice(text.length).trimStart() : t)); setPhoto(""); setAbout(null); }
    sending.current = false;
    setBusy(false);
  };
  const risky = RISKY.test(text) || rows.slice(0, 12).some((r) => !r.offer && !r.card && RISKY.test(r.body));
  const buy = (listing: string) => act(async () => { await m.call(me, "cart_set", listing, 1); go(`${MARKET_LINKS.shop}/cart`); });
  const list = [...rows].reverse();
  return (
    <>
      <section className="mch-room" aria-label={who[0].name} data-info={info || undefined}>
        <header className="mch-rh">
          <button type="button" className="mch-rb mch-back" aria-label="Back to messages" onClick={() => go("messages")}><Icon name="arrow" /></button>
          <button type="button" className="mch-who" onClick={() => side === "buyer" ? go(`${MARKET_LINKS.shop}/shop/${shop}`) : setInfo(!info)}><Face src={who[0].avatar} name={who[0].name} /><span><b>{who[0].name}</b><small>{side === "buyer" ? "View shop" : "Buyer"}</small></span></button>
          <Info about={side === "buyer" ? "chat" : "shopChat"} />
          <button type="button" className="mch-rb" aria-label="Details" aria-expanded={info} onClick={() => setInfo(!info)}><Icon name="more" /></button>
        </header>
        {side === "buyer" && who[0].away && <p className="mch-note">{tx("ร้านพักร้อน อาจตอบช้า เปิดอีกครั้ง", "On vacation, answers may be slow. Open again")} {day(who[0].vacation_until)}{who[0].vacation_note && ` “${who[0].vacation_note}”`}</p>}
        <ol className="talk" ref={talk} aria-label="Conversation" onLoadCapture={down}>
          {(words.off ? words.any : Object.keys(words.by).length > 0) && <li className="mch-mid"><Icon name="globe" />{words.off ? tx("แสดงข้อความต้นฉบับ", "Showing the original") : tx("แปลให้อัตโนมัติ อาจไม่ตรงทุกคำ", "Translated for you, may not be exact")}<button type="button" className="link" onClick={words.flip}>{words.off ? "Translate" : "Turn off"}</button></li>}
          {!rows.length && <li className="mch-mid">{tx("ถามเรื่องขนาด สี กรอบ หรือการส่งได้เลย", "Ask about size, colour, framing or shipping")}</li>}
          {list.flatMap((r, i) => [
            day(list[i - 1]?.at) !== day(r.at) && <li key={`d${r.id}`} className="mch-mid">{day(r.at) === day(now) ? "Today" : day(r.at)}</li>,
            <li key={r.id} className={r.sender === me ? "mine" : ""} data-first={list[i - 1]?.sender !== r.sender || undefined}>
              <div className="mch-stack">
                {r.offer ? (
                  <div className="offer-card"><img src={r.image} alt="" /><div><span className="lab">Offer</span><b>{r.title}</b><span>{baht(r.price_satang)} {r.shipping_satang > 0 ? `+ ${baht(r.shipping_satang)} ${tx("ค่าส่ง", "shipping")}` : tx("ส่งฟรี", "free shipping")}</span>{usual(r) > r.price_satang && <small>{tx("ปกติ", "Usually")} <s>{baht(usual(r))}</s></small>}</div>
                    {r.bought ? <span className="tag ok">Bought</span> : r.gone ? <span className="tag">Sold</span> : !r.open ? <span className="tag">Closed</span> : side === "buyer" ? <Btn onClick={() => buy(r.listing_id)}>Buy</Btn> : <span className="tag">Waiting</span>}</div>
                ) : r.card ? <ChatCard r={r} side={side} works={onSale} codes={codes} /> : <>
                  {r.title && <button type="button" className="mch-work" onClick={() => go(`${MARKET_LINKS.shop}/work/${r.listing_id}`)}><img src={r.image} alt="" /><small>Work</small><b>{r.title}</b><small>{baht(r.price_satang)}</small></button>}
                  {r.has_photo && <ChatPhoto id={r.id} />}
                  {r.body && <p>{(!plain[r.id] && words.by[r.id]) || r.body}</p>}
                </>}
                {words.by[r.id] && <button type="button" className="link mch-orig" aria-pressed={!!plain[r.id]} onClick={() => setPlain({ ...plain, [r.id]: !plain[r.id] })}>{plain[r.id] ? "Translation" : "Original"}</button>}
              </div>
              <small className="mch-t">{!!hello && r.sender === me && r.body === hello && <span>Auto</span>}{r.sender === me && r.read && <span>Read</span>}{timeOnly(r.at)}</small>
            </li>,
          ])}
        </ol>
        <div className={risky ? "safe risky" : "safe"}><Icon name="lock" /><span>{risky ? tx("จ่ายผ่านตะกร้าเท่านั้น โอนตรงแล้วเราตามเงินให้ไม่ได้", "Pay through the cart only. We can't get back money sent directly") : tx("จ่ายผ่านตะกร้าเท่านั้น", "Pay through the cart only")}</span></div>
        {work && <p className="mch-hold"><img src={work.image} alt="" /><span><small>{tx("ถามเรื่อง", "About")}</small>{work.title}</span><button type="button" className="mch-rb" aria-label="Remove" onClick={() => setAbout(null)}><Icon name="close" /></button></p>}
        {photo && <p className="mch-hold"><img src={photo} alt="" /><span>{tx("รูปที่จะส่ง", "Photo to send")}</span><button type="button" className="mch-rb" aria-label="Remove" onClick={() => setPhoto("")}><Icon name="close" /></button></p>}
        {text.length > 800 && <small className={text.length > 1000 ? "count-left warn" : "count-left"}>{text.length.toLocaleString("en-US")} / 1,000{text.length > 1000 && tx(" ยาวเกินไป แบ่งส่ง", " Too long, send it in parts")}</small>}
        <form className="mch-cmp" onSubmit={(e) => { e.preventDefault(); void send(); }}>
          <button type="button" ref={plus} className="mch-rb mch-plus" aria-label="Send something" title={side === "shop" ? "Works, posts, coupons, photo" : "Works, photo"} onClick={() => setMore(true)}><Icon name="plus" /></button>
          <textarea ref={box} rows={1} aria-label="Message" placeholder={tx("พิมพ์ข้อความ", "Write a message")} value={text} enterKeyHint="send" onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }} />
          <button type="submit" className="mch-send" aria-label="Send" disabled={busy || (!text.trim() && !photo) || text.length > 1000}><Icon name="send" /></button>
        </form>
      </section>
      {info && <Together who={who[0]} buyer={buyer} shop={shop} side={side}>
        <div className="mch-sec">{reported ? <span className="tag">Reported</span> : !!rows.length && <Ask link label="Report" title="Report this conversation?" sub={tx("ทีมงานจะอ่านบทสนทนานี้ได้ อีกฝ่ายไม่รู้", "Our team can then read it. The other person isn't told")} field="What is wrong" run={(t) => m.call(me, "chat_report", buyer, shop, t)} done={tx("ส่งเรื่องแล้ว ทีมงานจะดูให้", "Sent. Our team will look")} />}</div>
      </Together>}
      {more && <SendSheet buyer={buyer} shop={shop} side={side} onClose={() => { setMore(false); setTimeout(() => document.activeElement === document.body && plus.current?.focus({ preventScroll: true }), 60); }} onOffer={() => { setMore(false); setOffer(true); }} onPhoto={(src) => { setPhoto(src); setMore(false); }} onText={(t) => { setText(text.trim() ? `${text.trim()} ${t}` : t); setMore(false); setTimeout(() => box.current?.focus(), 60); }} />}
      {offer && <OfferSheet shop={shop} buyer={buyer} name={who[0].name} rows={rows} onClose={() => { setOffer(false); setTimeout(() => document.activeElement === document.body && plus.current?.focus({ preventScroll: true }), 60); }} />}
    </>
  );
}

/** A price for this one person: a frame, another size, two pieces together. Only they can see and buy it. */
function OfferSheet({ buyer, shop, name, rows, onClose }: { shop: string; buyer: string; name: string; rows: Row[]; onClose: () => void }) {
  const { m, me, act } = useApp();
  const works = useRows("worksOfShop", [shop]) ?? [], talked = rows.find((r) => (r.listing_id && !r.offer) || r.card?.kind === "works");
  // What the two talked about last, or the work that was just sent. Any other can be picked.
  const [on, setOn] = useState<string>(talked?.listing_id ?? talked?.card?.works[0].id ?? "");
  const known = rows.find((r) => r.listing_id === on && !r.offer), sold = works.find((w) => w.id === on);
  const about: Row | undefined = on ? (known ?? (sold && { ...sold, listing_id: on })) : undefined;
  // A work with options: the offer is about one of them.
  const variants = (useRows(about ? "work" : null, [about?.listing_id])?.[0]?.variants ?? []) as Row[];
  const [which, setWhich] = useState<string>("");
  const one = variants.find((v) => v.id === (which || about?.listing_id));
  const start = { title: about ? `${about.title}, ` : "", price: about ? String(about.price_satang / 100) : "", ship: about?.shipping_satang ? String(about.shipping_satang / 100) : "" };
  const [f, setF] = useState(start);
  const [tried, setTried] = useState(false);
  // The form follows the work, until somebody typed in it.
  const [at, setAt] = useState(about ? on : "");
  useEffect(() => { if (at === on || (on && !about)) return; setAt(on); setWhich(""); setF(start); }, [on, !about]);
  const today = one?.price_satang ?? about?.price_satang ?? 0, high = today > 0 && toSatang(f.price) >= today;
  const noShip = tried && !(num(f.ship) >= 0) && tx("ต้องกรอก ส่งฟรีใส่ 0", "Needed. Free shipping is 0");
  return (
    <Sheet title={`Offer for ${name}`} sub={tx("เห็นและซื้อได้คนเดียว ในแชทนี้", "Only they can see and buy it, right in this chat")} info="shopChat" dirty={JSON.stringify(f) !== JSON.stringify(start)} onClose={onClose}>
      {works.length > 0 && <Field label="Work"><select value={about ? on : ""} onChange={(e) => setOn(e.target.value)}><option value="">{tx("อย่างอื่น", "Something else")}</option>{known && !sold && <option value={on}>{known.title}</option>}{works.map((w) => <option key={w.id} value={w.id}>{w.title}</option>)}</select></Field>}
      {variants.length > 0 && <Field label="Option"><select value={one?.id ?? ""} onChange={(e) => { const v = variants.find((x) => x.id === e.target.value)!; setWhich(v.id); setF({ title: `${about!.title.split(" · ")[0]} · ${v.pick.join(", ")}, `, price: String(v.price_satang / 100), ship: String(v.shipping_satang / 100) }); }}><option value="" disabled>{tx("เลือก", "Choose")}</option>{variants.map((v) => <option key={v.id} value={v.id}>{v.pick.join(", ")} · {baht(v.price_satang)}</option>)}</select></Field>}
      <Field label="What it is"><input value={f.title} maxLength={120} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Seven Suns, oak frame" /></Field>
      <div className="two-up">
        <Field label="Price (THB)" info="commission" hint={high ? tx(`ราคาหน้าร้านวันนี้ ${baht(today)}`, `In your shop it costs ${baht(today)} today`) : undefined}><input inputMode="decimal" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></Field>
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
