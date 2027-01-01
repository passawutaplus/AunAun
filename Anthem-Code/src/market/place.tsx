import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { cutOut, sheetPieces } from "./cutout";
import type { Row } from "./market";
import { asData, shrink } from "./photos";
import { Icon, Sheet, useApp } from "./ui";
import { tx } from "./words";

/** Where a buyer would put it: every sort of work has a place of its own. */
export type Place = "wall" | "table" | "floor" | "thing" | "bag" | "rail";
const HANGS = new Set(["painting", "drawing", "mixed_media", "monoprint", "handmade_print", "art_print", "photo_print", "poster", "textile", "printable"]);
const STANDS = new Set(["sculpture", "ceramic", "art_toy", "object", "book", "card", "accessory"]);
export function placeOf(l: { category?: string | null; specs?: Record<string, unknown> | null }): Place | "" {
  const c = l.category ?? "", what = String(l.specs?.what ?? ""), high = Number(l.specs?.h);
  if (!(Number(l.specs?.w) > 0 && high > 0)) return "";
  if (HANGS.has(c) || (c === "object" && ["Mirror", "Clock"].includes(what))) return "wall";
  if (c === "sticker") return "thing";
  if (c === "clothing" || what === "Bag") return "rail";
  if (c === "accessory" && /pin|keyring|charm/i.test(what)) return "bag";
  return STANDS.has(c) ? (high > 55 ? "floor" : "table") : "";
}
type Words = { title: string; button: string; wide: number; photo: [string, string] };
/** `wide` = what the long side of a photo counts as, in cm, until the person sizes the work. */
export const PLACES: Record<Place, Words> = {
  wall: { title: "On your wall", button: "On a wall", wide: 300, photo: ["ถ่ายผนังของคุณ", "A photo of your wall"] },
  table: { title: "On your table", button: "On a table", wide: 120, photo: ["ถ่ายโต๊ะหรือชั้นของคุณ", "A photo of your table or shelf"] },
  floor: { title: "In your room", button: "In a room", wide: 300, photo: ["ถ่ายมุมห้องของคุณ", "A photo of your room"] },
  thing: { title: "On your things", button: "On a laptop", wide: 42, photo: ["ถ่ายโน้ตบุ๊ก ขวดน้ำ หรือของที่อยากแปะ", "A photo of your laptop, bottle or anything else"] },
  bag: { title: "On your bag", button: "On a bag", wide: 60, photo: ["ถ่ายกระเป๋าของคุณ", "A photo of your bag"] },
  rail: { title: "On a hanger", button: "On a hanger", wide: 180, photo: ["ถ่ายราวผ้าหรือมุมห้องของคุณ", "A photo of your rail or room"] },
};

