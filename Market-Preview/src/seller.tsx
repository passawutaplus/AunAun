import { useState } from "react";
import { Back, DisputeCard, Money, OrderRow, Track } from "./buyer";
import type { Row } from "./market";
import { Ask, Btn, Card, Empty, Field, Icon, KV, Sheet, Status, useApp, useRows } from "./ui";
import { AI, baht, day, dayTime, KIND, STATUS } from "./words";

const ORDER = `o.*, p.name buyer, (select json_agg(json_build_object('id', i.id, 'title', i.title, 'image', i.image, 'kind', i.kind, 'qty', i.qty, 'unit', i.unit_satang) order by i.title) from order_items i where i.order_id = o.id) items`;

export function SellerApp() {
  const { me, path, m, act } = useApp();
  const shop = useRows("select *, on_vacation(id) away from shops where id = $1", [me])?.[0];
  if (!shop) return null;
  if (shop.status === "invited") return <Apply />;
  if (shop.status === "in_review")
    return <Empty text="ส่งข้อมูลแล้ว รอทีม SAMECOR ตรวจ (สลับเป็น Admin เพื่อกดอนุมัติ)" />;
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
        : path[0] === "works" ? <Works /> : path[0] === "wallet" ? <Wallet /> : path[0] === "settings" ? <Settings shop={shop} /> : <Overview />}
    </>
  );
}

function BankFields({ f, setF }: { f: Row; setF: (f: any) => void }) {
  return (
    <>
      <Field label="Bank"><select value={f.bank} onChange={(e) => setF({ ...f, bank: e.target.value })}>{["KBank", "SCB", "Bangkok Bank", "Krungthai", "Krungsri", "ttb"].map((b) => <option key={b}>{b}</option>)}</select></Field>
      <Field label="Account name" hint="ต้องตรงกับชื่อที่ยืนยันตัวตน"><input value={f.holder} onChange={(e) => setF({ ...f, holder: e.target.value })} /></Field>
      <Field label="Last 4 digits" hint="พรีวิวไม่เก็บเลขบัญชีเต็ม ใส่เลขสมมติได้"><input inputMode="numeric" maxLength={4} value={f.last4} onChange={(e) => setF({ ...f, last4: e.target.value.replace(/\D/g, "") })} /></Field>
    </>
  );
}

function Apply() {
  const { m, me, act } = useApp();
  const [f, setF] = useState({ name: "Ploy Ceramics", bio: "", bank: "KBank", holder: "Ploy", last4: "", id: false });
  return (
    <div className="narrow">
      <Card title="Open your shop" sub="คุณได้รับเชิญ กรอก 2 ส่วนนี้แล้วเราจะตรวจให้">
        <Field label="Shop name"><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="About"><textarea rows={2} value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} /></Field>
        <label className="check"><input type="checkbox" checked={f.id} onChange={(e) => setF({ ...f, id: e.target.checked })} />ยืนยันตัวตนแล้ว (จำลอง ไม่ต้องส่งบัตรจริง)</label>
        <BankFields f={f} setF={setF} />
        <div className="acts"><Btn disabled={!f.id} onClick={() => act(() => m.call(me, "shop_apply", f.name, f.bio, f.bank, f.holder, f.last4), "ส่งให้ทีมตรวจแล้ว")}>Send for review</Btn></div>
      </Card>
    </div>
  );
}

function useWallet() {
  return useRows("select * from wallet()")?.[0];
}

