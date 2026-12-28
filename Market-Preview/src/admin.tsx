import { useState } from "react";
import { Back, DisputeCard, Money, OrderRow, Track } from "./buyer";
import type { Row } from "./market";
import { WHO } from "./seed";
import { Ask, Btn, Card, Field, KV, Sheet, Status, useApp, useRows } from "./ui";
import { ACCOUNTS, baht, day, dayTime, KIND, STATUS } from "./words";

const ORDER = `o.*, s.name shop, p.name buyer, (select json_agg(json_build_object('id', i.id, 'title', i.title, 'image', i.image, 'kind', i.kind, 'qty', i.qty, 'unit', i.unit_satang) order by i.title) from order_items i where i.order_id = o.id) items`;
const FROM = "from orders o join shops s on s.id = o.shop_id join people p on p.id = o.buyer_id";

export function AdminApp() {
  const { path } = useApp();
  if (path[0] === "orders") return path[1] ? <AdminOrder id={path[1]} /> : <AdminOrders />;
  if (path[0] === "shops") return <Shops />;
  if (path[0] === "books") return <Books />;
  return <Todo />;
}

function Todo() {
  const { m, me, now } = useApp();
  const payouts = useRows("select p.*, s.name shop from payouts p join shops s on s.id = p.shop_id where p.status = 'requested' order by due_at");
  const refunds = useRows("select r.*, o.no, b.name buyer from refunds r join orders o on o.id = r.order_id join people b on b.id = o.buyer_id where r.status = 'pending' order by r.created_at");
  const disputes = useRows(`select ${ORDER} ${FROM} where o.status = 'disputed' order by o.no`);
  const reviews = useRows("select s.*, b.bank_name, b.account_name, b.account_last4 from shops s join shop_private b on b.shop_id = s.id where s.status = 'in_review'");
  const late = useRows(`select ${ORDER} ${FROM} where (o.status in ('paid', 'preparing') and o.ship_by < clock()) or (o.status = 'shipped' and o.shipped_at < clock() - interval '14 days') order by o.no`);
  if (!payouts || !refunds || !disputes || !reviews || !late) return null;
  const none = ![payouts, refunds, disputes, reviews, late].some((x) => x.length);
  return (
    <div className="stack">
      <section className="card three">
        {([["Payouts", payouts], ["Refunds", refunds], ["Problems", disputes]] as [string, Row[]][]).map(([l, r]) => <div key={l}><b>{r.length}</b><small>{l}</small></div>)}
      </section>
      {none && <Card><p className="th">ไม่มีงานค้าง ลองสลับเป็น Buyer แล้วซื้องานดู</p></Card>}
      {!!payouts.length && <Card title="Send to artists" sub="โอนจากแอปธนาคาร แล้วใส่เลขอ้างอิง">{payouts.map((p) => (
        <div className="line" key={p.id}><div><b>{p.shop} · {baht(p.amount_satang)}</b><small>{p.bank_label}</small><small className={new Date(p.due_at) < now ? "warn" : ""}>ภายใน {dayTime(p.due_at)}</small>
          <span className="acts"><Ask label="Return" title="Return to wallet?" sub="เงินกลับเข้ากระเป๋าศิลปิน" field="Reason" run={(t) => m.call(me, "payout_close", p.id, false, t)} done="คืนเข้ากระเป๋าแล้ว" />
            <Ask kind="main" label="Transferred" title={`Sent ${baht(p.amount_satang)}?`} sub={p.bank_label} field="Bank reference" run={(t) => m.call(me, "payout_close", p.id, true, t)} done="บันทึกการโอนแล้ว" /></span></div></div>
      ))}</Card>}
      {!!refunds.length && <Card title="Refund buyers">{refunds.map((r) => (
        <div className="line" key={r.id}><div><b>{r.buyer} · {baht(r.amount_satang)}</b><small>{r.no}</small>
          <span className="acts"><Ask kind="main" label="Refunded" title={`Refunded ${baht(r.amount_satang)}?`} field="Reference" run={(t) => m.call(me, "refund_sent", r.id, t)} done="บันทึกการคืนเงินแล้ว" /></span></div></div>
      ))}</Card>}
      {!!disputes.length && <Card title="Problems to decide">{disputes.map((o) => <OrderRow key={o.id} o={o} who={`${o.buyer} → ${o.shop}`} to={`orders/${o.id}`} />)}</Card>}
      {!!reviews.length && <Card title="Shops to review">{reviews.map((s) => <ShopReview key={s.id} s={s} />)}</Card>}
      {!!late.length && <Card title="Stuck orders" sub="ส่งช้าหรือพัสดุเงียบเกิน 14 วัน">{late.map((o) => <OrderRow key={o.id} o={o} who={o.shop} to={`orders/${o.id}`} />)}</Card>}
    </div>
  );
}

