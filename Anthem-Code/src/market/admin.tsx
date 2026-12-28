import { useState } from "react";
import { Talk } from "./chat";
import { Docs } from "./docs";
import { save, Tax, TestSlip } from "./tax";
import type { Row } from "./market";
import { Money, OrderRow, OrderTable, Problem, Track } from "./order";
import { Lines, Parcel } from "./parcel";
import { Pics } from "./photos";
import { Ask, Back, BackBtn, Btn, Card, Copy, Field, Icon, KV, Sheet, Status, useApp, useRows } from "./ui";
import { ACCOUNTS, baht, day, dayTime, KIND, statusLine, toSatang, tx } from "./words";

export function AdminApp() {
  const { path } = useApp();
  if (path[0] === "orders") return path[1] ? <AdminOrder id={path[1]} /> : <AdminOrders />;
  if (path[0] === "shops") return path[1] ? <ShopDetail id={path[1]} /> : <Shops />;
  if (path[0] === "books") return <Books />;
  if (path[0] === "tax") return <Tax />;
  if (path[0] === "receipts") return <Receipts />;
  return <Todo />;
}

/** One transfer to make: who, how much, the whole account number to copy, and by when. */
const Transfer = ({ who, amount, bank, account, holder, when, late, children }: { who: string; amount: number; bank: string; account: string; holder: string; when: string; late?: boolean; children: React.ReactNode }) => (
  <div className="transfer">
    <div><b>{who}</b><p className="big">{baht(amount)}</p><small className={late ? "warn" : ""}>{when}</small></div>
    <div>{account ? <><small>{bank}</small><Copy text={account} /><small>{holder}</small></> : <small>{tx("รอลูกค้าใส่เลขบัญชี เราถามไปแล้ว", "Waiting for their account number, we asked")}</small>}</div>
    <div className="acts">{children}</div>
  </div>
);

const lateBy = (o: Row, now: Date) => { const n = Math.max(1, Math.floor((+now - +new Date(o.status === "shipped" ? o.shipped_at : o.ship_by)) / 864e5)); return o.status === "shipped" ? tx(`ส่งไป ${n} วันแล้ว`, `shipped ${n} days ago`) : tx(`เลยกำหนด ${n} วัน`, `${n} ${n > 1 ? "days" : "day"} late`); };

