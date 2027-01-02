import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { Talk } from "./chat";
import { Docs } from "./docs";
import { save, Tax, TestSlip } from "./tax";
import type { Row } from "./market";
import { OrderBill } from "./bill";
import { LEVELS, levelName } from "./part";
import { OrderRow, OrderTable, Problem, Track } from "./order";
import { Lines, Parcel } from "./parcel";
import { Pics } from "./photos";
import { ReviewList } from "./reviews";
import { SetsAdmin } from "./sets";
import { SlidesAdmin } from "./slides";
import { useFee } from "./fee";
import { Ask, Back, BackBtn, Btn, Card, Copy, Field, Gone, Icon, KV, Sheet, Status, useApp, useRows } from "./ui";
import { ACCOUNTS, baht, day, dayTime, KIND, pick, REASONS, statusLine, toSatang, tx } from "./words";

export function AdminApp() {
  const { path } = useApp();
  if (path[0] === "orders") return path[1] ? <AdminOrder id={path[1]} /> : <AdminOrders />;
  if (path[0] === "shops") return path[1] ? <ShopDetail id={path[1]} /> : <Shops />;
  if (path[0] === "slides") return <div className="stack"><SlidesAdmin /><SetsAdmin /></div>;
  // Three menus until 30 Dec 2026; mails and LINE cards sent before that still point at the old names.
  if (path[0] === "money" || path[0] in MONEY) return <Money />;
  return <Todo />;
}