/* Everything here is in centimetres: the work, the room and the furniture share one scale, so what you see is how big it is. */
type Room = { name: string; on: Place[]; wide: number; high: number; eye: number; say: [string, string]; /** What a work stands on, up from 0. */ tops?: number[]; /** The colours behind and below; no `below` = seen from above. */ back?: string; below?: string; /** Where stickers go by themselves: left, right, low, high. */ free?: [number, number, number, number]; draw: JSX.Element };
const FLOOR = 24;
const mug = (x: number) => <g transform={`translate(${x} 0)`}><path d="M4-7.500c5-.6 5 5.500 0 5" fill="none" stroke="#c9d2d0" strokeWidth="1.100" /><rect x="-4.200" y="-9.500" width="8.400" height="9.500" rx="1" fill="#dfe6e4" /><ellipse cx="0" cy="-9.400" rx="4.200" ry=".7" fill="#7a5a46" /></g>;
/** Drawn from the floor up (y = 0 is the floor, up is negative), around x = 0. */
const ROOMS: Record<string, Room> = {
  sofa: { name: "Sofa", wide: 320, high: 250, eye: 155, on: ["wall", "floor"], say: ["โซฟากว้าง 210 ซม.", "The sofa is 210 cm wide"], tops: [-14], draw: <g>
    <path d="M-96 0v-10M96 0v-10" stroke="#5b4a3c" strokeWidth="5" />
    <rect x="-105" y="-44" width="210" height="36" rx="9" fill="#8d8578" /><rect x="-96" y="-82" width="95" height="48" rx="10" fill="#9c9487" /><rect x="1" y="-82" width="95" height="48" rx="10" fill="#9c9487" />
    <rect x="-108" y="-62" width="20" height="54" rx="9" fill="#837b6f" /><rect x="88" y="-62" width="20" height="54" rx="9" fill="#837b6f" />
    <path d="M138 0v-128" stroke="#3b3b39" strokeWidth="2.400" /><path d="M126 0h24" stroke="#3b3b39" strokeWidth="4" /><path d="M124-128h28l-7-26h-14z" fill="#efe6d2" />
  </g> },
  bed: { name: "Bed", wide: 320, high: 250, eye: 165, on: ["wall"], say: ["เตียงกว้าง 180 ซม.", "The bed is 180 cm wide"], draw: <g>
    <rect x="-96" y="-112" width="192" height="100" rx="8" fill="#a78a6d" /><rect x="-90" y="-56" width="180" height="48" rx="8" fill="#e9e5dc" /><rect x="-80" y="-78" width="74" height="30" rx="11" fill="#f7f5f0" /><rect x="6" y="-78" width="74" height="30" rx="11" fill="#f7f5f0" /><rect x="-90" y="-44" width="180" height="36" rx="8" fill="#9aa5a0" />
    <path d="M-88 0v-9M88 0v-9" stroke="#6d5743" strokeWidth="6" /><rect x="108" y="-50" width="44" height="50" rx="4" fill="#8b7057" /><path d="M130-50v-18" stroke="#3b3b39" strokeWidth="2" /><path d="M118-68h24l-5-20h-14z" fill="#efe6d2" />
  </g> },
  desk: { name: "Desk", wide: 190, high: 175, eye: 118, on: ["wall"], say: ["โต๊ะกว้าง 120 ซม.", "The desk is 120 cm wide"], draw: <g>
    <path d="M-54 0v-70M54 0v-70" stroke="#6d5743" strokeWidth="4" /><rect x="-60" y="-75" width="120" height="5" rx="1.500" fill="#8b7057" /><rect x="18" y="-70" width="34" height="18" fill="#7c634c" />
    <rect x="-46" y="-80" width="26" height="5" fill="#c25b43" /><rect x="-44" y="-84" width="23" height="4" fill="#d9c48d" /><path d="M36-75v-11" stroke="#5c7a58" strokeWidth="1.600" /><path d="M36-84c-12-2-12-16-8-20 6 4 9 10 8 20zM36-84c12-4 12-16 7-21-6 5-9 12-7 21z" fill="#6f9169" /><path d="M30-85h12l-2 10h-8z" fill="#e6ddd0" />
    <path d="M-16 0l4-44h26l4 44" fill="none" stroke="#3b3b39" strokeWidth="2.600" /><rect x="-15" y="-48" width="32" height="5" rx="2.500" fill="#4a4a47" />
  </g> },
  table: { name: "Table", on: ["table"], wide: 110, high: 76, eye: 20, tops: [-5], below: "#a98765", say: ["แก้วสูง 9.5 ซม. หนังสือกว้าง 24 ซม.", "The mug is 9.5 cm high, the books 24 cm wide"], draw: <g>
    <rect x="-52" y="-3" width="24" height="3" rx=".5" fill="#c25b43" /><rect x="-50" y="-5.600" width="22" height="2.600" rx=".5" fill="#d9c48d" /><rect x="-51" y="-8" width="21" height="2.400" rx=".5" fill="#54716f" />
    <path d="M-40-8v-22" stroke="#5c7a58" strokeWidth=".8" /><path d="M-40-27c-8-1-9-10-6-14 5 3 7 8 6 14zM-40-23c8-1 10-9 7-14-6 3-8 8-7 14zM-40-18c-7 0-10-5-9-9 5 0 9 4 9 9z" fill="#6f9169" /><path d="M-45-16h10l-1.500 8h-7z" fill="#e6ddd0" />{mug(40)}
  </g> },
  shelf: { name: "Shelf", on: ["table"], wide: 104, high: 90, eye: 20, tops: [0, 46], back: "#efece5", below: "#b9a085", say: ["แต่ละชั้นสูง 44 ซม.", "Each shelf is 44 cm high"], draw: <g>
    <path d="M-52-90v90M52-90v90" stroke="#a58c70" strokeWidth="2.400" /><rect x="-52" y="-46" width="104" height="2.200" fill="#b9a085" /><rect x="-52" y="-42.500" width="104" height="2.500" fill="#000" opacity=".06" />
    {([[24, 3, 22, "#54716f"], [27.500, 2.400, 20, "#d9c48d"], [30.400, 3.600, 24, "#c25b43"], [34.500, 2.200, 21, "#8d8578"], [37.200, 3, 23, "#39424e"]] as const).map(([x, w, h, c]) => <rect key={x} x={x} y={-46 - h} width={w} height={h} rx=".4" fill={c} />)}
    {([[-48, 3.400, 23, "#39424e"], [-44, 2.600, 20, "#e0a14d"], [-41, 3, 22, "#9aa5a0"]] as const).map(([x, w, h, c]) => <rect key={x} x={x} y={-h} width={w} height={h} rx=".4" fill={c} />)}{mug(40)}
  </g> },
  close: { name: "Close up", on: ["table"], wide: 44, high: 30, eye: 8, tops: [-2], below: "#a98765", say: ["แก้วสูง 9.5 ซม. ปากกายาว 14 ซม.", "The mug is 9.5 cm high, the pen 14 cm long"], draw: <g>{mug(14)}<path d="M-20 1.800h12.500" stroke="#39424e" strokeWidth=".9" strokeLinecap="round" /><path d="M-7.400 1.800h1.400" stroke="#d9c48d" strokeWidth=".6" strokeLinecap="round" /></g> },
  laptop: { name: "Laptop", on: ["thing"], wide: 46, high: 36, eye: 16, free: [-11.5, 11.5, 9, 22.5], back: "#b99a79", say: ["โน้ตบุ๊ก 14 นิ้ว กว้าง 32 ซม.", "A 14 inch laptop, 32 cm wide"], draw: <g>
    <rect x="-15.600" y="-26.600" width="32" height="22.400" rx="1.400" fill="#000" opacity=".18" /><rect x="-16" y="-27" width="32" height="22.400" rx="1.400" fill="#c9cccf" /><rect x="-15.700" y="-26.700" width="31.400" height="21.800" rx="1.200" fill="#d8dbdd" /><rect x="-5" y="-5.200" width="10" height=".6" rx=".3" fill="#b4b8bb" />
  </g> },
  bottle: { name: "Bottle", on: ["thing"], wide: 32, high: 32, eye: 11, free: [-1.5, 1.5, 3, 15], back: "#f4f2ed", below: "#a98765", say: ["ขวดสูง 26 ซม.", "The bottle is 26 cm high"], draw: <g>
    <ellipse cx="0" cy=".3" rx="5.500" ry=".8" fill="#000" opacity=".2" /><path d="M-4 0a.8.8 0 0 1-.8-.8V-18c0-3 2-3.400 2-5h5.600c0 1.600 2 2 2 5V-.8a.8.8 0 0 1-.8.8z" fill="#4f6d72" /><path d="M-4-1V-18c0-2.600 1.700-3.400 1.900-4.500h1.300C-1.400-20-2-19-2-17V-1z" fill="#fff" opacity=".14" /><rect x="-3.100" y="-26" width="6.200" height="3.600" rx=".7" fill="#2f3437" />
  </g> },
  phone: { name: "Phone", on: ["thing"], wide: 26, high: 20, eye: 8.5, free: [-2, 2, 4, 11.5], back: "#b99a79", say: ["เคสกว้าง 7.8 ซม.", "The case is 7.8 cm wide"], draw: <g><rect x="-3.600" y="-17.700" width="7.800" height="16.200" rx="1.300" fill="#000" opacity=".18" /><rect x="-3.900" y="-18" width="7.800" height="16.200" rx="1.300" fill="#e7e3da" /><rect x="-3.300" y="-17.400" width="3.400" height="3.400" rx=".9" fill="#d3cec3" /><circle cx="-2.400" cy="-16.500" r=".62" fill="#39424e" /><circle cx="-.9" cy="-15" r=".62" fill="#39424e" /></g> },
  bag: { name: "Tote bag", on: ["bag"], wide: 76, high: 80, eye: 30, say: ["ถุงผ้ากว้าง 38 ซม.", "The bag is 38 cm wide"], draw: <g>
    <path d="M-10-50c0-26 20-26 20 0" fill="none" stroke="#d9cdb2" strokeWidth="2.400" /><path d="M-19-8l-1-44h40l-1 44a2 2 0 0 1-2 2h-34a2 2 0 0 1-2-2z" fill="#e9dfc8" /><path d="M-20-49.500h40" stroke="#cfc2a4" strokeWidth=".4" strokeDasharray="1 .8" /><path d="M-10-46v-6M10-46v-6" stroke="#d9cdb2" strokeWidth="2.400" />
  </g> },
  clip: { name: "Close up", on: ["bag"], wide: 32, high: 30, eye: 10, back: "#f4f2ed", say: ["สายถุงกว้าง 2.4 ซม.", "The strap is 2.4 cm wide"], draw: <g transform="translate(4 32)">
    <path d="M-10-50c0-26 20-26 20 0" fill="none" stroke="#d9cdb2" strokeWidth="2.400" /><path d="M-19 0l-1-52h40l-1 52z" fill="#e9dfc8" /><path d="M-20-49.500h40" stroke="#cfc2a4" strokeWidth=".4" strokeDasharray="1 .8" /><path d="M-10-46v-6M10-46v-6" stroke="#d9cdb2" strokeWidth="2.400" />
  </g> },
  rail: { name: "Rail", on: ["rail"], wide: 170, high: 208, eye: 120, say: ["ราวสูง 170 ซม.", "The rail is 170 cm high"], draw: <g>
    <path d="M-76 0v-170h152V0M-90 0h28M62 0h28" fill="none" stroke="#3b3b39" strokeWidth="2.400" strokeLinecap="round" />
    {([[-62, 76, "#9aa5a0"], [-54, 82, "#c9b79a"], [56, 78, "#54716f"], [64, 84, "#d8d2c6"]] as const).map(([x, h, c]) => <g key={x}><path d={`M${x}-170v6`} stroke="#8b8b86" strokeWidth=".9" /><path d={`M${x - 3.500} ${-164 + h}V-158l3.500-6 3.500 6V${-164 + h}z`} fill={c} /></g>)}
    <path d="M0-163c0-3 3.500-3 3.500-5.500a3.500 3.500 0 0 0-7 0M0-163l20 9h-40z" fill="none" stroke="#8b7057" strokeWidth="1.200" strokeLinejoin="round" />
  </g> },
};

