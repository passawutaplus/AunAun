import { useEffect, useRef, useState } from "react";
import { Back, OrderRow } from "./buyer";
import { MARKET_LINKS } from "./flag";
import type { Row } from "./market";
import { Btn, Card, Empty, useApp, useRows } from "./ui";
import { baht, day, dayTime } from "./words";

/** Where a conversation is, for the buyer and for the shop. `work` = the piece it is about. */
export const chatWithShop = (shop: string, work?: string) => `${MARKET_LINKS.my}/messages/${shop}${work ? `?work=${work}` : ""}`;
export const chatWithBuyer = (buyer: string) => `${MARKET_LINKS.studio}/messages/${buyer}`;

type Which = { side: "buyer" | "shop" };
const NONE = { buyer: "ยังไม่มีข้อความ กด Ask the artist ในหน้างานเพื่อถามศิลปิน", shop: "ยังไม่มีข้อความ ลูกค้าที่ถามเรื่องงานจะอยู่ที่นี่" };

/**
 * Messages of a buyer (with shops) or of a shop (with buyers).
 * Phones show the list or one conversation; computers show list, conversation and orders side by side, like the main site's chat.
 */
export function Messages({ side }: Which) {
  const { me, path } = useApp();
  const rows = useRows("threads", [me, side === "buyer"]);
  const other = path[1];
  if (!rows) return null;
  if (!rows.length && !other) return <Empty text={NONE[side]} />;
  const [buyer, shop] = side === "buyer" ? [me!, other] : [other, me!];
  return (
    <div className={other ? "chats open" : "chats"}>
      <Card title="Messages" look="chats-list">
        {rows.map((t) => <ThreadRow key={t.id} t={t} side={side} on={other === (side === "buyer" ? t.shop_id : t.buyer_id)} />)}
        {!rows.length && <p className="th">บทสนทนาแรกของคุณ</p>}
      </Card>
      {other ? <Thread key={other} buyer={buyer} shop={shop} side={side} /> : <p className="chats-none">เลือกบทสนทนาทางซ้าย</p>}
      {other && <Together other={other} side={side} />}
    </div>
  );
}

function ThreadRow({ t, side, on }: Which & { t: Row; on?: boolean }) {
  const { me, go } = useApp();
  return (
    <button type="button" className="line order" aria-current={on || undefined} onClick={() => go(`messages/${side === "buyer" ? t.shop_id : t.buyer_id}`)}>
      <div><b>{t.name}</b><small className="cut">{t.sender === me && "คุณ: "}{t.body}</small><small>{dayTime(t.at)}</small></div>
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
      {rows && !rows.length && <p className="th">{side === "buyer" ? "ยังไม่เคยซื้อจากร้านนี้" : "ลูกค้าคนนี้ยังไม่เคยซื้อ"}</p>}
    </Card>
  );
}

function Thread({ buyer, shop, side }: { buyer: string; shop: string; side: "buyer" | "shop" }) {
  const { m, me, act, go, version } = useApp();
  const asked = new URLSearchParams(location.search).get("work");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [text, setText] = useState("");
  const [about, setAbout] = useState(asked);
  const who = useRows(side === "buyer" ? "shop" : "person", [side === "buyer" ? shop : buyer]);
  const work = useRows(about ? "work" : null, [about])?.[0];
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
  // The newest message is at the bottom; `who` too, because the list is drawn only once both are here.
  useEffect(() => { talk.current?.scrollTo(0, talk.current.scrollHeight); }, [last, !who]);

  if (!rows || !who) return null;
  if (!who[0]) return <Empty text="ไม่พบคนนี้" action={<Btn onClick={() => go("messages")}>Messages</Btn>} />;
  const send = async () => {
    if (!text.trim()) return;
    if (await act(() => m.call(me, "message_send", buyer, shop, text, about))) { setText(""); setAbout(null); }
  };
  return (
    <div className="chat">
      <Back to="messages" label="Messages" />
      <Card title={who[0].name} sub="จ่ายผ่านตะกร้าเท่านั้น เราพักเงินให้ อย่าโอนตรงหรือส่งข้อมูลส่วนตัวในแชท"
        side={side === "buyer" ? <button type="button" className="link" onClick={() => go(`${MARKET_LINKS.shop}/shop/${shop}`)}>View shop</button> : undefined}>
        <ol className="talk" ref={talk} aria-label="Conversation">
          {[...rows].reverse().map((r) => (
            <li key={r.id} className={r.sender === me ? "mine" : ""}>
              {r.title && <button type="button" className="about" onClick={() => go(`${MARKET_LINKS.shop}/work/${r.listing_id}`)}><img src={r.image} alt="" /><span>{r.title}<small>{baht(r.price_satang)}</small></span></button>}
              <p>{r.body}</p>
              <small>{dayTime(r.at)}{r.sender === me && r.read && " · Read"}</small>
            </li>
          ))}
        </ol>
        {!rows.length && <p className="th">ถามเรื่องขนาด สี กรอบ หรือการส่งได้เลย</p>}
        {work && <p className="box asking"><img src={work.image} alt="" /><span>{work.title}</span><button type="button" className="link" onClick={() => setAbout(null)}>Remove</button></p>}
        <form className="write" onSubmit={(e) => { e.preventDefault(); void send(); }}>
          <textarea rows={1} aria-label="Message" placeholder="พิมพ์ข้อความ" maxLength={1000} value={text} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }} />
          <Btn onClick={send} disabled={!text.trim()}>Send</Btn>
        </form>
      </Card>
    </div>
  );
}

/** Our team, on a reported order: what the two said to each other. */
export function Talk({ o }: { o: Row }) {
  const rows = useRows("thread", [o.buyer_id, o.shop_id]);
  if (!rows?.length) return null;
  return (
    <Card title="Their messages" sub="เปิดอ่านได้เพราะมีการแจ้งปัญหา">
      <ol className="talk">{[...rows].reverse().map((r) => <li key={r.id} className={r.sender === o.shop_id ? "mine" : ""}><p>{r.body}</p><small>{r.sender === o.shop_id ? o.shop : o.buyer} · {dayTime(r.at)}</small></li>)}</ol>
    </Card>
  );
}
