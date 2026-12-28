import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { getWork } from "@/server/queries/work";
import { Apply, InReview } from "./apply";
import { chatWithBuyer, Latest, Messages } from "./chat";
import { Docs } from "./docs";
import type { Row } from "./market";
import { NotifySettings } from "./notify";
import { Money, OrderRow, OrderTable, Problem, Stars, Track } from "./order";
import { Lines, Parcel, ShipSheet } from "./parcel";
import { shrink } from "./photos";
import { Ask, Back, BackBtn, BankFields, Btn, Card, Elsewhere, Empty, errorText, Field, Help, Icon, KV, LoginFirst, Sheet, Status, useApp, useRows } from "./ui";
import { AI, baht, day, dayTime, grams, KIND, num, statusLine, toSatang, tx } from "./words";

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
          <Btn kind="line" onClick={() => act(() => m.call(me, "vacation_end"), shop.away ? tx("เปิดร้านแล้ว", "Your shop is open") : tx("ยกเลิกแล้ว", "Cancelled"))}>{shop.away ? "Open now" : "Cancel"}</Btn>
        </div>
      )}
      {path[0] === "orders" ? (path[1] ? <SellerOrder id={path[1]} /> : <SellerOrders />)
        : path[0] === "messages" ? <Messages side="shop" /> : paused ? (path[0] === "wallet" ? <Wallet paused /> : <><SellerOrders /><Help about={shop.name} /></>) : path[0] === "works" ? <Works shop={shop} /> : path[0] === "wallet" ? <Wallet /> : path[0] === "settings" ? <Settings shop={shop} /> : <Overview shop={shop} />}
    </>
  );
}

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
        <button type="button" onClick={() => go("wallet")}><b>{baht(w.held + w.clearing)}</b><small>On the way</small></button>
        <button type="button" onClick={() => go("works")}><b>{reviews?.length ? (reviews.reduce((n, r) => n + r.stars, 0) / reviews.length).toFixed(1) : "–"}</b><small>Rating</small></button>
      </section>
      {!shop.profile && <div className="banner"><span>{tx("ผูกโปรไฟล์ SAMECOR ให้โพสต์ของคุณมีปุ่มซื้อ", "Connect your SAMECOR profile and your posts get a buy button")}</span><Btn onClick={() => go("settings")}>Connect</Btn></div>}
      <Card title="To do" info="ship">
        {rows.length ? <OrderTable>{rows.map((o) => <OrderRow key={o.id} o={o} to={`orders/${o.id}`} who={due(o, now)} />)}</OrderTable>
          : <p className="th">{tx("ไม่มีอะไรค้าง", "All done")}</p>}
      </Card>
      <Latest side="shop" />
      {!!reviews?.length && <Card title="Reviews"><ul className="notes cols-2">{reviews.slice(0, 4).map((r) => <li key={r.order_item_id}><b>{r.buyer_name} <Stars n={r.stars} /></b><span>{r.body}</span><small>{r.title} · {day(r.created_at)}</small></li>)}</ul></Card>}
      <Elsewhere profile={shop.profile} />
    </div>
  );
}

/** What the artist owes this order, and by when. */
const due = (o: Row, now: Date) => o.status === "disputed" ? tx("ลูกค้าแจ้งปัญหา", "Reported, needs you") : !["paid", "preparing"].includes(o.status) ? "" : new Date(o.ship_by) < now ? tx("เลยกำหนดส่ง", "Late") : `${tx("ส่งภายใน", "Ship by")} ${day(o.ship_by)}`;

function SellerOrders() {
  const { me, now } = useApp();
  const rows = useRows("sellerOrders", [me]);
  if (!rows) return null;
  if (!rows.length) return <Empty text={tx("ยังไม่มีออเดอร์", "No orders yet")} />;
  return <Card title="Orders"><OrderTable>{rows.map((o) => <OrderRow key={o.id} o={o} who={[o.buyer, due(o, now)].filter(Boolean).join(" · ")} to={`orders/${o.id}`} />)}</OrderTable></Card>;
}