const MONEY: Record<string, string> = { books: "Balance", codes: "Codes", tax: "Reports & tax", receipts: "Receipts" };
function Money() {
  const { path, go } = useApp();
  const asked = new URLSearchParams(useLocation().search).get("view") ?? path[0];
  const on = asked in MONEY ? asked : "books";
  return (
    <>
      <div className="chips views">{Object.entries(MONEY).map(([k, l]) => <button type="button" key={k} aria-pressed={on === k} onClick={() => go(k === "books" ? "money" : `money?view=${k}`)}>{l}</button>)}</div>
      {on === "tax" ? <Tax /> : on === "receipts" ? <Receipts /> : on === "codes" ? <Codes /> : <Books />}
    </>
  );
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
  const { m, me, act, go, now } = useApp();
  const payouts = useRows("payoutsTodo");
  const refunds = useRows("refundsTodo");
  const disputes = useRows("disputesTodo");
  const reviews = useRows("shopsTodo");
  const late = useRows("lateOrders");
  const reports = useRows("chatReports");
  const flagged = useRows("reviewsReported");
  const twice = useRows("overpaidTodo") ?? [];
  const bank = useRows("balances")?.find((s) => s.account === "bank")?.n ?? 0;
  const v = useRows("sales")?.[0]?.v;
  if (!payouts || !refunds || !disputes || !reviews || !late || !reports || !flagged || !v) return null;
  const ready = disputes.filter(ours), talking = disputes.filter((o) => !ours(o));
  const none = ![payouts, refunds, twice, ready, reviews, late, reports, flagged].some((x) => x.length);
  const owe = [...payouts, ...refunds.filter((r) => r.to_account), ...twice.filter((r) => r.to_account)].reduce((n, r) => n + r.amount_satang, 0);
  const problem = (o: Row) => <button type="button" className="line order" key={o.id} onClick={() => go(`orders/${o.id}`)}><img src={o.items[0].image} alt="" /><div><b>{pick(REASONS[o.reason])} · {o.items[0].title}</b><small>{o.no} · {o.buyer} → {o.shop}</small><small className={ours(o) && new Date(o.decide_by) < now ? "warn" : ""}>{ours(o) ? `${tx("เราตัดสินภายใน", "We decide by")} ${day(o.decide_by)}` : tx("รอลูกค้ากับศิลปินคุยกันก่อน", "The two of them are still talking")}</small></div><span className={ours(o) ? "tag s-disputed" : "tag"}>{ours(o) ? "Decide" : "Waiting"}</span><span>{baht(o.asked || o.paid_satang)}</span></button>;
  return (
    <div className="stack">
      <section className="card tiles six">
        {([["Payouts", payouts], ["Refunds", [...refunds, ...twice]], ["Problems", ready], ["Shops to review", reviews], ["Stuck orders", late], ["Reports", [...reports, ...flagged]]] as [string, Row[]][]).map(([l, r]) => <div key={l} className={r.length ? "" : "none"}><b>{r.length}</b><small>{l}</small></div>)}
      </section>
      {owe > bank && <div className="banner" role="alert"><span>{tx(`ต้องโอน ${baht(owe)} แต่บัญชีเรามี ${baht(bank)}`, `${baht(owe)} to send, ${baht(bank)} in our bank`)}<small>{tx("รอ Stripe โอนเข้า หรือเติมเงินสำรองใน Books", "Wait for Stripe, or add reserve in Books")}</small></span></div>}
      {none && <Card><p className="th">{tx("ไม่มีงานค้าง", "Nothing waiting")}</p></Card>}
      {!!payouts.length && <Card title="Send to artists" info="slip">{payouts.map((p) => (
        <Transfer key={p.id} who={p.shop} amount={p.amount_satang} bank={p.bank_label.split(" ••")[0]} account={p.account_no} holder={p.account_name} when={`${tx("ขอ", "Asked")} ${dayTime(p.requested_at)} · ${tx("โอนภายใน", "send by")} ${dayTime(p.due_at)}`} late={new Date(p.due_at) < now}>
          <Ask kind="main" label="Mark as sent" title={`Sent ${baht(p.amount_satang)}?`} sub={p.bank_label} field="Bank reference" least={4} run={(t) => m.call(me, "payout_close", p.id, true, t)} done={tx("บันทึกการโอนแล้ว", "Saved")} />
          <Ask label="Return" title="Return to wallet?" sub={tx("เงินกลับเข้ากระเป๋าศิลปิน และเขาเห็นเหตุผล", "Back to the artist's wallet, with your reason")} field="Reason" least={4} run={(t) => m.call(me, "payout_close", p.id, false, t)} done={tx("คืนเข้ากระเป๋าแล้ว", "Returned")} />
          <TestSlip amount={p.amount_satang} account={p.account_no} name={p.account_name} />
        </Transfer>
      ))}</Card>}
      {!!refunds.length && <Card title="Refund buyers" info="slip">{refunds.map((r) => (
        <Transfer key={r.id} who={`${r.buyer} · ${r.no}`} amount={r.amount_satang} bank={r.to_bank} account={r.to_account} holder={r.to_name} when={r.due_at ? `${tx("ภายใน", "By")} ${day(r.due_at)}` : `${tx("ตั้งแต่", "Since")} ${day(r.created_at)}`} late={!!r.due_at && new Date(r.due_at) < now}>
          {r.to_account && <><Ask kind="main" label="Mark as sent" title={`Sent ${baht(r.amount_satang)} back?`} sub={`${r.to_bank} ${r.to_account} ${r.to_name}`} field="Bank reference" least={4} run={(t) => m.call(me, "refund_sent", r.id, t)} done={tx("บันทึกการคืนเงินแล้ว", "Saved")} /><TestSlip amount={r.amount_satang} account={r.to_account} name={r.to_name} /></>}
        </Transfer>
      ))}</Card>}
      {!!twice.length && <Card title="Paid twice" sub={tx("เงินที่เข้าเกินจากออเดอร์ คืนเต็มด้วยการโอน", "Money on top of an order. All of it goes back by transfer")}>{twice.map((x) => (
        <Transfer key={x.id} who={x.nos ? `${x.buyer} · ${x.nos}` : x.event_id} amount={x.amount_satang} bank={x.to_bank} account={x.to_account} holder={x.to_name} when={x.due_at ? `${tx("ภายใน", "By")} ${day(x.due_at)}` : `${tx("ตั้งแต่", "Since")} ${day(x.created_at)}`} late={!!x.due_at && new Date(x.due_at) < now}>
          {x.status === "found" ? <>
            <Ask kind="main" label="Whose is it" title={`Who paid ${baht(x.amount_satang)}?`} sub={tx("ดูใน Stripe ว่าเป็นของการจ่ายไหน แล้วใส่เลขออเดอร์หรือเลขอ้างอิง", "Look it up in Stripe, then write the order number or payment ref.")} field="Order number or payment ref." least={4} run={(t) => m.call(me, "overpaid_whose", x.id, t)} done={tx("บอกลูกค้าแล้ว", "The buyer knows")} />
            <Ask label="Nothing to refund" title="Nothing to refund?" field="Reason" run={(t) => m.call(me, "overpaid_none", x.id, t)} done={tx("บันทึกแล้ว", "Saved")} />
          </> : x.to_account && <Ask kind="main" label="Mark as sent" title={`Sent ${baht(x.amount_satang)} back?`} sub={`${x.to_bank} ${x.to_account} ${x.to_name}`} field="Bank reference" least={4} run={(t) => m.call(me, "overpaid_sent", x.id, t)} done={tx("บันทึกการคืนเงินแล้ว", "Saved")} />}
        </Transfer>
      ))}</Card>}
      {!!ready.length && <Card title="Problems to decide">{ready.map(problem)}</Card>}
      {!!reviews.length && <Card title="Shops to review" info="kyc">{reviews.map((s) => <Review key={s.id} s={s} />)}</Card>}
      {!!late.length && <Card title="Stuck orders"><OrderTable>{late.map((o) => <OrderRow key={o.id} o={o} who={`${o.shop} · ${lateBy(o, now)}`} late to={`orders/${o.id}`} />)}</OrderTable></Card>}
      {!!flagged.length && <Card title="Reported reviews">{flagged.map((r) => (
        <div className="flagged" key={r.order_item_id}><p className="th">{r.shop}: “{r.why}”</p><ReviewList rows={[r]} work />
          <div className="acts"><Btn kind="line" onClick={() => act(() => m.call(me, "review_judge", r.order_item_id, false), tx("คงรีวิวไว้", "The review stays"))}>Keep it</Btn><Ask label="Hide it" title="Hide this review?" sub={tx("หายจากหน้าร้านและไม่นับดาว", "It leaves the shop and its stars no longer count")} ok="Yes, hide it" run={() => m.call(me, "review_judge", r.order_item_id, true)} done={tx("ซ่อนแล้ว", "Hidden")} /></div></div>
      ))}</Card>}
      {reports.map((c) => <Card key={c.id} title="Reported conversation" side={<span className="acts"><Btn kind="line" onClick={() => go(`shops/${c.shop_id}`)}>View shop</Btn><Ask label="Close" title="Close this report?" sub={tx("ผู้รายงานจะได้อ่านข้อความนี้", "Whoever reported it reads this")} field="What we did" run={(t) => m.call(me, "chat_report_close", c.id, t)} done={tx("ปิดเรื่องแล้ว", "Closed")} /></span>} sub={`${c.by_shop ? c.shop : c.buyer} → ${c.by_shop ? c.buyer : c.shop}: ${c.note}`}><Talk o={c} bare /></Card>)}
      {!!talking.length && <details className="card aside"><summary>{tx("รอลูกค้ากับศิลปินคุยกันก่อน", "Still between buyer and artist")} · {talking.length}</summary>{talking.map(problem)}</details>}
      <Card title="Sales" info="books"><div className="scroll"><table className="months"><thead><tr><th /><th>Today</th><th>7 days</th><th>30 days</th><th>All</th></tr></thead><tbody>
        {([["Orders", "orders"], ["Sold", "sales"], ["Our fee", "commission"], ["Refunded sales", "refunds"], ["Net sales", "net"], ["Codes", "codes"], ["Refunds sent", "cash"]]).map(([l, k]) => <tr key={k}><td>{l}</td>{["today", "week", "month", "all"].map((p) => <td key={p}>{k === "orders" ? v[p][k] : baht(v[p][k])}</td>)}</tr>)}
      </tbody></table></div>{!!refunds.length && <p className="th">{tx(`รอโอนคืนลูกค้าอีก ${baht(refunds.reduce((n, r) => n + r.amount_satang, 0))}`, `${baht(refunds.reduce((n, r) => n + r.amount_satang, 0))} in refunds still to send`)}</p>}</Card>
    </div>
  );
}

