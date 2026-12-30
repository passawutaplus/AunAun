import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Apply, InReview } from "./apply";
import { chatWithBuyer, Latest, Messages } from "./chat";
import { AddressBook } from "./address";
import { Docs } from "./docs";
import { LabelSheet } from "./label";
import { draftOf, dropDraft, ListingForm } from "./listing";
import type { Row } from "./market";
import { spread } from "./options";
import { NotifySettings } from "./notify";
import { Money, OrderRow, OrderTable, Problem, Stars, Track } from "./order";
import { Lines, Parcel, ShipSheet } from "./parcel";
import { PhotoInput, SAMPLE, shrink } from "./photos";
import { Ask, Back, BackBtn, BankFields, Btn, Card, Elsewhere, Empty, errorText, Field, Gone, Help, Icon, KV, LoginFirst, Sheet, Status, useApp, useRows } from "./ui";
import { ReviewList } from "./reviews";
import { asked, catName, CATEGORIES, fitsKind, categoryOf, clean, filled, mediumText, sizeText, wrong, type Specs } from "./specs";
import { SignAs, Stock } from "./stock";
import { AI, baht, day, dayTime, FILE_LINK, FILE_TYPES, FILES, grams, KIND, KINDS, num, statusLine, toSatang, tx } from "./words";

export function SellerApp() {
  const { me, path, m, act } = useApp();
  const rows = useRows(me ? "shop" : null, [me]);
  if (!me) return <LoginFirst title="Log in first" text={tx("ล็อกอินก่อน แล้วสมัครเปิดร้านได้เลย", "Then you can apply to open a shop")} />;
  if (!rows) return null;
  const shop = rows[0];
  if (!shop || shop.status === "invited") return <Apply shop={shop} />;
  if (shop.status === "in_review") return <InReview shop={shop} />;
  const paused = shop.status === "suspended";
  return (
    <>
      {paused && <div className="banner" role="alert"><span>{tx("ร้านถูกพักการขาย", "Your shop is paused")}{shop.review_note && `: ${shop.review_note}`}<small>{tx("ออเดอร์ที่ลูกค้าจ่ายแล้วยังต้องส่ง ถอนเงินได้เมื่อร้านเปิดอีกครั้ง", "Orders already paid still need to ship. You can withdraw once it opens again")}</small></span></div>}
      {shop.vacation_until && (
        <div className="banner">
          <span>{shop.away ? "On vacation" : "Vacation planned"} · {day(shop.vacation_from)} – {day(shop.vacation_until)}</span>
          <EndVacation shop={shop} />
        </div>
      )}
      {path[0] === "orders" ? (path[1] ? <SellerOrder id={path[1]} /> : <SellerOrders />)
        : path[0] === "messages" ? <Messages side="shop" /> : paused ? (path[0] === "wallet" ? <Wallet paused /> : <><SellerOrders /><Help about={shop.name} /></>) : path[0] === "works" ? <Works shop={shop} /> : path[0] === "wallet" ? <Wallet /> : path[0] === "settings" ? <Settings shop={shop} /> : <Overview shop={shop} />}
    </>
  );
}

const EndVacation = ({ shop }: { shop: Row }) => {
  const { m, me } = useApp();
  return shop.away ? <Ask label="Open now" title="Open your shop now?" sub={tx("ลูกค้าซื้อได้ทันที จะพักอีกต้องแจ้งล่วงหน้า 24 ชม.", "Buyers can buy at once. Going away again needs 24 hours notice")} ok="Open now" run={() => m.call(me, "vacation_end")} done={tx("เปิดร้านแล้ว", "Your shop is open")} />
    : <Ask label="Cancel" title="Cancel your vacation?" sub={tx("ร้านเปิดตามปกติ ลูกค้าที่รอของได้รับแจ้ง", "Your shop stays open, and waiting buyers are told")} ok="Yes, cancel" run={() => m.call(me, "vacation_end")} done={tx("ยกเลิกแล้ว", "Cancelled")} />;
};

const useWallet = () => useRows("wallet")?.[0];