function SellerOrder({ id }: { id: string }) {
  const { m, me, act, go, now } = useApp();
  const o = useRows("sellerOrder", [id])?.[0];
  const to = useRows("shipTo", [id])?.[0];
  const d = useRows("disputeOf", [id])?.[0];
  const certs = useRows("certificatesOf", [id]);
  const [ship, setShip] = useState(false);
  if (!o) return null;
  const open = ["paid", "preparing"].includes(o.status);
  return (
    <>
      <Back to="orders" label="Orders" />
      <div className="two wide">
        <div className="stack">
          <Card title={o.no} info={open ? "ship" : undefined} side={<Status s={o.status} />}
            sub={open ? `${new Date(o.ship_by) < now ? tx("เลยกำหนดส่ง", "Was due") : tx("ส่งภายใน", "Ship by")} ${day(o.ship_by)}` : o.status === "completed" ? (o.money === "released" ? tx("เงินเข้ากระเป๋าแล้ว", "The money is in your wallet") : tx("รอ Stripe เคลียร์เงิน", "Waiting for Stripe to clear the money")) : statusLine(o.status)}>
            <Track o={o} />
            {open && (
              <div className="acts">
                {o.status === "paid" ? <Btn onClick={() => act(() => m.call(me, "order_accept", id), tx("รับออเดอร์แล้ว", "Accepted"))}>Accept order</Btn> : <Btn onClick={() => setShip(true)}>Ship it</Btn>}
                <Ask label="Can't fulfil" title="Cancel this order?" sub={tx("ลูกค้าได้เงินคืนเต็มจำนวน และเห็นเหตุผลนี้", "The buyer gets a full refund and sees this reason")} field="Reason" run={(t) => m.call(me, "order_reject", id, t)} done={tx("ยกเลิกแล้ว", "Cancelled")} />
              </div>
            )}
          </Card>
          {d && <Problem d={d} o={o} as="shop" />}
          <Parcel o={o} mine />
          <Card title="Works" info={certs?.length ? "certificate" : undefined}>
            <Lines items={o.items} extra={(i) => { const nos = certs?.filter((c) => c.title === i.title); return !!nos?.length && <small>{tx("เซ็นเลข", "Sign as")} {nos.map((c) => `No. ${c.edition_no}`).join(", ")}</small>; }} />
          </Card>
        </div>
        <div className="stack">
          <Card title={to ? "Ship to" : o.buyer}>
            {to && <p>{to.name}<br />{to.phone}<br />{to.address}</p>}
            <div className="acts">{to && <Btn kind="line" onClick={() => act(() => navigator.clipboard.writeText(`${to.name}\n${to.phone}\n${to.address}`), tx("คัดลอกที่อยู่แล้ว", "Address copied"))}>Copy address</Btn>}<Btn kind="line" onClick={() => go(chatWithBuyer(o.buyer_id))}>Message {o.buyer}</Btn></div>
          </Card>
          <Card title="Your money"><Money o={o} mine /></Card>
        </div>
      </div>
      {ship && <ShipSheet o={o} onClose={() => setShip(false)} />}
    </>
  );
}

const postId = (link: string) => link.toLowerCase().match(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/)?.[0] ?? "";
const postLink = (id: string) => `samecor.com/showcase/${id}`;
const ART = ["tide", "suns", "hills", "grain", "grid", "vessel", "garden", "loop"].map((a) => `/images/market/${a}.webp`);