/** Nobody but us can move this report on. */
const ours = (o: Row) => o.part === "team" || (!o.part && !o.back);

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

/** Which orders to show: [address, name]. */
const SHOW: [string, string][] = [["", "All"], ["paid", "New"], ["preparing", "Preparing"], ["late", "Late"], ["shipped", "On the way"], ["delivered", "Delivered"], ["disputed", "Problem"], ["completed", "Done"], ["refunded", "Refunded"]];
function AdminOrders() {
  const [typed, setTyped] = useState("");
  const [words, setWords] = useState("");
  const [show, setShow] = useState("");
  // Asked for once they stop typing. The server looks through every order, not only the newest.
  useEffect(() => { const t = setTimeout(() => setWords(typed.trim()), 300); return () => clearTimeout(t); }, [typed]);
  const rows = useRows("findOrders", [words, show, null]);
  return (
    <Card title="Orders">
      <div className="stock-tools"><input type="search" aria-label="Search orders" placeholder={tx("เลขออเดอร์ ชื่อ งาน หรือเลขพัสดุ", "Order, name, work or tracking number")} value={typed} onChange={(e) => setTyped(e.target.value)} />
        <div className="chips">{SHOW.map(([k, l]) => <button type="button" key={k} aria-pressed={show === k} onClick={() => setShow(k)}>{l}</button>)}</div></div>
      {!!rows?.length && <OrderTable>{rows.map((o) => <OrderRow key={o.id} o={o} who={`${o.buyer} → ${o.shop}`} to={`orders/${o.id}`} />)}</OrderTable>}
      {rows && !rows.length && <p className="th">{words || show ? tx("ไม่พบออเดอร์ที่ตรง", "No orders match") : tx("ยังไม่มีออเดอร์", "No orders yet")}</p>}
      {rows?.length === 200 && <p className="th">{tx("แสดง 200 รายการล่าสุด ค้นหาเพื่อดูรายการเก่ากว่า", "The newest 200. Search to find older ones")}</p>}
    </Card>
  );
}

