import { useEffect, useRef, useState } from "react";
import { Back } from "./buyer";
import { MARKET_LINKS } from "./flag";
import type { Row } from "./market";
import { Btn, Card, Empty, useApp, useRows } from "./ui";
import { baht, dayTime } from "./words";

/** Where a conversation is, for the buyer and for the shop. `work` = the piece it is about. */
export const chatWithShop = (shop: string, work?: string) => `${MARKET_LINKS.my}/messages/${shop}${work ? `?work=${work}` : ""}`;
export const chatWithBuyer = (buyer: string) => `${MARKET_LINKS.studio}/messages/${buyer}`;

/** Messages of a buyer (with shops) or of a shop (with buyers). */
export function Messages({ side }: { side: "buyer" | "shop" }) {
  const { me, path } = useApp();
  if (!path[1]) return <Threads side={side} />;
  return side === "buyer" ? <Thread buyer={me!} shop={path[1]} side={side} /> : <Thread buyer={path[1]} shop={me!} side={side} />;
}

function Threads({ side }: { side: "buyer" | "shop" }) {
  const { me, go } = useApp();
  const rows = useRows("threads", [me, side === "buyer"]);
  if (!rows) return null;
  if (!rows.length) return <Empty text={side === "buyer" ? "ยังไม่มีข้อความ กด Ask the artist ในหน้างานเพื่อถามศิลปิน" : "ยังไม่มีข้อความ ลูกค้าที่ถามเรื่องงานจะอยู่ที่นี่"} />;
  return (
    <Card title="Messages">
      {rows.map((t) => (
        <button type="button" className="line order" key={t.id} onClick={() => go(`messages/${side === "buyer" ? t.shop_id : t.buyer_id}`)}>
          <div><b>{t.name}</b><small className="cut">{t.sender === me && "คุณ: "}{t.body}</small><small>{dayTime(t.at)}</small></div>
          {!!t.unread && <span className="tag s-paid" aria-label={`${t.unread} unread`}>{t.unread}</span>}
        </button>
      ))}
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
  const end = useRef<HTMLDivElement>(null);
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
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [last]);

  if (!rows || !who) return null;
  if (!who[0]) return <Empty text="ไม่พบคนนี้" action={<Btn onClick={() => go("messages")}>Messages</Btn>} />;
  const send = async () => {
    if (await act(() => m.call(me, "message_send", buyer, shop, text, about))) { setText(""); setAbout(null); }
  };
  return (
    <>
      <Back to="messages" label="Messages" />
      <div className="narrow chat">
        <Card title={who[0].name} sub="จ่ายผ่านตะกร้าเท่านั้น เราพักเงินให้ อย่าโอนตรงหรือส่งข้อมูลส่วนตัวในแชท"
          side={side === "buyer" ? <button type="button" className="link" onClick={() => go(`${MARKET_LINKS.shop}/shop/${shop}`)}>View shop</button> : undefined}>
          <ol className="talk" aria-label="Conversation">
            {[...rows].reverse().map((r) => (
              <li key={r.id} className={r.sender === me ? "mine" : ""}>
                {r.title && <button type="button" className="about" onClick={() => go(`${MARKET_LINKS.shop}/work/${r.listing_id}`)}><img src={r.image} alt="" /><span>{r.title}<small>{baht(r.price_satang)}</small></span></button>}
                <p>{r.body}</p>
                <small>{dayTime(r.at)}{r.sender === me && r.read && " · Read"}</small>
              </li>
            ))}
          </ol>
          {!rows.length && <p className="th">ถามเรื่องขนาด สี กรอบ หรือการส่งได้เลย</p>}
          <div ref={end} />
          {work && <p className="box asking"><img src={work.image} alt="" /><span>{work.title}</span><button type="button" className="link" onClick={() => setAbout(null)}>Remove</button></p>}
          <form className="write" onSubmit={(e) => { e.preventDefault(); void send(); }}>
            <textarea rows={1} aria-label="Message" placeholder="พิมพ์ข้อความ" maxLength={1000} value={text} onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }} />
            <Btn onClick={send} disabled={!text.trim()}>Send</Btn>
          </form>
        </Card>
      </div>
    </>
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