function Works({ shop }: { shop: Row }) {
  const { m, me, act, go } = useApp();
  const { search } = useLocation();
  const asked = new URLSearchParams(search);
  const post = asked.get("post");
  const [edit, setEdit] = useState<Row | "new" | null>(null);
  const rows = useRows("myWorks", [me]);
  // "Sell this work" on a post opens the form with that post, "Edit this work" on a work opens that one, "Add a work" an empty one.
  const wanted = asked.get("edit");
  useEffect(() => { if (post || asked.has("new")) setEdit("new"); else if (wanted && rows) setEdit(rows.find((l) => l.id === wanted) ?? null); }, [search, !rows]);
  if (!rows) return null;
  return (
    <Card title="Works" info="post" side={<Btn onClick={() => setEdit("new")}>Add a work</Btn>}>
      {rows.map((l) => (
        <div className="line own" key={l.id}>
          <img src={l.image} alt="" />
          <div><button type="button" onClick={() => go(`/market/work/${l.id}`)}><b>{l.title}</b></button><small>{KIND[l.kind]}{l.status === "hidden" && " · Hidden"}{l.post && " · Post linked"}</small></div>
          <small>{tx("ขายแล้ว", "Sold")} {l.sold}{l.edition_total ? ` / ${l.edition_total}` : ""}{l.reserved > 0 && ` · ${l.reserved} ${tx("กำลังจ่าย", "being paid")}`}</small>
          <small>{l.kind === "digital" ? "File" : <>{tx("ค่าส่ง", "Shipping")} {baht(l.shipping_satang)}{l.weight_g && ` · ${grams(l.weight_g)}`}</>}</small>
          <span className="qty"><button type="button" className="link" onClick={() => setEdit(l)}>Edit</button>
              <button type="button" className="link" onClick={() => act(() => m.call(me, "listing_show", l.id, l.status === "hidden"), l.status === "hidden" ? tx("แสดงแล้ว", "Showing") : tx("ซ่อนแล้ว", "Hidden"))}>{l.status === "hidden" ? "Show" : "Hide"}</button></span>
          <span>{baht(l.price_satang)}</span>
        </div>
      ))}
      {!rows.length && <p className="th">{tx("ยังไม่มีงาน ลงชิ้นแรกได้เลย", "Nothing here yet. Add your first work")}</p>}
      {edit && <WorkSheet key={edit === "new" ? "new" : edit.id} l={edit === "new" ? null : edit} post={post} profile={shop.profile} onClose={() => { setEdit(null); if (search) go("works"); }} />}
    </Card>
  );
}