function Todo() {
  const { m, me, go, now } = useApp();
  const payouts = useRows("payoutsTodo");
  const refunds = useRows("refundsTodo");
  const disputes = useRows("disputesTodo");
  const reviews = useRows("shopsTodo");
  const late = useRows("lateOrders");
  const reports = useRows("chatReports");
  const bank = useRows("balances")?.find((s) => s.account === "bank")?.n ?? 0;
  const v = useRows("sales")?.[0]?.v;
  if (!payouts || !refunds || !disputes || !reviews || !late || !reports || !v) return null;
  const none = ![payouts, refunds, disputes, reviews, late, reports].some((x) => x.length);
  const owe = [...payouts, ...refunds.filter((r) => r.to_account)].reduce((n, r) => n + r.amount_satang, 0);
  return (
    <div className="stack">
      <section className="card tiles six">
        {([["Payouts", payouts], ["Refunds", refunds], ["Problems", disputes], ["Shops to review", reviews], ["Stuck orders", late], ["Reports", reports]] as [string, Row[]][]).map(([l, r]) => <div key={l} className={r.length ? "" : "none"}><b>{r.length}</b><small>{l}</small></div>)}
      </section>
      {owe > bank && <div className="banner" role="alert"><span>{tx(`ต้องโอน ${baht(owe)} แต่บัญชีเรามี ${baht(bank)}`, `${baht(owe)} to send, ${baht(bank)} in our bank`)}<small>{tx("รอ Stripe โอนเข้า หรือเติมเงินสำรองใน Books", "Wait for Stripe, or add reserve in Books")}</small></span></div>}
      {none && <Card><p className="th">{tx("ไม่มีงานค้าง", "Nothing waiting")}</p></Card>}
      {!!payouts.length && <Card title="Send to artists" info="slip">{payouts.map((p) => (
        <Transfer key={p.id} who={p.shop} amount={p.amount_satang} bank={p.bank_label.split(" ••")[0]} account={p.account_no} holder={p.account_name} when={`${tx("ขอ", "Asked")} ${dayTime(p.requested_at)} · ${tx("โอนภายใน", "send by")} ${dayTime(p.due_at)}`} late={new Date(p.due_at) < now}>
          <Ask kind="main" label="Transferred" title={`Sent ${baht(p.amount_satang)}?`} sub={p.bank_label} field="Bank reference" least={4} run={(t) => m.call(me, "payout_close", p.id, true, t)} done={tx("บันทึกการโอนแล้ว", "Saved")} />
          <Ask label="Return" title="Return to wallet?" sub={tx("เงินกลับเข้ากระเป๋าศิลปิน และเขาเห็นเหตุผล", "Back to the artist's wallet, with your reason")} field="Reason" least={4} run={(t) => m.call(me, "payout_close", p.id, false, t)} done={tx("คืนเข้ากระเป๋าแล้ว", "Returned")} />
          <TestSlip amount={p.amount_satang} account={p.account_no} name={p.account_name} />
        </Transfer>
      ))}</Card>}
      {!!refunds.length && <Card title="Refund buyers" info="slip">{refunds.map((r) => (
        <Transfer key={r.id} who={`${r.buyer} · ${r.no}`} amount={r.amount_satang} bank={r.to_bank} account={r.to_account} holder={r.to_name} when={r.due_at ? `${tx("ภายใน", "By")} ${day(r.due_at)}` : `${tx("ตั้งแต่", "Since")} ${day(r.created_at)}`} late={!!r.due_at && new Date(r.due_at) < now}>
          {r.to_account && <><Ask kind="main" label="Refunded" title={`Refunded ${baht(r.amount_satang)}?`} sub={`${r.to_bank} ${r.to_account} ${r.to_name}`} field="Bank reference" least={4} run={(t) => m.call(me, "refund_sent", r.id, t)} done={tx("บันทึกการคืนเงินแล้ว", "Saved")} /><TestSlip amount={r.amount_satang} account={r.to_account} name={r.to_name} /></>}
        </Transfer>
      ))}</Card>}
      {!!disputes.length && <Card title="Problems to decide"><OrderTable>{disputes.map((o) => <OrderRow key={o.id} o={o} who={`${o.buyer} → ${o.shop}`} to={`orders/${o.id}`} />)}</OrderTable></Card>}
      {!!reviews.length && <Card title="Shops to review" info="kyc">{reviews.map((s) => <Review key={s.id} s={s} />)}</Card>}
      {!!late.length && <Card title="Stuck orders"><OrderTable>{late.map((o) => <OrderRow key={o.id} o={o} who={`${o.shop} · ${lateBy(o, now)}`} late to={`orders/${o.id}`} />)}</OrderTable></Card>}
      {reports.map((c) => <Card key={c.id} title="Reported conversation" side={<span className="acts"><Btn kind="line" onClick={() => go(`shops/${c.shop_id}`)}>View shop</Btn><Ask label="Close" title="Close this report?" sub={tx("ผู้รายงานจะได้อ่านข้อความนี้", "Whoever reported it reads this")} field="What we did" run={(t) => m.call(me, "chat_report_close", c.id, t)} done={tx("ปิดเรื่องแล้ว", "Closed")} /></span>} sub={`${c.by_shop ? c.shop : c.buyer} → ${c.by_shop ? c.buyer : c.shop}: ${c.note}`}><Talk o={c} bare /></Card>)}
      <Card title="Sales" info="books"><div className="scroll"><table className="months"><thead><tr><th /><th>Today</th><th>7 days</th><th>30 days</th><th>All</th></tr></thead><tbody>
        {([["Orders", "orders"], ["Sold", "sales"], ["Our 10%", "commission"], ["Refunds", "refunds"]]).map(([l, k]) => <tr key={k}><td>{l}</td>{["today", "week", "month", "all"].map((p) => <td key={p}>{k === "orders" ? v[p][k] : baht(v[p][k])}</td>)}</tr>)}
      </tbody></table></div></Card>
    </div>
  );
}

/** Who they are, side by side: the name on the card, the face, the account. */
function Review({ s }: { s: Row }) {
  const { m, me, act } = useApp();
  const k = useRows("kycOf", [s.id])?.[0];
  if (!k) return null;
  return (
    <div className="review">
      <Pics list={[k.card, k.face]} label="ID and selfie" />
      <div><b>{s.name}</b><p>{s.bio}</p>
        <KV rows={[["Name on ID", k.legal_name], ["Account", `${k.bank_name} ${k.account_no}`], ["Account name", <>{k.account_name}{k.account_name === k.legal_name && <span className="tag ok">Match</span>}</>], ["Applied", s.applied_at ? dayTime(s.applied_at) : "–"]]} />
        <div className="acts"><Ask kind="main" label="Approve" title={`Open ${s.name}?`} sub={tx("เทียบชื่อบนบัตร หน้า และชื่อบัญชีแล้ว", "You compared the ID, the face and the account name")} ok="Approve" run={() => m.call(me, "shop_decide", s.id, true, "")} done={tx("อนุมัติแล้ว", "Approved")} />
          <Ask label="Send back" title="Send back?" sub={tx("ผู้สมัครเห็นข้อความนี้", "The applicant sees this")} field="What to fix" run={(t) => m.call(me, "shop_decide", s.id, false, t)} done={tx("ส่งกลับแล้ว", "Sent back")} /></div></div>
    </div>
  );
}