function Overview({ shop }: { shop: Row }) {
  const { me, go, now } = useApp();
  const w = useWallet();
  const rows = useRows("sellerTodo", [me]);
  const reviews = useRows("reviewsOfShop", [me]);
  if (!w || !rows) return null;
  return (
    <div className="stack">
      <section className="card tiles">
        <button type="button" onClick={() => go("orders")}><b>{rows.length}</b><small>To do</small></button>
        <button type="button" onClick={() => go("wallet")}><b>{baht(w.available)}</b><small>Can withdraw</small></button>
        <button type="button" onClick={() => go("wallet")}><b>{baht(w.held + w.clearing)}</b><small>In progress</small></button>
        <button type="button" onClick={() => go("works")}><b>{reviews?.length ? (reviews.reduce((n, r) => n + r.stars, 0) / reviews.length).toFixed(1) : "–"}</b><small>Rating</small></button>
      </section>
      {!shop.profile && <div className="banner"><span>{tx("ผูกโปรไฟล์ SAMECOR ให้โพสต์ของคุณมีปุ่มซื้อ", "Connect your SAMECOR profile and your posts get a buy button")}</span><Btn onClick={() => go("settings")}>Connect</Btn></div>}
      <Card title="To do" info="ship">
        {rows.length ? <OrderTable sum="You get">{rows.map((o) => <OrderRow key={o.id} o={o} to={`orders/${o.id}`} who={`${o.buyer} · ${due(o, now)}`} late={isLate(o, now)} />)}</OrderTable>
          : <p className="th">{tx("ไม่มีอะไรค้าง", "All done")}</p>}
      </Card>
      {(shop.followers > 0 || shop.fans > 0) && <Card title="Followers" info="follows"><p className="facts"><span>{shop.followers} {tx("ติดตามร้าน", "follow the shop")}</span><span>{shop.fans} {tx("ติดตามศิลปิน", "follow the artist")}</span></p></Card>}
      <Latest side="shop" />
      {!!reviews?.length && <Card title="Reviews"><ReviewList rows={reviews.slice(0, 4)} work cols mine /></Card>}
      <Elsewhere profile={shop.profile} />
    </div>
  );
}

/** What the artist owes this order, and by when. */
const isLate = (o: Row, now: Date) => ["paid", "preparing"].includes(o.status) && new Date(o.ship_by) < now;
const due = (o: Row, now: Date) => o.status === "disputed" ? o.back === "sent" ? tx("ของกำลังกลับมา ได้แล้วกดรับคืน", "Coming back, confirm when you have it") : o.back === "asked" ? tx("รอลูกค้าส่งคืน", "Waiting for the buyer to send it back") : ["offered", "resent"].includes(o.part) ? tx("รอลูกค้าตอบ", "Waiting for the buyer") : o.part === "team" || o.replied ? tx("รอทีมงานสรุป", "Our team decides") : tx("ลูกค้าแจ้งปัญหา ตอบได้เลย", "Problem reported, answer it") : !["paid", "preparing"].includes(o.status) ? "" : new Date(o.ship_by) < now ? tx("เลยกำหนดส่ง", "Late") : `${tx("ส่งภายใน", "Ship by")} ${day(o.ship_by)}`;