function Overview() {
  const { me, go, now } = useApp();
  const w = useWallet();
  const rows = useRows(`select ${ORDER} from orders o join people p on p.id = o.buyer_id where o.shop_id = $1 and (o.status in ('paid', 'preparing') or (o.status = 'disputed' and exists (select 1 from disputes d where d.order_id = o.id and d.shop_reply = ''))) order by o.ship_by`, [me]);
  if (!w || !rows) return null;
  return (
    <div className="stack">
      <section className="card three">
        <button type="button" onClick={() => go("orders")}><b>{rows.length}</b><small>To do</small></button>
        <button type="button" onClick={() => go("wallet")}><b>{baht(w.available)}</b><small>Can withdraw</small></button>
        <button type="button" onClick={() => go("wallet")}><b>{baht(w.held + w.clearing)}</b><small>On the way</small></button>
      </section>
      <Card title="To do" sub="เรียงตามกำหนดส่ง">
        {rows.map((o) => <OrderRow key={o.id} o={o} to={`orders/${o.id}`} who={o.status === "disputed" ? "ตอบลูกค้า" : new Date(o.ship_by) < now ? "เลยกำหนดส่ง" : `ส่งภายใน ${day(o.ship_by)}`} />)}
        {!rows.length && <p className="th">ไม่มีอะไรค้าง</p>}
      </Card>
    </div>
  );
}

function SellerOrders() {
  const { me } = useApp();
  const rows = useRows(`select ${ORDER} from orders o join people p on p.id = o.buyer_id where o.shop_id = $1 and o.paid_at is not null order by o.no desc`, [me]);
  if (!rows) return null;
  if (!rows.length) return <Empty text="ยังไม่มีออเดอร์ (สลับเป็น Buyer แล้วลองซื้องานของร้านนี้)" />;
  return <Card title="Orders">{rows.map((o) => <OrderRow key={o.id} o={o} who={o.buyer} to={`orders/${o.id}`} />)}</Card>;
}

function SellerOrder({ id }: { id: string }) {
  const { m, me, act } = useApp();
  const o = useRows(`select ${ORDER} from orders o join people p on p.id = o.buyer_id where o.id = $1`, [id])?.[0];
  const to = useRows("select * from ship_to($1)", [id])?.[0];
  const d = useRows("select * from disputes where order_id = $1", [id])?.[0];
  const certs = useRows("select c.edition_no, i.title from certificates c join order_items i on i.id = c.order_item_id where i.order_id = $1 and c.status <> 'void' order by i.title, edition_no", [id]);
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
            {o.items.map((i: Row) => <div className="line" key={i.id}><img src={i.image} alt="" /><div><b>{i.title}</b><small>{KIND[i.kind]}{i.qty > 1 && ` × ${i.qty}`}</small>
              {certs?.some((c) => c.title === i.title) && <small>เซ็นเลข {certs.filter((c) => c.title === i.title).map((c) => `No. ${c.edition_no}`).join(", ")}</small>}</div><span>{baht(i.unit * i.qty)}</span></div>)}
          </Card>
        </div>
        <div className="stack">
          {to && <Card title="Ship to"><KV rows={[["Name", to.name], ["Phone", to.phone], ["Address", to.address]]} /></Card>}
          <Card title="Your money"><Money o={o} mine /></Card>
        </div>
      </div>
      {ship && <ShipSheet o={o} onClose={() => setShip(false)} />}
    </>
  );
}

function ShipSheet({ o, onClose }: { o: Row; onClose: () => void }) {
  const { m, me, act } = useApp();
  const need = o.goods_satang > 100000;
  const [f, setF] = useState({ carrier: "Flash Express", tracking: "", proof: "", insured: false });
  return (
    <Sheet title="Ship this order" sub={need ? "งานเกิน ฿1,000 ต้องมีรูปแพ็กและประกันขนส่ง" : undefined} onClose={onClose}>
      <Field label="Carrier"><select value={f.carrier} onChange={(e) => setF({ ...f, carrier: e.target.value })}>{["Flash Express", "Thailand Post EMS", "J&T Express", "SPX Express", "Messenger"].map((c) => <option key={c}>{c}</option>)}</select></Field>
      <Field label="Tracking number"><input value={f.tracking} onChange={(e) => setF({ ...f, tracking: e.target.value })} placeholder="TH0123456789" /></Field>
      <Field label={need ? "Packing photo" : "Packing photo (optional)"} hint="พรีวิวเก็บแค่ชื่อไฟล์ รูปไม่ถูกส่งออกจากเครื่อง"><input type="file" accept="image/*" onChange={(e) => setF({ ...f, proof: e.target.files?.[0]?.name ?? "" })} /></Field>
      {!f.proof && <button type="button" className="link" onClick={() => setF({ ...f, proof: "sample-pack.jpg" })}>Use a sample photo</button>}
      {f.proof && <p className="th">{f.proof}</p>}
      <label className="check"><input type="checkbox" checked={f.insured} onChange={(e) => setF({ ...f, insured: e.target.checked })} />ซื้อประกันขนส่งแล้ว</label>
      <div className="acts"><Btn kind="line" onClick={onClose}>Back</Btn>
        <Btn onClick={async () => { if (await act(() => m.call(me, "order_ship", o.id, f.carrier, f.tracking, f.proof, f.insured), "แจ้งส่งแล้ว")) onClose(); }}>Mark as shipped</Btn></div>
    </Sheet>
  );
}