function WorkSheet({ l, post, profile, onClose }: { l: Row | null; post: string | null; profile: string; onClose: () => void }) {
  const { m, me, act } = useApp();
  const start = {
    kind: l?.kind ?? "print", title: l?.title ?? "", story: l?.story ?? "", medium: l?.medium ?? "", size: l?.size ?? "", image: l?.image ?? "",
    ai: l?.ai_use ?? "none", price: l ? String(l.price_satang / 100) : "", ship: l ? String(l.shipping_satang / 100) : "", more: l?.shipping_extra_satang != null ? String(l.shipping_extra_satang / 100) : "", weight: l?.weight_g ? String(l.weight_g) : "", parcel: l?.parcel ?? "", of: l?.edition_total ? String(l.edition_total) : "", file: "", post: l?.post ? postLink(l.post) : "",
  };
  const [f, setF] = useState(start);
  const [tried, setTried] = useState(false);
  const [postBad, setPostBad] = useState("");
  /** Title and picture come from the post, so a work already on SAMECOR is not typed twice. */
  const fromPost = async (link: string) => {
    setPostBad("");
    if (!link.trim()) return;
    const id = postId(link);
    if (!id) return setPostBad(tx("วางลิงก์แบบ samecor.com/showcase/…", "Paste a link like samecor.com/showcase/…"));
    const refused = await m.checkPost(me, id).then(() => "", errorText);
    if (refused) return setPostBad(refused);
    const w = await getWork(id).catch(() => null);
    if (w) setF((v) => ({ ...v, post: postLink(id), title: v.title || (w.title ?? "").slice(0, 120), story: v.story || (w.description ?? "").slice(0, 600), image: w.cover_url || v.image }));
  };
  useEffect(() => { if (!l && post) { setF((v) => ({ ...v, post: postLink(post) })); void fromPost(post); } }, []);
  const on = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const price = toSatang(f.price);
  const digital = f.kind === "digital";
  const locked = !!l && l.sold + l.reserved > 0;
  // Somebody owns one: it stays the work they bought.
  const fixed = !!l && l.sold > 0 && !digital;
  const need = (v: string) => !v.trim() && tx("ต้องกรอก", "Needed");
  const bad = {
    title: need(f.title), medium: need(f.medium), size: !digital && need(f.size), file: digital && !l && !f.file && tx("เลือกไฟล์", "Choose the file"), image: !f.image && tx("เลือกรูป", "Choose a picture"),
    of: f.kind === "print" && !!f.of.trim() && !(Number.isInteger(num(f.of)) && num(f.of) >= 1 && num(f.of) <= 10000) && tx("เลขเต็ม 1 ขึ้นไป หรือเว้นว่าง", "A whole number from 1, or leave it empty"),
    weight: !digital && !!f.weight.trim() && !(num(f.weight) >= 1 && num(f.weight) <= 100000) && tx("เป็นกรัม 1–100,000", "In grams, 1 to 100,000"),
    price: (price < 2000 || price > 100000000) && tx("฿20 ถึง ฿1,000,000", "฿20 to ฿1,000,000"),
    ship: !digital && !(num(f.ship) >= 0) && tx("ส่งฟรีใส่ 0", "Free shipping is 0"),
    more: !!f.more.trim() && !(num(f.more) >= 0 && toSatang(f.more) <= toSatang(f.ship)) && tx("ต้องไม่แพงกว่าค่าส่งปกติ", "Not more than the shipping price"),
  };
  const show = tried ? bad : ({} as Partial<typeof bad>);
  const save = async () => {
    setTried(true);
    if (await act(async () => {
      if (Object.values(bad).some(Boolean)) throw new Error("missing_fields");
      if (postBad) throw new Error("post_wrong");
      const id = await m.call(me, "listing_save", l?.id ?? null, {
        kind: f.kind, title: f.title, story: f.story, medium: f.medium, size: digital ? "" : f.size, image: f.image, file_name: digital ? f.file || l?.file_name || "" : "", ai_use: f.ai,
        price_satang: price, shipping_satang: digital ? 0 : toSatang(f.ship), shipping_extra_satang: digital || !f.more.trim() ? null : toSatang(f.more),
        weight_g: digital || !f.weight.trim() ? null : Math.round(num(f.weight)), parcel: digital ? "" : f.parcel, edition_total: f.kind === "print" && f.of.trim() ? num(f.of) : null,
      });
      if (postId(f.post) !== (l?.post ?? "")) await m.call(me, "listing_post", id, postId(f.post));
    }, tx("บันทึกแล้ว", "Saved"))) onClose();
  };
  return (
    <Sheet title={l ? "Edit work" : "Add a work"} sub={fixed ? tx("ขายไปแล้ว ชื่อ รูป ขนาด และเทคนิคจึงล็อกไว้", "A copy is sold, so title, picture, size and medium are fixed") : undefined} look="wide" dirty={JSON.stringify(f) !== JSON.stringify(start)} onClose={onClose}>
      <div className="form"><div>
        <span className="lab">Type</span>
        <div className="chips">{Object.entries(KIND).map(([k, v]) => <button type="button" key={k} disabled={locked} aria-pressed={f.kind === k} onClick={() => setF({ ...f, kind: k })}>{v}</button>)}</div>
        <Field label="Post on SAMECOR" info="post" bad={postBad} hint={profile ? undefined : tx("ผูกโปรไฟล์ใน Settings ก่อน", "Connect your profile in Settings first")}>
          <input value={f.post} disabled={!profile} onChange={on("post")} onBlur={(e) => void fromPost(e.target.value)} placeholder="samecor.com/showcase/…" autoComplete="off" />
        </Field>
        <span className="lab">Picture</span>
        {show.image && <p className="warn">{show.image}</p>}
        <div className="pics">{[...(!f.image || ART.includes(f.image) ? [] : [f.image]), ...(fixed ? [] : ART)].map((a) => <button type="button" key={a} disabled={fixed} aria-label={a.startsWith("/images/market/") ? a.slice(15, -5) : "Your picture"} aria-pressed={f.image === a} onClick={() => setF({ ...f, image: a })}><img src={a} alt="" /></button>)}
          {!fixed && <label className="add"><Icon name="camera" /><small>Upload</small><input type="file" accept="image/*" aria-label="Upload a picture" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void act(async () => { const image = await shrink(file); setF((v) => ({ ...v, image })); }); }} /></label>}</div>
        {!fixed && <p className="th">{tx("อัปรูปของคุณ หรือเลือกรูปตัวอย่างของพรีวิว", "Upload yours, or pick one of the preview's sample pictures")}</p>}
      </div><div>
        <Field label="Title" bad={show.title}><input value={f.title} disabled={fixed} maxLength={120} onChange={on("title")} /></Field>
        <Field label="Story"><textarea rows={2} value={f.story} onChange={on("story")} /></Field>
        <Field label="Medium" bad={show.medium}><input value={f.medium} disabled={fixed} onChange={on("medium")} placeholder="Giclée on cotton paper" /></Field>
        {digital ? <div className={show.file ? "field bad" : "field"}><span className="lab">File</span>
          <label className="file"><Icon name="save" /><span>{f.file || (l ? l.file_name : "") || tx("เลือกไฟล์ที่ลูกค้าจะได้", "Choose what the buyer gets")}</span><b>{f.file || l ? "Replace" : "Choose"}</b>
            <input type="file" aria-label="File" onChange={(e) => { const file = e.target.files?.[0]; if (file) setF({ ...f, file: file.name.slice(0, 200) }); }} /></label>
          {show.file ? <small role="alert">{show.file}</small> : <small>{tx("พรีวิวเก็บแค่ชื่อไฟล์", "The preview keeps only its name")}</small>}</div>
          : <Field label="Size" bad={show.size}><input value={f.size} disabled={fixed} onChange={on("size")} placeholder="A3 · 29.7 × 42 cm" /></Field>}
        <div className="two-up">
          {f.kind === "print" && <Field label="Copies" info="certificate" bad={show.of} hint={locked ? tx("ขายแล้ว เปลี่ยนไม่ได้", "Sold, so it is fixed") : tx("ว่าง = ไม่จำกัด", "Empty = open edition")}><input inputMode="numeric" value={f.of} disabled={locked} onChange={on("of")} /></Field>}
          <Field label="AI use" info="ai"><select value={f.ai} disabled={fixed} onChange={on("ai")}>{Object.entries(AI).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        </div>
      </div><div>
        <Field label="Price (THB)" info="commission" bad={show.price} hint={price ? `${tx("คุณได้", "You get")} ${baht(price - Math.round(price / 10))}` : undefined}><input inputMode="decimal" value={f.price} onChange={on("price")} /></Field>
        {!digital && <div className="two-up">
          <Field label="Shipping (THB)" info="shipPrice" bad={show.ship} hint={price > 100000 ? tx("เกิน ฿1,000 รวมค่าประกันด้วย", "Over ฿1,000: include insurance") : undefined}><input inputMode="decimal" value={f.ship} onChange={on("ship")} /></Field>
          <Field label="Each extra piece" bad={show.more}><input inputMode="decimal" value={f.more} onChange={on("more")} /></Field>
          <Field label="Packed weight (g)" bad={show.weight}><input inputMode="numeric" value={f.weight} onChange={on("weight")} placeholder="350" /></Field>
          <Field label="Packed size"><input value={f.parcel} maxLength={60} onChange={on("parcel")} placeholder="Tube 45 cm" /></Field>
        </div>}
      </div></div>
      <div className="acts end"><BackBtn /><Btn onClick={save}>Save</Btn></div>
    </Sheet>
  );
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
  const pockets: [string, string, number][] = [["clock", "In progress", w.held], ["lock", "Clearing", w.clearing], ["wallet", "Can withdraw", w.available], ["bank", "Being sent", w.pending], ["check", "Paid to you", w.paid]];
  return (
    <div className="stack">
      <section className="card wallet">
        <div><span className="lab">Can withdraw</span><p className="big">{baht(w.available)}</p><p className="th">{bank.bank_name} ••{bank.account_last4}{w.available > 0 && w.available < 50000 && ` · ${tx("อีก", "")} ${baht(50000 - w.available)} ${tx("ถอนได้", "more to go")}`}</p></div>
        <div className="acts"><Btn disabled={paused || w.available < 50000 || !!opens} onClick={() => { setAmount(String(w.available / 100)); setRequest(crypto.randomUUID()); setOpen(true); }}>{opens ? `Locked until ${dayTime(opens)}` : w.available < 50000 ? "From ฿500" : "Withdraw"}</Btn></div>
      </section>
      <Card title="Where your money is" info="wallet"><div className="pockets">{pockets.map(([icon, l, n]) => <div key={l} className={n ? "" : "none"}><Icon name={icon} /><b>{baht(n)}</b><small>{l}</small></div>)}</div></Card>
      <div className="two">
        <Card title="By order">{orders.length ? orders.map((o) => (
          <button type="button" className="line thin" key={o.id} onClick={() => go(`orders/${o.id}`)}><div><b>{o.works}</b><small>{o.no} · {o.money === "released" ? tx("เข้ากระเป๋าแล้ว", "In your wallet") : o.status !== "completed" ? tx("รอออเดอร์จบ", "Order in progress") : `${tx("เข้ากระเป๋า", "In your wallet")} ${o.clears_at ? day(o.clears_at) : ""}`}</small></div><span>{baht(o.net_satang)}</span></button>
        )) : <p className="th">{tx("ยังไม่มียอดขาย", "No sales yet")}</p>}</Card>
        <Card title="Withdrawals">{rows.length ? rows.map((p) => (
          <div className="line thin" key={p.id}><div><b>{baht(p.amount_satang)}</b><small>{p.bank_label}</small><small className={p.status === "requested" && new Date(p.due_at) < now ? "warn" : ""}>{p.status !== "requested" ? p.reference : new Date(p.due_at) < now ? tx("เลยกำหนดแล้ว ขอโทษด้วย ทีมงานกำลังโอน", "Late, sorry. Our team is on it") : `${tx("โอนภายใน", "Sent by")} ${dayTime(p.due_at)}`}</small></div><span className="tag">{p.status === "requested" ? "On its way" : p.status === "paid" ? "Paid" : "Returned"}</span></div>
        )) : <p className="th">{tx("ยังไม่เคยถอน", "None yet")}</p>}</Card>
      </div>
      <Docs name="myDocs" args={[me, "seller"]} title="Receipts and statements" />
      {open && (
        <Sheet title="Withdraw" sub={`${bank.bank_name} ••${bank.account_last4} ${bank.account_name}`} info="wallet" onClose={() => setOpen(false)}>
          <Field label="Amount (THB)" hint={`฿500 – ${baht(w.available)} · ${tx("โอนภายใน 3 วัน", "sent within 3 days")}`}><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
          <div className="acts"><BackBtn />
            <Btn onClick={async () => { if (await act(() => m.call(me, "payout_request", toSatang(amount), request), tx("ส่งคำขอถอนแล้ว", "On its way"))) setOpen(false); }}>Withdraw</Btn></div>
        </Sheet>
      )}
    </div>
  );
}