function SellerOrders() {
  const { me, now } = useApp();
  const rows = useRows("sellerOrders", [me]);
  const [show, setShow] = useState("");
  const [labels, setLabels] = useState(false);
  if (!rows) return null;
  if (!rows.length) return <Empty text={tx("ยังไม่มีออเดอร์", "No orders yet")} />;
  // What must ship first is on top, by date; the rest stays newest first.
  const urgent = (o: Row) => (["paid", "preparing"].includes(o.status) ? +new Date(o.ship_by) : Infinity);
  const sorted = [...rows].sort((a, b) => (urgent(a) === urgent(b) ? 0 : urgent(a) - urgent(b)));
  const kinds: [string, string, string[]][] = [["", "All", []], ["ship", "To ship", ["paid", "preparing"]], ["way", "On the way", ["shipped", "delivered", "received"]], ["bad", "Problems", ["disputed"]], ["done", "Done", ["completed", "cancelled", "refunded"]]];
  const inKind = (k: string) => sorted.filter((o) => !k || kinds.find((x) => x[0] === k)![2].includes(o.status));
  const parcels = sorted.filter((o) => ["paid", "preparing"].includes(o.status) && !o.digital).map((o) => o.id as string);
  return (
    <Card title="Orders" side={parcels.length > 1 && <Btn kind="line" onClick={() => setLabels(true)}>Print {Math.min(parcels.length, 20)} labels</Btn>}>
      {labels && <LabelSheet ids={parcels.slice(0, 20)} onClose={() => setLabels(false)} />}
      <div className="chips">{kinds.map(([k, l]) => <button type="button" key={k} aria-pressed={show === k} onClick={() => setShow(k)}>{l} · {inKind(k).length}</button>)}</div>
      {inKind(show).length ? <OrderTable sum="You get">{inKind(show).map((o) => <OrderRow key={o.id} o={o} who={[o.buyer, due(o, now)].filter(Boolean).join(" · ")} late={isLate(o, now)} to={`orders/${o.id}`} />)}</OrderTable> : <p className="th">{tx("ไม่มีออเดอร์ในกลุ่มนี้", "Nothing here")}</p>}
    </Card>
  );
}

function SellerOrder({ id }: { id: string }) {
  const { m, me, act, go, now } = useApp();
  const found = useRows("sellerOrder", [id]), o = found?.[0];
  const to = useRows("shipTo", [id])?.[0];
  const d = useRows("disputeOf", [id])?.[0];
  const certs = useRows("certificatesOf", [id]);
  const [ship, setShip] = useState(false);
  const [label, setLabel] = useState(false);
  const [back, setBack] = useState(true);
  if (!o) return found && <Gone to="orders" />;
  const open = ["paid", "preparing"].includes(o.status);
  return (
    <>
      <Back to="orders" label="Orders" />
      <div className="two wide">
        <div className="stack">
          <Card title={o.no} info={open ? "ship" : undefined} side={<Status s={o.status} />}
            sub={open ? `${new Date(o.ship_by) < now ? tx("เลยกำหนดส่ง", "Was due") : tx("ส่งภายใน", "Ship by")} ${day(o.ship_by)}` : o.status === "completed" ? (o.money === "released" ? tx("เงินเข้ากระเป๋าแล้ว", "The money is in your wallet") : tx("รอ Stripe เคลียร์เงิน", "Waiting for Stripe to clear the money")) : statusLine(o.status)}>
            <Track o={o} as="shop" />
            {open && (
              <div className="acts">
                {o.status === "paid" ? <Btn onClick={() => act(() => m.call(me, "order_accept", id), tx("รับออเดอร์แล้ว", "Accepted"))}>Accept order</Btn> : <><Btn onClick={() => setShip(true)}>Ship it</Btn>{!o.packed_at && <Btn kind="line" onClick={() => act(() => m.call(me, "order_packed", id), tx("ลูกค้าเห็นว่าแพ็กแล้ว", "The buyer sees it is packed"))}>Packed</Btn>}</>}
                <Ask label="Can't fulfil" title="Cancel this order?" sub={tx("ลูกค้าได้เงินคืนเต็มจำนวน และเห็นเหตุผลนี้", "The buyer gets a full refund and sees this reason")} field="Reason" run={(t) => m.call(me, "order_reject", id, t, back)} done={tx("ยกเลิกแล้ว", "Cancelled")}>
                  <div className="roles">
                    <button type="button" aria-pressed={back} onClick={() => setBack(true)}><b>Keep it on sale</b><small>{tx("งานยังดีอยู่ คนอื่นซื้อได้", "The work is fine, others can buy it")}</small></button>
                    <button type="button" aria-pressed={!back} onClick={() => setBack(false)}><b>Don't sell this copy</b><small>{tx("เสียหายหรือไม่มีของแล้ว", "Damaged, or I don't have it")}</small></button>
                  </div>
                </Ask>
              </div>
            )}
          </Card>
          {d && <Problem d={d} o={o} as="shop" />}
          <Parcel o={o} mine />
          <Card title="Works" info={certs?.length ? "certificate" : undefined}>
            <Lines items={o.items} extra={(i) => { return certs?.filter((c) => c.order_item_id === i.id && c.status !== "void").map((c) => <SignAs key={c.id + c.edition_no} c={open ? c : { ...c, status: "" }} />); }} />
          </Card>
        </div>
        <div className="stack">
          <Card title={to ? "Ship to" : o.buyer}>
            {to && <p>{to.name}<br />{to.phone}<br />{to.address}</p>}
            <div className="acts">{to && ["paid", "preparing", "shipped"].includes(o.status) && <Btn kind={o.status === "preparing" ? "main" : "line"} onClick={() => setLabel(true)}>Print label</Btn>}{to && <Btn kind="line" onClick={() => act(() => navigator.clipboard.writeText(`${to.name}\n${to.phone}\n${to.address}`), tx("คัดลอกที่อยู่แล้ว", "Address copied"))}>Copy address</Btn>}<Btn kind="line" onClick={() => go(chatWithBuyer(o.buyer_id))}>Message {o.buyer}</Btn></div>
          </Card>
          <Card title="Your money"><Money o={o} /></Card>
        </div>
      </div>
      {label && <LabelSheet ids={[id]} onClose={() => setLabel(false)} />}
      {ship && <ShipSheet o={o} onClose={() => setShip(false)} />}
    </>
  );
}