const ART = ["tide", "suns", "hills", "grain", "grid", "vessel", "garden", "loop"].map((a) => `/art/${a}.webp`);
function Works() {
  const { m, me, act } = useApp();
  const [edit, setEdit] = useState<Row | "new" | null>(null);
  const rows = useRows("select id, kind, title, story, medium, size, image, ai_use, price_satang, shipping_satang, edition_total, sold, status from listings where shop_id = $1 and status <> 'removed' order by created_at desc", [me]);
  if (!rows) return null;
  return (
    <Card title="Works" sub="งานที่ลงขาย" side={<button type="button" className="round dark" aria-label="Add a work" onClick={() => setEdit("new")}><Icon name="plus" /></button>}>
      {rows.map((l) => (
        <div className="line" key={l.id}>
          <img src={l.image} alt="" />
          <div><b>{l.title}</b><small>{KIND[l.kind]} · ขายแล้ว {l.sold}{l.edition_total ? ` จาก ${l.edition_total}` : ""}{l.status === "hidden" && " · ซ่อนอยู่"}</small>
            <span className="qty"><button type="button" className="link" onClick={() => setEdit(l)}>Edit</button>
              <button type="button" className="link" onClick={() => act(() => m.call(me, "listing_show", l.id, l.status === "hidden"), l.status === "hidden" ? "แสดงแล้ว" : "ซ่อนแล้ว")}>{l.status === "hidden" ? "Show" : "Hide"}</button></span></div>
          <span>{baht(l.price_satang)}</span>
        </div>
      ))}
      {!rows.length && <p className="th">ยังไม่มีงาน กด + เพื่อลงชิ้นแรก</p>}
      {edit && <WorkSheet l={edit === "new" ? null : edit} onClose={() => setEdit(null)} />}
    </Card>
  );
}

