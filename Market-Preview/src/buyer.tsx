import { useEffect, useState } from "react";
import type { Row } from "./market";
import { Ask, Btn, Card, Empty, Field, Icon, KV, Sheet, Status, useApp, useRows } from "./ui";
import { AI, baht, CLOSED, day, dayTime, KIND, REASONS, STATUS } from "./words";

const LISTING = `l.id, l.shop_id, l.kind, l.title, l.story, l.medium, l.size, l.image, l.ai_use, l.price_satang, l.shipping_satang, l.edition_total, l.sold, l.reserved,
  l.status, s.name shop, on_vacation(s.id) away, s.vacation_until, s.vacation_note`;
const left = (l: Row) => (l.edition_total == null ? Infinity : l.edition_total - l.sold);

export function BuyerApp() {
  const { path } = useApp();
  switch (path[0]) {
    case "work": return <Work id={path[1]} />;
    case "shop": return <ShopPage id={path[1]} />;
    case "cart": return <Cart />;
    case "checkout": return <Checkout />;
    case "pay": return <Pay id={path[1]} />;
    case "orders": return path[1] ? <OrderPage id={path[1]} /> : <Orders />;
    case "certificate": return <Certificate code={path[1]} />;
    default: return <Shop />;
  }
}

export const Back = ({ to, label }: { to: string; label: string }) => {
  const { go } = useApp();
  return <button type="button" className="back" onClick={() => go(to)}><Icon name="back" />{label}</button>;
};

const Grid = ({ rows }: { rows: Row[] }) => {
  const { go } = useApp();
  return (
    <div className="grid">
      {rows.map((l) => (
        <button type="button" key={l.id} className="work" onClick={() => go(`work/${l.id}`)}>
          <span className="pic"><img src={l.image} alt="" loading="lazy" />
            {left(l) <= 0 ? <em>Sold</em> : l.away ? <em>On vacation</em> : l.kind === "original" && <em>1 of 1</em>}
          </span>
          <b>{l.title}</b><small>{l.shop}</small><span className="price">{baht(l.price_satang)}</span>
        </button>
      ))}
    </div>
  );
};

function Shop() {
  const [kind, setKind] = useState("");
  const [sort, setSort] = useState("new");
  const [find, setFind] = useState("");
  const rows = useRows(`select ${LISTING} from listings l join shops s on s.id = l.shop_id where l.status = 'active' order by l.created_at desc, l.title`);
  const words = find.trim().toLowerCase();
  const shown = rows
    ?.filter((l) => (!kind || l.kind === kind) && (!words || `${l.title} ${l.shop} ${l.medium}`.toLowerCase().includes(words)))
    .sort((a, b) => (sort === "low" ? a.price_satang - b.price_satang : sort === "high" ? b.price_satang - a.price_satang : 0));
  return (
    <>
      <div className="filters">
        <input type="search" aria-label="Search" placeholder="Search works or artists" value={find} onChange={(e) => setFind(e.target.value)} />
        <div className="chips">
          {[["", "All"], ...Object.entries(KIND)].map(([k, l]) => <button type="button" key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>{l}</button>)}
          <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="new">Newest</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option>
          </select>
        </div>
      </div>
      <section className="card">{shown && (shown.length ? <Grid rows={shown} /> : <Empty text="ไม่พบงานที่ตรงกับที่ค้นหา" action={<Btn kind="line" onClick={() => { setKind(""); setFind(""); }}>Show all</Btn>} />)}</section>
    </>
  );
}