function AdminOrder({ id }: { id: string }) {
  const { m, me, act } = useApp();
  const found = useRows("adminOrder", [id]), o = found?.[0];
  const d = useRows("disputeOf", [id])?.[0];
  const [open, setOpen] = useState(false);
  if (!o) return found && <Gone to="orders" />;
  return (
    <>
      <Back to="orders" label="Orders" />
      <div className="two wide">
        <div className="stack">
          {d && !d.outcome && <Problem d={d} o={o} as="admin" />}
          <Card title={o.no} sub={statusLine(o.status)} side={<Status s={o.status} />}>
            {o.paid_at ? <Track o={o} as="admin" /> : <p className="box">{tx("ยังไม่ได้จ่ายเงิน", "Not paid yet")}</p>}
            <KV rows={[["Buyer", o.buyer], ["Artist", o.shop]]} />
            {d && !d.outcome && <div className="acts"><Btn onClick={() => setOpen(true)}>Decide</Btn></div>}
            {["paid", "preparing", "shipped"].includes(o.status) && <div className="acts">
              {o.status === "shipped" && <Btn onClick={() => act(() => m.call(me, "order_delivered", id), tx("บันทึกว่าของถึงแล้ว", "Marked delivered"))}>Mark delivered</Btn>}
              <Ask label="Stop and refund" title={`Refund ${baht(o.paid_satang)}?`} sub={tx("ยกเลิกออเดอร์และคืนเงินลูกค้าเต็มจำนวน ทั้งสองฝ่ายเห็นเหตุผล ย้อนกลับไม่ได้", "The order ends and the buyer gets everything back. Both see your reason. It can't be undone")} field="Reason" ok="Yes, refund" run={(t) => m.call(me, "order_stop", id, t)} done={tx("ยกเลิกและเริ่มคืนเงินแล้ว", "Stopped. The refund has started")} />
            </div>}
          </Card>
          <Parcel o={o} />
          {d?.outcome && <Problem d={d} o={o} as="admin" />}
          {d && <Talk o={o} />}
          <Card title="Works"><Lines items={o.items} /></Card>
        </div>
        <Card title="Money" info="books" side={<span className="tag">{{ none: "Not paid", held: "Held", released: "Paid out", refunded: "Refunded" }[o.money as string]}</span>}><OrderBill o={o} as="admin" /></Card>
      </div>
      {open && <Decide o={o} d={d} onClose={() => setOpen(false)} />}
    </>
  );
}

