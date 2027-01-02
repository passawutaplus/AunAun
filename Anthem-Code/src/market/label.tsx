import { useEffect, useRef, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import logoUrl from "/brand/logo-horizontal-black.svg?url";
import { AddressBook, province, splitAddress } from "./address";
import { MARKET_LINKS } from "./flag";
import type { Row } from "./market";
import { saveImage } from "./pay";
import { BackBtn, Btn, Field, Icon, Sheet, useApp, useRows } from "./ui";
import { grams, tx } from "./words";

/* The label is drawn once, as a picture: 100 × 150 mm at 300 dpi, black on white so a sticker printer takes it.
   What you see is the picture that is printed and saved, the same on every device. */
const W = 1181, H = 1772, PAD = 60, INNER = W - PAD * 2;
const INK = "#000";

const MARKS = {
  bend: { th: "ห้ามพับ", en: "Do not bend", draw: "M14 50V14h36v36zM8 8l48 48M22 22h12M22 30h8" },
  fragile: { th: "ระวังแตก", en: "Fragile", draw: "M20 8h24l-3 18a9 9 0 0 1-18 0zM32 35v17M22 56h20M34 8l-5 8 6 5-4 6" },
  dry: { th: "ห้ามเปียก", en: "Keep dry", draw: "M8 34a24 24 0 0 1 48 0zM32 10V6M32 34v16a5 5 0 0 0 10 0M14 46v6M22 50v6" },
  up: { th: "ตั้งขึ้น", en: "This side up", draw: "M20 48V14M11 24l9-10 9 10M44 48V14M35 24l9-10 9 10M8 56h48" },
} as const;
type Mark = keyof typeof MARKS;
const MARK_KEYS = Object.keys(MARKS) as Mark[];

/** Framed or breakable work, or something flat: a first guess the artist can change. */
export const marksFor = (r: Row): Mark[] => {
  const tube = r.items.some((i: Row) => /tube|หลอด|ม้วน|roll/i.test(i.parcel ?? ""));
  return r.fragile ? ["fragile", "up", "dry"] : tube ? ["dry"] : ["bend", "dry"];
};

/** Every order has its own strip of shapes, from its number. */
function strip(g: CanvasRenderingContext2D, seed: string, y: number, h: number) {
  let n = [...seed].reduce((a, c) => Math.imul(a ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
  const next = (k: number) => { n = Math.imul(n ^ (n >>> 15), 2246822519) >>> 0; n = (n ^ (n >>> 13)) >>> 0; return n % k; };
  const count = Math.floor(INNER / h), step = INNER / count;
  let was = -1;
  for (let i = 0; i < count; i++) {
    let kind = next(6); if (kind === was) kind = (kind + 1) % 6; was = kind;
    const turn = next(4);
    g.save();
    g.translate(PAD + step * i + step / 2, y + h / 2); g.rotate(turn * Math.PI / 2);
    const s = h / 2; g.fillStyle = INK; g.strokeStyle = INK; g.beginPath();
    if (kind === 0) { g.moveTo(-s, -s); g.arc(-s, -s, h, 0, Math.PI / 2); g.fill(); }
    else if (kind === 1) { g.arc(0, 0, s, 0, Math.PI * 2); g.fill(); }
    else if (kind === 2) { g.arc(0, -s, s, 0, Math.PI); g.arc(0, 0, s, 0, Math.PI); g.fill("evenodd"); }
    else if (kind === 3) { g.lineWidth = h / 12; for (let r = h / 12; r < h; r += h / 5) { g.beginPath(); g.arc(-s, -s, r, 0, Math.PI / 2); g.stroke(); } }
    else if (kind === 4) { for (let k = 0; k < 5; k++) g.rect(-s, -s + k * h / 5 + h / 20, h, h / 10); g.fill(); }
    else { g.moveTo(-s, s); g.lineTo(s, s); g.lineTo(s, -s); g.fill(); }
    g.restore();
  }
}

/** Lines no wider than `max`. Thai has no spaces between words, so the browser's own word finder splits it. */
const words = (t: string): string[] => ("Segmenter" in Intl ? [...new (Intl as any).Segmenter("th", { granularity: "word" }).segment(t)].map((s) => s.segment) : [...t]);
function wrap(g: CanvasRenderingContext2D, text: string, max: number): string[] {
  const out: string[] = [];
  for (const part of text.split("\n")) {
    let line = "";
    for (const w of words(part)) {
      if (g.measureText(line + w).width <= max) { line += w; continue; }
      if (line.trim()) out.push(line.trim());
      line = w.trimStart();
      // One word wider than the label: cut it.
      while (g.measureText(line).width > max) { let k = line.length; while (k > 1 && g.measureText(line.slice(0, k)).width > max) k--; out.push(line.slice(0, k)); line = line.slice(k); }
    }
    if (line.trim()) out.push(line.trim());
  }
  return out;
}

export type LabelOptions = { from: Row; marks: Mark[]; works: boolean };
export async function drawLabel(r: Row, o: LabelOptions, qr: HTMLCanvasElement, logo: HTMLImageElement): Promise<HTMLCanvasElement> {
  const pic = document.createElement("canvas"); pic.width = W; pic.height = H;
  const g = pic.getContext("2d")!;
  const family = getComputedStyle(document.querySelector(".mk")!).fontFamily;
  const font = (size: number, weight = 400) => { g.font = `${weight} ${size}px ${family}`; };
  const all = `${r.shop}${r.name}${r.address}${o.from.name}${o.from.address}ผู้รับส่ง`;
  await Promise.all([400, 500, 600, 700].map((w) => document.fonts.load(`${w} 40px ${family}`, all))).catch(() => undefined);
  const to = splitAddress(r as unknown as { name: string; phone: string; address: string });
  const from = splitAddress(o.from as unknown as { name: string; phone: string; address: string });
  g.fillStyle = "#fff"; g.fillRect(0, 0, W, H);
  g.fillStyle = INK; g.textBaseline = "alphabetic";
  const text = (t: string, x: number, y: number, size: number, weight = 400, max = INNER) => { font(size, weight); g.fillText(t, x, y, max); };
  /** Largest size that fits in so many lines. */
  const fit = (t: string, sizes: number[], weight: number, max: number, lines: number) => { for (const s of sizes) { font(s, weight); const l = wrap(g, t, max); if (l.length <= lines || s === sizes[sizes.length - 1]) return { s, l }; } return { s: sizes[0], l: [t] }; };
  const pill = (t: string, x: number, y: number) => { font(26, 600); const w = g.measureText(t).width + 40; g.beginPath(); g.roundRect(x, y, w, 46, 23); g.fill(); g.fillStyle = "#fff"; g.fillText(t, x + 20, y + 32); g.fillStyle = INK; return w; };

  // Whose shop, which order.
  g.textAlign = "right"; text("ORDER", W - PAD, 88, 22, 500); text(r.no, W - PAD, 132, 40, 600, 420); g.textAlign = "left";
  const shop = fit(r.shop, [58, 50, 42, 36], 600, INNER - 440, 1); text(shop.l[0], PAD, 132, shop.s, 600, INNER - 440);
  strip(g, r.no, 172, 106);

  // From: small, with the artist's QR beside it.
  const Q = 214;
  g.imageSmoothingEnabled = false; g.drawImage(qr, W - PAD - Q, 318, Q, Q); g.imageSmoothingEnabled = true;
  g.textAlign = "center"; text("สำหรับร้าน", W - PAD - Q / 2, 562, 22, 500); g.textAlign = "left";
  const left = INNER - Q - 50;
  pill("ผู้ส่ง · FROM", PAD, 318);
  // A long name keeps its own line.
  font(34, 600);
  const one = g.measureText(`${from.name}   ${from.phone}`).width <= left;
  const who = fit(from.name, [34, 30, 26], 600, left, 1);
  text(one ? `${from.name}   ${from.phone}` : who.l.length > 1 ? `${who.l[0]}…` : who.l[0], PAD, 412, one ? 34 : who.s, 600, left);
  const f = fit(`${one ? "" : `${from.phone} `}${from.street} ${from.zip}`, [32, 28, 25], 400, left, 3);
  f.l.slice(0, 5).forEach((l, i) => text(l, PAD, 460 + i * f.s * 1.42, f.s));

  // To: what the courier reads from a metre away.
  g.fillRect(PAD, 600, INNER, 5);
  pill("ผู้รับ · TO", PAD, 640);
  const name = [1, 2].map((n) => fit(to.name, n === 1 ? [80, 68, 58] : [52, 46, 40], 700, INNER, n)).find((x, i) => x.l.length <= i + 1) ?? fit(to.name, [36], 700, INNER, 3); let y = 640 + 46 + name.s * 1.18;
  name.l.slice(0, 3).forEach((l, i) => { if (i) y += name.s * 1.25; text(l, PAD, y, name.s, 700); }); y += 78;
  text(to.phone.replace(/^(0\d{2})(\d{3})(\d{4})$/, "$1 $2 $3"), PAD, y, 60, 600); y += 24;
  const boxTop = 1192;
  let a = fit(to.street, [54, 48, 42], 500, INNER, 4);
  for (const s of [38, 33, 28]) if (y + a.l.length * a.s * 1.42 > boxTop - 14) a = fit(to.street, [s], 500, INNER, 99);
  a.l.forEach((l) => { y += a.s * 1.42; text(l, PAD, y, a.s, 500); });
  // The postcode, one digit to a box, the way Thai post reads it.
  [...to.zip.padEnd(5)].forEach((d, i) => { g.lineWidth = 5; g.beginPath(); g.roundRect(PAD + 3 + i * 118, boxTop, 104, 130, 18); g.stroke(); g.textAlign = "center"; text(d, PAD + 55 + i * 118, boxTop + 98, 92, 700); g.textAlign = "left"; });
  text(province(to.zip) ?? "", PAD + 620, boxTop + 62, 46, 600, INNER - 620); text("THAILAND", PAD + 620, boxTop + 110, 30, 400);

  // Handling.
  const mTop = 1366, mH = 190, gap = 18;
  if (o.marks.length) {
    const w = (INNER - gap * (o.marks.length - 1)) / o.marks.length;
    o.marks.forEach((k, i) => {
      const x = PAD + i * (w + gap), wide = w > 330; g.lineWidth = 4; g.beginPath(); g.roundRect(x + 2, mTop, w - 4, mH, 26); g.stroke();
      const s = wide ? 1.7 : 1.35, box = 64 * s;
      g.save(); g.translate(wide ? x + 34 : x + (w - box) / 2, wide ? mTop + (mH - box) / 2 : mTop + 14); g.scale(s, s); g.lineWidth = 3.4; g.lineCap = "round"; g.lineJoin = "round"; g.stroke(new Path2D(MARKS[k].draw)); g.restore();
      if (wide) { const tx0 = x + 34 + box + 28, tw = w - box - 90; text(MARKS[k].th, tx0, mTop + 92, 46, 700, tw); text(MARKS[k].en, tx0, mTop + 136, 28, 500, tw); }
      else { g.textAlign = "center"; text(MARKS[k].th, x + w / 2, mTop + 140, 34, 700, w - 24); text(MARKS[k].en, x + w / 2, mTop + 172, 22, 500, w - 24); g.textAlign = "left"; }
    });
  }

  // What is inside, as little as possible, and our mark.
  const n = r.items.reduce((k: number, i: Row) => k + i.qty, 0);
  g.fillRect(PAD, 1596, INNER, 3);
  const lh = 46, lw = (lh * logo.naturalWidth) / logo.naturalHeight || 193;
  g.drawImage(logo, W - PAD - lw, 1640, lw, lh);
  const facts = `${n} ${n === 1 ? "piece" : "pieces"}${r.weight_g ? ` · ${grams(r.weight_g)}` : ""}`;
  const room = INNER - lw - 50;
  if (o.works) { const t = fit(r.items.map((i: Row) => `${i.qty} × ${i.title}`).join("   "), [30, 26], 500, room, 2); t.l.slice(0, 2).forEach((l, i) => text(i === 1 && t.l.length > 2 ? `${l} …` : l, PAD, 1650 + i * 38, t.s, 500, room)); text(facts, PAD, 1650 + Math.min(t.l.length, 2) * 38, 26, 400, room); }
  else { text(facts, PAD, 1660, 32, 600, room); text("Handle with care. ขอบคุณที่ดูแลพัสดุนี้", PAD, 1702, 26, 400, room); }
  return pic;
}

/** Prints pictures from a page of their own, so nothing of the site comes along. */
async function printPics(urls: string[], a4: boolean) {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true"); frame.title = "Labels"; frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.append(frame);
  const d = frame.contentDocument!;
  d.open();
  d.write(a4
    ? `<style>@page{size:A4 landscape;margin:0}body{margin:0}section{display:flex;justify-content:center;gap:12mm;align-items:center;height:209mm;break-after:page}section:last-child{break-after:auto}img{width:100mm;height:150mm;outline:.2mm dashed #888;outline-offset:2mm}</style>${Array.from({ length: Math.ceil(urls.length / 2) }, (_, i) => `<section>${urls.slice(i * 2, i * 2 + 2).map((u) => `<img src="${u}">`).join("")}</section>`).join("")}`
    : `<style>@page{size:100mm 150mm;margin:0}body{margin:0}img{display:block;width:100mm;height:149.8mm;break-after:page}img:last-child{break-after:auto}</style>${urls.map((u) => `<img src="${u}">`).join("")}`);
  d.close(); d.title = "samecor-label";
  await Promise.all([...d.images].map((i) => i.decode().catch(() => undefined)));
  frame.contentWindow!.focus(); frame.contentWindow!.print();
  setTimeout(() => frame.remove(), 60_000);
}

export function LabelSheet({ ids, onClose }: { ids: string[]; onClose: () => void }) {
  const { me, act, toast } = useApp();
  const rows = useRows("labels", [ids]);
  const senders = useRows("addresses", [me, "shop"]);
  const [fromId, setFrom] = useState("");
  const [chosen, setChosen] = useState<Mark[] | null>(null);
  const [works, setWorks] = useState(false);
  const [a4, setA4] = useState(false);
  const [pics, setPics] = useState<{ url: string; canvas: HTMLCanvasElement }[]>([]);
  const qrs = useRef<Record<string, HTMLCanvasElement | null>>({});
  const from = senders?.find((s) => s.id === fromId) ?? senders?.[0];
  const marks = chosen ?? (rows?.length === 1 ? marksFor(rows[0]) : null);
  useEffect(() => {
    if (!rows?.length || !from) return;
    let live = true;
    void (async () => {
      const logo = new Image(); logo.src = logoUrl; await logo.decode().catch(() => undefined);
      const made = [];
      for (const r of rows) { const canvas = await drawLabel(r, { from, marks: chosen ?? marksFor(r), works }, qrs.current[r.id]!, logo); made.push({ canvas, url: canvas.toDataURL("image/png") }); }
      if (live) setPics(made);
    })().catch((e) => { console.error(e); toast(tx("วาดใบปะหน้าไม่สำเร็จ ลองอีกครั้ง", "The label didn't draw. Try again")); });
    return () => void (live = false);
  }, [rows, from, chosen, works]);
  if (!rows || !senders) return null;
  if (!senders.length) return <Sheet title="Shipping label" info="label" onClose={onClose}><AddressBook side="shop" /><div className="acts"><BackBtn /></div></Sheet>;
  const toggle = (k: Mark) => { const on = marks ?? []; setChosen(MARK_KEYS.filter((x) => (x === k ? !on.includes(k) : on.includes(x)))); };
  return (
    <Sheet title={rows.length > 1 ? `${rows.length} shipping labels` : "Shipping label"} info="label" look="wide" onClose={onClose}>
      {rows.map((r) => <QRCodeCanvas key={r.id} ref={(c) => { qrs.current[r.id] = c; }} value={`${location.origin}${MARKET_LINKS.studio}/orders/${r.id}`} level="M" marginSize={0} size={428} style={{ display: "none" }} />)}
      <div className="label-maker">
        <div className={rows.length > 1 ? "label-pics many" : "label-pics"}>
          {pics.map((p, i) => <img key={rows[i]?.id ?? i} src={p.url} alt={rows[i] ? `Label ${rows[i].no}. To ${rows[i].name}, ${rows[i].phone}, ${rows[i].address}. From ${from!.name}` : ""} />)}
          {!pics.length && <div className="label-wait" />}
        </div>
        <div className="stack">
          {senders.length > 1 && <Field label="Send from"><select value={from!.id} onChange={(e) => setFrom(e.target.value)}>{senders.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.address}</option>)}</select></Field>}
          <div><span className="lab">Marks</span><div className="chips">{MARK_KEYS.map((k) => <button type="button" key={k} aria-pressed={!!marks?.includes(k)} onClick={() => toggle(k)}>{tx(MARKS[k].th, MARKS[k].en)}</button>)}</div>
            {rows.length > 1 && !chosen && <p className="th">{tx("ตั้งให้ตามงานในแต่ละกล่องแล้ว", "Set for each box by what is in it")}</p>}</div>
          <label className="check"><input type="checkbox" checked={works} onChange={(e) => setWorks(e.target.checked)} />{tx("ใส่ชื่องานบนใบ", "Name the works on it")}</label>
          <div><span className="lab">Paper</span><div className="roles two-up">
            <button type="button" aria-pressed={!a4} onClick={() => setA4(false)}><b>Sticker</b><small>100 × 150 mm</small></button>
            <button type="button" aria-pressed={a4} onClick={() => setA4(true)}><b>A4</b><small>{tx("ตัดตามเส้นประ", "Cut on the dashes")}</small></button>
          </div></div>
          <div className="acts">
            <Btn disabled={!pics.length} onClick={() => act(() => printPics(pics.map((p) => p.url), a4))}><Icon name="print" />Print or save PDF</Btn>
            {pics.length === 1 && <Btn kind="line" onClick={() => act(() => saveImage(pics[0].canvas, `samecor-label-${rows[0].no}.png`).then((how) => how === "file" && toast(tx("บันทึกรูปแล้ว", "Picture saved"))))}><Icon name="save" />Save picture</Btn>}
          </div>
          <p className="th">{tx("ขนส่งติดบาร์โค้ดของเขาเพิ่มเอง", "The carrier adds its own barcode")}</p>
        </div>
      </div>
    </Sheet>
  );
}
