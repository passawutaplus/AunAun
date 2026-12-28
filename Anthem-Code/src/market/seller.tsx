import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { getWork } from "@/server/queries/work";
import { Apply, InReview } from "./apply";
import { Back, DisputeCard, Money, OrderRow, OrderTable, Track } from "./buyer";
import { chatWithBuyer, Latest, Messages } from "./chat";
import { Docs } from "./docs";
import type { Row } from "./market";
import { Lines, Parcel, ShipSheet } from "./parcel";
import { Ask, BankFields, Btn, Card, Empty, Field, Icon, KV, LoginFirst, Sheet, Status, useApp, useRows } from "./ui";
import { AI, baht, day, dayTime, grams, KIND, STATUS } from "./words";


export function SellerApp() {
  const { me, path, m, act } = useApp();
  const rows = useRows(me ? "shop" : null, [me]);
  if (!me) return <LoginFirst title="Log in first" text="ล็อกอินก่อน แล้วสมัครเปิดร้านขายผลงานของคุณได้" />;
  if (!rows) return null;
  const shop = rows[0];
  if (!shop || shop.status === "invited") return <Apply shop={shop} />;
  if (shop.status === "in_review") return <InReview shop={shop} />;
  if (shop.status === "suspended") return <Empty text="ร้านถูกพักการขาย ติดต่อ support@samecor.com" />;
  return (
    <>
      {shop.vacation_until && (
        <div className="banner">
          <span>{shop.away ? "On vacation" : "Vacation planned"} · {day(shop.vacation_from)} – {day(shop.vacation_until)}<small>ออเดอร์ที่ค้างต้องส่งตามกำหนดเดิม</small></span>
          <Btn kind="line" onClick={() => act(() => m.call(me, "vacation_end"), shop.away ? "เปิดร้านแล้ว" : "ยกเลิกพักร้อนแล้ว")}>{shop.away ? "Open now" : "Cancel"}</Btn>
        </div>
      )}
      {path[0] === "orders" ? (path[1] ? <SellerOrder id={path[1]} /> : <SellerOrders />)
        : path[0] === "messages" ? <Messages side="shop" /> : path[0] === "works" ? <Works /> : path[0] === "wallet" ? <Wallet /> : path[0] === "settings" ? <Settings shop={shop} /> : <Overview />}
    </>
  );
}

function useWallet() {
  return useRows("wallet")?.[0];
}

function Overview() {
  const { me, go, now } = useApp();
  const w = useWallet();
  const rows = useRows("sellerTodo", [me]);
  if (!w || !rows) return null;
  return (
    <div className="stack">
      <section className="card three">
        <button type="button" onClick={() => go("orders")}><b>{rows.length}</b><small>To do</small></button>
        <button type="button" onClick={() => go("wallet")}><b>{baht(w.available)}</b><small>Can withdraw</small></button>
        <button type="button" onClick={() => go("wallet")}><b>{baht(w.held + w.clearing)}</b><small>On the way</small></button>
      </section>
      <Card title="To do" sub="เรียงตามกำหนดส่ง">
        {!!rows.length && <OrderTable>{rows.map((o) => <OrderRow key={o.id} o={o} to={`orders/${o.id}`} who={o.status === "disputed" ? "ตอบลูกค้า" : new Date(o.ship_by) < now ? "เลยกำหนดส่ง" : `ส่งภายใน ${day(o.ship_by)}`} />)}</OrderTable>}
        {!rows.length && <p className="th">ไม่มีอะไรค้าง</p>}
      </Card>
      <Latest side="shop" />
    </div>
  );
}

function SellerOrders() {
  const { me } = useApp();
  const rows = useRows("sellerOrders", [me]);
  if (!rows) return null;
  if (!rows.length) return <Empty text="ยังไม่มีออเดอร์ (สลับเป็น Mina แล้วลองซื้องานของร้านนี้)" />;
  return <Card title="Orders"><OrderTable>{rows.map((o) => <OrderRow key={o.id} o={o} who={o.buyer} to={`orders/${o.id}`} />)}</OrderTable></Card>;
}