function Decide({ o, d, onClose }: { o: Row; d?: Row; onClose: () => void }) {
  const { m, me, act } = useApp();
  const { id, digital } = o;
  const back = tx(`ลูกค้าได้ ${baht(o.paid_satang)}`, `Buyer gets ${baht(o.paid_satang)}`);
  // A claim for part of the money can end with one of the three levels, or with the missing pieces paid back.
  const goods = (d?.pieces ?? []).reduce((n: number, p: Row) => n + o.items.find((i: Row) => i.id === p.id).unit * p.qty, 0);
  const parts: string[][] = !d?.pieces?.length ? [] : d.reason === "missing" ? [["part", `Refund ${baht(d.part_satang)}`, tx("ชิ้นที่ขาด ลูกค้าเก็บที่เหลือ", "The missing pieces; the buyer keeps the rest")]]
    : LEVELS.map((n) => [`part${n}`, `Refund ${baht(Math.round((goods * n) / 100))}`, `${n}% · ${levelName(n)}`]);
  const choices: string[][] = [...parts, ...(!digital && d && !d.return_state && d.part_state !== "back" ? [["send_back", "Send it back first", tx(`ลูกค้าส่งคืนภายใน 10 วัน ถึงศิลปินแล้วจึงได้ ${baht(o.paid_satang)}`, `The buyer returns it within 10 days, then gets ${baht(o.paid_satang)}`)]] : []), ["refund_returned", "Refund, work came back", `${back} · ${tx("งานกลับไปขาย", "back on sale")}`], ["refund_kept", "Refund, work is gone", `${back} · ${tx("ของเสียหายหรือสูญหาย", "damaged or lost")}`], ["release", "Pay the artist", tx(`ศิลปินได้ ${baht(o.net_satang)} ไม่คืนเงินลูกค้า`, `Artist gets ${baht(o.net_satang)}, no refund`)]].filter(([k]) => !digital || k !== "refund_returned");
  const [choice, setChoice] = useState("");
  const [text, setText] = useState("");
  return (
    <Sheet title="Decide" sub={tx("ทั้งสองฝ่ายเห็นเหตุผลนี้ แก้ทีหลังไม่ได้", "Both sides see your reason. It can't be changed")} dirty={!!text} onClose={onClose}>
      <div className="roles">
        {choices.map(([k, l, th]) => (
          <button type="button" key={k} aria-pressed={choice === k} onClick={() => setChoice(k)}><b>{l}</b><small>{th}</small></button>
        ))}
      </div>
      <Field label="Reason"><textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} /></Field>
      <div className="acts"><BackBtn /><Btn disabled={!choice || !text.trim()} onClick={async () => { if (await act(() => choice === "send_back" ? m.call(me, "dispute_send_back", id, text) : choice.startsWith("part") ? m.call(me, "part_settle", id, Number(choice.slice(4)) || null, text) : m.call(me, "dispute_resolve", id, choice, text), tx("สรุปผลแล้ว", "Decided"))) onClose(); }}>{choices.find(([k]) => k === choice)?.[1] ?? "Decide"}</Btn></div>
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
  const none = <p className="th">{tx("ไม่พบที่ตรง", "Nothing found")}</p>;
  return (
    <div className="stack">
      <input type="search" aria-label="Search shops and works" placeholder="Shop or work" value={find} onChange={(e) => setFind(e.target.value)} />
      <Card title="Shops">
        {shops.filter((s) => has(s.name, s.profile)).map((s) => (
          <button type="button" className="line thin" key={s.id} onClick={() => go(`shops/${s.id}`)}>
            <div><b>{s.name}</b><small>{s.works} works · {baht(s.sales)}{s.away && ` · ${tx("พักร้อนถึง", "On vacation until")} ${day(s.vacation_until)}`}</small></div><span className={s.status === "approved" ? "tag ok" : "tag"}>{SHOP[s.status]}</span>
          </button>
        ))}
        {!shops.some((s) => has(s.name, s.profile)) && none}
      </Card>
      <Card title="Works">
        {!open.length && none}
        <div className="tiles-works">{open.map((l) => <div key={l.id}><button type="button" onClick={() => go(`/market/work/${l.id}`)}><img src={l.image} alt="" /></button><div><b>{l.title}</b><small>{l.shop} · {baht(l.price_satang)}{l.status === "hidden" ? " · Hidden" : l.gone && " · Sold"}</small>
          <Ask link label="Take down" title={`Take down ${l.title}?`} sub={tx("ศิลปินจะเห็นเหตุผล", "The artist sees your reason")} field="Reason" run={(t) => m.call(me, "listing_remove", l.id, t)} done={tx("นำออกแล้ว", "Taken down")} /></div></div>)}</div>
      </Card>
    </div>
  );
}

