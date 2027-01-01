import { useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { COLOURS, ROOMS } from "./colours";
import type { Row } from "./market";
import { alsoCalled, asked, CATEGORIES, categoryOf, told } from "./specs";
import { Icon, useRows } from "./ui";
import { KINDS } from "./words";

export const left = (l: Row) => (l.edition_total == null ? Infinity : l.edition_total - l.sold);

export type Find = { kind: string; cat: string; shop: string; price: string; sort: string; words: string; sold: boolean; size: string; colour: string; way: string; room: string; set: string };
export const ALL: Find = { kind: "", cat: "", shop: "", price: "", sort: "new", words: "", sold: false, size: "", colour: "", way: "", room: "", set: "" };
type Key = "kind" | "cat" | "shop" | "price" | "size" | "colour" | "way" | "room" | "set";

/** By the longest side, in cm: [name, more than, up to]. */
export const SIZES: Record<string, [string, number, number]> = { s: ["Up to 30 cm", 0, 30], m: ["30 – 60 cm", 30, 60], l: ["60 – 100 cm", 60, 100], xl: ["Over 100 cm", 100, Infinity] };
export const WAYS: Record<string, string> = { up: "Upright", wide: "Wide", square: "Square" };
/** Width and height of everything this work can be bought as, in cm. */
const sidesOf = (l: Row): [number, number][] => [l.specs, ...(l.sizes ?? [])].filter((s) => s?.w > 0 && s?.h > 0).map((s) => [Number(s.w), Number(s.h)]);
const inSize = (l: Row, k: string) => sidesOf(l).some(([w, h]) => Math.max(w, h) > SIZES[k][1] && Math.max(w, h) <= SIZES[k][2]);
const hangs = (l: Row) => WALL.has(l.category);
/** What goes on a wall: these can be tried on one, and have an upright or a wide side. */
export const WALL = new Set(["painting", "drawing", "mixed_media", "monoprint", "handmade_print", "art_print", "photo_print", "poster", "textile", "printable"]);
const isWay = (l: Row, k: string) => hangs(l) && sidesOf(l).some(([w, h]) => (Math.abs(w - h) / Math.max(w, h) < 0.05 ? "square" : w > h ? "wide" : "up") === k);
/** Label and range in baht. */
const PRICES: Record<string, [string, number, number]> = { a: ["Under ฿1,000", 0, 1000], b: ["฿1,000 – 3,000", 1000, 3000], c: ["฿3,000 and up", 3000, Infinity] };

const inPrice = (l: Row, price: string) => {
  if (!price) return true;
  const [, from, to] = PRICES[price];
  const cost = l.price_satang / 100;
  return cost >= from && cost < to;
};

const THAI_KIND: Record<string, string> = { original: "ต้นฉบับ ภาพวาด original", print: "พริ้นท์ ภาพพิมพ์ โปสเตอร์ print", digital: "ดิจิทัล ไฟล์ ดาวน์โหลด digital" };
/** Does this work fit what was picked? `but` = leave one choice out, to count what it would give. */
export const fits = (l: Row, f: Find, but?: Key) => {
  const c = categoryOf(l.category);
  const text = `${l.title} ${l.shop} ${l.profile} ${l.medium} ${l.story} ${THAI_KIND[l.kind]} ${c ? `${c.label} ${c.th} ${alsoCalled(c.key)} ${asked(c, l.specs).filter((x) => x.type !== "yes").map((x) => told(x, l.specs)).join(" ")}` : ""} ${(l.colours ?? []).map((c: string) => `${c} ${COLOURS.find(([n]) => n === c)?.[1]}`).join(" ")}`.toLowerCase();
  return (but === "kind" || !f.kind || l.kind === f.kind) && (but === "kind" || but === "cat" || !f.cat || l.category === f.cat) && (but === "shop" || !f.shop || l.shop_id === f.shop) && (but === "price" || inPrice(l, f.price))
    && (but === "size" || !f.size || inSize(l, f.size)) && (but === "colour" || !f.colour || !!l.colours?.includes(f.colour)) && (but === "way" || !f.way || isWay(l, f.way)) && (but === "room" || !f.room || !!l.rooms?.includes(f.room)) && (but === "set" || !f.set || !!l.sets?.some((s: Row) => s.id === f.set))
    && (!f.sold || left(l) > 0) && f.words.toLowerCase().split(/\s+/).every((w) => text.includes(w));
};


/** Two letters at a time. Works for Thai, which has no spaces, and forgives a letter too many or too few. */
const pairs = (t: string) => { const c = [...t]; return new Set(c.length < 2 ? c : c.slice(1).map((x, i) => c[i] + x)); };
/** How much of `word` is in `text`: 0 to 1. */
const alike = (word: string, text: string) => {
  const want = [...pairs(word)], has = pairs(text);
  return want.length ? want.filter((p) => has.has(p)).length / want.length : 0;
};
/** How close a work is to what was typed. A name that starts with it comes first. */
export const closeness = (l: Row, typed: string) => {
  const words = typed.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return 0;
  const c = categoryOf(l.category);
  const names = `${l.title} ${l.shop} ${c?.label ?? ""} ${c?.th ?? ""} ${c ? alsoCalled(c.key) : ""}`.toLowerCase().split(/\s+/);
  const score = words.map((w) => Math.max(...names.map((n) => (n.startsWith(w) ? 2 : n.includes(w) ? 1.5 : alike(w, n)))));
  return score.reduce((a, b) => a + b, 0) / words.length;
};
export const NEAR = 0.6;

/** What is on sale, with what 019_decide_and_tools.sql adds: colours, rooms, every size, and the sets our team put it in. */
export function useWindow(): Row[] | null {
  const rows = useRows("shopWindow"), extras = useRows("extras"), sets = useRows("sets");
  return useMemo(() => {
    if (!rows || !extras || !sets) return null;
    const more = new Map(extras.map((e) => [e.id, e]));
    return rows.map((l) => ({ ...l, ...more.get(l.id), sets: sets.filter((s) => s.shown && s.works.includes(l.id)) }) as Row);
  }, [rows, extras, sets]);
}

/** The works to show. Nothing has the exact words: the closest ones, and `close` says so. */
export function find(rows: Row[], f: Find): { shown: Row[]; close: boolean } {
  const exact = rows.filter((l) => fits(l, f));
  const close = !exact.length && !!f.words.trim();
  const shown = close ? rows.filter((l) => fits(l, { ...f, words: "" }) && closeness(l, f.words) >= NEAR).sort((a, b) => closeness(b, f.words) - closeness(a, f.words)) : exact;
  if (f.sort !== "new") shown.sort((a, b) => (f.sort === "low" ? 1 : -1) * (a.price_satang - b.price_satang));
  return { shown, close: close && shown.length > 0 };
}
/** While typing: works, closest first. */
export const suggest = (rows: Row[], typed: string, most = 6) =>
  rows.map((l) => [l, closeness(l, typed) + (fits(l, { ...ALL, words: typed }) ? 1 : 0)] as const).filter(([, n]) => n >= NEAR).sort((a, b) => b[1] - a[1]).slice(0, most).map(([l]) => l);

export const SORTS = [["new", "Newest"], ["low", "Price: low to high"], ["high", "Price: high to low"]] as const;

/** What was picked, for coming back from a work or loading the page again. The header and the page share it. */
let kept = { ...ALL };
try { Object.assign(kept, JSON.parse(sessionStorage.getItem("mk-find") ?? "{}")); if (!SIZES[kept.size]) kept.size = ""; } catch { /* storage is off */ }
const waiting = new Set<() => void>();
export function setFind(next: Find) {
  kept = next;
  try { sessionStorage.setItem("mk-find", JSON.stringify(next)); } catch { /* storage is off */ }
  waiting.forEach((f) => f());
}
const listen = (f: () => void) => { waiting.add(f); return () => { waiting.delete(f); }; };
export const useFind = () => useSyncExternalStore(listen, () => kept);

export const setOf = (rows: Row[], id: string): Row | undefined => rows.flatMap((l) => l.sets ?? []).find((s: Row) => s.id === id);

/** What narrows the list, besides the category: [name, without it]. */
export const picked = (f: Find, rows: Row[]): [string, Find][] => [
  ...(f.words.trim() ? [[`“${f.words.trim()}”`, { ...f, words: "" }] as [string, Find]] : []),
  ...(f.kind ? [[KINDS.find(([k]) => k === f.kind)?.[1] ?? f.kind, { ...f, kind: "" }] as [string, Find]] : []),
  ...(f.set ? [[setOf(rows, f.set)?.title ?? "Set", { ...f, set: "" }] as [string, Find]] : []),
  ...(f.size ? [[SIZES[f.size][0], { ...f, size: "" }] as [string, Find]] : []),
  ...(f.colour ? [[f.colour, { ...f, colour: "" }] as [string, Find]] : []),
  ...(f.way ? [[WAYS[f.way], { ...f, way: "" }] as [string, Find]] : []),
  ...(f.room ? [[f.room, { ...f, room: "" }] as [string, Find]] : []),
  ...(f.price ? [[PRICES[f.price][0], { ...f, price: "" }] as [string, Find]] : []),
  ...(f.shop ? [[rows.find((l) => l.shop_id === f.shop)?.shop ?? "Artist", { ...f, shop: "" }] as [string, Find]] : []),
  ...(f.sold ? [["Hide sold works", { ...f, sold: false }] as [string, Find]] : []),
];
/** Phones and tablets: the filters are behind an icon, so what is on shows here. */
export function Picked({ f, set, rows }: { f: Find; set: (f: Find) => void; rows: Row[] }) {
  const on = picked(f, rows);
  return on.length ? <div className="picked">{on.map(([name, without]) => <button type="button" key={name} aria-label={`Remove ${name}`} onClick={() => set(without)}>{name}<Icon name="close" /></button>)}</div> : null;
}

/** The same choices twice: a column beside the works on computers, a sheet on phones. */
export function Filters({ f, set, rows, sort }: { f: Find; set: (f: Find) => void; rows: Row[]; sort?: boolean }) {
  const [who, setWho] = useState("");
  const [every, setEvery] = useState(false);
  // The shops with most to show first; the rest behind a button, and a box to find one by name.
  const count = (id: string) => rows.filter((l) => l.shop_id === id).length;
  const all = [...new Map(rows.map((l) => [l.shop_id, l.shop] as [string, string])).entries()].sort((a, b) => count(b[0]) - count(a[0]));
  const named = who.trim() ? all.filter(([, n]) => n.toLowerCase().includes(who.trim().toLowerCase())) : all;
  const shops = every || who.trim() ? named : named.filter(([id], i) => i < 5 || id === f.shop);
  const cats = CATEGORIES.filter((c) => (!f.kind || c.kind === f.kind) && rows.some((l) => l.category === c.key));
  const group = (title: string, key: "kind" | "cat" | "shop" | "price", options: [string, string][], is: (l: Row, k: string) => boolean) => {
    const pool = rows.filter((l) => fits(l, f, key));
    return <fieldset className={`pick by-${key}`}>
      <legend>{title}</legend>
      {key === "shop" && all.length > 5 && <input type="search" aria-label="Find a shop" placeholder="Find a shop" value={who} onChange={(e) => setWho(e.target.value)} />}
      {[["", "All"], ...options].map(([k, l]) => (
        <button type="button" key={k} aria-pressed={f[key] === k} onClick={() => set({ ...f, [key]: k, ...(key === "kind" ? { cat: "" } : {}) })}>{l}<small>{k ? pool.filter((r) => is(r, k)).length : pool.length}</small></button>
      ))}
      {key === "shop" && !who.trim() && all.length > 5 && <button type="button" className="more-shops" aria-expanded={every} onClick={() => setEvery(!every)}>{every ? "Show fewer" : `All ${all.length} shops`}<Icon name="down" /></button>}
    </fieldset>;
  };
  // A few short answers in a row. What would show nothing can't be picked.
  const row = (title: string, key: "size" | "colour" | "way" | "room" | "set", options: [string, ReactNode, string?][], is: (l: Row, k: string) => boolean) => {
    const pool = rows.filter((l) => fits(l, f, key));
    const some = options.filter(([k]) => f[key] === k || rows.some((l) => is(l, k)));
    return some.length > 0 && <fieldset className={`pick row by-${key}`}><legend>{title}</legend>{some.map(([k, l, name]) => <button type="button" key={k} aria-label={name} title={name} aria-pressed={f[key] === k} disabled={f[key] !== k && !pool.some((r) => is(r, k))} onClick={() => set({ ...f, [key]: f[key] === k ? "" : k })}>{l}</button>)}</fieldset>;
  };
  const sets = [...new Map(rows.flatMap((l) => l.sets ?? []).map((s: Row) => [s.id, s.title as string])).entries()];
  return (
    <>
      {sort && <fieldset className="pick"><legend>Sort</legend>{SORTS.map(([k, l]) => <button type="button" key={k} aria-pressed={f.sort === k} onClick={() => set({ ...f, sort: k })}>{l}</button>)}</fieldset>}
      {group("Type", "kind", KINDS, (r, k) => r.kind === k)}
      {!sort && cats.length > 1 && group("Category", "cat", cats.map((c) => [c.key, c.label]), (r, k) => r.category === k)}
      {row("Picked by us", "set", sets, (l, k) => !!l.sets?.some((s: Row) => s.id === k))}
      {row("Size", "size", Object.entries(SIZES).map(([k, [l]]) => [k, l]), inSize)}
      {row("Colour", "colour", COLOURS.map(([k, , hex]) => [k, <i key={k} style={{ background: hex }} />, k]), (l, k) => !!l.colours?.includes(k))}
      {row("Shape", "way", Object.entries(WAYS), isWay)}
      {row("Room", "room", ROOMS.map(([k]) => [k, k]), (l, k) => !!l.rooms?.includes(k))}
      {group("Price", "price", Object.entries(PRICES).map(([k, [l]]) => [k, l]), inPrice)}
      {group("Shop", "shop", shops, (r, k) => r.shop_id === k)}
      <label className="check"><input type="checkbox" checked={f.sold} onChange={(e) => set({ ...f, sold: e.target.checked })} />Hide sold works</label>
    </>
  );
}