/** None left now. A print may come back, so it is only sold out when the whole edition is gone. */
const soldOut = (l: Row) => l.edition_total != null && l.sold >= l.edition_total;

/** A draft without a picture yet. */
const BLANK = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 4 5'%3E%3Cpath fill='%23e6e6e2' d='M0 0h4v5H0z'/%3E%3C/svg%3E";

function Works({ shop }: { shop: Row }) {
  const { m, me, act, go } = useApp();
  const { search } = useLocation();
  const asked = new URLSearchParams(search);
  const post = asked.get("post");
  const [edit, setEdit] = useState<Row | "new" | null>(null);
  const [draft, setDraft] = useState(() => draftOf(me));
  const rows = useRows("myWorks", [me]);
  // "Sell this work" on a post opens the form with that post, "Edit this work" on a work opens that one, "Add a work" an empty one.
  const wanted = asked.get("edit");
  useEffect(() => { if (post || asked.has("new")) setEdit("new"); else if (wanted && rows) setEdit(rows.find((l) => l.id === wanted) ?? null); }, [search, !rows]);
  const stock = asked.get("view") === "stock";
  if (!rows) return null;
  return (
    <Card title={stock ? "Stock" : "Works"} info={stock ? "stock" : "post"} side={!stock && <Btn onClick={() => setEdit("new")}>Add a work</Btn>}>
      <div className="chips views"><button type="button" aria-pressed={!stock} onClick={() => go("works")}>Works · {rows.length}</button><button type="button" aria-pressed={stock} onClick={() => go("works?view=stock")}>Stock</button></div>
      {stock ? <Stock /> : <>
      {draft && !edit && (
        <div className="line own" key="draft">
          <img src={draft.image || BLANK} alt="" />
          <div><b>{draft.title || tx("ยังไม่มีชื่อ", "No title yet")}</b><small>{tx("ร่าง เก็บในเครื่องนี้", "Draft, on this device")}</small></div>
          <span className="qty"><button type="button" className="link" onClick={() => setEdit("new")}>Continue</button><button type="button" className="link" onClick={() => { dropDraft(me); setDraft(null); }}>Delete</button></span>
        </div>
      )}
      {rows.map((l) => (
        <div className="line own" key={l.id}>
          <img src={l.image} alt="" />
          <div><button type="button" onClick={() => go(`/market/work/${l.id}`)}><b>{l.title}</b></button><small>{KIND[l.kind]}{l.variants && ` · ${l.variants.length} ${tx("แบบ", "options")}`}{l.status === "hidden" && " · Hidden"}{l.pinned_at && <span className="tag">Pinned</span>}{soldOut(l) && <span className="tag">{l.kind === "print" && (l.edition_size == null || l.sold < l.edition_size) ? "Out of stock" : "Sold out"}</span>}</small>{l.post && <Link className="link" to={`/showcase/${l.post}`}>See post</Link>}<Complete l={l} onEdit={() => setEdit(l)} /></div>
          <small>{tx("ขายแล้ว", "Sold")} {l.sold}{l.edition_size ? ` / ${l.edition_size}` : ""}{l.edition_total != null && l.edition_total !== l.edition_size && ` · ${tx("พร้อมขาย", "ready")} ${l.edition_total - l.sold - l.reserved}`}{l.reserved > 0 && ` · ${l.reserved} ${tx("กำลังจ่าย", "being paid")}`}{l.likes > 0 && <span className="likes"><Icon name="heart" />{l.likes}</span>}</small>
          <small>{l.kind === "digital" ? "File" : <>{tx("ค่าส่ง", "Shipping")} {baht(l.shipping_satang)}{l.weight_g && ` · ${grams(l.weight_g)}`}</>}</small>
          <span className="qty"><button type="button" className="link" aria-pressed={!!l.pinned_at} onClick={() => act(() => m.call(me, "listing_pin", l.id, !l.pinned_at), l.pinned_at ? tx("เลิกปักหมุดแล้ว", "Unpinned") : tx("ปักหมุดแล้ว ขึ้นก่อนในแท็บ Store ของโปรไฟล์", "Pinned. It comes first in your profile's Store tab"))}>{l.pinned_at ? "Unpin" : "Pin"}</button><button type="button" className="link" onClick={() => setEdit(l)}>Edit</button>
              <button type="button" className="link" onClick={() => act(() => m.call(me, "listing_show", l.id, l.status === "hidden"), l.status === "hidden" ? tx("แสดงแล้ว", "Showing") : tx("ซ่อนแล้ว", "Hidden"))}>{l.status === "hidden" ? "Show" : "Hide"}</button></span>
          <span>{spread(l) && <small>from </small>}{baht(l.price_satang)}</span>
        </div>
      ))}
      {!rows.length && <p className="th">{tx("ยังไม่มีงาน ลงชิ้นแรกได้เลย", "Nothing here yet. Add your first work")}</p>}
      </>}
      {edit && <ListingForm key={edit === "new" ? "new" : edit.id} others={rows} l={edit === "new" ? null : edit} post={post} profile={shop.profile} onClose={() => { setEdit(null); setDraft(draftOf(me)); if (search) go("works"); }} />}
    </Card>
  );
}