function ShopDetail({ id }: { id: string }) {
  const { m, me, act, go } = useApp();
  const all = useRows("allShops"), s = all?.find((x) => x.id === id);
  const k = useRows("kycOf", [id])?.[0];
  const orders = useRows("findOrders", ["", "", id]);
  const works = useRows("worksOfShop", [id]);
  const removed = useRows("removedWorks", [id]);
  if (all && !s) return <Gone to="shops" />;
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

/** Codes that take something off the shipping. We pay it, never the artist. */
function Codes() {
  const { m, me, act, now } = useApp();
  const rows = useRows("codes");
  const [open, setOpen] = useState(false);
  const [again, setAgain] = useState(false);
  const [f, setF] = useState({ code: "", off: "30", min: "500", uses: "", days: "30" });
  const off = toSatang(f.off), min = toSatang(f.min);
  const fee = useFee(), rate = fee.bps / 10000;
  // Our fee less PromptPay's fee, on the smallest order this code works for, with ฿100 shipping.
  const kept = (from: number) => Math.round(from * rate - (from + 10000 - off) * 0.017655) - off;
  const left = kept(min);
  // The smallest minimum that still leaves us something, in round hundreds.
  const enough = Math.ceil((off + (10000 - off) * 0.017655) / (rate - 0.017655) / 10000) * 10000;
  const on = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const taken = !again && rows?.some((c) => c.code === f.code);
  return (
    <Card title="Shipping codes" info="codes" side={<Btn kind="line" onClick={() => { setAgain(false); setF((v) => ({ ...v, code: "" })); setOpen(true); }}>New code</Btn>}>
      {rows?.map((c) => (
        <div className="line thin" key={c.code}><div><b className="num">{c.code}</b><small>−{baht(c.off_satang)}{c.min_satang > 0 && ` · ${tx("งานตั้งแต่", "works from")} ${baht(c.min_satang)}`}{c.ends_at && ` · ${tx("ถึง", "until")} ${day(c.ends_at)}`}</small><small>{tx("ใช้แล้ว", "Used")} {c.used}{c.uses && ` / ${c.uses}`} · {tx("เราออก", "we paid")} {baht(c.cost)}</small></div>
          <button type="button" className="link" onClick={() => { setAgain(true); setF({ code: c.code, off: String(c.off_satang / 100), min: String(c.min_satang / 100), uses: c.uses ? String(c.uses) : "", days: c.ends_at ? String(Math.max(1, Math.ceil((+new Date(c.ends_at) - +now) / 864e5))) : "" }); setOpen(true); }}>Edit</button>
          {c.active && !c.ended ? <Ask link label="Stop" title={`Stop ${c.code}?`} sub={tx("ใช้กับออเดอร์ใหม่ไม่ได้ ออเดอร์เดิมไม่เปลี่ยน", "New orders can't use it. Old ones stay as they are")} ok="Yes, stop" run={() => m.call(me, "code_stop", c.code)} done={tx("หยุดแล้ว", "Stopped")} /> : <span className="tag">Ended</span>}</div>
      ))}
      {rows && !rows.length && <p className="th">{tx("ยังไม่มีโค้ด", "No codes yet")}</p>}
      {open && (
        <Sheet title={again ? `Edit ${f.code}` : "New code"} info="codes" dirty={!!f.code} onClose={() => setOpen(false)}>
          <Field label="Code" bad={taken && tx("มีโค้ดชื่อนี้แล้ว กด Edit ที่โค้ดเดิม หรือตั้งชื่อใหม่", "This name is in use. Edit that code, or choose another name")}><input disabled={again} value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "") })} placeholder="SHIP30" maxLength={20} autoComplete="off" /></Field>
          <div className="two-up"><Field label="Takes off (฿)"><input inputMode="decimal" value={f.off} onChange={on("off")} /></Field><Field label="Works from (฿)"><input inputMode="decimal" value={f.min} onChange={on("min")} /></Field></div>
          <div className="two-up"><Field label="How many times" hint={tx("ว่าง = ไม่จำกัด คนละครั้ง", "Empty = no limit. Once per member")}><input inputMode="numeric" value={f.uses} onChange={on("uses")} /></Field><Field label="Days"><input inputMode="numeric" value={f.days} onChange={on("days")} /></Field></div>
          {off > 0 && <p className={left < 0 ? "box warn" : "box"}>{left < 0 ? tx(`ออเดอร์เล็กสุดเราขาดทุนราว ${baht(-left)} ตั้งขั้นต่ำให้สูงขึ้น`, `On the smallest order we lose about ${baht(-left)}. Raise the minimum`) : tx(`ออเดอร์เล็กสุดเรายังเหลือราว ${baht(left)}`, `On the smallest order we still keep about ${baht(left)}`)}</p>}
          {off > 0 && fee.free > 0 && <p className="box warn">{tx(`ร้านที่ยังอยู่ใน ${baht(fee.free)} แรก เราไม่ได้ค่าธรรมเนียม โค้ดนี้เราออกเองทั้งหมด`, `A shop still in its first ${baht(fee.free)} pays no fee, so there the whole code is our own money`)}</p>}
          {left < 0 && <button type="button" className="link" onClick={() => setF({ ...f, min: String(enough / 100) })}>{tx(`ตั้งขั้นต่ำ ${baht(enough)}`, `Set the minimum to ${baht(enough)}`)}</button>}
          <div className="acts"><BackBtn /><Btn disabled={!!taken} onClick={async () => { if (await act(() => m.call(me, "code_save", f.code, off, min, f.uses ? Number(f.uses) : null, f.days ? Number(f.days) : null, again), tx("ใช้โค้ดได้แล้ว", "The code works now"))) setOpen(false); }}>{left < 0 ? "Save anyway" : "Save"}</Btn></div>
        </Sheet>
      )}
    </Card>
  );
}