function AdminOrders() {
  const rows = useRows("allOrders");
  if (!rows) return null;
  return <Card title="All orders">{!!rows.length && <OrderTable>{rows.map((o) => <OrderRow key={o.id} o={o} who={`${o.buyer} → ${o.shop}`} to={`orders/${o.id}`} />)}</OrderTable>}{!rows.length && <p className="th">{tx("ยังไม่มีออเดอร์", "No orders yet")}</p>}</Card>;
}

function AdminOrder({ id }: { id: string }) {
  const { m, me, act } = useApp();
  const o = useRows("adminOrder", [id])?.[0];
  const d = useRows("disputeOf", [id])?.[0];
  const [open, setOpen] = useState(false);
  if (!o) return null;
  return (
    <>
      <Back to="orders" label="Orders" />
      <div className="two wide">
        <div className="stack">
          <Card title={o.no} sub={statusLine(o.status)} side={<Status s={o.status} />}>
            {o.paid_at ? <Track o={o} /> : <p className="box">{tx("ยังไม่ได้จ่ายเงิน", "Not paid yet")}</p>}
            <KV rows={[["Buyer", o.buyer], ["Artist", o.shop]]} />
            {d && !d.outcome && <div className="acts"><Btn onClick={() => setOpen(true)}>Decide</Btn></div>}
            {["paid", "preparing", "shipped"].includes(o.status) && <div className="acts">
              {o.status === "shipped" && <Btn onClick={() => act(() => m.call(me, "order_delivered", id), tx("บันทึกว่าของถึงแล้ว", "Marked delivered"))}>Mark delivered</Btn>}
              <Ask label="Stop and refund" title={`Refund ${baht(o.total_satang)}?`} sub={tx("ยกเลิกออเดอร์และคืนเงินลูกค้าเต็มจำนวน ทั้งสองฝ่ายเห็นเหตุผล ย้อนกลับไม่ได้", "The order ends and the buyer gets everything back. Both see your reason. It can't be undone")} field="Reason" ok="Yes, refund" run={(t) => m.call(me, "order_stop", id, t)} done={tx("ยกเลิกและเริ่มคืนเงินแล้ว", "Stopped. The refund has started")} />
            </div>}
          </Card>
          <Parcel o={o} />
          {d && <Problem d={d} o={o} as="admin" />}
          {d && <Talk o={o} />}
          <Card title="Works"><Lines items={o.items} /></Card>
        </div>
        <Card title="Money" info="books" side={<span className="tag">{{ none: "Not paid", held: "Held", released: "Paid out", refunded: "Refunded" }[o.money as string]}</span>}><Money o={o} />{o.money !== "refunded" && <KV rows={[["Our 10%", baht(o.commission_satang)], ["Artist gets", baht(o.net_satang)]]} />}</Card>
      </div>
      {open && <Decide o={o} onClose={() => setOpen(false)} />}
    </>
  );
}

function Decide({ o, onClose }: { o: Row; onClose: () => void }) {
  const { m, me, act } = useApp();
  const { id, digital } = o;
  const back = tx(`ลูกค้าได้ ${baht(o.total_satang)}`, `Buyer gets ${baht(o.total_satang)}`);
  const [choice, setChoice] = useState("");
  const [text, setText] = useState("");
  return (
    <Sheet title="Decide" sub={tx("ทั้งสองฝ่ายเห็นเหตุผลนี้ แก้ทีหลังไม่ได้", "Both sides see your reason. It can't be changed")} dirty={!!text} onClose={onClose}>
      <div className="roles">
        {[["refund_returned", "Refund, work came back", `${back} · ${tx("งานกลับไปขาย", "back on sale")}`], ["refund_kept", "Refund, work is gone", `${back} · ${tx("ของเสียหายหรือสูญหาย", "damaged or lost")}`], ["release", "Pay the artist", tx(`ศิลปินได้ ${baht(o.net_satang)} ไม่คืนเงินลูกค้า`, `Artist gets ${baht(o.net_satang)}, no refund`)]].filter(([k]) => !digital || k !== "refund_returned").map(([k, l, th]) => (
          <button type="button" key={k} aria-pressed={choice === k} onClick={() => setChoice(k)}><b>{l}</b><small>{th}</small></button>
        ))}
      </div>
      <Field label="Reason"><textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} /></Field>
      <div className="acts"><BackBtn /><Btn disabled={!choice || !text.trim()} onClick={async () => { if (await act(() => m.call(me, "dispute_resolve", id, choice, text), tx("สรุปผลแล้ว", "Decided"))) onClose(); }}>Confirm</Btn></div>
    </Sheet>
  );
}