const ShopReview = ({ s }: { s: Row }) => {
  const { m, me, act } = useApp();
  return (
    <div className="line"><div><b>{s.name}</b><small>{s.bank_name} ••{s.account_last4} {s.account_name}</small><small>{s.bio}</small>
      <span className="acts"><Ask label="Send back" title="Send back?" field="What to fix" run={(t) => m.call(me, "shop_decide", s.id, false, t)} done="ส่งกลับแล้ว" />
        <Btn onClick={() => act(() => m.call(me, "shop_decide", s.id, true, ""), "อนุมัติแล้ว")}>Approve</Btn></span></div></div>
  );
};

function AdminOrders() {
  const rows = useRows(`select ${ORDER} ${FROM} order by o.no desc limit 200`);
  if (!rows) return null;
  return <Card title="All orders">{rows.map((o) => <OrderRow key={o.id} o={o} who={`${o.buyer} → ${o.shop}`} to={`orders/${o.id}`} />)}{!rows.length && <p className="th">ยังไม่มีออเดอร์</p>}</Card>;
}

function AdminOrder({ id }: { id: string }) {
  const { m, me, act } = useApp();
  const o = useRows(`select ${ORDER} ${FROM} where o.id = $1`, [id])?.[0];
  const d = useRows("select * from disputes where order_id = $1", [id])?.[0];
  const [open, setOpen] = useState(false);
  if (!o) return null;
  return (
    <>
      <Back to="orders" label="Orders" />
      <div className="two wide">
        <div className="stack">
          <Card title={o.no} sub={STATUS[o.status][1]} side={<Status s={o.status} />}>
            {o.paid_at ? <Track o={o} /> : <p className="box">ยังไม่ได้จ่ายเงิน</p>}
            <KV rows={[["Buyer", o.buyer], ["Artist", o.shop], ...(o.tracking ? [["Tracking", `${o.carrier} ${o.tracking}`] as [string, string]] : []), ...(o.pack_proof ? [["Packing photo", o.pack_proof] as [string, string]] : [])]} />
            {o.status === "shipped" && <div className="acts"><Btn onClick={() => act(() => m.call(me, "order_delivered", id), "บันทึกว่าของถึงแล้ว")}>Mark delivered</Btn></div>}
          </Card>
          {d && <DisputeCard d={d} />}
          {d && !d.outcome && <Card title="Decide"><div className="acts"><Btn onClick={() => setOpen(true)}>Decide</Btn></div></Card>}
          <Card title="Works">{o.items.map((i: Row) => <div className="line" key={i.id}><img src={i.image} alt="" /><div><b>{i.title}</b><small>{KIND[i.kind]}{i.qty > 1 && ` × ${i.qty}`}</small></div><span>{baht(i.unit * i.qty)}</span></div>)}</Card>
        </div>
        <Card title="Money" sub={{ none: "ยังไม่มีเงินเข้า", held: "พักเงินไว้", released: "เข้ากระเป๋าศิลปินแล้ว", refunded: "คืนลูกค้า" }[o.money as string]}><Money o={o} /><KV rows={[["Our 10%", baht(o.commission_satang)], ["Artist gets", baht(o.net_satang)]]} /></Card>
      </div>
      {open && <Decide id={id} onClose={() => setOpen(false)} />}
    </>
  );
}

function Decide({ id, onClose }: { id: string; onClose: () => void }) {
  const { m, me, act } = useApp();
  const [pick, setPick] = useState("refund_returned");
  const [text, setText] = useState("");
  return (
    <Sheet title="Decide" sub="ทั้งสองฝ่ายจะเห็นเหตุผลที่คุณเขียน แก้ทีหลังไม่ได้" onClose={onClose}>
      <div className="roles">
        {[["refund_returned", "Refund, work came back", "คืนเงินเต็ม งานกลับไปขายได้"], ["refund_kept", "Refund, work is gone", "คืนเงินเต็ม ของเสียหายหรือสูญหาย"], ["release", "Pay the artist", "ปิดเรื่อง เงินเป็นของศิลปิน"]].map(([k, l, th]) => (
          <button type="button" key={k} aria-pressed={pick === k} onClick={() => setPick(k)}><b>{l}</b><small>{th}</small></button>
        ))}
      </div>
      <Field label="Reason"><textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} /></Field>
      <div className="acts"><Btn kind="line" onClick={onClose}>Back</Btn><Btn onClick={async () => { if (await act(() => m.call(me, "dispute_resolve", id, pick, text), "สรุปผลแล้ว")) onClose(); }}>Confirm</Btn></div>
    </Sheet>
  );
}