/** How much of what buyers ask is answered. Quiet once it is complete. */
function Complete({ l, onEdit }: { l: Row; onEdit: () => void }) {
  const c = categoryOf(l.category);
  const all = c ? asked(c, l.specs) : [];
  const n = all.filter((x) => filled(x, l.specs)).length;
  return c && n >= all.length * 0.8 ? null : <button type="button" className="link" onClick={onEdit}>{c ? `${tx("รายละเอียด", "Details")} ${n}/${all.length} · ${tx("เติม", "Add more")}` : tx("เลือกหมวด", "Choose a category")}</button>;
}

function Wallet({ paused }: { paused?: boolean }) {
  const { m, me, act, go, now } = useApp();
  const w = useWallet();
  const bank = useRows("bank", [me])?.[0];
  const rows = useRows("payouts", [me]);
  const orders = useRows("walletOrders");
  const opens = useRows("bankOpens", [me])?.[0]?.t;
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [request, setRequest] = useState("");
  if (!w || !bank || !rows || !orders) return null;
  const amountOk = toSatang(amount) >= 50000 && toSatang(amount) <= w.available;
  const pockets: [string, string, number][] = [["clock", "In progress", w.held], ["lock", "Clearing", w.clearing], ["wallet", "Can withdraw", w.available], ["bank", "Requested", w.pending], ["check", "Paid to you", w.paid]];
  return (
    <div className="stack">
      <section className="card wallet">
        <div><span className="lab">Can withdraw</span><p className="big">{baht(w.available)}</p><p className="th">{bank.bank_name} ••{bank.account_last4}{w.available > 0 && w.available < 50000 && ` · ${tx("อีก", "")} ${baht(50000 - w.available)} ${tx("ถอนได้", "more to go")}`}</p></div>
        <div className="acts"><Btn disabled={paused || w.available < 50000 || !!opens} onClick={() => { setAmount(String(w.available / 100)); setRequest(crypto.randomUUID()); setOpen(true); }}>{opens ? `Locked until ${dayTime(opens)}` : w.available < 50000 ? "From ฿500" : "Withdraw"}</Btn></div>
      </section>
      <Card title="Where your money is" info="wallet"><div className="pockets">{pockets.map(([icon, l, n]) => <div key={l} className={n ? "" : "none"}><Icon name={icon} /><b>{baht(n)}</b><small>{l}</small></div>)}</div></Card>
      <div className="two">
        <Card title="By order">{orders.length ? orders.map((o) => (
          <button type="button" className="line thin" key={o.id} onClick={() => go(`orders/${o.id}`)}><div><b>{o.works}</b><small>{o.no} · {o.money === "released" ? tx("เข้ากระเป๋าแล้ว", "In your wallet") : o.status === "disputed" ? tx("พักไว้ ลูกค้าแจ้งปัญหา", "On hold, a problem was reported") : o.status !== "completed" ? o.expected && !["paid", "preparing"].includes(o.status) && new Date(o.expected) > now ? `${tx("เข้ากระเป๋าอย่างช้า", "In your wallet by")} ${day(o.expected)}` : ["paid", "preparing"].includes(o.status) ? tx("เริ่มนับเมื่อคุณส่งของ", "The clock starts when you ship") : tx("หลังลูกค้าได้รับของ", "After the buyer has it") : `${tx("เข้ากระเป๋า", "In your wallet")} ${o.clears_at ? day(o.clears_at) : ""}`}</small></div><span>{baht(o.net_satang)}</span></button>
        )) : <p className="th">{tx("ยังไม่มียอดขาย", "No sales yet")}</p>}</Card>
        <Card title="Withdrawals">{rows.length ? rows.map((p) => (
          <div className="line thin" key={p.id}><div><b>{baht(p.amount_satang)}</b><small>{p.bank_label}</small><small className={p.status === "requested" && new Date(p.due_at) < now ? "warn" : ""}>{p.status !== "requested" ? p.reference : new Date(p.due_at) < now ? tx("เลยกำหนดแล้ว ขอโทษด้วย ทีมงานกำลังโอน", "Late, sorry. Our team is on it") : `${tx("โอนภายใน", "Sent by")} ${dayTime(p.due_at)}`}</small></div><span className="tag">{p.status === "requested" ? "Requested" : p.status === "paid" ? "Paid" : "Returned"}</span></div>
        )) : <p className="th">{tx("ยังไม่เคยถอน", "None yet")}</p>}</Card>
      </div>
      <Docs name="myDocs" args={[me, "seller"]} title="Receipts and statements" />
      {open && (
        <Sheet title="Withdraw" sub={`${bank.bank_name} ••${bank.account_last4} ${bank.account_name}`} info="wallet" onClose={() => setOpen(false)}>
          <Field label="Amount (THB)" bad={!amountOk && `฿500 – ${baht(w.available)}`} hint={`฿500 – ${baht(w.available)} · ${tx("โอนภายใน 3 วัน", "sent within 3 days")}`}><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
          <div className="acts"><BackBtn />
            <Btn disabled={!amountOk} onClick={async () => { if (await act(() => m.call(me, "payout_request", toSatang(amount), request), tx("ส่งคำขอถอนแล้ว", "On its way"))) setOpen(false); }}>Withdraw</Btn></div>
        </Sheet>
      )}
    </div>
  );
}