const LEAST = 0.2, MOST = 6;
type Spot = [number, number];
type Photo = { src: string; wide: number; high: number };
/** A picture of the work and its size in cm. `sheet` = a flat thing with straight sides. */
type Look = { src: string; w: number; h: number; sheet?: boolean };
type Item = { look: number; at: Spot | null; zoom: number; angle: number };
const apart = (a: Spot, b: Spot) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const slant = (a: Spot, b: Spot) => (Math.atan2(a[1] - b[1], b[0] - a[0]) * 180) / Math.PI;
const between = (least: number, v: number, most: number) => Math.max(least, Math.min(most, v));
const ratioOf = async (src: string) => { const p = new Image(); p.src = src; await p.decode(); return p.naturalWidth / p.naturalHeight; };

/** What to show of it: the pictures the artist made for this, or the cover with its background taken away. */
function useLooks(l: Row, place: Place, views: string[], [w, h]: readonly [number, number]): [Look[], boolean] {
  const plain: Look = { src: l.image, w, h, sheet: true };
  const [found, setFound] = useState<{ key: string; looks: Look[] } | null>(null);
  const key = `${l.image.slice(-80)} ${w} ${h} ${views.map((v) => v.length)}`;
  useEffect(() => {
    let live = true;
    const say = (looks: Look[]) => live && setFound({ key, looks });
    void (async () => {
      if (views.length) {
        const each = place === "thing" && Number(l.specs?.pieces) > 1 ? Number(/\d+(\.\d+)?/.exec(String(l.specs?.each ?? ""))?.[0]) || w / 3 : 0;
        return say(await Promise.all(views.map(async (src) => {
          const r = await ratioOf(src);
          if (each) return { src, w: r >= 1 ? each : each * r, h: r >= 1 ? each / r : each };
          return place === "wall" ? { src, w, h: w / r } : { src, w: h * r, h };
        })));
      }
      // A picture with the sheet's own shape is the work and nothing else.
      if (place === "wall" && Math.abs(Math.log((await ratioOf(l.image)) / (w / h))) < 0.04) return say([plain]);
      const cut = await cutOut(l.image), r = cut.w / cut.h;
      if (cut.doubtful || (place === "wall" && cut.fill < 0.86 && l.category !== "textile")) return say([plain]);
      if (place === "thing") {
        const pieces = await sheetPieces(cut);
        if (pieces.length) return say(pieces.map((p) => ({ src: p.src, w: p.part * w, h: (p.part * w * p.h) / p.w })));
      }
      // Turned a little in the photo or not, it keeps its real height.
      say([place === "wall" || place === "thing" ? { src: cut.src, w, h: w / r, sheet: cut.fill > 0.96 } : { src: cut.src, w: h * r, h }]);
    })().catch(() => say([plain]));
    return () => void (live = false);
  }, [key]);
  return found?.key === key ? [found.looks, false] : [[plain], true];
}

