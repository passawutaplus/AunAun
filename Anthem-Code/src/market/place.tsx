import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { cutOut, hanging, off, sheetPieces, type Piece } from "./cutout";
import type { Row } from "./market";
import { asData, shrink } from "./photos";
import { Btn, Icon, Sheet, useApp } from "./ui";
import { tx } from "./words";

/** Where a buyer would put it: every sort of work has a place of its own. */
export type Place = "wall" | "table" | "floor" | "thing" | "bag" | "rail" | "stand";
const HANGS = new Set(["painting", "drawing", "mixed_media", "monoprint", "handmade_print", "art_print", "photo_print", "poster", "textile", "printable"]);
const STANDS = new Set(["sculpture", "ceramic", "art_toy", "object", "book", "card", "accessory"]);
export function placeOf(l: { category?: string | null; specs?: Record<string, unknown> | null }): Place | "" {
  const c = l.category ?? "", what = String(l.specs?.what ?? ""), high = Number(l.specs?.h);
  if (!(Number(l.specs?.w) > 0 && high > 0)) return "";
  if (HANGS.has(c) || (c === "object" && ["Mirror", "Clock"].includes(what))) return "wall";
  if (c === "sticker") return "thing";
  if (c === "clothing" || what === "Bag") return "rail";
  if (c === "accessory" && /earring|necklace|bracelet/i.test(what)) return "stand";
  if (c === "accessory" && /pin|keyring|charm/i.test(what)) return "bag";
  return STANDS.has(c) ? (high > 55 ? "floor" : "table") : "";
}
type Words = { title: string; button: string; wide: number; /** How many pictures of its own. */ most: number; photo: [string, string] };
/** `wide` = what the long side of a photo counts as, in cm, until the person sizes the work. */
export const PLACES: Record<Place, Words> = {
  wall: { title: "On your wall", button: "On a wall", wide: 300, most: 1, photo: ["ถ่ายผนังของคุณ", "A photo of your wall"] },
  table: { title: "On your table", button: "On a table", wide: 120, most: 3, photo: ["ถ่ายโต๊ะหรือชั้นของคุณ", "A photo of your table or shelf"] },
  floor: { title: "In your room", button: "In a room", wide: 300, most: 3, photo: ["ถ่ายมุมห้องของคุณ", "A photo of your room"] },
  thing: { title: "On your things", button: "On a laptop", wide: 42, most: 3, photo: ["ถ่ายโน้ตบุ๊ก ขวดน้ำ หรือของที่อยากแปะ", "A photo of your laptop, bottle or anything else"] },
  bag: { title: "On your bag", button: "On a bag", wide: 60, most: 2, photo: ["ถ่ายกระเป๋าของคุณ", "A photo of your bag"] },
  stand: { title: "On a stand", button: "On a stand", wide: 60, most: 2, photo: ["ถ่ายโต๊ะเครื่องแป้งของคุณ", "A photo of your dresser"] },
  rail: { title: "On a hanger", button: "On a hanger", wide: 180, most: 2, photo: ["ถ่ายราวผ้าหรือมุมห้องของคุณ", "A photo of your rail or room"] },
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
  near: { name: "Close up", wide: 130, high: 112, eye: 64, on: ["wall"], below: "#a98765", say: ["แจกันสูง 24 ซม. หนังสือกว้าง 24 ซม.", "The vase is 24 cm high, the books 24 cm wide"], draw: <g>
    <rect x="-58" y="-3" width="24" height="3" rx=".5" fill="#c25b43" /><rect x="-56" y="-5.600" width="22" height="2.600" rx=".5" fill="#d9c48d" /><rect x="-57" y="-8" width="21" height="2.400" rx=".5" fill="#54716f" />
    <path d="M46-22c-1-10-6-15-9-22M46-22c0-12 1-20 4-28M46-22c2-8 7-12 11-16" fill="none" stroke="#5c7a58" strokeWidth=".9" /><g fill="#6f9169"><ellipse cx="37" cy="-45" rx="3" ry="5" transform="rotate(-22 37 -45)" /><ellipse cx="50" cy="-51" rx="3" ry="5.500" transform="rotate(12 50 -51)" /><ellipse cx="58" cy="-39" rx="3" ry="5" transform="rotate(40 58 -39)" /><ellipse cx="42" cy="-35" rx="2.400" ry="4" transform="rotate(-40 42 -35)" /></g>
    <path d="M42-24h8c0 4 4 7 4 14 0 6-3 10-4 10h-8c-1 0-4-4-4-10 0-7 4-10 4-14z" fill="#dfe6e4" />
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
  close: { name: "Close up", on: ["table"], wide: 44, high: 30, eye: 8, tops: [-2], below: "#a98765", say: ["แก้วสูง 9.5 ซม. ปากกายาว 14 ซม.", "The mug is 9.5 cm high, the pen 14 cm long"], draw: <g>{mug(12)}<path d="M-20 1.800h12.500" stroke="#39424e" strokeWidth=".9" strokeLinecap="round" /><path d="M-7.400 1.800h1.400" stroke="#d9c48d" strokeWidth=".6" strokeLinecap="round" /></g> },
  laptop: { name: "Laptop", on: ["thing"], wide: 46, high: 36, eye: 16, free: [-11.5, 11.5, 9, 22.5], back: "#b99a79", say: ["โน้ตบุ๊ก 14 นิ้ว กว้าง 32 ซม.", "A 14 inch laptop, 32 cm wide"], draw: <g>
    <rect x="-15.600" y="-26.600" width="32" height="22.400" rx="1.400" fill="#000" opacity=".18" /><rect x="-16" y="-27" width="32" height="22.400" rx="1.400" fill="#c9cccf" /><rect x="-15.700" y="-26.700" width="31.400" height="21.800" rx="1.200" fill="#d8dbdd" /><rect x="-5" y="-5.200" width="10" height=".6" rx=".3" fill="#b4b8bb" />
  </g> },
  bottle: { name: "Bottle", on: ["thing"], wide: 32, high: 32, eye: 11, free: [-1.5, 1.5, 3, 15], back: "#f4f2ed", below: "#a98765", say: ["ขวดสูง 26 ซม.", "The bottle is 26 cm high"], draw: <g>
    <ellipse cx="0" cy=".3" rx="5.500" ry=".8" fill="#000" opacity=".2" /><path d="M-4 0a.8.8 0 0 1-.8-.8V-18c0-3 2-3.400 2-5h5.600c0 1.600 2 2 2 5V-.8a.8.8 0 0 1-.8.8z" fill="#4f6d72" /><path d="M-4-1V-18c0-2.600 1.700-3.400 1.900-4.500h1.300C-1.400-20-2-19-2-17V-1z" fill="#fff" opacity=".14" /><rect x="-3.100" y="-26" width="6.200" height="3.600" rx=".7" fill="#2f3437" />
  </g> },
  phone: { name: "Phone", on: ["thing"], wide: 26, high: 20, eye: 8.5, free: [-2, 2, 4, 11.5], back: "#b99a79", say: ["เคสกว้าง 7.8 ซม.", "The case is 7.8 cm wide"], draw: <g><rect x="-3.600" y="-17.700" width="7.800" height="16.200" rx="1.300" fill="#000" opacity=".18" /><rect x="-3.900" y="-18" width="7.800" height="16.200" rx="1.300" fill="#e7e3da" /><rect x="-3.300" y="-17.400" width="3.400" height="3.400" rx=".9" fill="#d3cec3" /><circle cx="-2.400" cy="-16.500" r=".62" fill="#39424e" /><circle cx="-.9" cy="-15" r=".62" fill="#39424e" /></g> },
  bag: { name: "Tote bag", on: ["bag"], wide: 76, high: 80, eye: 30, below: "#b79f83", say: ["ถุงผ้ากว้าง 38 ซม.", "The bag is 38 cm wide"], draw: <g>
    <path d="M-10-50c0-26 20-26 20 0" fill="none" stroke="#d9cdb2" strokeWidth="2.400" /><path d="M-19-8l-1-44h40l-1 44a2 2 0 0 1-2 2h-34a2 2 0 0 1-2-2z" fill="#e9dfc8" /><path d="M-20-49.500h40" stroke="#cfc2a4" strokeWidth=".4" strokeDasharray="1 .8" /><path d="M-10-46v-6M10-46v-6" stroke="#d9cdb2" strokeWidth="2.400" />
  </g> },
  clip: { name: "Close up", on: ["bag"], wide: 32, high: 30, eye: 10, back: "#f4f2ed", say: ["สายถุงกว้าง 2.4 ซม.", "The strap is 2.4 cm wide"], draw: <g transform="translate(4 32)">
    <path d="M-10-50c0-26 20-26 20 0" fill="none" stroke="#d9cdb2" strokeWidth="2.400" /><path d="M-19 0l-1-52h40l-1 52z" fill="#e9dfc8" /><path d="M-20-49.500h40" stroke="#cfc2a4" strokeWidth=".4" strokeDasharray="1 .8" /><path d="M-10-46v-6M10-46v-6" stroke="#d9cdb2" strokeWidth="2.400" />
  </g> },
  stand: { name: "Stand", on: ["stand"], wide: 40, high: 27, eye: 12, below: "#a98765", say: ["แท่นสูง 15 ซม. แก้วสูง 9.5 ซม.", "The stand is 15 cm high, the mug 9.5 cm"], draw: <g>
    <ellipse cx="0" cy=".2" rx="5.500" ry=".7" fill="#000" opacity=".16" /><rect x="-5" y="-1" width="10" height="1" rx=".4" fill="#8b7057" /><path d="M0-1v-14M-7-15h14" stroke="#8b7057" strokeWidth=".7" strokeLinecap="round" />{mug(14)}
  </g> },
  rail: { name: "Rail", on: ["rail"], wide: 170, high: 208, eye: 120, say: ["ราวสูง 170 ซม.", "The rail is 170 cm high"], draw: <g>
    <path d="M-76 0v-170h152V0M-90 0h28M62 0h28" fill="none" stroke="#3b3b39" strokeWidth="2.400" strokeLinecap="round" />
    {([[-62, 76, "#9aa5a0"], [-54, 82, "#c9b79a"], [56, 78, "#54716f"], [64, 84, "#d8d2c6"]] as const).map(([x, h, c]) => <g key={x}><path d={`M${x}-170v6`} stroke="#8b8b86" strokeWidth=".9" /><path d={`M${x - 3.500} ${-164 + h}V-158l3.500-6 3.500 6V${-164 + h}z`} fill={c} /></g>)}
    <path d="M0-163c0-3 3.500-3 3.500-5.500a3.500 3.500 0 0 0-7 0M0-163l20 9h-40z" fill="none" stroke="#8b7057" strokeWidth="1.200" strokeLinejoin="round" />
  </g> },
};

const LEAST = 0.2, MOST = 6;
type Spot = [number, number];
type Photo = { src: string; wide: number; high: number; /** Its scale was measured, not guessed. */ real?: boolean; /** Very long: this is the middle of it. */ part?: boolean };
/** Things most photos have one of, in cm. */
const KNOWN: [string, number][] = [["Door 200", 200], ["A4 paper 29.7", 29.7], ["Bank card 8.6", 8.56]];
/** A picture of the work and its size in cm. `sheet` = a flat thing with straight sides. */
type Look = { src: string; w: number; h: number; sheet?: boolean; /** There is more in the picture than the work, so its size is only about right. */ rough?: boolean };
type Item = { look: number; at: Spot | null; zoom: number; angle: number; /** Lying on its back, as a plate does. */ lie?: boolean };
/** How much of its height a lying thing shows, seen from the side. */
const LYING = 0.3;
/** 29,7 is how half the world writes it. */
const cmOf = (s: string) => Number(s.replace(",", "."));
export const sizeOf = (l: Row) => (Number(l.specs?.w) > 0 && Number(l.specs?.h) > 0 ? `${Number(l.specs.w)} × ${Number(l.specs.h)}` : "");
/** How many come together: as the artist filled it in, or as the title says. */
export const countOf = (l: { title?: string; specs?: Record<string, unknown> | null }) => { const t = /(?:set of|pack of|ชุด|แพ็ก)\s*(\d+)|(\d+)\s*(?:ดวง|ชิ้น|ใบ|pcs)/i.exec(l.title ?? ""), n = Number(l.specs?.pieces) || Number(t?.[1] ?? t?.[2]) || 0; return n <= 100 ? n : 0; };
const apart = (a: Spot, b: Spot) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const slant = (a: Spot, b: Spot) => (Math.atan2(a[1] - b[1], b[0] - a[0]) * 180) / Math.PI;
const between = (least: number, v: number, most: number) => Math.max(least, Math.min(most, v));
export const ratioOf = async (src: string) => { const p = new Image(); p.src = src; await p.decode(); return p.naturalWidth / p.naturalHeight; };
/** A flat thing in the shape its picture has, never stretched: as large as the size it is listed with, lying or upright. */
export function asListed(ratio: number, w: number, h: number): { w: number; h: number; rough?: boolean } {
  const [W, H] = off(ratio, w / h) <= off(ratio, h / w) ? [w, h] : [h, w], d = off(ratio, W / H), long = Math.max(w, h);
  if (d < 0.02) return { w: W, h: H };
  if (d < 0.25) return { w: Math.sqrt(W * H * ratio), h: Math.sqrt((W * H) / ratio) };
  return { w: ratio >= 1 ? long : long * ratio, h: ratio >= 1 ? long / ratio : long, rough: true };
}
/** The stickers on a sheet at their own size. `ratio` = the shape of the picture: the sheet itself, or the stickers with any room around them. */
export function onSheet(pieces: Piece[], ratio: number, w: number, h: number): Look[] {
  const [W, H] = off(ratio, w / h) <= off(ratio, h / w) ? [w, h] : [h, w], ends = (i: 0 | 1, size: (p: Piece) => number) => Math.max(...pieces.map((p) => p.at[i] + size(p))) - Math.min(...pieces.map((p) => p.at[i]));
  const k = off(ratio, W / H) < 0.15 ? W : Math.min(W / ends(0, (p) => p.part), H / ends(1, (p) => (p.part * p.h) / p.w));
  return pieces.map((p) => ({ src: p.src, w: p.part * k, h: (p.part * k * p.h) / p.w }));
}

const FLAT = new Set(["book", "card"]);
/** They hang, but not as a straight sheet: tassels and a rod, a round mirror. */
export const SHAPED = new Set(["textile", "object"]);
/** What to show of it: the pictures the artist made for this, or the cover with its background taken away. */
function useLooks(l: Row, place: Place, all: string[], [w, h]: readonly [number, number]): { looks: Look[]; state: "busy" | "slow" | "failed" | ""; again: () => void } {
  const views = all.slice(0, PLACES[place].most), plain: Look = { src: l.image, w, h, rough: true };
  const [found, setFound] = useState<{ key: string; looks: Look[]; failed?: boolean } | null>(null), [slow, setSlow] = useState(""), [tries, setTries] = useState(0);
  const key = `${l.image.length} ${l.image.slice(-80)} ${w} ${h} ${views.map((v) => `${v.length}${v.slice(-20)}`)} ${tries}`;
  useEffect(() => {
    let live = true;
    const say = (looks: Look[], failed?: boolean) => live && setFound({ key, looks, failed }), late = setTimeout(() => live && setSlow(key), 10000);
    void (async () => {
      const what = String(l.specs?.what ?? ""), count = countOf(l), one = Number(/\d+(\.\d+)?/.exec(String(l.specs?.each ?? ""))?.[0]) || 0, cloth = SHAPED.has(l.category);
      const sheet = (src: string, ratio: number): Look => ({ src, ...asListed(ratio, w, h), sheet: true });
      const hung = async (src: string): Promise<Look> => {
        // Cut by the artist already, or not yet.
        const x = src.startsWith("data:image/webp") ? { src, ratio: await ratioOf(src), near: true, whole: false } : await hanging(src, w / h, cloth);
        return cloth && !x.whole ? { src: x.src, ...within(x.ratio) } : { ...sheet(x.src, x.ratio), ...(x.near ? {} : { rough: true }) };
      };
      /** A cloth with its rod and tassels: inside the size it is listed with. */
      const within = (ratio: number) => (ratio > w / h ? { w, h: w / ratio } : { w: h * ratio, h });
      /** The stickers of a sheet, or the pins on a card, one by one. */
      const apartOf = async (src: string): Promise<Look[]> => {
        const pin = place === "bag" && /pin/i.test(what);
        if (!pin && place !== "thing") return [];
        const pieces = await sheetPieces({ src }, count || undefined);
        if (!pieces.length || (pieces.length < 2 && count !== 1 && !pin)) return [];
        if (!pin && count !== 1) return onSheet(pieces, await ratioOf(src), w, h);
        // A pin is listed by its own size, a sheet by the sheet's. Pins that touch come as one, so the short side is a pin.
        const k = Math.max(w, h) / Math.max(...pieces.map((p) => (pin ? Math.min(p.w, p.h) : Math.max(p.w, p.h))));
        return pieces.map((p) => ({ src: p.src, w: p.w * k, h: p.h * k }));
      };
      if (views.length) {
        const each = place === "thing" && count > 1 ? one || w / 3 : 0;
        return say((await Promise.all(views.map(async (src): Promise<Look[]> => {
          if (place === "wall") return [await hung(src)];
          const several = await apartOf(src), r = await ratioOf(src);
          if (several.length) return several;
          // One sticker, unless it has the shape of the whole sheet.
          if (each && off(w / h, 1) > 0.15 && off(r, w / h) < 0.06) return [{ src, w, h: w / r }];
          if (each) return [{ src, w: r >= 1 ? each : each * r, h: r >= 1 ? each / r : each }];
          return [place === "thing" ? { src, ...within(r) } : what === "Bag" ? { src, w, h: w / r } : { src, w: h * r, h }];
        }))).flat());
      }
      if (place === "wall") return say([await hung(l.image)]);
      // The sheet itself first: once its background is gone, so is the colour that tells the stickers apart.
      if (place === "thing") { const several = await apartOf(l.image); if (several.length > 1) return say(several); }
      const cut = await cutOut(l.image), r = cut.w / cut.h, flat = cut.flat;
      if (cut.doubtful) return say([plain]);
      const several = await apartOf(flat?.src ?? cut.src);
      if (several.length) return say(several);
      if (flat && (place === "thing" || place === "rail" || FLAT.has(l.category))) return say([sheet(flat.src, flat.w / flat.h)]);
      // Turned a little in the photo or not, it keeps its real height. A bag's height leaves its handles out.
      say([place === "thing" ? { src: cut.src, ...within(r) } : what === "Bag" ? { src: cut.src, w, h: w / r } : { src: cut.src, w: h * r, h }]);
    })().catch(() => say([plain], true)).finally(() => clearTimeout(late));
    return () => { live = false; clearTimeout(late); };
  }, [key]);
  const done = found?.key === key ? found : null;
  return { looks: done?.looks ?? [{ ...plain, rough: undefined }], state: !done ? (slow === key ? "slow" : "busy") : done.failed ? "failed" : "", again: () => setTries(tries + 1) };
}

/** What is on the screen as a picture file, made in the browser: nothing is sent or kept. */
async function savePicture(from: SVGSVGElement, title: string) {
  const copy = from.cloneNode(true) as SVGSVGElement, { width, height } = from.viewBox.baseVal, k = 1800 / Math.max(width, height);
  copy.querySelectorAll(".wall-grip, .wall-mark, .wall-rule").forEach((e) => e.remove());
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
export function InPlace({ l, variants, views = [], onClose, buy, size: asked, onSize }: { l: Row; variants: Row[]; views?: string[]; onClose: () => void; /** The size picked on the work's page, and the way back to it. */ size?: string; onSize?: (size: string) => void; /** The way to the cart for the size in view. */ buy?: (size: string) => ReactNode }) {
  const { act } = useApp();
  const place = placeOf(l) as Place, words = PLACES[place];
  const sizes = [...new Map([l, ...variants].filter(sizeOf).map((v) => [sizeOf(v), [Number(v.specs.w), Number(v.specs.h)] as const])).entries()].sort((a, b) => a[1][0] - b[1][0]);
  const [size, setSize] = useState(asked || sizeOf(l));
  const real = (sizes.find(([k]) => k === size) ?? sizes[0])[1];
  const { looks, state, again } = useLooks(l, place, views, real);
  const rooms = Object.entries(ROOMS).filter(([, r]) => r.on.includes(place));
  const [room, setRoom] = useState(() => (place === "wall" ? (Math.max(...real) <= 45 ? "near" : "sofa") : place === "table" && Math.max(...real) <= 13 ? "close" : place === "bag" && Math.max(...real) <= 9 ? "clip" : rooms[0][0]));
  const [photo, setPhoto] = useState<Photo | null>(null);
  /** The size it came onto the photo with. */
  const [first, setFirst] = useState(1);
  /** Plates lie, and a set of four is four of them. */
  const plate = place === "table" && !views.length && /plate|dish|tray|จาน|ถาด/i.test(`${l.title} ${l.specs.what ?? ""}`) && off(real[0], real[1]) < 0.6, set = place === "table" && ["ceramic", "object"].includes(l.category) ? between(1, countOf(l), 6) : 1;
  const [items, setItems] = useState<Item[]>(() => Array.from({ length: set }, () => ({ look: 0, at: null, zoom: 1, angle: 0, lie: plate })));
  const [on, setOn] = useState(0);
  /** How they were left in every place. */
  const kept = useRef<Record<string, { items: Item[]; on: number }>>({});
  const [rule, setRule] = useState<{ ends: [Spot, Spot]; cm: string; /** They put it on something. */ moved?: boolean } | null>(null);
  const own = room === "photo" ? photo : null, r = ROOMS[room] ?? ROOMS[rooms[0][0]];
  const many = place === "thing" || (place === "bag" && looks.length > 1 && !views.length), stands = place === "table" || place === "floor", turns = !stands && place !== "rail" && place !== "stand";
  const look = (i: Item) => looks[i.look] ?? looks[0];
  /** Its own width and height, and those of the upright box around it once it is turned. */
  const box = (i: Item) => {
    const { w, h: up } = look(i), h = up * (i.lie ? LYING : 1), k = own ? i.zoom : 1, a = (i.angle * Math.PI) / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
    return { w: w * k, h: h * k, W: (w * c + h * s) * k, H: (w * s + h * c) * k };
  };
  const big = box(items[on]), now = items[on], row = set > 1 ? items.length * big.W * 1.06 : big.W;
  /** The top of what stands below a work on the wall. */
  const over = ({ bed: 118, sofa: 90, near: 30, desk: 108 } as Record<string, number>)[room] ?? 84;
  // A work bigger than the room makes the room bigger, never the work smaller.
  const wide = own?.wide ?? Math.max(r.wide, row + (stands ? 30 : place === "wall" ? 60 : 4)), high = own?.high ?? Math.max(r.high, big.H + (place === "wall" ? Math.max(r.eye - big.H / 2, over + 8) + 14 : room === "shelf" ? 52 : 12));
  const clamp = ([x, y]: Spot, { W, H }: { W: number; H: number }): Spot => {
    // On a photo it may run over the edge, as long as its middle stays in the picture.
    if (own || place === "thing" || place === "bag") return [between(-wide / 2, x, wide / 2), between(0, y, high)];
    x = between(-wide / 2 + W / 2, x, wide / 2 - W / 2);
    // It stands on something: the nearest top under it.
    if (stands) { const foot = y - H / 2, t = (r.tops ?? [0]).filter((a) => !(room === "shelf" && a === 0 && H > 42)).reduce((a, b) => (Math.abs(b - foot) < Math.abs(a - foot) ? b : a)); return [x, t + H / 2]; }
    return [x, between(H / 2, y, high - H / 2)];
  };
  /** Where it is before anybody moves it. */
  const start = (b: { W: number; H: number }, k: number): Spot => {
    if (own) return [set > 1 ? (k - (items.length - 1) / 2) * b.W * 1.06 : k * 4, high * (stands ? 0.45 : place === "wall" ? 0.72 : 0.5)];
    if (place === "wall") return [0, Math.max(r.eye, over + b.H / 2 + 8)];
    if (place === "floor") return [-128, b.H / 2];
    if (place === "rail") return [0, 161 - b.H / 2];
    if (place === "stand") return [0, 15.2 - b.H / 2];
    if (place === "bag") return /keyring|charm/i.test(String(l.specs.what)) ? (room === "clip" ? [-6, 19 - b.H / 2] : [-10, 50 - b.H / 2]) : room === "clip" ? [5, 8] : [6, 34];
    if (set > 1) return [(k - (items.length - 1) / 2) * b.W * 1.06, b.H / 2];
    return [((k * 7) % 19) - (k ? 9 : 0), stands ? b.H / 2 : r.eye + (k ? ((k * 5) % 9) - 4 : 0)];
  };
  const spot = (i: Item, k: number) => { const b = box(i); return clamp(i.at ?? start(b, k), b); };
  /** The emptiest spot for one more sticker: on a thing, or around the last one on a photo. */
  const emptiest = (taken: Spot[], where = own ? null : r, [W, H] = [wide, high]): Spot => {
    const [cx, cy] = taken[taken.length - 1], side = Math.max(big.W, big.H), n = side * (2 + taken.length * 0.3), [x0, x1, y0, y1] = where?.free ?? [cx - n, cx + n, cy - n, cy + n];
    let best: Spot = [cx, cy], far = -Infinity;
    for (let i = 0; i <= 6; i++) for (let j = 0; j <= 4; j++) { const p: Spot = [x0 + ((x1 - x0) * i) / 6, y0 + ((y1 - y0) * j) / 4], d = Math.min(...taken.map((t) => apart(t, p))) - apart(p, [cx, cy]) * (taken.length > 4 ? 0.03 : 0.15); if (d > far && (where || (Math.abs(p[0]) < W / 2 - side * 0.55 && p[1] > side * 0.55 && p[1] < H * 0.86 - side * 0.5))) { far = d; best = p; } }
    return best;
  };
  const change = (k: number, more: Partial<Item>) => setItems((all) => all.map((i, j) => (j === k ? { ...i, ...more } : i)));
  const svg = useRef<SVGSVGElement>(null);
  const [saving, setSaving] = useState(false);
  const fingers = useRef(new Map<number, Spot>());
  const hold = useRef<{ how: "move"; dx: number; dy: number } | { how: "size"; from: number; zoom: number; tilt: number; angle: number } | { how: "rule"; end: 0 | 1; dx: number; dy: number } | null>(null);
  const resize = (z: number) => change(on, { zoom: between(LEAST, z, MOST) });
  /** The line is as long as they say, so the whole photo is that much bigger or smaller, and the work its real size. */
  const span = rule ? apart(...rule.ends) : 0, long = cmOf(rule?.cm ?? ""), turnsInto = photo && span > 0 && long > 0 ? (photo.wide * long) / span : 0;
  /** What is still wrong with the line, if anything. */
  const wrong = !rule ? "" : !rule.moved ? "wait" : !(long > 0) ? "number" : span < Math.max(wide, high) * 0.04 ? "short" : turnsInto < 3 || turnsInto > 3000 ? "odd" : "";
  const measure = () => {
    if (!rule || !photo || wrong) return;
    const k = long / span;
    setPhoto({ ...photo, wide: photo.wide * k, high: photo.high * k, real: true });
    setItems(items.map((i, n) => { const [x, y] = spot(i, n); return { ...i, at: [x * k, y * k], zoom: 1 }; }));
    setFirst(1); setRule(null);
  };
  const stretch = (end: number, to: Spot) => setRule((was) => was && { ...was, moved: true, ends: was.ends.map((e, i) => (i === end ? [between(-wide / 2, to[0], wide / 2), between(0, to[1], high)] : e)) as [Spot, Spot] });
  const endKeys = (e: KeyboardEvent, end: number) => {
    const d = (wide / 200) * (e.shiftKey ? 8 : 1), by = ({ ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] } as Record<string, Spot>)[e.key];
    if (by && rule) { e.preventDefault(); e.stopPropagation(); stretch(end, [rule.ends[end][0] + by[0], rule.ends[end][1] + by[1]]); }
  };
  const cm = (e: PointerEvent): Spot => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse()); return [p.x, -p.y]; };
  const down = (e: PointerEvent<SVGSVGElement>) => {
    const p = cm(e), at = (name: string) => (e.target as Element).closest(name);
    fingers.current.set(e.pointerId, p);
    if (rule) { const end = apart(p, rule.ends[0]) < apart(p, rule.ends[1]) ? 0 : 1, [x, y] = rule.ends[end]; hold.current = { how: "rule", end, dx: p[0] - x, dy: p[1] - y }; e.currentTarget.setPointerCapture(e.pointerId); return; }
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
    if (g?.how === "rule" && rule) stretch(g.end, [p[0] - g.dx, p[1] - g.dy]);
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
    hold.current = p && !rule ? { how: "move", dx: p[0] - x, dy: p[1] - y } : null;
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
  /** To another place. What was put there before is still there; else the same ones, set out anew. */
  const pick = (k: string, fresh?: { photo: Photo; zoom: number }) => {
    if (k === room && !fresh) return;
    kept.current[room] = { items, on };
    const was = fresh ? undefined : kept.current[k];
    setRoom(k); setRule(null);
    if (was) { setItems(was.items); setOn(was.on); return; }
    const to = fresh?.photo, taken: Spot[] = [];
    setItems(items.map((i) => {
      if (!many) return { ...i, at: null, zoom: fresh?.zoom ?? 1 };
      const at: Spot = taken.length ? emptiest(taken, to ? null : ROOMS[k], to ? [to.wide, to.high] : undefined) : to ? [0, to.high / 2] : [ROOMS[k].free ? 0 : 6, ROOMS[k].eye];
      taken.push(at);
      return { ...i, at, zoom: fresh?.zoom ?? 1 };
    }));
  };
  const turn = useRef(0);
  const load = (file?: File) => {
    if (!file) return;
    const mine = ++turn.current;
    void act(async () => {
      let src = await shrink(file, 1800, 0.88);
      const pic = new Image(); pic.src = src; await pic.decode();
      let W = pic.naturalWidth, H = pic.naturalHeight;
      // The whole of a panorama is a strip too low to put anything on.
      const part = W / H > 2.2 || H / W > 2.2;
      if (part) { const c = document.createElement("canvas"), w = Math.min(W, H * 2), h = Math.min(H, W * 2); c.width = w; c.height = h; c.getContext("2d")!.drawImage(pic, (w - W) / 2, (h - H) / 2); src = c.toDataURL("image/jpeg", 0.88); W = w; H = h; }
      // A photo picked after this one is the one they want.
      if (mine !== turn.current) return;
      const k = words.wide / Math.max(W, H), p: Photo = { src, wide: W * k, high: H * k, part };
      const { w, h } = look(now), most = many || place === "bag" ? 0.4 : 0.7, z = between(LEAST, Math.min(1, (p.wide * most) / (w * set), (p.high * most) / h), MOST);
      setPhoto(p); setFirst(z); pick("photo", { photo: p, zoom: z });
    });
  };
  const add = (label: string, icon: "camera" | "image", camera: boolean) => (
    <label className={`btn ghost file-btn${camera ? " by-touch" : ""}`}><span><Icon name={icon} />{label}</span><input type="file" accept="image/*" capture={camera ? "environment" : undefined} aria-label={label} onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; e.target.blur(); load(file); }} /></label>
  );
  const grip = Math.max(wide, high) / 45, strip = own || (!r.below && r.back) ? 0 : r.below ? high * 0.14 : FLOOR;
  const [x, y] = spot(now, on);
  const spins = !many && place !== "wall" && looks.length > 1;
  const asIs = items.every((i) => Math.abs(i.zoom - 1) < 0.005), rough = items.some((i) => look(i).rough);
  const says = own ? (photo?.real && asIs ? (rough ? "about" : "true") : Math.abs(now.zoom - first) < 0.005 && !photo?.real ? "guess" : "yours") : rough ? "about" : "true";
  const nameOf = (k: number) => `${l.title}${items.length > 1 ? ` ${k + 1}/${items.length}` : ""}`;
  // A button that goes away takes the keyboard with it: on to the work, or the line.
  const root = useRef<HTMLDivElement>(null), fresh = useRef(true);
  useEffect(() => {
    if (fresh.current) { fresh.current = false; return; }
    if (document.activeElement === document.body) root.current?.querySelector<HTMLElement>(rule ? ".wall-end" : `.wall-work[data-i="${on}"]`)?.focus({ preventScroll: true });
  }, [room, photo, !!rule, items.length, state]);
  return (
    <Sheet title={words.title} sub={`${size} ${{ true: tx("ซม. ขนาดจริงเทียบกับของรอบ ๆ", "cm, true to scale"), about: tx("ซม. ขนาดโดยประมาณ", "cm, about this size"), guess: tx("ซม. ยังไม่ได้ตั้งขนาดจริง", "cm, not to scale yet"), yours: tx("ซม. คุณย่อขยายเอง", "cm, sized by you") }[says]}`} info="wall" look="wide" onClose={onClose}>
      <div className="wall" ref={root} data-place={place} data-rule={rule ? "" : undefined} data-busy={state === "busy" || state === "slow" ? "" : undefined}>
       <div className="wall-view">
        {!rule && <button type="button" className="wall-save" aria-disabled={saving || undefined} onClick={async () => { if (saving) return; setSaving(true); await act(() => savePicture(svg.current!, l.title), tx("เซฟลงเครื่องแล้ว", "Saved to your device")); setSaving(false); }}><Icon name="save" /><span>Save</span></button>}
        {own && !rule && <button type="button" className="wall-save wall-true" aria-label="Set the real size" aria-pressed={!!photo?.real} onClick={() => setRule({ ends: [[-wide * 0.2, high * 0.75], [-wide * 0.2, high * 0.3]], cm: ["wall", "floor", "rail"].includes(place) ? "200" : "29.7" })}><Icon name="ruler" /><span>Real size</span></button>}
        {state === "failed" ? <button type="button" className="wall-busy" data-still="" onClick={again}>{tx("ตัดพื้นหลังไม่ได้", "Not cut out")} · <b>Try again</b></button> : state && <span className="wall-busy" role="status">{state === "slow" ? tx("เน็ตช้า ใช้ภาพปกไปก่อน", "Slow connection: the cover for now") : tx("กำลังตัดพื้นหลัง", "Cutting it out")}</span>}
        <svg ref={svg} className={own ? "own" : undefined} viewBox={`${-wide / 2} ${-high} ${wide} ${high + strip}`} role="group" aria-label={own ? `${l.title}, on your photo` : `${l.title}, ${size} cm, ${r.name.toLowerCase()}`}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onContextMenu={(e) => e.preventDefault()}>
          {own ? <image className="wall-photo" href={own.src} x={-wide / 2} y={-high} width={wide} height={high} /> : <>
            <rect x={-wide * 3} y={-high * 1.5} width={wide * 6} height={high * 1.5 + (strip ? 0 : high)} fill={r.back ?? "#f4f2ed"} />
            {strip > 0 && <rect x={-wide * 3} y="0" width={wide * 6} height={strip * 3} fill={r.below ?? "#b79f83"} />}
            {strip === FLOOR && <rect x={-wide * 3} y="-7" width={wide * 6} height="7" fill="#fff" opacity=".55" />}
            {r.draw}
          </>}
          {items.map((i, k) => {
            const b = box(i), v = look(i), [X, Y] = spot(i, k);
            return (
              <g key={k} className="wall-work" data-i={k} tabIndex={0} role="button" aria-label={`${nameOf(k)}. ${own ? tx("ลากเพื่อย้าย ปุ่มลูกศรก็ได้ + และ - ปรับขนาด", "Drag to move it, or use the arrow keys. + and - change the size") : tx("ลากเพื่อย้าย หรือใช้ปุ่มลูกศร", "Drag to move it, or use the arrow keys")}`} transform={`translate(${X} ${-Y})`} onFocus={() => setOn(k)} onKeyDown={(e) => keys(e, k)}>
                {stands && <><ellipse cx={b.w * 0.03} cy={b.h / 2} rx={b.w * 0.52} ry={Math.max(b.w * 0.06, 0.3)} fill="#000" opacity=".13" /><ellipse cx={b.w * 0.02} cy={b.h / 2 - b.w * 0.01} rx={b.w * 0.4} ry={Math.max(b.w * 0.035, 0.2)} fill="#000" opacity=".2" /></>}
                {place === "wall" && v.sheet && <rect x={-b.W / 2 + b.w * 0.02} y={-b.H / 2 + b.w * 0.03} width={b.W} height={b.H} fill="#000" opacity=".22" />}
                {i.lie ? <><ellipse cx="0" cy={b.w * 0.03} rx={b.w * 0.47} ry={b.h * 0.49} fill="#a9a296" /><image href={v.src} x={-b.w / 2} y={-b.h / 2 / LYING} width={b.w} height={b.h / LYING} transform={`scale(1 ${LYING})`} /></>
                  : <image href={v.src} x={-b.w / 2} y={-b.h / 2} width={b.w} height={b.h} transform={i.angle ? `rotate(${i.angle})` : undefined} />}
                {(many || set > 1) && items.length > 1 && k === on && <rect className="wall-mark" x={-b.w / 2 - 0.3} y={-b.h / 2 - 0.3} width={b.w + 0.6} height={b.h + 0.6} rx=".4" transform={i.angle ? `rotate(${i.angle})` : undefined} />}
              </g>
            );
          })}
          {own && rule && <g className="wall-rule">
            <path d={`M${rule.ends[0][0]} ${-rule.ends[0][1]}L${rule.ends[1][0]} ${-rule.ends[1][1]}`} strokeWidth={grip * 0.5} stroke="#282929" /><path d={`M${rule.ends[0][0]} ${-rule.ends[0][1]}L${rule.ends[1][0]} ${-rule.ends[1][1]}`} strokeWidth={grip * 0.25} stroke="#fff" />
            {rule.ends.map(([X, Y], i) => <g key={i} className="wall-end" tabIndex={0} role="button" aria-label={tx(`ปลายเส้นข้างที่ ${i + 1} ใช้ปุ่มลูกศรเลื่อน`, `End ${i + 1} of the line. Move it with the arrow keys`)} onKeyDown={(e) => endKeys(e, i)} transform={`translate(${X} ${-Y})`}><circle r={grip * 2.4} fill="#fff" opacity=".25" /><circle r={grip * 0.7} fill="#fff" stroke="#282929" strokeWidth={grip * 0.16} /></g>)}
          </g>}
          {own && !rule && <g className="wall-grip" transform={`translate(${x + big.W / 2 + grip * 0.5} ${-y + big.H / 2 + grip * 0.5})`}><circle r={Math.min(grip * 2, Math.min(big.W, big.H) / 3 + grip * 0.8)} fill="transparent" /><circle r={grip * 0.8} fill="#fff" stroke="#282929" strokeWidth={grip * 0.16} /></g>}
        </svg>
       </div>
       <div className="wall-side">
        {own && rule && <div className="wall-measure">
          <p>{tx("ลากปลายเส้นสองข้างให้ตรงกับของที่รู้ขนาด", "Drag both ends onto something you know the size of")}</p>
          <div className="chips" role="group" aria-label="How long it is">{KNOWN.map(([name, n]) => <button type="button" key={name} aria-pressed={rule.cm === String(n)} onClick={() => setRule({ ...rule, cm: String(n) })}>{name}</button>)}</div>
          <div className="row-2"><label><input inputMode="decimal" aria-label="Its length in cm" value={rule.cm} onChange={(e) => setRule({ ...rule, cm: e.target.value.replace(/[^\d.,]/g, "") })} /><span>cm</span></label><Btn kind="line" onClick={() => setRule(null)}>Cancel</Btn><Btn disabled={!!wrong} onClick={measure}>Set</Btn></div>
          {rule.moved && (wrong === "short" || wrong === "odd") && <p className="warn" role="status">{wrong === "short" ? tx("เส้นสั้นไป เลือกของที่ใหญ่กว่านี้ในภาพ", "That line is too short. Use something larger in the photo") : tx(`แบบนี้ทั้งภาพจะกว้าง ${Math.round(turnsInto)} ซม. ลองดูตัวเลขอีกที`, `That makes the whole photo ${Math.round(turnsInto)} cm wide. Check the number`)}</p>}
        </div>}
        {!rule && (own || turns || spins || many || set > 1 || plate) && <div className="wall-size">
          {own && <button type="button" className="round soft" aria-label="Back to the first size" title="Back to the first size" disabled={Math.abs(now.zoom - first) < 0.005} onClick={() => resize(first)}><Icon name="undo" /></button>}
          {own && <label><span>Size</span><input type="range" min={Math.log(LEAST)} max={Math.log(MOST)} step="0.01" value={Math.log(now.zoom)} aria-label="Size of the work" aria-valuetext={`${Math.round(big.w * 10) / 10} × ${Math.round(big.h * 10) / 10} cm`} onChange={(e) => resize(Math.exp(Number(e.target.value)))} /></label>}
          {plate && <button type="button" className="link" onClick={() => setItems(items.map((i) => ({ ...i, lie: !now.lie, at: null })))}>{now.lie ? "Stand up" : "Lay flat"}</button>}
          {turns && <button type="button" className="round soft" aria-label="Turn 90°" title="Turn 90°" onClick={() => change(on, { angle: (Math.round(now.angle / 90) * 90 + 90) % 360 })}><Icon name="turn" /></button>}
          {items.length > 1 && <small role="status" aria-label={`${items.length} ${many ? "stickers" : "pieces"}`}>{many ? `${items.length}/20` : `${items.length} pcs`}</small>}
          {(many || items.length > 1) && <button type="button" className="round soft" disabled={items.length < 2} aria-label="Take this one off" title="Take this one off" onClick={() => { setItems(items.filter((_, i) => i !== on)); setOn(Math.max(0, on - 1)); }}><Icon name="trash" /></button>}
          {spins && <button type="button" className="round soft" aria-label="Show another side" title="Show another side" onClick={() => change(on, { look: (now.look + 1) % looks.length })}><Icon name="spin" /><small>{now.look + 1}/{looks.length}</small></button>}
        </div>}
        {many && !rule && <div className="wall-more" role="group" aria-label={tx("แปะเพิ่ม", "Add another")}>
          {looks.map((v, i) => <button type="button" key={i} aria-label={`Add sticker ${i + 1}`} disabled={!!state || items.length >= 20} onClick={() => { setItems([...items, { look: i, at: emptiest(items.map(spot)), zoom: own ? now.zoom : 1, angle: ((items.length * 37) % 30) - 15 }]); setOn(items.length); }}><img src={v.src} alt="" /><Icon name="plus" /></button>)}
        </div>}
        {!rule && <div className="wall-pick">
          <div className="wall-add">{add("Take a photo", "camera", true)}{add("Upload", "image", false)}</div>
          {sizes.length > 1 && <div className="chips" role="group" aria-label="Size">{sizes.map(([k]) => <button type="button" key={k} aria-pressed={k === size} onClick={() => { setSize(k); onSize?.(k); }}>{k} cm</button>)}</div>}
          {(photo || rooms.length > 1) && <div className="chips" role="group" aria-label="Place">{photo && <button type="button" aria-pressed={!!own} onClick={() => pick("photo")}>Your photo</button>}{rooms.map(([k, v]) => <button type="button" key={k} aria-pressed={k === room} onClick={() => pick(k)}>{v.name}</button>)}</div>}
          <small>{own ? tx("ภาพอยู่ในเครื่องคุณเท่านั้น ปิดแล้วหายไป", "The photo stays on your device and is gone when you close this") + (photo?.part ? tx(" ภาพยาวมาก เราใช้ช่วงกลาง", ". It is very long, so this is the middle of it") : "") + (photo?.real ? "" : tx(" ขนาดยังเป็นการเดา กด Real size เพื่อตั้งให้ตรง", ". Its scale is a guess: press Real size to set it")) : `${tx(...r.say)} · ${tx(...words.photo)} ${tx("ภาพไม่ออกจากเครื่องคุณ", "(it never leaves your device)")}`}</small>
        </div>}
       </div>
      </div>
      {!rule && buy?.(size) && <div className="wall-buy">{buy(size)}</div>}
    </Sheet>
  );
}
