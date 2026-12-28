import { useState } from "react";
import { Link } from "react-router-dom";
import { MARKET_LINKS } from "./flag";
import type { Row } from "./market";
import { Btn, Card, Field, KV, Sheet, useApp } from "./ui";
import { baht, dayTime, grams, KIND } from "./words";

/** Name → the carrier's own tracking page. "" = no tracking page. */
export const CARRIERS: Record<string, string> = {
  "Thailand Post EMS": "https://track.thailandpost.co.th/",
  "Flash Express": "https://www.flashexpress.co.th/tracking/",
  "J&T Express": "https://www.jtexpress.co.th/",
  "SPX Express": "https://spx.co.th/",
  "KEX Express": "https://th.kex-express.com/",
  Messenger: "",
};
export const SAMPLE_PACK = "/images/market/sample-pack.webp";

/** Which parcel, where it is, what it looked like when it left. For the buyer, the artist and us. */
export function Parcel({ o }: { o: Row }) {
  const { act } = useApp();
  const [zoom, setZoom] = useState(false);
  if (!o.tracking) return null;
  const site = CARRIERS[o.carrier];
  const copy = () => navigator.clipboard.writeText(o.tracking);
  return (
    <Card title="Parcel" sub="คัดลอกเลขไปวางในหน้าขนส่ง เพื่อดูว่าของถึงไหนแล้ว">
      <KV rows={[["Carrier", o.carrier], ["Tracking number", <b className="num">{o.tracking}</b>], ["Sent", dayTime(o.shipped_at)], ...(o.insured ? [["Insurance", "มีประกันขนส่ง"] as [string, string]] : [])]} />
      {o.pack_proof && <button type="button" className="proof" aria-label="Packing photo" onClick={() => setZoom(true)}><img src={o.pack_proof} alt="" /><span><b>Packing photo</b><small>รูปที่ศิลปินถ่ายก่อนส่ง</small></span></button>}
      <div className="acts">
        <Btn kind="line" onClick={() => act(copy, "คัดลอกเลขแล้ว")}>Copy number</Btn>
        {site && <a className="btn main" href={site} target="_blank" rel="noreferrer" onClick={() => void copy().catch(() => undefined)}>Track on {o.carrier.replace(/ (Express|EMS)$/, "")}</a>}
      </div>
      {zoom && <Sheet title="Packing photo" onClose={() => setZoom(false)}><img className="full" src={o.pack_proof} alt="Packed work" /></Sheet>}
    </Card>
  );
}

/** One order's works, each with its own shipping. */
export const Lines = ({ items, extra }: { items: Row[]; extra?: (i: Row) => React.ReactNode }) => (
  <>
    {items.map((i) => (
      <div className="line" key={i.id}>
        <img src={i.image} alt="" />
        <div>
          <Link to={`${MARKET_LINKS.shop}/work/${i.listing_id}`}><b>{i.title}</b></Link><small>{KIND[i.kind]}{i.qty > 1 && ` × ${i.qty}`}</small>
          {i.kind !== "digital" && <small>ค่าส่ง {baht(i.ship)}{i.weight_g && ` · ${grams(i.weight_g * i.qty)}`}{i.parcel && ` · ${i.parcel}`}</small>}
          {extra?.(i)}
        </div>
        <span>{baht(i.unit * i.qty)}</span>
      </div>
    ))}
  </>
);

/** A photo small enough to keep in the preview's database. The real shop will put it in private storage. */
async function shrink(file: File): Promise<string> {
  const pic = await createImageBitmap(file);
  const k = Math.min(1, 720 / Math.max(pic.width, pic.height));
  const c = document.createElement("canvas");
  c.width = Math.round(pic.width * k);
  c.height = Math.round(pic.height * k);
  c.getContext("2d")!.drawImage(pic, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.7);
}

export function ShipSheet({ o, onClose }: { o: Row; onClose: () => void }) {
  const { m, me, act } = useApp();
  const need = o.goods_satang > 100000;
  const [f, setF] = useState({ carrier: Object.keys(CARRIERS)[0], tracking: "", proof: "", insured: false });
  const weight = o.items.reduce((n: number, i: Row) => n + (i.weight_g ?? 0) * i.qty, 0);
  return (
    <Sheet title="Ship this order" sub={need ? "งานเกิน ฿1,000 ต้องมีรูปแพ็กและประกันขนส่ง" : "ส่งของแล้วค่อยกรอก ลูกค้าจะได้เลขทันที"} onClose={onClose}>
      <p className="box">ลูกค้าจ่ายค่าส่งมา {baht(o.shipping_satang)}{weight > 0 && ` · น้ำหนักรวมประมาณ ${grams(weight)}`}</p>
      <Field label="Carrier"><select value={f.carrier} onChange={(e) => setF({ ...f, carrier: e.target.value })}>{Object.keys(CARRIERS).map((c) => <option key={c}>{c}</option>)}</select></Field>
      <Field label="Tracking number"><input value={f.tracking} onChange={(e) => setF({ ...f, tracking: e.target.value.trim().toUpperCase() })} placeholder="TH0123456789" autoComplete="off" /></Field>
      <Field label={need ? "Packing photo" : "Packing photo (optional)"} hint="ถ่ายตอนแพ็กเสร็จ ลูกค้าจะเห็นรูปนี้ อย่าให้ติดที่อยู่">
        <input type="file" accept="image/*" onChange={(e) => { const file = e.target.files?.[0]; if (file) void act(async () => setF({ ...f, proof: await shrink(file) })); }} />
      </Field>
      {f.proof ? <img className="full" src={f.proof} alt="Packing photo" /> : <button type="button" className="link" onClick={() => setF({ ...f, proof: SAMPLE_PACK })}>Use a sample photo</button>}
      <label className="check"><input type="checkbox" checked={f.insured} onChange={(e) => setF({ ...f, insured: e.target.checked })} />ซื้อประกันขนส่งแล้ว</label>
      <div className="acts"><Btn kind="line" onClick={onClose}>Back</Btn>
        <Btn onClick={async () => { if (await act(async () => { if (f.tracking && f.tracking.length < 8 && CARRIERS[f.carrier]) throw new Error("tracking_short"); return m.call(me, "order_ship", o.id, f.carrier, f.tracking, f.proof, f.insured); }, "แจ้งส่งแล้ว")) onClose(); }}>Mark as shipped</Btn></div>
    </Sheet>
  );
}