/** What is on the screen as a picture file, made in the browser: nothing is sent or kept. */
async function savePicture(from: SVGSVGElement, title: string) {
  const copy = from.cloneNode(true) as SVGSVGElement, { width, height } = from.viewBox.baseVal, k = 1800 / Math.max(width, height);
  copy.querySelector(".wall-grip")?.remove();
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg"); copy.setAttribute("width", String(width * k)); copy.setAttribute("height", String(height * k));
  // A picture drawn from a file can't fetch others: they go in as they are.
  await Promise.all([...copy.querySelectorAll("image")].map(async (i) => i.setAttribute("href", await asData(i.getAttribute("href")!))));
  const pic = new Image(), url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], { type: "image/svg+xml" }));
  try {
    pic.src = url; await pic.decode();
    const c = document.createElement("canvas"); c.width = Math.round(width * k); c.height = Math.round(height * k);
    c.getContext("2d")!.drawImage(pic, 0, 0, c.width, c.height);
    const file = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.9));
    if (!file) throw new Error("server_error");
    const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = `${title.replace(/[\\/:*?"<>|]/g, "").trim() || "work"} at home.jpg`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  } finally { URL.revokeObjectURL(url); }
}

/**
 * The work at its real size in a drawn place, or on a photo of the person's own. The photo stays in this page: nothing is
 * sent, and closing forgets it. `views` = the artist's own pictures for this.
 */
