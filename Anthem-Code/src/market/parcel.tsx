import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { MARKET_LINKS } from "./flag";
import type { Row } from "./market";
import { CarrierFields } from "./order";
import { PhotoInput, Pics, SAMPLE } from "./photos";
import { BackBtn, Btn, Card, Copy, KV, Sheet, useApp } from "./ui";
import { baht, dayTime, grams, KIND, tx } from "./words";

/** Name → the carrier's own tracking page. "" = no tracking page. */
export const CARRIERS: Record<string, string> = {
  "Thailand Post EMS": "https://track.thailandpost.co.th/",
  "Flash Express": "https://www.flashexpress.co.th/tracking/",
  "J&T Express": "https://www.jtexpress.co.th/",
  "SPX Express": "https://spx.co.th/",
  "KEX Express": "https://th.kex-express.com/",
  Messenger: "",
};
const checkNumber = (f: { carrier: string; tracking: string }) => { if (f.tracking && f.tracking.length < 8 && CARRIERS[f.carrier]) throw new Error("tracking_short"); };

/** Which parcel, where it is, what it looked like when it left. For the buyer, the artist and us. */
export function Parcel({ o, mine }: { o: Row; mine?: boolean }) {
  const [fix, setFix] = useState(false);
  if (!o.tracking) return null;
  const site = CARRIERS[o.carrier];
  return (
    <Card title="Parcel" side={o.insured && <span className="tag">{tx("มีประกัน", "Insured")}</span>}>
      <KV rows={[["Carrier", o.carrier], ["Tracking number", <Copy text={o.tracking} />], ["Sent", dayTime(o.shipped_at)]]} />
      {o.pack_proof && <><span className="lab">Packing photo</span><Pics list={[o.pack_proof]} label="Packing photo" /></>}
      <div className="acts">
        {site && <a className="btn ghost" href={site} target="_blank" rel="noreferrer" onClick={() => void navigator.clipboard.writeText(o.tracking).catch(() => undefined)}>{`Track on ${o.carrier.replace(/ (Express|EMS)$/, "")}`}</a>}
        {mine && o.status === "shipped" && <Btn kind="line" onClick={() => setFix(true)}>Fix number</Btn>}
      </div>
      {site && <p className="th">{tx("กดแล้วคัดลอกเลขให้ ไปวางในหน้าขนส่ง", "We copy the number, paste it on their page")}</p>}
      {fix && <FixSheet o={o} onClose={() => setFix(false)} />}
    </Card>
  );
}

function FixSheet({ o, onClose }: { o: Row; onClose: () => void }) {
  const { m, me, act } = useApp();
  const [f, setF] = useState({ carrier: o.carrier, tracking: o.tracking });
  return (
    <Sheet title="Fix tracking number" sub={tx("ลูกค้าจะได้เลขใหม่ทันที", "The buyer gets the new number at once")} dirty={f.tracking !== o.tracking} onClose={onClose}>
      <CarrierFields f={f} setF={setF} />
      <div className="acts"><BackBtn /><Btn onClick={async () => { if (await act(async () => { checkNumber(f); return m.call(me, "order_track_fix", o.id, f.carrier, f.tracking); }, tx("แก้แล้ว", "Fixed"))) onClose(); }}>Save</Btn></div>
    </Sheet>
  );
}

/** Options of one work belong together: { its name, the lines }. What sets each line apart is what follows the name. */
export function sets(items: Row[]): { title: string; items: (Row & { pickName?: string })[] }[] {
  const by = new Map<string, Row[]>();
  for (const i of items) { const k = i.work ?? i.variant_of ?? i.listing_id ?? i.id; by.set(k, [...(by.get(k) ?? []), i]); }
  return [...by.values()].map((own) => {
    if (own.length < 2) return { title: own[0].title, items: own };
    const words = own.map((i) => String(i.title).split(" · "));
    let n = 0;
    while (words.every((w) => n < w.length - 1 && w[n] === words[0][n])) n++;
    return { title: words[0].slice(0, n).join(" · "), items: n ? own.map((i, x) => ({ ...i, pickName: words[x].slice(n).join(" · ") }) as Row & { pickName: string }) : own };
  });
}

/** One order's works. Several options of one work stand under one heading. `after` = once for each work. */
export const Lines = ({ items, extra, after }: { items: Row[]; extra?: (i: Row) => ReactNode; after?: (own: Row[]) => ReactNode }) => (
  <>
    {sets(items).map((g) => {
      const many = g.items.length > 1 && !!g.title;
      return (
        <div className={many ? "set-of" : undefined} key={g.items[0].id}>
          {many && <Link to={`${MARKET_LINKS.shop}/work/${g.items[0].listing_id}`}><b>{g.title}</b></Link>}
          {g.items.map((i) => (
            <div className="line" key={i.id}>
              <img src={i.image} alt="" />
              <div>
                <Link to={`${MARKET_LINKS.shop}/work/${i.listing_id}`}><b>{i.pickName ?? i.title}</b></Link><small>{KIND[i.kind]}{i.qty > 1 && ` × ${i.qty}`}{i.kind !== "digital" && [i.weight_g && grams(i.weight_g * i.qty), i.parcel].filter(Boolean).map((x) => ` · ${x}`).join("")}</small>
                {extra?.(i)}
                {!many && after?.(g.items)}
              </div>
              <span>{baht(i.unit * i.qty)}</span>
            </div>
          ))}
          {many && after?.(g.items)}
        </div>
      );
    })}
  </>
);

export function ShipSheet({ o, onClose }: { o: Row; onClose: () => void }) {
  const { m, me, act } = useApp();
  const need = o.goods_satang > 100000;
  const [f, setF] = useState({ carrier: Object.keys(CARRIERS)[0], tracking: "", proof: [] as string[], insured: false });
  const [tried, setTried] = useState(false);
  const weight = o.items.reduce((n: number, i: Row) => n + (i.weight_g ?? 0) * i.qty, 0);
  return (
    <Sheet title="Ship this order" info="ship" dirty={!!f.tracking || !!f.proof.length} onClose={onClose}>
      <KV rows={[["Shipping paid", baht(o.shipping_satang)], ...(weight ? [["Weight", grams(weight)] as [string, string]] : [])]} />
      <CarrierFields f={f} setF={setF} bad={tried && f.tracking.length < 4 && tx("ใส่เลขพัสดุ", "Add the number")} />
      <PhotoInput label={need ? "Packing photo (needed)" : "Packing photo"} max={1} value={f.proof} onChange={(proof) => setF({ ...f, proof })} sample={SAMPLE.pack} />
      <p className="th">{tx("ลูกค้าเห็นรูปนี้ อย่าให้ติดที่อยู่", "The buyer sees it, keep the address out")}</p>
      <label className="check"><input type="checkbox" checked={f.insured} onChange={(e) => setF({ ...f, insured: e.target.checked })} />{need ? "Insured (needed)" : "Insured"}</label>
      {tried && need && (!f.proof.length || !f.insured) && <p className="warn">{tx("งานเกิน ฿1,000 ต้องมีรูปแพ็กและประกัน", "Works over ฿1,000 need the photo and insurance")}</p>}
      <div className="acts"><BackBtn />
        <Btn onClick={async () => { setTried(true); if (await act(async () => { checkNumber(f); return m.call(me, "order_ship", o.id, f.carrier, f.tracking, f.proof[0] ?? "", f.insured); }, tx("แจ้งส่งแล้ว ลูกค้าได้เลขแล้ว", "Shipped. The buyer has the number"))) onClose(); }}>Mark as shipped</Btn></div>
    </Sheet>
  );
}