function Shops() {
  const { m, me, act } = useApp();
  const shops = useRows("select s.*, on_vacation(s.id) away, (select count(*)::int from listings l where l.shop_id = s.id and l.status = 'active') works from shops s order by s.name");
  const works = useRows("select l.id, l.title, l.image, l.status, s.name shop, l.price_satang from listings l join shops s on s.id = l.shop_id where l.status <> 'removed' order by s.name, l.title");
  const guests = useRows("select * from people p where role = 'member' and id <> $1 and not exists (select 1 from shops where id = p.id)", [WHO.admin]);
  if (!shops || !works || !guests) return null;
  return (
    <div className="stack">
      <Card title="Shops">
        {shops.map((s) => (
          <div className="line" key={s.id}><div><b>{s.name}</b><small>{{ invited: "เชิญแล้ว รอกรอกข้อมูล", in_review: "รอตรวจ", approved: `เปิดขาย · ${s.works} งาน`, suspended: "ถูกพัก" }[s.status as string]}{s.away && ` · พักร้อนถึง ${day(s.vacation_until)}`}</small></div>
            {s.status === "approved" && <Ask label="Suspend" title={`Suspend ${s.name}?`} sub="งานหายจากหน้าร้าน และถอนเงินไม่ได้" run={() => m.call(me, "shop_suspend", s.id, true)} done="พักร้านแล้ว" />}
            {s.status === "suspended" && <Btn kind="line" onClick={() => act(() => m.call(me, "shop_suspend", s.id, false), "เปิดร้านแล้ว")}>Restore</Btn>}</div>
        ))}
        {guests.map((g) => <div className="line" key={g.id}><div><b>{g.name}</b><small>ยังไม่มีร้าน</small></div><Btn kind="line" onClick={() => act(() => m.call(me, "shop_invite", g.id), "เชิญแล้ว")}>Invite</Btn></div>)}
      </Card>
      <Card title="Works on sale" sub="นำออกได้ถ้าละเมิดลิขสิทธิ์หรือผิดกติกา">
        {works.map((l) => <div className="line" key={l.id}><img src={l.image} alt="" /><div><b>{l.title}</b><small>{l.shop} · {baht(l.price_satang)}</small></div>
          <Ask label="Remove" title={`Remove ${l.title}?`} sub="ศิลปินจะเห็นเหตุผล" field="Reason" run={(t) => m.call(me, "listing_remove", l.id, t || "ผิดกติกา")} done="นำออกแล้ว" /></div>)}
      </Card>
    </div>
  );
}

function Books() {
  const { m, me } = useApp();
  const sums = useRows("select account, sum(amount_satang)::int n from ledger group by 1");
  const bad = useRows("select * from books_check()");
  const last = useRows("select txn, kind, min(at) at, json_agg(json_build_array(account, amount_satang) order by id) lines from ledger group by txn, kind order by max(id) desc limit 25");
  if (!sums || !bad || !last) return null;
  const of = (a: string) => sums.find((s) => s.account === a)?.n ?? 0;
  const name = (a: string) => ACCOUNTS.find((x) => x[0] === a)![1];
  const asset = (a: string) => ["psp", "bank", "psp_fee"].includes(a);
  return (
    <div className="two wide">
      <Card title="Where the money is" sub={bad.length ? undefined : "ตรวจแล้ว ยอดตรงทุกบัญชี"}>
        {bad.map((b, i) => <p className="box warn" key={i}>{b.problem} {b.detail}</p>)}
        <ul className="acc">{ACCOUNTS.map(([a, l, th]) => <li key={a}><div><b>{l}</b><small>{th}</small></div><span>{baht(asset(a) ? of(a) : -of(a))}</span></li>)}</ul>
        <div className="acts"><Ask label="Add reserve" title="Add to the reserve" sub="บันทึกเงินที่คุณเติมเข้าบัญชี" field="Amount (THB)" run={(t) => m.call(me, "reserve_add", Math.round((Number(t) || 0) * 100))} done="เติมเงินสำรองแล้ว" /></div>
      </Card>
      <Card title="Latest entries">
        <ul className="notes">{last.map((t) => <li key={t.txn}><b>{t.kind.replace(/_/g, " ")}</b>{t.lines.map(([a, n]: [string, number], i: number) => <span key={i} className="entry"><span>{name(a)}</span><span>{n > 0 ? "+" : "−"}{baht(Math.abs(n))}</span></span>)}<small>{dayTime(t.at)}</small></li>)}</ul>
      </Card>
    </div>
  );
}