function SellerOrder({ id }: { id: string }) {
  const { m, me, act, go } = useApp();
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
          <Card title={o.no} sub={STATUS[o.status][1]} side={<Status s={o.status} />}>
            <Track o={o} />
            {open && <p className="box">ส่งภายใน {day(o.ship_by)} ถ้าเลยกำหนด ลูกค้ายกเลิกได้</p>}
            {o.status === "completed" && <p className="box">{o.money === "released" ? "เงินเข้ากระเป๋าแล้ว" : "รอ Stripe เคลียร์เงิน แล้วจะเข้ากระเป๋าเอง"}</p>}
            {open && (
              <div className="acts">
                <Ask label="Can't fulfil" title="Cancel this order?" sub="ลูกค้าจะได้เงินคืนเต็มจำนวน และงานกลับไปขาย" field="Reason" run={(t) => m.call(me, "order_reject", id, t)} done="ยกเลิกแล้ว" />
                {o.status === "paid" ? <Btn onClick={() => act(() => m.call(me, "order_accept", id), "รับออเดอร์แล้ว")}>Accept order</Btn> : <Btn onClick={() => setShip(true)}>Ship it</Btn>}
              </div>
            )}
          </Card>
          {d && <DisputeCard d={d} />}
          {d && !d.outcome && <Card title="Your side"><Ask kind="main" label={d.shop_reply ? "Edit reply" : "Reply"} title="Your side" sub="ลูกค้าและทีมงานจะเห็นข้อความนี้" field="Reply" run={(t) => m.call(me, "dispute_reply", id, t)} done="ส่งคำตอบแล้ว" ok="Send" /></Card>}
          <Card title="Works">
            <Lines items={o.items} extra={(i) => { const nos = certs?.filter((c) => c.title === i.title); return !!nos?.length && <small>เซ็นเลข {nos.map((c) => `No. ${c.edition_no}`).join(", ")}</small>; }} />
          </Card>
        </div>
        <div className="stack">
          <Parcel o={o} />
          {to && <Card title="Ship to"><KV rows={[["Name", to.name], ["Phone", to.phone], ["Address", to.address]]} /></Card>}
          <Card title={o.buyer} sub="ลูกค้าของออเดอร์นี้"><div className="acts"><Btn kind="line" onClick={() => go(chatWithBuyer(o.buyer_id))}>Message {o.buyer}</Btn></div></Card>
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
function Works() {
  const { m, me, act, go } = useApp();
  const { search } = useLocation();
  const asked = new URLSearchParams(search);
  const post = asked.get("post");
  const [edit, setEdit] = useState<Row | "new" | null>(null);
  // "Sell this work" on a post opens the form with that post; "Add a work" opens it empty.
  useEffect(() => { if (post || asked.has("new")) setEdit("new"); }, [search]);
  const rows = useRows("myWorks", [me]);
  if (!rows) return null;
  return (
    <Card title="Works" sub="งานที่ลงขาย" side={<button type="button" className="round dark" aria-label="Add a work" onClick={() => setEdit("new")}><Icon name="plus" /></button>}>
      {rows.map((l) => (
        <div className="line own" key={l.id}>
          <img src={l.image} alt="" />
          <div><b>{l.title}</b><small>{KIND[l.kind]}{l.status === "hidden" && " · ซ่อนอยู่"}</small></div>
          <small>ขายแล้ว {l.sold}{l.edition_total ? ` จาก ${l.edition_total}` : ""}</small>
          <small>{l.kind === "digital" ? "ไฟล์ดาวน์โหลด" : <>ค่าส่ง {baht(l.shipping_satang)}{l.weight_g && ` · ${grams(l.weight_g)}`}{l.parcel && ` · ${l.parcel}`}</>}</small>
          <span className="qty"><button type="button" className="link" onClick={() => setEdit(l)}>Edit</button>
              <button type="button" className="link" onClick={() => act(() => m.call(me, "listing_show", l.id, l.status === "hidden"), l.status === "hidden" ? "แสดงแล้ว" : "ซ่อนแล้ว")}>{l.status === "hidden" ? "Show" : "Hide"}</button></span>
          <span>{baht(l.price_satang)}</span>
        </div>
      ))}
      {!rows.length && <p className="th">ยังไม่มีงาน กด + เพื่อลงชิ้นแรก</p>}
      {edit && <WorkSheet l={edit === "new" ? null : edit} post={post} onClose={() => { setEdit(null); if (search) go("works"); }} />}
    </Card>
  );
}

function WorkSheet({ l, post, onClose }: { l: Row | null; post: string | null; onClose: () => void }) {
  const { m, me, act, toast } = useApp();
  const [f, setF] = useState({
    kind: l?.kind ?? "print", title: l?.title ?? "", story: l?.story ?? "", medium: l?.medium ?? "", size: l?.size ?? "", image: l?.image ?? ART[0],
    ai: l?.ai_use ?? "none", price: l ? String(l.price_satang / 100) : "", ship: l ? String(l.shipping_satang / 100) : "", more: l?.shipping_extra_satang != null ? String(l.shipping_extra_satang / 100) : "", weight: l?.weight_g ? String(l.weight_g) : "", parcel: l?.parcel ?? "", of: l?.edition_total ? String(l.edition_total) : "", file: l?.kind === "digital" ? "artwork.zip" : "", post: l?.post ? postLink(l.post) : "",
  });
  /** Title and picture come from the post, so a work already on SAMECOR is not typed twice. */
  const fromPost = async (link: string) => {
    const id = postId(link);
    if (!id) return void (link.trim() && toast("วางลิงก์หน้าผลงานบน SAMECOR เช่น samecor.com/showcase/…"));
    const w = await getWork(id).catch(() => null);
    if (!w) return toast("ไม่พบผลงานนี้บน SAMECOR");
    setF((v) => ({ ...v, post: postLink(id), title: v.title || (w.title ?? "").slice(0, 120), story: v.story || (w.description ?? "").slice(0, 600), image: w.cover_url || v.image }));
  };
  useEffect(() => { if (!l && post) void fromPost(post); }, []);
  const on = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const satang = (v: string) => Math.round((Number(v) || 0) * 100);
  const price = satang(f.price);
  const digital = f.kind === "digital";
  return (
    <Sheet title={l ? "Edit work" : "Add a work"} look="wide" onClose={onClose}>
      <div className="form"><div>
      <span className="lab">Type</span>
      <div className="chips">{Object.entries(KIND).map(([k, v]) => <button type="button" key={k} disabled={!!l?.sold} aria-pressed={f.kind === k} onClick={() => setF({ ...f, kind: k })}>{v}</button>)}</div>
      <Field label="Post on SAMECOR (optional)" hint="วางลิงก์ผลงานที่ลงไว้แล้ว ชื่อกับรูปจะมาเอง และหน้าผลงานจะมีปุ่มซื้อ">
        <input value={f.post} onChange={on("post")} onBlur={(e) => void fromPost(e.target.value)} placeholder="samecor.com/showcase/…" autoComplete="off" />
      </Field>
      <span className="lab">Picture</span>
      <div className="pics">{[...(ART.includes(f.image) ? [] : [f.image]), ...ART].map((a) => <button type="button" key={a} aria-label={a.slice(5, -5)} aria-pressed={f.image === a} onClick={() => setF({ ...f, image: a })}><img src={a} alt="" /></button>)}</div>
      </div><div>
      <Field label="Title"><input value={f.title} maxLength={120} onChange={on("title")} /></Field>
      <Field label="Story"><textarea rows={2} value={f.story} onChange={on("story")} /></Field>
      <Field label="Medium"><input value={f.medium} onChange={on("medium")} placeholder="Giclée on cotton paper" /></Field>
      {digital ? <Field label="File name"><input value={f.file} onChange={on("file")} placeholder="poster.pdf" /></Field>
        : <Field label="Size"><input value={f.size} onChange={on("size")} placeholder="A3 · 29.7 × 42 cm" /></Field>}
      {f.kind === "print" && <Field label="Copies" hint="เว้นว่าง = ไม่จำกัดจำนวน"><input inputMode="numeric" value={f.of} onChange={on("of")} /></Field>}
      <Field label="Price (THB)" hint={price ? `คุณได้ ${baht(price - Math.round(price / 10))} หลังหักค่าคอม 10%` : undefined}><input inputMode="decimal" value={f.price} onChange={on("price")} /></Field>
      </div><div>
      {!digital && <fieldset>
        <legend>Shipping</legend>
        <p className="th">ตั้งตามน้ำหนักและขนาดหลังแพ็กของชิ้นนี้ ค่าส่งเป็นของคุณทั้งหมด ไม่หักค่าคอม</p>
        <div className="two-up">
          <Field label="Packed weight (g)"><input inputMode="numeric" value={f.weight} onChange={on("weight")} placeholder="350" /></Field>
          <Field label="Packed size"><input value={f.parcel} maxLength={60} onChange={on("parcel")} placeholder="Tube 45 cm" /></Field>
          <Field label="Shipping (THB)" hint="เมื่อซื้อชิ้นเดียว"><input inputMode="decimal" value={f.ship} onChange={on("ship")} /></Field>
          <Field label="Each extra piece" hint="ส่งรวมกล่อง เว้นว่าง = คิดเต็ม"><input inputMode="decimal" value={f.more} onChange={on("more")} /></Field>
        </div>
      </fieldset>}
      <Field label="AI use" hint="บอกลูกค้าตรง ๆ ช่วยให้เชื่อใจ"><select value={f.ai} onChange={on("ai")}>{Object.entries(AI).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
      </div></div>
      <div className="acts"><Btn kind="line" onClick={onClose}>Back</Btn>
        <Btn onClick={async () => {
          if (await act(async () => {
            if (f.post.trim() && !postId(f.post)) throw new Error("post_wrong");
            if (!digital && !(f.ship.trim() && Number(f.ship) >= 0)) throw new Error("price_missing");
            return m.call(me, "listing_post", await m.call(me, "listing_save", l?.id ?? null, {
            kind: f.kind, title: f.title, story: f.story, medium: f.medium, size: digital ? "" : f.size, image: f.image, file_name: digital ? f.file : "", ai_use: f.ai,
            price_satang: price, shipping_satang: digital ? 0 : satang(f.ship), shipping_extra_satang: digital || !f.more.trim() ? null : satang(f.more),
            weight_g: digital || !f.weight.trim() ? null : Math.round(Number(f.weight) || 0), parcel: digital ? "" : f.parcel, edition_total: f.kind === "print" && Number(f.of) ? Math.floor(Number(f.of)) : null,
          }), postId(f.post));
          }, "บันทึกแล้ว")) onClose();
        }}>Save</Btn></div>
    </Sheet>
  );
}

function Wallet() {
  const { m, me, act } = useApp();
  const w = useWallet();
  const bank = useRows("bank", [me])?.[0];
  const rows = useRows("payouts", [me]);
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [request, setRequest] = useState("");
  if (!w || !bank || !rows) return null;
  return (
    <div className="stack">
      <Card title="You can withdraw">
        <p className="big">{baht(w.available)}</p>
        <KV rows={[["Orders in progress", baht(w.held)], ["Waiting for Stripe", baht(w.clearing)], ["Being transferred", baht(w.pending)], ["Paid to you", baht(w.paid)]]} />
        <p className="th">ถอนได้เมื่อลูกค้ารับของและ Stripe เคลียร์เงินแล้ว เราโอนภายใน 3 วันหลังกดถอน</p>
        <div className="acts"><Btn disabled={w.available < 50000} onClick={() => { setAmount(String(w.available / 100)); setRequest(crypto.randomUUID()); setOpen(true); }}>{w.available < 50000 ? "Minimum ฿500" : "Withdraw"}</Btn></div>
      </Card>
      {!!rows.length && <Card title="Withdrawals">{rows.map((p) => (
        <div className="line" key={p.id}><div><b>{baht(p.amount_satang)}</b><small>{p.bank_label}</small><small>{p.status === "requested" ? `โอนภายใน ${dayTime(p.due_at)}` : p.reference}</small></div><span className="tag">{p.status === "requested" ? "In progress" : p.status === "paid" ? "Paid" : "Returned"}</span></div>
      ))}</Card>}
      <Docs name="myDocs" args={[me, "seller"]} title="Receipts and statements" sub="ส่งให้ทางอีเมลด้วย ทุกวันที่ 1 มีสรุปเงินทั้งเดือน" empty="ยังไม่มีใบ จะออกให้เมื่อออเดอร์เสร็จและเมื่อเราโอนเงิน" />
      {open && (
        <Sheet title="Withdraw" sub={`เข้าบัญชี ${bank.bank_name} ••${bank.account_last4} ${bank.account_name}`} onClose={() => setOpen(false)}>
          <Field label="Amount (THB)"><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
          <div className="acts"><Btn kind="line" onClick={() => setOpen(false)}>Back</Btn>
            <Btn onClick={async () => { if (await act(() => m.call(me, "payout_request", Math.round((Number(amount) || 0) * 100), request), "ส่งคำขอถอนแล้ว")) setOpen(false); }}>Withdraw</Btn></div>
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
  const [note, setNote] = useState("");
  const [b, setB] = useState({ bank: "KBank", holder: "", last4: "" });
  const [open, setOpen] = useState(false);
  return (
    <div className="two wide">
      <Card title="Vacation mode" sub="งานยังโชว์อยู่ แต่ซื้อไม่ได้จนกว่าร้านจะเปิด">
        {shop.vacation_until ? <p className="box">{day(shop.vacation_from)} – {day(shop.vacation_until)}</p> : <>
          <Field label="Days" hint={`ครั้งละไม่เกิน 30 วัน ปีนี้เหลือ ${Math.floor(60 - (used ?? 0))} วัน`}><input inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} /></Field>
          <Field label="Note to buyers"><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="ไปทะเล กลับมาส่งของวันที่ 12" /></Field>
          <p className="th">เริ่มใน 24 ชม. ({dayTime(new Date(+now + 864e5))}) ออเดอร์ที่ค้างต้องส่งตามกำหนดเดิม</p>
          <div className="acts"><Btn onClick={() => act(async () => {
            const [{ t }] = await m.q(me, "tomorrow");
            await m.call(me, "vacation_set", t, Math.floor(Number(days) || 0), note);
          }, "ตั้งพักร้อนแล้ว")}>Plan vacation</Btn></div>
        </>}
      </Card>
      <div className="stack">
      <ProfileLink shop={shop} />
      <Card title="Bank account">
        {bank && <KV rows={[["Bank", bank.bank_name], ["Name", bank.account_name], ["Account", `•• ${bank.account_last4}`]]} />}
        <div className="acts"><Btn kind="line" onClick={() => setOpen(true)}>Change</Btn></div>
      </Card>
      </div>
      {open && (
        <Sheet title="Change bank account" sub="เพื่อกันคนอื่นแอบเปลี่ยน จะถอนเงินไม่ได้ 72 ชม. หลังเปลี่ยน" onClose={() => setOpen(false)}>
          <BankFields f={b} setF={setB} />
          <div className="acts"><Btn kind="line" onClick={() => setOpen(false)}>Back</Btn><Btn onClick={async () => { if (await act(() => m.call(me, "bank_change", b.bank, b.holder, b.last4), "เปลี่ยนบัญชีแล้ว")) setOpen(false); }}>Change</Btn></div>
        </Sheet>
      )}
    </div>
  );
}

/** Ties the shop to the artist's profile on the main site, both ways. */
function ProfileLink({ shop }: { shop: Row }) {
  const { m, me, act } = useApp();
  const [handle, setHandle] = useState<string>(shop.profile);
  return (
    <Card title="SAMECOR profile" sub="หน้าร้านจะลิงก์ไปโปรไฟล์ และโปรไฟล์จะมีปุ่มเข้าร้าน">
      <Field label="Handle"><input value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="@yourname" autoComplete="off" /></Field>
      <div className="acts"><Btn kind="line" onClick={() => act(() => m.call(me, "shop_profile", handle), "บันทึกแล้ว")}>Save</Btn></div>
    </Card>
  );
}