function Settings({ shop }: { shop: Row }) {
  const { m, me, act, go, now } = useApp();
  const bank = useRows("bank", [me])?.[0];
  const used = useRows("vacationDays")?.[0]?.n;
  const [days, setDays] = useState("7");
  const waiting = useRows("sellerTodo", [me])?.filter((o) => ["paid", "preparing"].includes(o.status));
  // Bangkok's calendar. The first day possible is 24 hours from now, any later one starts at midnight.
  const first = new Date(+now + 864e5).toLocaleDateString("sv-SE", { timeZone: "Asia/Bangkok" });
  const [from, setFrom] = useState("");
  const span = num(days);
  const spanOk = Number.isInteger(span) && span >= 1 && span <= 30;
  const dateOk = !from || (from >= first && from <= new Date(+now + 365 * 864e5).toLocaleDateString("sv-SE", { timeZone: "Asia/Bangkok" }));
  const [note, setNote] = useState("");
  const [b, setB] = useState({ bank: "KBank", holder: "", account: "" });
  const sending = useRows("payouts", [me])?.filter((p) => p.status === "requested") ?? [];
  const [open, setOpen] = useState(false);
  return (
    <div className="stack">
      <div className="two">
        <div className="stack">
          <ShopWords shop={shop} />
          <AddressBook side="shop" />
          <ProfileLink shop={shop} />
        </div>
        <div className="stack">
          <Card title="Vacation mode" info="vacation">
            {shop.vacation_until ? <><p className="box">{day(shop.vacation_from)} – {day(shop.vacation_until)}{shop.vacation_note && <small>“{shop.vacation_note}”</small>}</p><div className="acts"><EndVacation shop={shop} /></div></> : <>
              <div className="two-up">
                <Field label="Days" bad={!spanOk && tx("วันเต็ม 1–30", "Whole days, 1 to 30")} hint={`${tx("ปีนี้เหลือ", "Left this year")} ${Math.floor(60 - (used ?? 0))}`}><input inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} /></Field>
                <Field label="First day off" bad={!dateOk && tx("เลือกวันภายใน 1 ปี", "Pick a day within a year")}><input type="date" min={first} value={from || first} onChange={(e) => setFrom(e.target.value)} /></Field>
              </div>
              <Field label="Note to buyers"><input value={note} onChange={(e) => setNote(e.target.value)} placeholder={tx("ไปทะเล กลับวันที่ 12", "At the sea, back on the 12th")} /></Field>
              {!!waiting?.length && <div className="box">{tx("ยังต้องส่งตามกำหนดเดิม", "Still to ship on time")}{" "}{waiting.map((o) => <button type="button" className="link" key={o.id} onClick={() => go(`orders/${o.id}`)}>{o.no} · {day(o.ship_by)}</button>)}</div>}
              <div className="acts"><Btn disabled={!spanOk || !dateOk} onClick={() => act(async () => {
                const start = from > first ? `${from}T00:00:00+07:00` : (await m.q(me, "tomorrow"))[0].t;
                await m.call(me, "vacation_set", start, span, note);
              }, tx("ตั้งพักร้อนแล้ว", "Vacation planned"))}>Plan vacation</Btn></div>
            </>}
          </Card>
          <Card title="Credit cards" info="cards" side={<button type="button" role="switch" className="switch" aria-label="Take credit cards" aria-checked={shop.card} onClick={() => act(() => m.call(me, "shop_card", !shop.card), shop.card ? tx("ปิดรับบัตรแล้ว", "Cards are off") : tx("เปิดรับบัตรแล้ว", "Cards are on"))}><i /></button>}>
            <p className="th">{shop.card ? tx("ลูกค้าจ่ายด้วยบัตรได้ คุณได้เงินเท่ากับ PromptPay", "Buyers can pay by card. You get the same as with PromptPay") : tx("ลูกค้าจ่ายได้ด้วย PromptPay เท่านั้น", "Buyers can only pay with PromptPay")}</p>
          </Card>
          <Card title="Bank account" info="bank">
            {bank && <KV rows={[["Bank", bank.bank_name], ["Name", bank.account_name], ["Account", bank.account_no || `•• ${bank.account_last4}`]]} />}
            <div className="acts"><Btn kind="line" onClick={() => { setB({ bank: bank?.bank_name ?? "KBank", holder: bank?.account_name ?? "", account: "" }); setOpen(true); }}>Change</Btn></div>
          </Card>
        </div>
      </div>
      <NotifySettings />
      {open && (
        <Sheet title="Change bank account" info="bank" sub={tx("ถอนเงินไม่ได้ 72 ชม. หลังเปลี่ยน", "No withdrawals for 72 hours after")} dirty={!!b.account} onClose={() => setOpen(false)}>
          {!!sending.length && <p className="box">{baht(sending.reduce((n, p) => n + p.amount_satang, 0))} {tx("ที่ขอถอนไว้แล้ว ยังไปบัญชีเดิม", "you already asked for still goes to the old account")} {sending[0].bank_label}</p>}
          <BankFields f={b} setF={setB} />
          <div className="acts"><BackBtn /><Btn onClick={async () => { if (await act(() => m.call(me, "bank_change", b.bank, b.holder, b.account), tx("เปลี่ยนบัญชีแล้ว", "Account changed"))) setOpen(false); }}>Change</Btn></div>
        </Sheet>
      )}
    </div>
  );
}