const SHOP: Record<string, string> = { invited: "Sent back", in_review: "In review", approved: "Open", suspended: "Paused" };

function Shops() {
  const { m, me, go } = useApp();
  const [find, setFind] = useState("");
  const shops = useRows("allShops");
  const works = useRows("allWorks");
  if (!shops || !works) return null;
  const words = find.trim().toLowerCase();
  const has = (...t: string[]) => t.join(" ").toLowerCase().includes(words);
  const open = works.filter((l) => has(l.title, l.shop));
  return (
    <div className="stack">
      <input type="search" aria-label="Search shops and works" placeholder="Shop or work" value={find} onChange={(e) => setFind(e.target.value)} />
      <Card title="Shops">
        {shops.filter((s) => has(s.name, s.profile)).map((s) => (
          <button type="button" className="line thin" key={s.id} onClick={() => go(`shops/${s.id}`)}>
            <div><b>{s.name}</b><small>{s.works} works · {baht(s.sales)}{s.away && ` · ${tx("พักร้อนถึง", "On vacation until")} ${day(s.vacation_until)}`}</small></div><span className={s.status === "approved" ? "tag ok" : "tag"}>{SHOP[s.status]}</span>
          </button>
        ))}
      </Card>
      <Card title="Works">
        <div className="tiles-works">{open.map((l) => <div key={l.id}><button type="button" onClick={() => go(`/market/work/${l.id}`)}><img src={l.image} alt="" /></button><div><b>{l.title}</b><small>{l.shop} · {baht(l.price_satang)}{l.status === "hidden" ? " · Hidden" : l.gone && " · Sold"}</small>
          <Ask link label="Take down" title={`Take down ${l.title}?`} sub={tx("ศิลปินจะเห็นเหตุผล", "The artist sees your reason")} field="Reason" run={(t) => m.call(me, "listing_remove", l.id, t)} done={tx("นำออกแล้ว", "Taken down")} /></div></div>)}</div>
      </Card>
    </div>
  );
}

function ShopDetail({ id }: { id: string }) {
  const { m, me, act, go } = useApp();
  const s = useRows("allShops")?.find((x) => x.id === id);
  const k = useRows("kycOf", [id])?.[0];
  const orders = useRows("allOrders")?.filter((o) => o.shop_id === id);
  const works = useRows("worksOfShop", [id]);
  const removed = useRows("removedWorks", [id]);
  if (!s || !orders || !works) return null;
  return (
    <>
      <Back to="shops" label="Shops" />
      <div className="two wide">
        <div className="stack">
          <Card title={s.name} side={<span className={s.status === "approved" ? "tag ok" : "tag"}>{SHOP[s.status]}</span>}>
            <p className="pre">{s.bio}</p>
            <KV rows={[["Works on sale", s.works], ["Sold", baht(s.sales)], ["Orders", orders.length], ["Profile", s.profile ? `@${s.profile}` : "–"], ["Vacation", s.vacation_until ? `${day(s.vacation_from)} – ${day(s.vacation_until)}` : "–"]]} />
            <div className="acts">
              <Btn kind="line" onClick={() => go(`/market/shop/${id}`)}>View shop</Btn>
              {s.status === "approved" && <Ask label="Pause shop" title={`Pause ${s.name}?`} sub={tx("งานหายจากหน้าร้านและถอนเงินไม่ได้ ออเดอร์เดิมยังต้องส่ง ร้านเห็นเหตุผลนี้", "The works disappear and withdrawals stop. Open orders still ship. The shop sees your reason")} field="Reason" run={(t) => m.call(me, "shop_suspend", id, true, t)} done={tx("พักร้านแล้ว", "Paused")} />}
              {s.status === "suspended" && <Btn onClick={() => act(() => m.call(me, "shop_suspend", id, false), tx("เปิดร้านแล้ว", "Open again"))}>Open again</Btn>}
            </div>
          </Card>
          <Card title="Orders">{orders.length ? <OrderTable>{orders.map((o) => <OrderRow key={o.id} o={o} who={o.buyer} to={`orders/${o.id}`} />)}</OrderTable> : <p className="th">{tx("ยังไม่มีออเดอร์", "No orders yet")}</p>}</Card>
        </div>
        <div className="stack">
          {k && <Card title="Who they are" info="kyc"><Pics list={[k.card, k.face]} label="ID and selfie" /><KV rows={[["Name on ID", k.legal_name], ["Bank", k.bank_name], ["Account", <Copy text={k.account_no} />], ["Account name", k.account_name]]} /></Card>}
          <Card title="Works">{works.map((l) => <div className="line thin" key={l.id}><img src={l.image} alt="" /><div><b>{l.title}</b><small>{KIND[l.kind]} · {baht(l.price_satang)}</small></div></div>)}{!works.length && <p className="th">–</p>}</Card>
          {!!removed?.length && <Card title="Taken down">{removed.map((l) => <div className="line thin" key={l.id}><img src={l.image} alt="" /><div><b>{l.title}</b><small>{KIND[l.kind]} · {baht(l.price_satang)}</small>
            <button type="button" className="link" onClick={() => act(() => m.call(me, "listing_restore", l.id), tx("คืนให้ศิลปินแล้ว ยังซ่อนอยู่จนกว่าเขาจะเปิด", "Given back. It stays hidden until the artist shows it"))}>Put back</button></div></div>)}</Card>}
        </div>
      </div>
    </>
  );
}