function Work({ id }: { id: string }) {
  const { m, me, act, go } = useApp();
  const [zoom, setZoom] = useState(false);
  const rows = useRows(`select ${LISTING} from listings l join shops s on s.id = l.shop_id where l.id = $1`, [id]);
  const reviews = useRows("select * from reviews where listing_id = $1 order by created_at desc", [id]);
  const inCart = useRows("select qty from cart_items where listing_id = $1", [id]);
  if (!rows) return null;
  const l = rows[0];
  if (!l) return <Empty text="ไม่พบงานชิ้นนี้" action={<Btn onClick={() => go("")}>Back to shop</Btn>} />;
  const gone = left(l) <= 0;
  const busy = !gone && l.edition_total != null && left(l) - l.reserved <= 0;
  const digital = l.kind === "digital";
  const mine = !!inCart?.length;
  return (
    <>
      <Back to="" label="Shop" />
      <div className="two">
        <button type="button" className="hero" aria-label="Zoom" onClick={() => setZoom(true)}><img src={l.image} alt={l.title} /></button>
        {zoom && <Sheet title={l.title} onClose={() => setZoom(false)}><img className="full" src={l.image} alt={l.title} /></Sheet>}
        <div className="stack">
          <Card>
            <h1>{l.title}</h1>
            <button type="button" className="link" onClick={() => go(`shop/${l.shop_id}`)}>{l.shop}</button>
            <p className="big">{baht(l.price_satang)}</p>
            {l.story && <p>{l.story}</p>}
            {l.away && <p className="box">ร้านพักร้อนถึง {day(l.vacation_until)} ซื้อได้หลังร้านเปิด{l.vacation_note && ` · ${l.vacation_note}`}</p>}
            {busy && <p className="box">มีคนกำลังจ่ายเงินอยู่ ถ้าไม่สำเร็จงานจะกลับมาใน 30 นาที</p>}
            <div className="acts stick">
              {gone ? <Btn disabled>Sold</Btn> : mine ? <Btn onClick={() => go("cart")}>In your cart · View</Btn> : (
                <Btn disabled={l.away || busy} onClick={() => act(() => m.call(me, "cart_set", l.id, 1), "ใส่ตะกร้าแล้ว")}>Add to cart</Btn>
              )}
            </div>
          </Card>
          <Card title="Details">
            <KV rows={[
              ["Type", KIND[l.kind]], ["Medium", l.medium], ...(l.size ? [["Size", l.size] as [string, string]] : []),
              ["Edition", l.kind === "original" ? "1 of 1" : l.edition_total ? `${l.edition_total} copies · ${Math.max(0, left(l))} left` : "Open"],
              ["AI", AI[l.ai_use]],
              ["Shipping", digital ? "ดาวน์โหลดทันทีหลังจ่าย" : `${baht(l.shipping_satang)} · ส่งใน 5 วันทำการ`],
              ...(digital ? [] : [["Certificate", "ใบรับรองความแท้พร้อมเลขตรวจสอบ"] as [string, string]]),
            ]} />
          </Card>
          <Card title="Buyer protection" sub="เราพักเงินไว้ จนกว่าคุณจะได้ของ">
            <ul className="plain">
              <li>{digital ? "ไฟล์มีปัญหา แจ้งได้ภายใน 3 วัน" : "ของแตก ไม่ตรงปก หรือไม่ถึง แจ้งก่อนกดรับ เราช่วยดูให้"}</li>
              <li>ศิลปินทุกคนยืนยันตัวตนกับเราแล้ว</li>
            </ul>
          </Card>
          {!!reviews?.length && (
            <Card title="Reviews" sub="จากคนที่ซื้อจริงเท่านั้น">
              <ul className="notes">{reviews.map((r) => <li key={r.order_item_id}><b>{r.buyer_name} · {r.stars}/5</b><span>{r.body}</span><small>{day(r.created_at)}</small></li>)}</ul>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

function ShopPage({ id }: { id: string }) {
  const shop = useRows("select *, on_vacation(id) away from shops where id = $1", [id])?.[0];
  const rows = useRows(`select ${LISTING} from listings l join shops s on s.id = l.shop_id where l.shop_id = $1 and l.status = 'active' order by l.created_at desc`, [id]);
  if (!shop || !rows) return null;
  return (
    <>
      <Back to="" label="Shop" />
      <Card>
        <h1>{shop.name}</h1><p>{shop.bio}</p><p className="th">ยืนยันตัวตนแล้ว</p>
        {shop.away && <p className="box">พักร้อนถึง {day(shop.vacation_until)}{shop.vacation_note && ` · ${shop.vacation_note}`}</p>}
        <Grid rows={rows} />
      </Card>
    </>
  );
}

/** Same grouping as checkout_start: one group per artist, files apart. */
function useCart() {
  const rows = useRows(`select i.qty, ${LISTING} from cart_items i join listings l on l.id = i.listing_id join shops s on s.id = l.shop_id order by s.name, l.kind = 'digital', i.added_at`);
  const groups = new Map<string, Row[]>();
  rows?.forEach((l) => { const k = `${l.shop_id}${l.kind === "digital"}`; groups.set(k, [...(groups.get(k) ?? []), l]); });
  const list = [...groups.values()].map((items) => ({
    items, shop: items[0].shop, digital: items[0].kind === "digital",
    goods: items.reduce((n, l) => n + l.price_satang * l.qty, 0), ship: Math.max(...items.map((l) => l.shipping_satang)),
  }));
  return { rows, list, total: list.reduce((n, g) => n + g.goods + g.ship, 0) };
}

function Cart() {
  const { m, me, act, go } = useApp();
  const { rows, list, total } = useCart();
  if (!rows) return null;
  if (!rows.length) return <Empty text="ตะกร้ายังว่าง เลือกงานที่ชอบก่อนนะ" action={<Btn onClick={() => go("")}>Browse works</Btn>} />;
  const blocked = rows.some((l) => l.away || l.status !== "active" || left(l) < l.qty);
  return (
    <div className="two wide">
      <div className="stack">
        {list.map((g) => (
          <Card key={g.items[0].id} title={g.shop} sub={g.digital ? "ไฟล์ดาวน์โหลด" : `ส่งเป็นพัสดุเดียว ค่าส่ง ${baht(g.ship)}`}>
            {g.items.map((l) => (
              <div className="line" key={l.id}>
                <img src={l.image} alt="" />
                <div><b>{l.title}</b><small>{l.size || KIND[l.kind]}</small>
                  {l.away && <small className="warn">ร้านพักร้อนถึง {day(l.vacation_until)}</small>}
                  {left(l) < l.qty && <small className="warn">เหลือไม่พอ</small>}
                  <span className="qty">
                    {l.kind === "print" && <>
                      <button type="button" aria-label={`Less ${l.title}`} disabled={l.qty < 2} onClick={() => act(() => m.call(me, "cart_set", l.id, l.qty - 1))}>−</button>
                      <span>{l.qty}</span>
                      <button type="button" aria-label={`More ${l.title}`} disabled={l.qty >= 20} onClick={() => act(() => m.call(me, "cart_set", l.id, l.qty + 1))}>+</button>
                    </>}
                    <button type="button" className="link" onClick={() => act(() => m.call(me, "cart_set", l.id, 0), "เอาออกแล้ว")}>Remove</button>
                  </span>
                </div>
                <span>{baht(l.price_satang * l.qty)}</span>
              </div>
            ))}
          </Card>
        ))}
      </div>
      <Card title="Total" sub={list.length > 1 ? `จ่ายครั้งเดียว แยกเป็น ${list.length} ออเดอร์` : undefined}>
        <p className="big">{baht(total)}</p>
        <div className="acts stick"><Btn disabled={blocked} onClick={() => go("checkout")}>Checkout</Btn></div>
      </Card>
    </div>
  );
}

function Checkout() {
  const { m, me, act, go } = useApp();
  const { rows, list, total } = useCart();
  const [request] = useState(() => crypto.randomUUID());
  const [f, setF] = useState({ name: "Mina T.", phone: "0812345678", address: "99/1 ถนนตัวอย่าง แขวงทดสอบ กรุงเทพฯ 10110" });
  if (!rows) return null;
  if (!rows.length) return <Empty text="ตะกร้ายังว่าง" action={<Btn onClick={() => go("")}>Browse works</Btn>} />;
  const parcel = list.some((g) => !g.digital);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <>
      <Back to="cart" label="Cart" />
      <div className="two wide">
        {parcel ? (
          <Card title="Ship to" sub="ตัวอย่างที่อยู่ อย่าใส่ข้อมูลจริงในพรีวิว">
            <Field label="Name"><input value={f.name} onChange={set("name")} autoComplete="off" /></Field>
            <Field label="Phone"><input value={f.phone} onChange={set("phone")} inputMode="tel" autoComplete="off" /></Field>
            <Field label="Address"><textarea rows={3} value={f.address} onChange={set("address")} autoComplete="off" /></Field>
          </Card>
        ) : <Card title="Digital only" sub="ไม่ต้องใส่ที่อยู่ ดาวน์โหลดได้ทันทีหลังจ่าย" />}
        <Card title="Pay with PromptPay">
          <KV rows={[...list.map((g) => [g.digital ? `${g.shop} · files` : g.shop, `${baht(g.goods)}${g.ship ? ` + ส่ง ${baht(g.ship)}` : ""}`] as [string, string]), ["Total", <b>{baht(total)}</b>]]} />
          <p className="th">เราพักเงินไว้จนกว่าคุณจะได้ของ</p>
          <div className="acts stick">
            <Btn onClick={async () => {
              let id = "";
              if (await act(async () => { id = await m.call(me, "checkout_start", request, f.name, f.phone, f.address); })) go(`pay/${id}`);
            }}>Pay {baht(total)}</Btn>
          </div>
        </Card>
      </div>
    </>
  );
}

function Pay({ id }: { id: string }) {
  const { m, me, act, go, now } = useApp();
  const c = useRows("select * from checkouts where id = $1", [id])?.[0];
  const n = useRows("select count(*)::int n from orders where checkout_id = $1", [id])?.[0]?.n;
  if (!c) return null;
  if (c.status === "paid")
    return <Empty text={`จ่ายสำเร็จ แยกเป็น ${n} ออเดอร์ตามศิลปินให้แล้ว`} action={<Btn onClick={() => go("orders")}>View orders</Btn>} />;
  const late = c.status !== "pending";
  const mins = Math.max(0, Math.ceil((+new Date(c.expires_at) - +now) / 60000));
  return (
    <div className="narrow">
      <Card title={late ? "Time is up" : "Scan to pay"} sub={late ? "QR หมดเวลา งานกลับไปขายแล้ว ของในตะกร้ายังอยู่" : `จองงานให้คุณ ${mins} นาที`}>
        {!late && <div className="qr" aria-label="QR จำลอง"><span>QR จำลอง<br />สแกนจ่ายจริงไม่ได้</span></div>}
        <p className="big">{baht(c.total_satang)}</p>
        <div className="acts">
          {late ? <Btn onClick={() => go("cart")}>Back to cart</Btn> : <>
            <Btn kind="line" onClick={async () => { if (await act(() => m.call(me, "checkout_cancel", id))) go("cart"); }}>Cancel</Btn>
            <Btn onClick={() => act(() => m.pay(id), "จ่ายสำเร็จ (จำลอง)")}>Simulate payment</Btn>
          </>}
        </div>
        {late && <button type="button" className="link" onClick={() => act(() => m.pay(id), "จำลองเงินเข้าช้าแล้ว")}>ลองเคสเงินเข้าหลังหมดเวลา</button>}
      </Card>
    </div>
  );
}

const ORDER = `o.*, s.name shop, (select json_agg(json_build_object('id', i.id, 'title', i.title, 'image', i.image, 'kind', i.kind, 'qty', i.qty, 'unit', i.unit_satang) order by i.title) from order_items i where i.order_id = o.id) items`;
export const OrderRow = ({ o, who, to }: { o: Row; who: string; to: string }) => {
  const { go } = useApp();
  return (
    <button type="button" className="line order" onClick={() => go(to)}>
      <img src={o.items[0].image} alt="" />
      <div><b>{o.items.map((i: Row) => i.title).join(", ")}</b><small>{o.no} · {who}</small><Status s={o.status} /></div>
      <span>{baht(o.total_satang)}</span>
    </button>
  );
};

function Orders() {
  const { me, go } = useApp();
  const rows = useRows(`select ${ORDER} from orders o join shops s on s.id = o.shop_id where o.buyer_id = $1 and o.paid_at is not null order by o.no desc`, [me]);
  if (!rows) return null;
  if (!rows.length) return <Empty text="ยังไม่มีออเดอร์" action={<Btn onClick={() => go("")}>Browse works</Btn>} />;
  return <Card title="Your orders">{rows.map((o) => <OrderRow key={o.id} o={o} who={o.shop} to={`orders/${o.id}`} />)}</Card>;
}

/** Where the order is, for both sides. */
export function Track({ o }: { o: Row }) {
  const steps: [string, Date | null][] = o.digital
    ? [["Paid", o.paid_at], ["Download ready", o.paid_at], ["Completed", o.completed_at]]
    : [["Paid", o.paid_at], ["Shipped", o.shipped_at], ["Delivered", o.delivered_at], ["Received", o.received_at], ["Completed", o.completed_at]];
  if (["cancelled", "refunded"].includes(o.status)) return <p className="box">{CLOSED[o.closed_reason] ?? o.closed_reason}</p>;
  return <ol className="track">{steps.map(([l, t]) => <li key={l} className={t ? "done" : ""}><b>{l}</b><small>{t ? dayTime(t) : ""}</small></li>)}</ol>;
}
export const Money = ({ o, mine }: { o: Row; mine?: boolean }) => (
  <KV rows={[
    ["Works", baht(o.goods_satang)], ["Shipping", baht(o.shipping_satang)],
    ...(mine ? [["SAMECOR 10%", `−${baht(o.commission_satang)}`] as [string, string], ["You get", <b>{baht(o.net_satang)}</b>] as [string, any]] : [["Total", <b>{baht(o.total_satang)}</b>] as [string, any]]),
  ]} />
);
export const DisputeCard = ({ d }: { d: Row }) => (
  <Card title="Reported problem" sub={d.outcome ? `สรุปแล้ว ${day(d.resolved_at)}` : "เงินถูกพักไว้ เราจะสรุปภายใน 5 วันทำการ"}>
    <KV rows={[["Reason", REASONS[d.reason]], ["Buyer", d.detail], ["Artist", d.shop_reply || "ยังไม่ตอบ"], ...(d.outcome ? [["Decision", d.note] as [string, string]] : [])]} />
  </Card>
);

function OrderPage({ id }: { id: string }) {
  const { m, me, act, go, now, toast } = useApp();
  const o = useRows(`select ${ORDER} from orders o join shops s on s.id = o.shop_id where o.id = $1`, [id])?.[0];
  const d = useRows("select * from disputes where order_id = $1", [id])?.[0];
  const refund = useRows("select * from refunds where order_id = $1", [id])?.[0];
  const certs = useRows("select c.*, i.title from certificates c join order_items i on i.id = c.order_item_id where i.order_id = $1 and c.status <> 'void' order by i.title, edition_no", [id]);
  const reviewed = useRows("select r.order_item_id from reviews r join order_items i on i.id = r.order_item_id where i.order_id = $1", [id]);
  const [report, setReport] = useState(false);
  if (!o) return null;
  const overdue = o.ship_by && new Date(o.ship_by) < now;
  const canReport = ["shipped", "delivered", "received"].includes(o.status) && (!o.guard_until || new Date(o.guard_until) > now);
  return (
    <>
      <Back to="orders" label="Orders" />
      <div className="two wide">
        <div className="stack">
          <Card title={o.no} sub={STATUS[o.status][1]} side={<Status s={o.status} />}>
            <Track o={o} />
            {["paid", "preparing"].includes(o.status) && <p className="box">{overdue ? "ศิลปินส่งไม่ทันกำหนด คุณยกเลิกและรับเงินคืนเต็มจำนวนได้" : `ศิลปินต้องส่งภายใน ${day(o.ship_by)}`}</p>}
            {o.status === "delivered" && <p className="box">ตรวจของก่อนกดรับ ถ้าไม่กด ระบบจะรับให้เองใน 7 วัน แล้วยังแจ้งปัญหาได้อีก 3 วัน</p>}
            {o.status === "received" && <p className="box">แจ้งปัญหาได้ถึง {dayTime(o.guard_until)}</p>}
            {refund && <p className="box">คืนเงิน {baht(refund.amount_satang)} {refund.status === "sent" ? `แล้ว · อ้างอิง ${refund.reference}` : "กำลังดำเนินการ"}</p>}
            {o.tracking && <KV rows={[["Carrier", o.carrier], ["Tracking", o.tracking]]} />}
            <div className="acts">
              {canReport && <Btn kind="line" onClick={() => setReport(true)}>Report a problem</Btn>}
              {(o.status === "paid" || (o.status === "preparing" && overdue)) &&
                <Ask label="Cancel order" title="Cancel this order?" sub="เราจะคืนเงินให้เต็มจำนวน" run={() => m.call(me, "order_cancel", id)} done="ยกเลิกแล้ว กำลังคืนเงิน" />}
              {["shipped", "delivered"].includes(o.status) &&
                <Ask kind="main" label="I received it" title="Received and all good?" sub="กดแล้วเงินจะเป็นของศิลปิน และแจ้งปัญหาย้อนหลังไม่ได้" run={() => m.call(me, "order_receive", id)} done="ขอบคุณ รับของเรียบร้อย" ok="Yes, received" />}
            </div>
          </Card>
          {d && <DisputeCard d={d} />}
          <Card title="Works">
            {o.items.map((i: Row) => (
              <div className="line" key={i.id}>
                <img src={i.image} alt="" />
                <div><b>{i.title}</b><small>{KIND[i.kind]}{i.qty > 1 && ` × ${i.qty}`}</small>
                  {i.kind === "digital" && o.money !== "refunded" && <button type="button" className="link" onClick={() => act(async () => toast(`พรีวิว: จะได้ไฟล์ ${await m.call(me, "file_for", i.id)}`))}>Download</button>}
                  {o.status === "completed" && !reviewed?.some((r) => r.order_item_id === i.id) && <Review item={i} />}
                </div>
                <span>{baht(i.unit * i.qty)}</span>
              </div>
            ))}
          </Card>
          {!!certs?.length && (
            <Card title="Certificates" sub="ใบรับรองใช้ได้เมื่อออเดอร์เสร็จสมบูรณ์">
              {certs.map((c) => (
                <button type="button" className="line order" key={c.id} onClick={() => go(`certificate/${c.code}`)}>
                  <div><b>{c.title} · No. {c.edition_no}</b><small>{c.code}</small></div><span className="tag">{c.status === "valid" ? "Valid" : "Pending"}</span>
                </button>
              ))}
            </Card>
          )}
        </div>
        <Card title="Payment"><Money o={o} /></Card>
      </div>
      {report && <Report o={o} onClose={() => setReport(false)} />}
    </>
  );
}

function Report({ o, onClose }: { o: Row; onClose: () => void }) {
  const { m, me, act } = useApp();
  const options = o.digital ? ["file_problem", "not_as_described"] : ["damaged", "not_as_described", "not_arrived", "changed_mind"];
  const [reason, setReason] = useState(options[0]);
  const [text, setText] = useState("");
  return (
    <Sheet title="Report a problem" sub="เงินจะถูกพักไว้จนกว่าเราจะสรุปผล" onClose={onClose}>
      <Field label="What happened"><select value={reason} onChange={(e) => setReason(e.target.value)}>{options.map((r) => <option key={r} value={r}>{REASONS[r]}</option>)}</select></Field>
      {reason === "changed_mind" && <p className="box">กรณีเปลี่ยนใจ คุณเป็นคนออกค่าส่งคืน</p>}
      <Field label="Details"><textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="เล่าสั้น ๆ ว่าเกิดอะไรขึ้น" /></Field>
      <div className="acts"><Btn kind="line" onClick={onClose}>Back</Btn>
        <Btn onClick={async () => { if (await act(() => m.call(me, "dispute_open", o.id, reason, text), "ส่งเรื่องแล้ว")) onClose(); }}>Send</Btn></div>
    </Sheet>
  );
}

function Review({ item }: { item: Row }) {
  const { m, me, act } = useApp();
  const [open, setOpen] = useState(false);
  const [stars, setStars] = useState(5);
  const [text, setText] = useState("");
  return (
    <>
      <button type="button" className="link" onClick={() => setOpen(true)}>Write a review</button>
      {open && (
        <Sheet title={item.title} sub="รีวิวจะแสดงในหน้างาน" onClose={() => setOpen(false)}>
          <span className="lab">Rating</span>
          <div className="chips">{[1, 2, 3, 4, 5].map((n) => <button type="button" key={n} aria-pressed={n === stars} onClick={() => setStars(n)}>{n}</button>)}</div>
          <Field label="Your words"><textarea rows={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} /></Field>
          <div className="acts"><Btn onClick={async () => { if (await act(() => m.call(me, "review_save", item.id, stars, text), "ลงรีวิวแล้ว")) setOpen(false); }}>Post</Btn></div>
        </Sheet>
      )}
    </>
  );
}

function Certificate({ code }: { code: string }) {
  const { m, go } = useApp();
  const [c, setC] = useState<Row | null | undefined>();
  // Asked as nobody: anyone with the code can check it.
  useEffect(() => void m.q(null, "select * from certificate_find($1)", [code]).then((r) => setC(r[0] ?? null)), [m, code]);
  if (c === undefined) return null;
  if (!c) return <Empty text="ไม่พบเลขใบรับรองนี้" action={<Btn onClick={() => go("")}>Back to shop</Btn>} />;
  return (
    <>
      <Back to="orders" label="Orders" />
      <div className="narrow"><Card title="Certificate of authenticity" sub={c.status === "valid" ? `ออกให้ ${day(c.issued_at)}` : c.status === "void" ? "ใบนี้ถูกยกเลิกแล้ว" : "จะใช้ได้เมื่อออเดอร์เสร็จสมบูรณ์"}>
        <img className="full" src={c.image} alt={c.title} />
        <KV rows={[["Title", c.title], ["Artist", c.artist], ["Edition", `No. ${c.edition_no}${c.edition_total ? ` of ${c.edition_total}` : ""}`], ["Code", c.code], ["Status", c.status === "valid" ? "Valid" : c.status === "void" ? "Void" : "Pending"]]} />
      </Card></div>
    </>
  );
}