function WorkSheet({ l, onClose }: { l: Row | null; onClose: () => void }) {
  const { m, me, act } = useApp();
  const [f, setF] = useState({
    kind: l?.kind ?? "print", title: l?.title ?? "", story: l?.story ?? "", medium: l?.medium ?? "", size: l?.size ?? "", image: l?.image ?? ART[0],
    ai: l?.ai_use ?? "none", price: l ? String(l.price_satang / 100) : "", ship: l ? String(l.shipping_satang / 100) : "60", of: l?.edition_total ? String(l.edition_total) : "", file: l?.kind === "digital" ? "artwork.zip" : "",
  });
  const on = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const satang = (v: string) => Math.round((Number(v) || 0) * 100);
  const price = satang(f.price);
  const digital = f.kind === "digital";
  return (
    <Sheet title={l ? "Edit work" : "Add a work"} onClose={onClose}>
      <span className="lab">Type</span>
      <div className="chips">{Object.entries(KIND).map(([k, v]) => <button type="button" key={k} disabled={!!l?.sold} aria-pressed={f.kind === k} onClick={() => setF({ ...f, kind: k })}>{v}</button>)}</div>
      <span className="lab">Picture</span>
      <div className="pics">{ART.map((a) => <button type="button" key={a} aria-label={a.slice(5, -5)} aria-pressed={f.image === a} onClick={() => setF({ ...f, image: a })}><img src={a} alt="" /></button>)}</div>
      <Field label="Title"><input value={f.title} maxLength={120} onChange={on("title")} /></Field>
      <Field label="Story"><textarea rows={2} value={f.story} onChange={on("story")} /></Field>
      <Field label="Medium"><input value={f.medium} onChange={on("medium")} placeholder="Giclée on cotton paper" /></Field>
      {digital ? <Field label="File name"><input value={f.file} onChange={on("file")} placeholder="poster.pdf" /></Field>
        : <Field label="Size"><input value={f.size} onChange={on("size")} placeholder="A3 · 29.7 × 42 cm" /></Field>}
      {f.kind === "print" && <Field label="Copies" hint="เว้นว่าง = ไม่จำกัดจำนวน"><input inputMode="numeric" value={f.of} onChange={on("of")} /></Field>}
      <Field label="Price (THB)" hint={price ? `คุณได้ ${baht(price - Math.round(price / 10))} หลังหักค่าคอม 10%` : undefined}><input inputMode="decimal" value={f.price} onChange={on("price")} /></Field>
      {!digital && <Field label="Shipping (THB)" hint="ค่าส่งเป็นของคุณทั้งหมด"><input inputMode="decimal" value={f.ship} onChange={on("ship")} /></Field>}
      <Field label="AI use" hint="บอกลูกค้าตรง ๆ ช่วยให้เชื่อใจ"><select value={f.ai} onChange={on("ai")}>{Object.entries(AI).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
      <div className="acts"><Btn kind="line" onClick={onClose}>Back</Btn>
        <Btn onClick={async () => {
          if (await act(() => m.call(me, "listing_save", l?.id ?? null, {
            kind: f.kind, title: f.title, story: f.story, medium: f.medium, size: digital ? "" : f.size, image: f.image, file_name: digital ? f.file : "", ai_use: f.ai,
            price_satang: price, shipping_satang: digital ? 0 : satang(f.ship), edition_total: f.kind === "print" && Number(f.of) ? Math.floor(Number(f.of)) : null,
          }), "บันทึกแล้ว")) onClose();
        }}>Save</Btn></div>
    </Sheet>
  );
}

function Wallet() {
  const { m, me, act } = useApp();
  const w = useWallet();
  const bank = useRows("select * from shop_private where shop_id = $1", [me])?.[0];
  const rows = useRows("select * from payouts where shop_id = $1 order by requested_at desc", [me]);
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
  const bank = useRows("select * from shop_private where shop_id = $1", [me])?.[0];
  const used = useRows("select coalesce(sum(extract(epoch from ends_at - starts_at)) / 86400, 0)::float n from vacations where starts_at > clock() - interval '1 year'")?.[0]?.n;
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
            const [{ t }] = await m.q(me, "select clock() + interval '24 hours' t");
            await m.call(me, "vacation_set", t, Math.floor(Number(days) || 0), note);
          }, "ตั้งพักร้อนแล้ว")}>Plan vacation</Btn></div>
        </>}
      </Card>
      <Card title="Bank account">
        {bank && <KV rows={[["Bank", bank.bank_name], ["Name", bank.account_name], ["Account", `•• ${bank.account_last4}`]]} />}
        <div className="acts"><Btn kind="line" onClick={() => setOpen(true)}>Change</Btn></div>
      </Card>
      {open && (
        <Sheet title="Change bank account" sub="เพื่อกันคนอื่นแอบเปลี่ยน จะถอนเงินไม่ได้ 72 ชม. หลังเปลี่ยน" onClose={() => setOpen(false)}>
          <BankFields f={b} setF={setB} />
          <div className="acts"><Btn kind="line" onClick={() => setOpen(false)}>Back</Btn><Btn onClick={async () => { if (await act(() => m.call(me, "bank_change", b.bank, b.holder, b.last4), "เปลี่ยนบัญชีแล้ว")) setOpen(false); }}>Change</Btn></div>
        </Sheet>
      )}
    </div>
  );
}