/** Every paper we issued, found by number or name. */
function Receipts() {
  const [find, setFind] = useState("");
  const words = find.trim().toLowerCase();
  return <Docs name="allDocs" title="Receipts" match={words ? (d) => `${d.no} ${d.data.to} ${d.data.order ?? ""} ${d.data.reference ?? ""}`.toLowerCase().includes(words) : undefined}
    tools={<input type="search" aria-label="Search receipts" placeholder="Number, name, order" value={find} onChange={(e) => setFind(e.target.value)} />} />;
}

function Books() {
  const { m, me, act } = useApp();
  const sums = useRows("balances");
  const bad = useRows("booksCheck");
  const last = useRows("lastEntries");
  if (!sums || !bad || !last) return null;
  const of = (a: string) => sums.find((s) => s.account === a)?.n ?? 0;
  const name = (a: string) => ACCOUNTS.find((x) => x[0] === a)![1];
  const asset = (a: string) => ["psp", "bank", "psp_fee"].includes(a);
  const csv = () => act(async () => {
    const rows = await m.q(me, "allEntries");
    save("samecor-books.csv", [["Time (Bangkok)", "Event", "Account", "Baht", "Order", "Shop", "Bank reference"], ...rows.map((r) => [new Date(r.at).toLocaleString("sv-SE", { timeZone: "Asia/Bangkok" }), r.kind, name(r.account), (r.amount_satang / 100).toFixed(2), r.no ?? "", r.shop ?? "", r.reference])]);
  });
  return (
    <div className="two wide">
      <Card title="Where the money is" info="books" side={<span className={bad.length ? "tag s-disputed" : "tag ok"}>{bad.length ? "Check needed" : "Balanced"}</span>}>
        {bad.map((b, i) => <p className="box warn" key={i}>{b.problem} {b.detail}</p>)}
        <ul className="acc">{ACCOUNTS.map(([a, l, th, en]) => <li key={a}><div><b>{l}</b><small>{tx(th, en)}</small></div><span>{baht(asset(a) ? of(a) : -of(a))}</span></li>)}</ul>
        <div className="acts"><Btn kind="line" onClick={csv}><Icon name="save" />Download CSV</Btn><Ask label="Add reserve" title="Add to the reserve" sub={tx("บันทึกเงินที่คุณเติมเข้าบัญชี", "Money you put in our bank account")} field="Amount (THB)" least={1} run={(t) => m.call(me, "reserve_add", toSatang(t))} done={tx("เติมเงินสำรองแล้ว", "Added")} /></div>
      </Card>
      <Card title="Latest entries">
        <ul className="notes">{last.map((t) => <li key={t.txn}><b>{t.kind.replace(/_/g, " ")}</b>{t.lines.map(([a, n]: [string, number], i: number) => <span key={i} className="entry"><span>{name(a)}</span><span>{n > 0 ? "+" : "−"}{baht(Math.abs(n))}</span></span>)}<small>{dayTime(t.at)}</small></li>)}</ul>
      </Card>
    </div>
  );
}
