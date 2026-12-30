import type { Row } from "./market";
import { SHEETS, type Specs } from "./specs";
import { num, toSatang, tx } from "./words";

/** A choice keeps its id while its name is typed, so its price and stock stay with it. */
export type Value = { id: string; v: string };
export type Head = { id: string; name: string; values: Value[] };
export type Cell = { price: string; of: string; stock: string; ship: string; more: string; weight: string };
/** One thing a buyer can pick. `was` = sold or being paid for, so its edition stays. */
export type Combo = { key: string; pick: string[]; was?: Row; sold: number; left: number | null; gone: boolean };

export const MOST = 50;
const value = (v = ""): Value => ({ id: crypto.randomUUID(), v });
/** There is always an empty line to type the next one in. */
export const withBlank = (list: Value[]) => { const full = list.filter((x, i) => x.v || i < list.length - 1); return full.length < 20 && full.at(-1)?.v !== "" ? [...full, value()] : full; };
export const NO_HEAD = (): Head => ({ id: crypto.randomUUID(), name: "", values: [value()] });
/** What was really typed. */
export const heads = (list: Head[]): Head[] => list.map((h) => ({ ...h, name: h.name.trim(), values: h.values.map((x) => ({ ...x, v: x.v.trim() })).filter((x) => x.v) }));

const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);
export function combos(list: Head[], l: Row | null): Combo[] {
  const [a, b] = heads(list);
  if (!a?.values.length || (b && !b.values.length)) return [];
  return a.values.flatMap((x) => (b ? b.values.map((y) => [x, y]) : [[x]])).map((vs) => {
    const pick = vs.map((x) => x.v);
    const had = (l?.variants as Row[] | null)?.find((x) => same(x.pick, pick));
    return { key: vs.map((x) => x.id).join("|"), pick, was: had && had.sold + had.reserved > 0 ? had : undefined, sold: had?.sold ?? 0, left: had?.edition_total == null ? null : had.edition_total - had.sold - had.reserved, gone: had?.edition_size != null && had.sold >= had.edition_size };
  });
}
/** A new work's options start as what was typed for the work. One added later starts empty: a guess would sell an XXL at the price of an S. (`had` = the work has options already.) */
export const freshCell = (f: { price: string; of: string; stock: string; ship: string; more: string; weight: string }, had = false): Cell => ({ ...(had ? { price: "", of: "", stock: "" } : { price: f.price, of: f.of, stock: f.stock }), ship: f.ship, more: f.more, weight: f.weight });

/** The options of a saved work, as the form keeps them. */
export function startHeads(l: Row | null) {
  const list: Head[] = ((l?.options ?? []) as { name: string; values: string[] }[]).map((o) => ({ id: crypto.randomUUID(), name: o.name, values: withBlank(o.values.map((v) => value(v))) }));
  const cells: Record<string, Cell> = {}, pics: Record<string, string> = {};
  const vs = (l?.variants ?? []) as Row[];
  let apart = false;
  const text = (n: number | null, by = 1) => (n == null ? "" : String(n / by));
  if (list.length) for (const c of combos(list, l)) {
    const v = vs.find((x) => same(x.pick, c.pick));
    if (!v) continue;
    cells[c.key] = { price: text(v.price_satang, 100), of: text(v.edition_size), stock: text(v.edition_total), ship: text(v.shipping_satang, 100), more: text(v.shipping_extra_satang, 100), weight: text(v.weight_g) };
    if (v.image) pics[c.key.split("|")[0]] = v.image;
    apart ||= v.shipping_satang !== l!.shipping_satang || v.shipping_extra_satang !== l!.shipping_extra_satang || v.weight_g !== l!.weight_g;
  }
  return { on: list.length > 0, heads: list, cells, pics, apart };
}

export function headErrors(list: Head[], n: number): (string | false)[] {
  const all = heads(list);
  return all.map((h, i) => {
    if (!h.name) return tx("ตั้งชื่อหัวข้อ เช่น ขนาด", "Give it a name, like Size");
    if (all.some((o, j) => j < i && o.name.toLowerCase() === h.name.toLowerCase())) return tx("ชื่อซ้ำกับหัวข้อแรก", "Same name as the first");
    if (!h.values.length) return tx("ใส่ตัวเลือกอย่างน้อย 1 แบบ", "Add at least one choice");
    const names = h.values.map((v) => v.v.toLowerCase());
    const twice = h.values.find((_, j) => names.indexOf(names[j]) !== j);
    if (twice) return tx(`“${twice.v}” ซ้ำกัน`, `“${twice.v}” is there twice`);
    return n > MOST && tx(`รวมกันได้ไม่เกิน ${MOST} แบบ ตอนนี้ ${n}`, `${MOST} combinations at most, now ${n}`);
  });
}

/** What the database takes for one parcel, in baht. */
export const MOST_SHIP = 50000;
const whole = (v: string, from: number, to: number) => Number.isInteger(num(v)) && num(v) >= from && num(v) <= to;
export function cellErrors(x: Cell, c: Combo, apart: boolean): Partial<Cell> {
  const e: Partial<Cell> = {}, price = toSatang(x.price);
  if (price < 2000 || price > 100000000) e.price = tx("฿20 ถึง ฿1,000,000", "฿20 to ฿1,000,000");
  if (!c.was) {
    if (x.of.trim() && !whole(x.of, 1, 10000)) e.of = tx("เลขเต็ม 1 ขึ้นไป หรือเว้นว่าง", "A whole number from 1, or empty");
    const most = num(x.of) || 10000;
    if (x.stock.trim() && !whole(x.stock, 1, most)) e.stock = tx(`1 ถึง ${most}`, `1 to ${most}`);
  }
  if (apart) {
    if (!(num(x.ship) >= 0)) e.ship = tx("ต้องกรอก ส่งฟรีใส่ 0", "Needed. Free shipping is 0");
    else if (num(x.ship) > MOST_SHIP) e.ship = tx("ไม่เกิน ฿50,000", "฿50,000 at most");
    if (x.more.trim() && !(num(x.more) >= 0 && toSatang(x.more) <= toSatang(x.ship))) e.more = tx("ต้องไม่แพงกว่าค่าส่ง", "Not more than the shipping price");
    if (x.weight.trim() && !whole(x.weight, 10, 100000)) e.weight = tx("เป็นกรัม เลขเต็ม", "Whole grams");
  }
  return e;
}

/** "A4", "a3 ไม่มีกรอบ" or "60 x 80 cm" in centimetres; null when it says no size. */
export function sheetOf(text: string): Specs | null {
  const m = text.match(/(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)/i);
  if (m && Number(m[1]) > 0 && Number(m[2]) > 0) return { w: Number(m[1]), h: Number(m[2]) };
  const s = SHEETS.find(([n]) => /^A\d$/.test(n) && new RegExp(`(^|[^a-z0-9])${n}($|[^0-9a-z])`, "i").test(text));
  return s ? { w: s[1], h: s[2] } : null;
}
/** Which heading gives every option its size, or -1. */
export const sizeHead = (list: Head[]) => heads(list).findIndex((h) => /size|ขนาด/i.test(h.name) && h.values.length > 0 && h.values.every((v) => sheetOf(v.v)));

/** What it costs: "from" when its options differ. */
export const spread = (l: Row) => l.price_to != null && l.price_to > l.price_satang;