function ShopWords({ shop }: { shop: Row }) {
  const { m, me, act } = useApp();
  const [f, setF] = useState({ name: shop.name, bio: shop.bio });
  return (
    <Card title="Your shop">
      <Field label="Shop name"><input value={f.name} maxLength={60} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      <Field label="About"><textarea rows={3} maxLength={300} value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} /></Field>
      <div className="acts"><Btn onClick={() => act(() => m.call(me, "shop_edit", f.name, f.bio), tx("บันทึกแล้ว", "Saved"))}>Save</Btn></div>
    </Card>
  );
}

/** Ties the shop to the artist's profile on the main site, both ways. */
function ProfileLink({ shop }: { shop: Row }) {
  const { m, me, act } = useApp();
  const [handle, setHandle] = useState<string>(shop.profile);
  // A whole link to the profile works too.
  const name = handle.trim().replace(/^.*samecor\.com\//i, "").replace(/^@/, "").replace(/[/?#].*$/, "");
  const [wrong, setWrong] = useState("");
  const posts = useRows("myWorks", [me])?.filter((l) => l.post).length ?? 0;
  return (
    <Card title="SAMECOR profile" info="post" side={shop.profile && <span className="tag ok">Connected</span>}>
      <Field label="Handle" bad={wrong} hint={tx("เว็บจริงใช้โปรไฟล์ที่คุณล็อกอินอยู่เท่านั้น", "On samecor.com this is only ever your own, the one you are logged in to")}><input value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="@yourname" autoComplete="off" /></Field>
      <div className="acts">
        {shop.profile && posts > 0 && name && name !== shop.profile
          ? <Ask label="Change" title={`Change to @${name}?`} sub={tx(`${posts} โพสต์ของ @${shop.profile} จะไม่มีปุ่มซื้อ ต้องใส่ลิงก์ใหม่ทีละงาน`, `${posts} ${posts === 1 ? "post" : "posts"} of @${shop.profile} will lose the buy button. You would link them again one by one`)} ok="Change" run={() => m.call(me, "shop_profile", name)} done={tx("บันทึกแล้ว", "Saved")} />
          : <Btn kind="line" disabled={!name || name === shop.profile} onClick={async () => { setWrong(""); await m.call(me, "shop_profile", name).then(() => act(async () => {}, tx("บันทึกแล้ว", "Saved")), (e) => setWrong(errorText(e))); }}>{shop.profile ? "Change" : "Connect"}</Btn>}
        {shop.profile && <Ask label="Disconnect" title={`Disconnect @${shop.profile}?`} sub={tx(`${posts} โพสต์จะไม่มีปุ่มซื้อ ผูกกลับแล้วต้องใส่ลิงก์ใหม่ งานยังขายในร้านตามปกติ`, `${posts} ${posts === 1 ? "post loses its" : "posts lose their"} buy button, and you would link them again. The works stay in your shop`)} ok="Disconnect" run={async () => { await m.call(me, "shop_profile", ""); setHandle(""); }} done={tx("ยกเลิกแล้ว", "Disconnected")} />}
      </div>
    </Card>
  );
}