function Settings({ shop }: { shop: Row }) {
  const { m, me, act, now } = useApp();
  const bank = useRows("bank", [me])?.[0];
  const used = useRows("vacationDays")?.[0]?.n;
  const [days, setDays] = useState("7");
  const waiting = useRows("sellerTodo", [me])?.filter((o) => ["paid", "preparing"].includes(o.status)).length;
  // Bangkok's calendar. The first day possible is 24 hours from now, any later one starts at midnight.
  const first = new Date(+now + 864e5).toLocaleDateString("sv-SE", { timeZone: "Asia/Bangkok" });
  const [from, setFrom] = useState("");
  const span = num(days);
  const spanOk = Number.isInteger(span) && span >= 1 && span <= 30;
  const [note, setNote] = useState("");
  const [b, setB] = useState({ bank: "KBank", holder: "", account: "" });
  const [open, setOpen] = useState(false);
  return (
    <div className="stack">
      <div className="two">
        <div className="stack">
          {bank && <ShopWords shop={shop} back={bank.return_address} />}
          <ProfileLink shop={shop} />
        </div>
        <div className="stack">
          <Card title="Vacation mode" info="vacation">
            {shop.vacation_until ? <p className="box">{day(shop.vacation_from)} – {day(shop.vacation_until)}</p> : <>
              <div className="two-up">
                <Field label="Days" bad={!spanOk && tx("วันเต็ม 1–30", "Whole days, 1 to 30")} hint={`${tx("ปีนี้เหลือ", "Left this year")} ${Math.floor(60 - (used ?? 0))}`}><input inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} /></Field>
                <Field label="First day off"><input type="date" min={first} value={from || first} onChange={(e) => setFrom(e.target.value)} /></Field>
              </div>
              <Field label="Note to buyers"><input value={note} onChange={(e) => setNote(e.target.value)} placeholder={tx("ไปทะเล กลับวันที่ 12", "At the sea, back on the 12th")} /></Field>
              {!!waiting && <p className="box">{tx(`มี ${waiting} ออเดอร์รอส่ง ต้องส่งตามกำหนดเดิม`, `${waiting} ${waiting > 1 ? "orders still have" : "order still has"} to ship on time`)}</p>}
              <div className="acts"><Btn disabled={!spanOk} onClick={() => act(async () => {
                const start = from > first ? `${from}T00:00:00+07:00` : (await m.q(me, "tomorrow"))[0].t;
                await m.call(me, "vacation_set", start, span, note);
              }, tx("ตั้งพักร้อนแล้ว", "Vacation planned"))}>Plan vacation</Btn></div>
            </>}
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
          <BankFields f={b} setF={setB} />
          <div className="acts"><BackBtn /><Btn onClick={async () => { if (await act(() => m.call(me, "bank_change", b.bank, b.holder, b.account), tx("เปลี่ยนบัญชีแล้ว", "Account changed"))) setOpen(false); }}>Change</Btn></div>
        </Sheet>
      )}
    </div>
  );
}