export function InPlace({ l, variants, views = [], onClose }: { l: Row; variants: Row[]; views?: string[]; onClose: () => void }) {
  const { act } = useApp();
  const place = placeOf(l) as Place, words = PLACES[place];
  const sizes = [...new Map([l, ...variants].filter((v) => v.specs?.w > 0 && v.specs?.h > 0).map((v) => [`${Number(v.specs.w)} × ${Number(v.specs.h)}`, [Number(v.specs.w), Number(v.specs.h)] as const])).entries()].sort((a, b) => a[1][0] - b[1][0]);
  const [size, setSize] = useState(`${Number(l.specs.w)} × ${Number(l.specs.h)}`);
  const real = sizes.find(([k]) => k === size)![1];
  const [looks, busy] = useLooks(l, place, views, real);
  const rooms = Object.entries(ROOMS).filter(([, r]) => r.on.includes(place));
  const [room, setRoom] = useState(() => (place === "wall" ? (Math.max(...real) <= 32 ? "desk" : "sofa") : place === "table" && Math.max(...real) <= 13 ? "close" : place === "bag" && Math.max(...real) <= 9 ? "clip" : rooms[0][0]));
  const [photo, setPhoto] = useState<Photo | null>(null);
  /** The size it came onto the photo with. */
  const [first, setFirst] = useState(1);
  const [items, setItems] = useState<Item[]>([{ look: 0, at: null, zoom: 1, angle: 0 }]);
  const [on, setOn] = useState(0);
  const own = room === "photo" ? photo : null, r = ROOMS[room] ?? ROOMS[rooms[0][0]];
  const many = place === "thing", stands = place === "table" || place === "floor", turns = !stands && place !== "rail";
  const look = (i: Item) => looks[i.look] ?? looks[0];
  /** Its own width and height, and those of the upright box around it once it is turned. */
  const box = (i: Item) => {
    const { w, h } = look(i), k = own ? i.zoom : 1, a = (i.angle * Math.PI) / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
    return { w: w * k, h: h * k, W: (w * c + h * s) * k, H: (w * s + h * c) * k };
  };
  const big = box(items[on]), now = items[on];
  // A work bigger than the room makes the room bigger, never the work smaller.
  const wide = own?.wide ?? Math.max(r.wide, big.W + (stands ? 30 : place === "wall" ? 60 : 4)), high = own?.high ?? Math.max(r.high, big.H + (place === "wall" ? Math.max(40, r.eye - big.H / 2 + 20) : 12));
  const clamp = ([x, y]: Spot, { W, H }: { W: number; H: number }): Spot => {
    // On a photo it may run over the edge, as long as its middle stays in the picture.
    if (own || place === "thing" || place === "bag") return [between(-wide / 2, x, wide / 2), between(0, y, high)];
    x = between(-wide / 2 + W / 2, x, wide / 2 - W / 2);
    // It stands on something: the nearest top under it.
    if (stands) { const foot = y - H / 2, t = (r.tops ?? [0]).reduce((a, b) => (Math.abs(b - foot) < Math.abs(a - foot) ? b : a)); return [x, t + H / 2]; }
    return [x, between(H / 2, y, high - H / 2)];
  };
  /** Where it is before anybody moves it. */
  const start = (b: { W: number; H: number }, k: number): Spot => {
    if (own) return [k * 4, high * (stands ? 0.45 : place === "wall" ? 0.6 : 0.5)];
    if (place === "wall") return [0, Math.max(r.eye, (room === "bed" ? 118 : room === "sofa" ? 90 : 84) + b.H / 2 + 8)];
    if (place === "floor") return [-128, b.H / 2];
    if (place === "rail") return [0, 161 - b.H / 2];
    if (place === "bag") return /keyring|charm/i.test(String(l.specs.what)) ? (room === "clip" ? [-6, 19 - b.H / 2] : [-10, 50 - b.H / 2]) : room === "clip" ? [5, 8] : [6, 34];
    return [((k * 7) % 19) - (k ? 9 : 0), stands ? b.H / 2 : r.eye + (k ? ((k * 5) % 9) - 4 : 0)];
  };
  const spot = (i: Item, k: number) => { const b = box(i); return clamp(i.at ?? start(b, k), b); };
  /** The emptiest spot for one more sticker: on a thing, or around the last one on a photo. */
  const emptiest = (): Spot => {
    const taken = items.map(spot), [cx, cy] = taken[taken.length - 1], n = Math.max(big.W, big.H) * 1.6, [x0, x1, y0, y1] = own || !r.free ? [cx - n, cx + n, cy - n, cy + n] : r.free;
    let best: Spot = [cx, cy], far = -1;
    for (let i = 0; i <= 6; i++) for (let j = 0; j <= 4; j++) { const p: Spot = [x0 + ((x1 - x0) * i) / 6, y0 + ((y1 - y0) * j) / 4], d = Math.min(...taken.map((t) => apart(t, p))) - apart(p, [cx, cy]) * 0.15; if (d > far && (!own || (Math.abs(p[0]) < wide / 2 && p[1] > 0 && p[1] < high))) { far = d; best = p; } }
    return best;
  };
  const change = (k: number, more: Partial<Item>) => setItems((all) => all.map((i, j) => (j === k ? { ...i, ...more } : i)));
  const svg = useRef<SVGSVGElement>(null);
  const [saving, setSaving] = useState(false);
  const fingers = useRef(new Map<number, Spot>());
  const hold = useRef<{ how: "move"; dx: number; dy: number } | { how: "size"; from: number; zoom: number; tilt: number; angle: number } | null>(null);
  const resize = (z: number) => change(on, { zoom: between(LEAST, z, MOST) });
  const cm = (e: PointerEvent): Spot => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse()); return [p.x, -p.y]; };
  const down = (e: PointerEvent<SVGSVGElement>) => {
    const p = cm(e), at = (name: string) => (e.target as Element).closest(name);
    fingers.current.set(e.pointerId, p);
    const two = [...fingers.current.values()], touched = at(".wall-work")?.getAttribute("data-i");
    const k = two.length === 1 && touched ? Number(touched) : on, [x, y] = spot(items[k], k), { zoom, angle } = items[k];
    if (two.length === 2 && (own || many)) hold.current = { how: "size", from: apart(two[0], two[1]), zoom, tilt: slant(two[0], two[1]), angle };
    else if (at(".wall-grip")) hold.current = { how: "size", from: apart(p, [x, y]), zoom, tilt: NaN, angle };
    // Anywhere else moves it too: a finger hides a small work.
    else { setOn(k); hold.current = { how: "move", dx: p[0] - x, dy: p[1] - y }; }
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (!fingers.current.has(e.pointerId)) return;
    const p = cm(e), g = hold.current;
    fingers.current.set(e.pointerId, p);
    const two = [...fingers.current.values()];
    if (g?.how === "move") change(on, { at: clamp([p[0] - g.dx, p[1] - g.dy], box(now)) });
    if (g?.how === "size" && g.from > 0) {
      if (two.length === 2) change(on, { ...(own ? { zoom: between(LEAST, (g.zoom * apart(two[0], two[1])) / g.from, MOST) } : {}), ...(many ? { angle: g.angle + slant(two[0], two[1]) - g.tilt } : {}) });
      else resize((g.zoom * apart(p, spot(now, on))) / g.from);
    }
  };
  const up = (e: PointerEvent) => {
    fingers.current.delete(e.pointerId);
    // After two fingers, the one still down goes on moving it.
    const [p] = [...fingers.current.values()], [x, y] = spot(now, on);
    hold.current = p ? { how: "move", dx: p[0] - x, dy: p[1] - y } : null;
  };
  const keys = (e: KeyboardEvent, k: number) => {
    const d = Math.max(wide / 60, 0.5), by = ({ ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] } as Record<string, Spot>)[e.key];
    if (by) { e.preventDefault(); const [x, y] = spot(items[k], k), b = box(items[k]); change(k, { at: clamp([x + by[0], y + by[1] * (stands && !own ? 40 : 1)], b) }); }
    if (own && "+=-".includes(e.key)) { e.preventDefault(); resize(e.key === "-" ? now.zoom / 1.05 : now.zoom * 1.05); }
  };
  // The wheel sizes the work on a photo. React's own wheel listener can't stop the page from scrolling.
  useEffect(() => {
    const el = svg.current;
    if (!own || !el) return;
    const roll = (e: WheelEvent) => { e.preventDefault(); setItems((all) => all.map((i, k) => (k === on ? { ...i, zoom: between(LEAST, i.zoom * Math.exp(-e.deltaY / 600), MOST) } : i))); };
    el.addEventListener("wheel", roll, { passive: false });
    return () => el.removeEventListener("wheel", roll);
  }, [own, on]);
  const pick = (k: string, zoom?: number) => { setRoom(k); setItems((all) => all.map((i) => ({ ...i, at: null, ...(zoom ? { zoom } : {}) }))); };
  const load = (file?: File) => file && void act(async () => {
    const src = await shrink(file, 1800, 0.88), pic = new Image();
    pic.src = src; await pic.decode();
    const k = words.wide / Math.max(pic.naturalWidth, pic.naturalHeight), p = { src, wide: pic.naturalWidth * k, high: pic.naturalHeight * k };
    const { w, h } = look(now), most = many || place === "bag" ? 0.4 : 0.7, z = between(LEAST, Math.min(1, (p.wide * most) / w, (p.high * most) / h), MOST);
    setPhoto(p); setFirst(z); pick("photo", z);
  });
  const add = (label: string, icon: "camera" | "image", camera: boolean) => (
    <label className={`btn ghost file-btn${camera ? " by-touch" : ""}`}><span><Icon name={icon} />{label}</span><input type="file" accept="image/*" capture={camera ? "environment" : undefined} aria-label={label} onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; e.target.blur(); load(file); }} /></label>
  );
  const grip = Math.max(wide, high) / 45, strip = own || (!r.below && r.back) ? 0 : place === "wall" || place === "floor" || place === "rail" ? FLOOR : high * 0.14;
  const [x, y] = spot(now, on);
  const spins = !many && place !== "wall" && looks.length > 1;
  const canTurn = turns;
  return (
    <Sheet title={words.title} sub={own ? `${size} ${tx("ซม. ย่อขยายให้พอดีกับภาพ", "cm, sized by you")}` : `${size} ${tx("ซม. ขนาดจริงเทียบกับของรอบ ๆ", "cm, true to scale")}`} info="wall" look="wide" onClose={onClose}>
      <div className="wall" data-place={place} data-busy={busy ? "" : undefined}>
        <button type="button" className="wall-save" disabled={saving || busy} onClick={async () => { setSaving(true); await act(() => savePicture(svg.current!, l.title), tx("เซฟลงเครื่องแล้ว", "Saved to your device")); setSaving(false); }}><Icon name="save" />Save</button>
        {busy && <span className="wall-busy" role="status">{tx("กำลังตัดพื้นหลัง", "Cutting it out")}</span>}
        <svg ref={svg} className={own ? "own" : undefined} viewBox={`${-wide / 2} ${-high} ${wide} ${high + strip}`} role="img" aria-label={own ? `${l.title}, on your photo` : `${l.title}, ${size} cm, ${r.name.toLowerCase()}`}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onContextMenu={(e) => e.preventDefault()}>
          {own ? <image className="wall-photo" href={own.src} x={-wide / 2} y={-high} width={wide} height={high} /> : <>
            <rect x={-wide * 1.5} y={-high * 1.5} width={wide * 3} height={high * 1.5 + (strip ? 0 : high)} fill={r.back ?? "#f4f2ed"} />
            {strip > 0 && <rect x={-wide * 1.5} y="0" width={wide * 3} height={strip * 3} fill={r.below ?? "#b79f83"} />}
            {strip === FLOOR && <rect x={-wide * 1.5} y="-7" width={wide * 3} height="7" fill="#fff" opacity=".55" />}
            {r.draw}
          </>}
          {items.map((i, k) => {
            const b = box(i), v = look(i), [X, Y] = spot(i, k);
            return (
              <g key={k} className="wall-work" data-i={k} tabIndex={0} role="button" aria-label={own ? tx("ลากเพื่อย้าย ปุ่มลูกศรก็ได้ + และ - ปรับขนาด", "Drag to move it, or use the arrow keys. + and - change the size") : tx("ลากเพื่อย้าย หรือใช้ปุ่มลูกศร", "Drag to move it, or use the arrow keys")} transform={`translate(${X} ${-Y})`} onFocus={() => setOn(k)} onKeyDown={(e) => keys(e, k)}>
                {stands && <><ellipse cx={b.w * 0.03} cy={b.h / 2} rx={b.w * 0.52} ry={Math.max(b.w * 0.06, 0.3)} fill="#000" opacity=".13" /><ellipse cx={b.w * 0.02} cy={b.h / 2 - b.w * 0.01} rx={b.w * 0.4} ry={Math.max(b.w * 0.035, 0.2)} fill="#000" opacity=".2" /></>}
                {place === "wall" && v.sheet && <rect x={-b.W / 2 + b.w * 0.02} y={-b.H / 2 + b.w * 0.03} width={b.W} height={b.H} fill="#000" opacity=".22" />}
                <image href={v.src} x={-b.w / 2} y={-b.h / 2} width={b.w} height={b.h} transform={i.angle ? `rotate(${i.angle})` : undefined} preserveAspectRatio={v.sheet ? "xMidYMid slice" : "xMidYMid meet"} />
              </g>
            );
          })}
          {own && <g className="wall-grip" transform={`translate(${x + big.W / 2 + grip * 0.5} ${-y + big.H / 2 + grip * 0.5})`}><circle r={Math.min(grip * 2, Math.min(big.W, big.H) / 3 + grip * 0.8)} fill="transparent" /><circle r={grip * 0.8} fill="#fff" stroke="#282929" strokeWidth={grip * 0.16} /></g>}
        </svg>
        {(own || canTurn || spins) && <div className="wall-size">
          {own && <button type="button" className="round soft" aria-label="Back to the first size" title="Back to the first size" disabled={Math.abs(now.zoom - first) < 0.005} onClick={() => resize(first)}><Icon name="undo" /></button>}
          {own && <label><span>Size</span><input type="range" min={Math.log(LEAST)} max={Math.log(MOST)} step="0.01" value={Math.log(now.zoom)} aria-label="Size of the work" onChange={(e) => resize(Math.exp(Number(e.target.value)))} /></label>}
          {canTurn && <button type="button" className="round soft" aria-label="Turn 90°" title="Turn 90°" onClick={() => change(on, { angle: (Math.round(now.angle / 90) * 90 + 90) % 360 })}><Icon name="turn" /></button>}
          {spins && <button type="button" className="round soft" aria-label="Show another side" title="Show another side" onClick={() => change(on, { look: (now.look + 1) % looks.length })}><Icon name="spin" /></button>}
        </div>}
        {many && <div className="wall-more" role="group" aria-label={tx("แปะเพิ่ม", "Add another")}>
          {looks.map((v, i) => <button type="button" key={i} aria-label={`Add sticker ${i + 1}`} disabled={busy || items.length >= 20} onClick={() => { setItems([...items, { look: i, at: emptiest(), zoom: own ? now.zoom : 1, angle: ((items.length * 37) % 30) - 15 }]); setOn(items.length); }}><img src={v.src} alt="" /><Icon name="plus" /></button>)}
          {items.length > 1 && <button type="button" className="round soft" aria-label="Take this one off" title="Take this one off" onClick={() => { setItems(items.filter((_, i) => i !== on)); setOn(Math.max(0, on - 1)); }}><Icon name="trash" /></button>}
        </div>}
        <div className="wall-pick">
          <div className="wall-add">{add("Take a photo", "camera", true)}{add("Upload", "image", false)}</div>
          {sizes.length > 1 && <div className="chips" role="group" aria-label="Size">{sizes.map(([k]) => <button type="button" key={k} aria-pressed={k === size} onClick={() => { setSize(k); if (!own) setItems(items.map((i) => ({ ...i, at: null }))); }}>{k} cm</button>)}</div>}
          {(photo || rooms.length > 1) && <div className="chips" role="group" aria-label="Place">{photo && <button type="button" aria-pressed={!!own} onClick={() => pick("photo", first)}>Your photo</button>}{rooms.map(([k, v]) => <button type="button" key={k} aria-pressed={k === room} onClick={() => pick(k)}>{v.name}</button>)}</div>}
          <small>{own ? tx("ภาพอยู่ในเครื่องคุณเท่านั้น ปิดแล้วหายไป", "The photo stays on your device and is gone when you close this") : `${tx(...r.say)} · ${tx(...words.photo)}`}</small>
        </div>
      </div>
    </Sheet>
  );
}