/** What each entry in the books is about. */
const EVENT: Record<string, string> = { payment: "Buyer paid", bill: "Fees and codes on the bill", psp_fee: "Stripe's fee", settle: "Stripe paid our bank", refund: "Refund owed", refund_sent: "Refund sent", overpaid: "Paid twice, owed back", overpaid_sent: "Paid twice, sent back", release: "Artist can withdraw", payout_request: "Artist asked for a payout", payout_paid: "Payout sent", payout_rejected: "Payout returned", reserve: "Reserve added" };
function Books() {
  const { m, me, act } = useApp();
  const sums = useRows("balances");
  const bad = useRows("booksCheck");
  const last = useRows("lastEntries");
  if (!sums || !bad || !last) return null;
  const of = (a: string) => sums.find((s) => s.account === a)?.n ?? 0;
  const name = (a: string) => ACCOUNTS.find((x) => x[0] === a)![1];
  const asset = (a: string) => ["psp", "bank", "psp_fee", "promo"].includes(a);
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
      <div className="stack"><Card title="Latest entries">
        <ul className="notes">{last.map((t) => <li key={t.txn}><b>{EVENT[t.kind] ?? t.kind.replace(/_/g, " ")}</b>{(t.no || t.shop) && <small>{[t.no, t.shop].filter(Boolean).join(" · ")}</small>}{t.lines.map(([a, n]: [string, number], i: number) => <span key={i} className="entry"><span>{name(a)}</span><span>{n > 0 ? "+" : "−"}{baht(Math.abs(n))}</span></span>)}<small>{dayTime(t.at)}</small></li>)}</ul>
      </Card></div>
    </div>
  );
}