function ShopWords({ shop, back }: { shop: Row; back: string }) {
  const { m, me, act } = useApp();
  const [f, setF] = useState({ name: shop.name, bio: shop.bio, back });
  return (
    <Card title="Your shop">
      <Field label="Shop name"><input value={f.name} maxLength={60} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      <Field label="About"><textarea rows={3} maxLength={300} value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} /></Field>
      <Field label="Return address" info="returns" hint={tx("ลูกค้าเห็นเมื่อคุณขอของคืนเท่านั้น", "Buyers see it only when you ask for a return")}><textarea rows={3} value={f.back} onChange={(e) => setF({ ...f, back: e.target.value })} placeholder={tx("ชื่อ ที่อยู่ เบอร์โทร", "Name, address, phone")} /></Field>
      <div className="acts"><Btn onClick={() => act(() => m.call(me, "shop_edit", f.name, f.bio, f.back), tx("บันทึกแล้ว", "Saved"))}>Save</Btn></div>
    </Card>
  );
}

/** Ties the shop to the artist's profile on the main site, both ways. */
function ProfileLink({ shop }: { shop: Row }) {
  const { m, me, act } = useApp();
  const [handle, setHandle] = useState<string>(shop.profile);
  const posts = useRows("myWorks", [me])?.filter((l) => l.post).length ?? 0;
  return (
    <Card title="SAMECOR profile" info="post" side={shop.profile && <span className="tag ok">Connected</span>}>
      <Field label="Handle" hint={tx("เว็บจริงใช้โปรไฟล์ที่คุณล็อกอินอยู่เท่านั้น", "On samecor.com this is only ever your own, the one you are logged in to")}><input value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="@yourname" autoComplete="off" /></Field>
      <div className="acts">
        <Btn kind="line" disabled={!handle.trim() || handle.trim().replace(/^@/, "") === shop.profile} onClick={() => act(() => m.call(me, "shop_profile", handle), tx("บันทึกแล้ว", "Saved"))}>{shop.profile ? "Change" : "Connect"}</Btn>
        {shop.profile && <Ask label="Disconnect" title={`Disconnect @${shop.profile}?`} sub={tx(`${posts} โพสต์จะไม่มีปุ่มซื้อ งานยังขายในร้านตามปกติ`, `${posts} ${posts === 1 ? "post loses its" : "posts lose their"} buy button. The works stay in your shop`)} ok="Disconnect" run={async () => { await m.call(me, "shop_profile", ""); setHandle(""); }} done={tx("ยกเลิกแล้ว", "Disconnected")} />}
      </div>
    </Card>
  );
}
