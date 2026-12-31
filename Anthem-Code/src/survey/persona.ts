import { BUYER, NOT_SELLING } from "./questions";

/**
 * "คุณเป็นสายไหน" on the thank-you page (owner 2026-12-31: a small gimmick above the results, only if it fits).
 * Points from a few answers pick one of six types; ties go to the earlier type in TYPES. Light-hearted on
 * purpose: it describes what the person said they want, never who they are.
 */
export type PersonaKey = "seller" | "collector" | "maker" | "supporter" | "community" | "viewer";

export type Persona = { key: PersonaKey; name: string; en: string; line: string; icon: string };

export const TYPES: Persona[] = [
  {
    key: "seller",
    name: "สายขายงานศิลป์",
    en: "The Seller",
    line: "คุณพร้อมเปิดร้าน ให้งานของคุณไปอยู่ในบ้านของคนที่รักมัน",
    icon: '<path d="M3.5 9.5L5 4.5h14l1.5 5"/><path d="M3.5 9.5a2.1 2.1 0 004.2 0 2.1 2.1 0 004.3 0 2.1 2.1 0 004.3 0 2.1 2.1 0 004.2 0"/><path d="M5 11.8v7.7h14v-7.7M10 19.5V15h4v4.5"/>',
  },
  {
    key: "collector",
    name: "นักช้อปงานศิลป์",
    en: "The Collector",
    line: "คุณชอบเก็บงานที่มีเรื่องราว และอยากซื้อตรงจากมือศิลปิน",
    icon: '<path d="M5.5 8.5h13l-1 11h-11z"/><path d="M9 10V7a3 3 0 016 0v3"/>',
  },
  {
    key: "maker",
    name: "สายสร้างงานศิลป์",
    en: "The Maker",
    line: "คุณคือคนลงมือทำ อยากให้ผลงานได้เจอคนที่ใช่",
    icon: '<path d="M18.4 3.6a2 2 0 012.8 2.8l-8.3 8.3-2.8-2.8z"/><path d="M10 12c-2.3 0-4 1.7-4 4 0 1.2-.8 2.3-2.2 2.8 4.8 1.5 9-.6 9-4z"/>',
  },
  {
    key: "supporter",
    name: "สายซัพพอร์ตศิลปิน",
    en: "The Supporter",
    line: "คุณอยากเห็นศิลปินอยู่ได้ด้วยงานที่รัก แม้เป็นการช่วยเล็กๆ",
    icon: '<path d="M12 18s-7-4.3-7-9.2A3.8 3.8 0 0112 6.5a3.8 3.8 0 017 2.3c0 4.9-7 9.2-7 9.2z"/>',
  },
  {
    key: "community",
    name: "สายคอมมูนิตี้",
    en: "The Connector",
    line: "คุณชอบเจอคนสายเดียวกัน ไปอีเวนต์ คุย และแลกไอเดีย",
    icon: '<circle cx="9" cy="9" r="3"/><circle cx="16.5" cy="10" r="2.3"/><path d="M3.5 19c.9-2.8 3-4.3 5.5-4.3s4.6 1.5 5.5 4.3M14.5 15.2c2.6-.5 4.8.8 5.8 3.6"/>',
  },
  {
    key: "viewer",
    name: "สายดูงานศิลป์",
    en: "The Art Lover",
    line: "คุณมาเพื่อดู เพื่อชื่นชม และเก็บแรงบันดาลใจกลับไป",
    icon: '<path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  },
];

type Answers = Record<string, string | string[] | undefined>;

const list = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : []);
const LIKE_POINTS: Record<string, number> = { "ชอบมาก อยากให้มี": 2, "ก็ดีนะ": 1 };
const BUDGET_POINTS: Record<string, number> = { "฿500–1,999": 1, "฿2,000–4,999": 2, "฿5,000–19,999": 3, "฿20,000 ขึ้นไป": 3 };

export function personaOf(a: Answers): Persona {
  const role = String(a.role ?? "");
  const buyer = role === BUYER;
  const sells = a.mk_in === "สนใจมาก" ? 4 : a.mk_in === "อาจจะ" ? 2 : 0;
  const buys = list(a.mk_buy).length;
  const budget = String(a.mk_budget ?? "");
  const score: Record<PersonaKey, number> = {
    seller: sells + Math.min(2, list(a.mk_sell).length * 0.5) + (list(a.mk_now).some((x) => x !== "ยังไม่เคยขาย") ? 1 : 0),
    collector: (buys ? 1 + Math.min(2, buys * 0.5) : 0) + (BUDGET_POINTS[budget] ?? 0) + (buyer ? 1 : 0),
    maker: (role && !buyer ? 2 : 0) + (a.use === "ลงผลงานแล้ว" ? 1 : 0) + (a.mk_in === NOT_SELLING && !buyer ? 1 : 0),
    supporter:
      (LIKE_POINTS[String(a.fan_like ?? "")] ?? 0) +
      (LIKE_POINTS[String(a.gift_like ?? "")] ?? 0) +
      (a.fan_price && a.fan_price !== "ไม่สมัคร" ? 1 : 0),
    community:
      (list(a.ev_kind).length >= 3 ? 2 : list(a.ev_kind).length >= 1 ? 1 : 0) +
      (list(a.ch_use).filter((x) => !x.startsWith("ใช้ LINE")).length >= 2 ? 2 : 0),
    viewer: (buyer ? 2 : 0) + (budget === "ยังไม่คิดจะซื้อ" ? 2 : 0) + (!buys ? 1 : 0) + (a.mk_in === NOT_SELLING ? 1 : 0),
  };
  let best = TYPES[0];
  for (const t of TYPES) if (score[t.key] > score[best.key]) best = t;
  return best;
}

export const personaByKey = (k: unknown): Persona | undefined => TYPES.find((t) => t.key === k);
