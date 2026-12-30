import { useState, useSyncExternalStore } from "react";
import type { Row } from "./market";
import { alsoCalled, asked, CATEGORIES, categoryOf, told } from "./specs";
import { Icon } from "./ui";
import { KINDS } from "./words";

export const left = (l: Row) => (l.edition_total == null ? Infinity : l.edition_total - l.sold);

export type Find = { kind: string; cat: string; shop: string; price: string; sort: string; words: string; sold: boolean };
export const ALL: Find = { kind: "", cat: "", shop: "", price: "", sort: "new", words: "", sold: false };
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
export const fits = (l: Row, f: Find, but?: "kind" | "cat" | "shop" | "price") => {
  const c = categoryOf(l.category);
  const text = `${l.title} ${l.shop} ${l.profile} ${l.medium} ${l.story} ${THAI_KIND[l.kind]} ${c ? `${c.label} ${c.th} ${alsoCalled(c.key)} ${asked(c, l.specs).filter((x) => x.type !== "yes").map((x) => told(x, l.specs)).join(" ")}` : ""}`.toLowerCase();
  return (but === "kind" || !f.kind || l.kind === f.kind) && (but === "kind" || but === "cat" || !f.cat || l.category === f.cat) && (but === "shop" || !f.shop || l.shop_id === f.shop) && (but === "price" || inPrice(l, f.price))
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
try { Object.assign(kept, JSON.parse(sessionStorage.getItem("mk-find") ?? "{}")); } catch { /* storage is off */ }
const waiting = new Set<() => void>();
export function setFind(next: Find) {
  kept = next;
  try { sessionStorage.setItem("mk-find", JSON.stringify(next)); } catch { /* storage is off */ }
  waiting.forEach((f) => f());
}
const listen = (f: () => void) => { waiting.add(f); return () => { waiting.delete(f); }; };
export const useFind = () => useSyncExternalStore(listen, () => kept);

/** What narrows the list, besides the category: [name, without it]. */
export const picked = (f: Find, rows: Row[]): [string, Find][] => [
  ...(f.words.trim() ? [[`“${f.words.trim()}”`, { ...f, words: "" }] as [string, Find]] : []),
  ...(f.kind ? [[KINDS.find(([k]) => k === f.kind)?.[1] ?? f.kind, { ...f, kind: "" }] as [string, Find]] : []),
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
  return (
    <>
      {sort && <fieldset className="pick"><legend>Sort</legend>{SORTS.map(([k, l]) => <button type="button" key={k} aria-pressed={f.sort === k} onClick={() => set({ ...f, sort: k })}>{l}</button>)}</fieldset>}
      {group("Type", "kind", KINDS, (r, k) => r.kind === k)}
      {!sort && cats.length > 1 && group("Category", "cat", cats.map((c) => [c.key, c.label]), (r, k) => r.category === k)}
      {group("Price", "price", Object.entries(PRICES).map(([k, [l]]) => [k, l]), inPrice)}
      {group("Shop", "shop", shops, (r, k) => r.shop_id === k)}
      <label className="check"><input type="checkbox" checked={f.sold} onChange={(e) => set({ ...f, sold: e.target.checked })} />Hide sold works</label>
    </>
  );
}

