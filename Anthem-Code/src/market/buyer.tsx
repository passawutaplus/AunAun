import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useCart, useSetCart } from "./cart";
import { chatWithShop } from "./chat";
import { Docs } from "./docs";
import { MARKET_LINKS } from "./flag";
import type { Row } from "./market";
import { Lines, Parcel } from "./parcel";
import { Pay, Unpaid } from "./pay";
import { Rules } from "./rules";
import { Ask, Btn, Card, Empty, Field, Icon, KV, LoginFirst, Sheet, Status, useApp, useRows } from "./ui";
import { AI, baht, CLOSED, day, dayTime, grams, KIND, REASONS, STATUS } from "./words";

const left = (l: Row) => (l.edition_total == null ? Infinity : l.edition_total - l.sold);

/** The shop window and the way to paying. What comes after is in my.tsx. */
export function BuyerApp() {
  const { path } = useApp();
  switch (path[0]) {
    case "work": return <Work id={path[1]} />;
    case "shop": return <ShopPage id={path[1]} />;
    case "cart": return <Cart />;
    case "checkout": return <Checkout />;
    case "rules": return <Rules />;
    case "pay": return <Pay id={path[1]} />;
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

type Find = { kind: string; shop: string; price: string; sort: string; words: string; sold: boolean };
const ALL: Find = { kind: "", shop: "", price: "", sort: "new", words: "", sold: false };
/** Label and range in baht. */
const PRICES: Record<string, [string, number, number]> = { a: ["Under ฿1,000", 0, 1000], b: ["฿1,000 – 3,000", 1000, 3000], c: ["฿3,000 and up", 3000, Infinity] };

const inPrice = (l: Row, price: string) => {
  if (!price) return true;
  const [, from, to] = PRICES[price];
  const cost = l.price_satang / 100;
  return cost >= from && cost < to;
};

/** The same choices twice: a column beside the works on computers, a sheet on phones. */
function Filters({ f, set, rows }: { f: Find; set: (f: Find) => void; rows: Row[] }) {
  const shops = [...new Map(rows.map((l) => [l.shop_id, l.shop])).entries()];
  const pick = (title: string, key: "kind" | "shop" | "price", options: [string, string, number][]) => (
    <fieldset className="pick">
      <legend>{title}</legend>
      {([["", "All", rows.length], ...options] as [string, string, number][]).map(([k, l, n]) => (
        <button type="button" key={k} aria-pressed={f[key] === k} onClick={() => set({ ...f, [key]: k })}>{l}<small>{n}</small></button>
      ))}
    </fieldset>
  );
  return (
    <>
      {pick("Type", "kind", Object.entries(KIND).map(([k, l]) => [k, l, rows.filter((r) => r.kind === k).length]))}
      {pick("Price", "price", Object.entries(PRICES).map(([k, [l]]) => [k, l, rows.filter((r) => inPrice(r, k)).length]))}
      {pick("Artist", "shop", shops.map(([k, l]) => [k, l, rows.filter((r) => r.shop_id === k).length]))}
      <label className="check"><input type="checkbox" checked={f.sold} onChange={(e) => set({ ...f, sold: e.target.checked })} />Hide sold works</label>
    </>
  );
}

/** What was picked, for coming back from a work. */
let kept = ALL;

function Shop() {
  const [f, setF] = useState(kept);
  const set = (next: Find) => { kept = next; setF(next); };
  const [open, setOpen] = useState(false);
  const rows = useRows("shopWindow");
  if (!rows) return null;
  const words = f.words.trim().toLowerCase();
  const shown = rows
    .filter((l) => (!f.kind || l.kind === f.kind) && (!f.shop || l.shop_id === f.shop) && inPrice(l, f.price) && (!f.sold || left(l) > 0) && (!words || `${l.title} ${l.shop} ${l.medium}`.toLowerCase().includes(words)))
    .sort((a, b) => (f.sort === "low" ? a.price_satang - b.price_satang : f.sort === "high" ? b.price_satang - a.price_satang : 0));
  const more = [f.shop, f.price, f.sold].filter(Boolean).length;
  return (
    <div className="lay shop">
      <aside className="side filter-side" aria-label="Filters"><Filters f={f} set={set} rows={rows} /></aside>
      <div>
        <div className="filters">
          <input type="search" aria-label="Search" placeholder="Search works or artists" value={f.words} onChange={(e) => set({ ...f, words: e.target.value })} />
          <div className="chips">
            <button type="button" className="phone" aria-pressed={!!more} onClick={() => setOpen(true)}><Icon name="filter" />Filters{!!more && ` · ${more}`}</button>
            {[["", "All"], ...Object.entries(KIND)].map(([k, l]) => <button type="button" className="phone" key={k} aria-pressed={f.kind === k} onClick={() => set({ ...f, kind: k })}>{l}</button>)}
            <span className="found">{shown.length} works</span>
            <select aria-label="Sort" value={f.sort} onChange={(e) => set({ ...f, sort: e.target.value })}>
              <option value="new">Newest</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option>
            </select>
          </div>
        </div>
        <section className="card">{shown.length ? <Grid rows={shown} /> : <Empty text="ไม่พบงานที่ตรงกับที่ค้นหา" action={<Btn kind="line" onClick={() => set(ALL)}>Show all</Btn>} />}</section>
      </div>
      {open && <Sheet title="Filters" onClose={() => setOpen(false)}><Filters f={f} set={set} rows={rows} /><div className="acts"><Btn kind="line" onClick={() => set({ ...ALL, words: f.words, sort: f.sort })}>Clear</Btn><Btn onClick={() => setOpen(false)}>Show {shown.length} works</Btn></div></Sheet>}
    </div>
  );
}

function Work({ id }: { id: string }) {
  const { me, act, go, login } = useApp();
  const setCart = useSetCart();
  const [zoom, setZoom] = useState(false);
  const rows = useRows("work", [id]);
  const reviews = useRows("reviewsOfWork", [id]);
  const waiting = useRows(me ? "openCheckout" : null, [me])?.[0];
  const inCart = useCart().rows?.some((x) => x.id === id);
  if (!rows) return null;
  const l = rows[0];
  if (!l) return <Empty text="ไม่พบงานชิ้นนี้" action={<Btn onClick={() => go("")}>Back to shop</Btn>} />;
  const mine = !!waiting?.listings?.includes(id);
  const gone = left(l) <= 0;
  const busy = !gone && l.edition_total != null && left(l) - l.reserved <= 0;
  const digital = l.kind === "digital";
  return (
    <>
      <Back to="" label="Shop" />
      <div className="two art">
        <button type="button" className="hero" aria-label="Zoom" onClick={() => setZoom(true)}><img src={l.image} alt={l.title} /></button>
        {zoom && <Sheet title={l.title} onClose={() => setZoom(false)}><img className="full" src={l.image} alt={l.title} /></Sheet>}
        <div className="stack">
          <Card>
            <h1>{l.title}</h1>
            <button type="button" className="link" onClick={() => go(`shop/${l.shop_id}`)}>{l.shop}</button>
            <p className="big">{baht(l.price_satang)}</p>
            {l.story && <p>{l.story}</p>}
            {l.away && <p className="box">ร้านพักร้อนถึง {day(l.vacation_until)} ซื้อได้หลังร้านเปิด{l.vacation_note && ` · ${l.vacation_note}`}</p>}
            {mine ? <Unpaid /> : busy && <p className="box">มีคนกำลังจ่ายเงินอยู่ ถ้าไม่สำเร็จงานจะกลับมาใน 30 นาที</p>}
            <div className="acts stick">
              {gone ? <Btn disabled>Sold</Btn> : inCart ? <Btn onClick={() => go("cart")}>In your cart · View</Btn> : (
                <Btn disabled={l.away || busy || l.shop_id === me} onClick={() => act(() => setCart(l, 1), "ใส่ตะกร้าแล้ว")}>{l.shop_id === me ? "Your own work" : "Add to cart"}</Btn>
              )}
            </div>
            <div className="asks">
              {l.shop_id !== me && <Btn kind="line" onClick={() => (me ? go(chatWithShop(l.shop_id, l.id)) : login(chatWithShop(l.shop_id, l.id)))}>Ask the artist</Btn>}
              {l.post && <Link className="link" to={`/showcase/${l.post}`}>See the post on SAMECOR</Link>}
            </div>
          </Card>
          <Card title="Details">
            <KV rows={[
              ["Type", KIND[l.kind]], ["Medium", l.medium], ...(l.size ? [["Size", l.size] as [string, string]] : []),
              ["Edition", l.kind === "original" ? "1 of 1" : l.edition_total ? `${l.edition_total} copies · ${Math.max(0, left(l))} left` : "Open"],
              ["AI", AI[l.ai_use]],
              ["Shipping", digital ? "ดาวน์โหลดทันทีหลังจ่าย" : `${baht(l.shipping_satang)} · ส่งใน 5 วันทำการ`],
              ...(!digital && l.shipping_extra_satang != null ? [["Each extra piece", `+${baht(l.shipping_extra_satang)} เมื่อส่งรวมกล่อง`] as [string, string]] : []),
              ...(l.weight_g || l.parcel ? [["Packed", [l.weight_g && grams(l.weight_g), l.parcel].filter(Boolean).join(" · ")] as [string, string]] : []),
              ...(digital ? [] : [["Certificate", "ใบรับรองความแท้พร้อมเลขตรวจสอบ"] as [string, string]]),
            ]} />
          </Card>
          <Card title="Buyer protection" sub="เราพักเงินไว้ จนกว่าคุณจะได้ของ">
            <ul className="plain">
              <li>{digital ? "ไฟล์มีปัญหา แจ้งได้ภายใน 3 วัน" : "ของแตก ไม่ตรงปก หรือไม่ถึง แจ้งก่อนกดรับ เราช่วยดูให้"}</li>
              <li>ศิลปินทุกคนยืนยันตัวตนกับเราแล้ว</li>
              <li><button type="button" className="link" onClick={() => go("rules")}>How it works</button> การส่ง การรับของ และการคืนเงิน</li>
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
  const { me, go, login } = useApp();
  const shop = useRows("shop", [id])?.[0];
  const rows = useRows("worksOfShop", [id]);
  if (!shop || !rows) return null;
  return (
    <>
      <Back to="" label="Shop" />
      <Card>
        <h1>{shop.name}</h1><p>{shop.bio}</p><p className="th">ยืนยันตัวตนแล้ว</p>
        <div className="acts start">
          {id !== me && <Btn kind="line" onClick={() => (me ? go(chatWithShop(id)) : login(chatWithShop(id)))}>Message</Btn>}
          {shop.profile && <Link className="btn ghost" to={`/@${shop.profile}`}>Profile @{shop.profile}</Link>}
        </div>
        {shop.away && <p className="box">พักร้อนถึง {day(shop.vacation_until)}{shop.vacation_note && ` · ${shop.vacation_note}`}</p>}
        <Grid rows={rows} />
      </Card>
    </>
  );
}

function Cart() {
  const { me, act, go, login } = useApp();
  const setCart = useSetCart();
  const { rows, list, goods, ship } = useCart();
  if (!rows) return null;
  if (!rows.length) return <><Unpaid /><Empty text="ตะกร้ายังว่าง เลือกงานที่ชอบก่อนนะ" action={<Btn onClick={() => go("")}>Browse works</Btn>} /></>;
  const blocked = rows.some((l) => l.away || l.status !== "active" || left(l) < l.qty);
  return (
    <div className="two wide">
      <div className="stack">
        <Unpaid />
        {list.map((g) => (
          <Card key={g.items[0].id} title={g.shop} sub={g.digital ? "ไฟล์ดาวน์โหลด" : `ส่งรวมพัสดุเดียว ค่าส่ง ${baht(g.ship)}`}>
            {g.items.map((l) => (
              <div className="line" key={l.id}>
                <img src={l.image} alt="" />
                <div><b>{l.title}</b><small>{l.size || KIND[l.kind]}</small>
                  {!g.digital && <small>ค่าส่ง {baht(l.ship)}{l.weight_g && ` · ${grams(l.weight_g * l.qty)}`}</small>}
                  {l.away && <small className="warn">ร้านพักร้อนถึง {day(l.vacation_until)}</small>}
                  {left(l) < l.qty && <small className="warn">เหลือไม่พอ</small>}
                  <span className="qty">
                    {l.kind === "print" && <>
                      <button type="button" aria-label={`Less ${l.title}`} disabled={l.qty < 2} onClick={() => act(() => setCart(l, l.qty - 1))}>−</button>
                      <span>{l.qty}</span>
                      <button type="button" aria-label={`More ${l.title}`} disabled={l.qty >= 20} onClick={() => act(() => setCart(l, l.qty + 1))}>+</button>
                    </>}
                    <button type="button" className="link" onClick={() => act(() => setCart(l, 0), "เอาออกแล้ว")}>Remove</button>
                  </span>
                </div>
                <span>{baht(l.price_satang * l.qty)}</span>
              </div>
            ))}
          </Card>
        ))}
      </div>
      <Card title="Total" sub={list.length > 1 ? `จ่ายครั้งเดียว แยกเป็น ${list.length} ออเดอร์` : undefined}>
        <KV rows={[["Works", baht(goods)], ["Shipping", ship ? baht(ship) : "–"]]} />
        <p className="big">{baht(goods + ship)}</p>
        {!me && <p className="th">เลือกงานเก็บไว้ได้เลย ล็อกอินตอนจะจ่าย ของในตะกร้าไม่หาย</p>}
        <div className="acts stick"><Btn disabled={blocked} onClick={() => (me ? go("checkout") : login(`${MARKET_LINKS.shop}/checkout`))}>{me ? "Checkout" : "Log in to pay"}</Btn></div>
      </Card>
    </div>
  );
}

function Checkout() {
  const { me } = useApp();
  const last = useRows(me ? "lastAddress" : null, [me]);
  if (!me) return <LoginFirst title="Log in to pay" text="ของในตะกร้ายังอยู่ ล็อกอินแล้วไปจ่ายต่อได้เลย" />;
  return last && <CheckoutForm last={last[0]} />;
}

function CheckoutForm({ last }: { last?: Row }) {
  const { m, me, act, go } = useApp();
  const { rows, list, goods, ship } = useCart();
  const total = goods + ship;
  const [request] = useState(() => crypto.randomUUID());
  const [f, setF] = useState({ name: last?.ship_name ?? "Mina T.", phone: last?.ship_phone ?? "0812345678", address: last?.ship_address ?? "99/1 ถนนตัวอย่าง แขวงทดสอบ กรุงเทพฯ 10110" });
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
          {list.map((g) => (
            <div key={g.items[0].id} className="sum">
              <b>{g.shop}{g.digital && " · files"}</b>
              <KV rows={[...g.items.map((l) => [`${l.title}${l.qty > 1 ? ` × ${l.qty}` : ""}`, baht(l.price_satang * l.qty)] as [string, string]), ...(g.digital ? [] : [["Shipping", baht(g.ship)] as [string, string]])]} />
            </div>
          ))}
          <KV rows={[["Works", baht(goods)], ["Shipping", ship ? baht(ship) : "–"], ["Total", <b>{baht(total)}</b>]]} />
          <p className="th">เราพักเงินไว้จนกว่าคุณจะได้ของ ถ้าของถึงแล้วไม่กดรับ ระบบรับให้เองใน 7 วัน <button type="button" className="link" onClick={() => go("rules")}>How it works</button></p>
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

export const OrderRow = ({ o, who, to }: { o: Row; who: string; to: string }) => {
  const { go } = useApp();
  return (
    <button type="button" className="line order row" onClick={() => go(to)}>
      <img src={o.items[0].image} alt="" />
      <div><b>{o.items.map((i: Row) => i.title).join(", ")}</b><small>{o.no} · {who}</small></div>
      <small className="when">{o.paid_at && day(o.paid_at)}</small>
      <Status s={o.status} />
      <span>{baht(o.total_satang)}</span>
    </button>
  );
};
/** A list of orders. Computers show it as a table, so it gets a head there. */
export const OrderTable = ({ children }: { children: React.ReactNode }) => (
  <div className="orders"><div className="cols" aria-hidden="true"><span>Work</span><span>Paid</span><span>Status</span><span>Total</span></div>{children}</div>
);

/** Where the order is, for both sides. */
export function Track({ o }: { o: Row }) {
  const steps: [string, Date | null][] = o.digital
    ? [["Paid", o.paid_at], ["Download ready", o.paid_at], ["Completed", o.completed_at]]
    : [["Paid", o.paid_at], ["Shipped", o.shipped_at], ["Delivered", o.delivered_at], ["Received", o.received_at], ["Completed", o.completed_at]];
  if (["cancelled", "refunded"].includes(o.status)) return <p className="box">{CLOSED[o.closed_reason] ?? o.closed_reason}</p>;
  return <ol className="track">{steps.map(([l, t]) => <li key={l} className={t ? "done" : ""}><b>{l}</b><small>{t ? dayTime(t) : ""}</small></li>)}</ol>;
}
export const Money = ({ o, mine }: { o: Row; mine?: boolean }) => mine && o.money === "refunded" ? <p>คืนเงินให้ลูกค้าทั้งหมด ออเดอร์นี้ไม่มียอดเข้ากระเป๋า</p> : (
  <KV rows={[
    ["Works", baht(o.goods_satang)], ["Shipping", baht(o.shipping_satang)],
    ...(mine ? [["SAMECOR 10%", `−${baht(o.commission_satang)}`] as [string, string], ["You get", <b>{baht(o.net_satang)}</b>] as [string, any]] : [["Total", <b>{baht(o.total_satang)}</b>] as [string, any]]),
  ]} />
);
export const DisputeCard = ({ d }: { d: Row }) => (
  <Card title="Reported problem" sub={d.outcome ? `สรุปแล้ว ${day(d.resolved_at)}` : "เงินถูกพักไว้ เราจะสรุปภายใน 5 วันทำการ"}>
    <KV rows={[["Reason", REASONS[d.reason]], ["Buyer", d.detail], ["Artist", d.shop_reply || "ยังไม่ตอบ"], ...(d.outcome ? [["Decision", d.outcome === "release" ? "จ่ายให้ศิลปิน ไม่คืนเงิน" : "คืนเงินให้ผู้ซื้อเต็มจำนวน"], ["Why", d.note]] as [string, string][] : [])]} />
  </Card>
);

export function OrderPage({ id }: { id: string }) {
  const { m, me, act, go, now, toast } = useApp();
  const o = useRows("buyerOrder", [id])?.[0];
  const d = useRows("disputeOf", [id])?.[0];
  const refund = useRows("refundOf", [id])?.[0];
  const to = useRows(o && !o.digital ? "shipTo" : null, [id])?.[0];
  const certs = useRows("certificatesOf", [id]);
  const reviewed = useRows("reviewedIn", [id]);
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
            {o.status === "shipped" && <p className="box">ของอยู่กับขนส่ง ดูสถานะด้วยเลขพัสดุด้านล่าง พอของถึงมือแล้วค่อยกดรับ</p>}
            <div className="acts">
              {canReport && <Btn kind="line" onClick={() => setReport(true)}>Report a problem</Btn>}
              {(o.status === "paid" || (o.status === "preparing" && overdue)) &&
                <Ask label="Cancel order" title="Cancel this order?" sub="เราจะคืนเงินให้เต็มจำนวน" run={() => m.call(me, "order_cancel", id)} done="ยกเลิกแล้ว กำลังคืนเงิน" />}
              {["shipped", "delivered"].includes(o.status) &&
                <Ask kind={o.status === "delivered" ? "main" : "line"} label={o.status === "delivered" ? "Confirm received" : "It arrived"} title="Received and all good?" sub="กดแล้วเงินจะเป็นของศิลปิน และแจ้งปัญหาย้อนหลังไม่ได้" run={() => m.call(me, "order_receive", id)} done="ขอบคุณ รับของเรียบร้อย" ok="Yes, received" />}
            </div>
          </Card>
          <Parcel o={o} />
          {d && <DisputeCard d={d} />}
          <Card title="Works">
            <Lines items={o.items} extra={(i) => <>
              {i.kind === "digital" && o.money !== "refunded" && <button type="button" className="link" onClick={() => act(async () => toast(`พรีวิว: จะได้ไฟล์ ${await m.call(me, "file_for", i.id)}`))}>Download</button>}
              {o.status === "completed" && !reviewed?.some((r) => r.order_item_id === i.id) && <Review item={i} />}
            </>} />
          </Card>
          <Docs name="orderDocs" args={[id, me]} title="Receipts" sub="ส่งให้ทางอีเมลด้วย" />
          {!!certs?.length && (
            <Card title="Certificates" sub="ใบรับรองใช้ได้เมื่อออเดอร์เสร็จสมบูรณ์">
              {certs.map((c) => (
                <button type="button" className="line order" key={c.id} onClick={() => go(`${MARKET_LINKS.shop}/certificate/${c.code}`)}>
                  <div><b>{c.title} · No. {c.edition_no}</b><small>{c.code}</small></div><span className="tag">{c.status === "valid" ? "Valid" : "Pending"}</span>
                </button>
              ))}
            </Card>
          )}
        </div>
        <div className="stack">
          <Card title="Payment"><Money o={o} /><div className="acts"><Btn kind="line" onClick={() => go(chatWithShop(o.shop_id))}>Message {o.shop}</Btn></div></Card>
          {to && <Card title="Ship to" sub={["paid", "preparing"].includes(o.status) ? "ที่อยู่ผิด ทักร้านก่อนของออก" : undefined}><KV rows={[["Name", to.name], ["Phone", to.phone], ["Address", to.address]]} /></Card>}
        </div>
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

export function Certificates() {
  const { me, go } = useApp();
  const rows = useRows("myCertificates", [me]);
  if (!rows) return null;
  return (
    <Card title="Certificates" sub="ใบรับรองความแท้ ใช้ได้เมื่อออเดอร์เสร็จสมบูรณ์">
      {rows.map((c) => (
        <button type="button" className="line order" key={c.code} onClick={() => go(`${MARKET_LINKS.shop}/certificate/${c.code}`)}>
          <img src={c.image} alt="" /><div><b>{c.title} · No. {c.edition_no}</b><small>{c.code}</small></div><span className="tag">{c.status === "valid" ? "Valid" : "Pending"}</span>
        </button>
      ))}
      {!rows.length && <p className="th">ยังไม่มีใบรับรอง จะได้พร้อมงานต้นฉบับและพริ้นท์ทุกชิ้น</p>}
    </Card>
  );
}

function Certificate({ code }: { code: string }) {
  const { m, me, go } = useApp();
  const [c, setC] = useState<Row | null | undefined>();
  // Asked as nobody: anyone with the code can check it.
  useEffect(() => void m.q(null, "certificateFind", [code]).then((r) => setC(r[0] ?? null)), [m, code]);
  if (c === undefined) return null;
  if (!c) return <Empty text="ไม่พบเลขใบรับรองนี้" action={<Btn onClick={() => go("")}>Back to shop</Btn>} />;
  return (
    <>
      {me ? <Back to={`${MARKET_LINKS.my}/certificates`} label="Certificates" /> : <Back to="" label="Shop" />}
      <div className="narrow"><Card title="Certificate of authenticity" sub={c.status === "valid" ? `ออกให้ ${day(c.issued_at)}` : c.status === "void" ? "ใบนี้ถูกยกเลิกแล้ว" : "จะใช้ได้เมื่อออเดอร์เสร็จสมบูรณ์"}>
        <img className="full" src={c.image} alt={c.title} />
        <KV rows={[["Title", c.title], ["Artist", c.artist], ["Edition", `No. ${c.edition_no}${c.edition_total ? ` of ${c.edition_total}` : ""}`], ["Code", c.code], ["Status", c.status === "valid" ? "Valid" : c.status === "void" ? "Void" : "Pending"]]} />
      </Card></div>
    </>
  );
}
