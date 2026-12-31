import { BUYER, NOT_SELLING } from "./questions";

/**
 * "คุณเป็นสายไหน" on the thank-you page (owner 2026-12-31: a small gimmick above the results, only if it fits).
 * Points from a few answers pick one of six types; ties go to the earlier type in TYPES. Light-hearted on
 * purpose: it describes what the person said they want, never who they are.
 */
export type PersonaKey = "seller" | "collector" | "maker" | "supporter" | "community" | "viewer";

export type Persona = { key: PersonaKey; name: string; en: string; line: string };

export const TYPES: Persona[] = [
  {
    key: "seller",
    name: "สายขายงานศิลป์",
    en: "The Seller",
    line: "คุณพร้อมเปิดร้าน ให้งานของคุณไปอยู่ในบ้านของคนที่รักมัน",
  },
  {
    key: "collector",
    name: "นักช้อปงานศิลป์",
    en: "The Collector",
    line: "คุณชอบเก็บงานที่มีเรื่องราว และอยากซื้อตรงจากมือศิลปิน",
  },
  {
    key: "maker",
    name: "สายสร้างงานศิลป์",
    en: "The Maker",
    line: "คุณคือคนลงมือทำ อยากให้ผลงานได้เจอคนที่ใช่",
  },
  {
    key: "supporter",
    name: "สายซัพพอร์ตศิลปิน",
    en: "The Supporter",
    line: "คุณอยากเห็นศิลปินอยู่ได้ด้วยงานที่รัก แม้เป็นการช่วยเล็กๆ",
  },
  {
    key: "community",
    name: "สายคอมมูนิตี้",
    en: "The Connector",
    line: "คุณชอบเจอคนสายเดียวกัน ไปอีเวนต์ คุย และแลกไอเดีย",
  },
  {
    key: "viewer",
    name: "สายดูงานศิลป์",
    en: "The Art Lover",
    line: "คุณมาเพื่อดู เพื่อชื่นชม และเก็บแรงบันดาลใจกลับไป",
  },
];

type Answers = Record<string, string | string[] | undefined>;

const list = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : []);
const LIKE_POINTS: Record<string, number> = { "อยากสมัครแน่นอน": 2, "น่าจะสมัคร": 1, "อยากส่งแน่นอน": 2, "น่าจะส่ง": 1 };
const OPENS = (v: unknown) => v === "อยากเปิดแน่นอน" || v === "น่าจะเปิด";
const BUDGET_POINTS: Record<string, number> = { "฿500–1,999": 1, "฿2,000–4,999": 2, "฿5,000–19,999": 3, "฿20,000–49,999": 3, "฿50,000 ขึ้นไป": 3 };

export function personaOf(a: Answers): Persona {
  const role = String(a.role ?? "");
  const buyer = role === BUYER;
  const sells = a.mk_in === "สนใจมาก" ? 4 : a.mk_in === "อาจจะ" ? 2 : 0;
  const buys = list(a.mk_buy).length + (list(a.mk_buy_need).length ? 1 : 0);
  const budget = String(a.mk_budget ?? "");
  const score: Record<PersonaKey, number> = {
    seller: sells + Math.min(2, list(a.mk_sell).length * 0.5) + (list(a.mk_now).some((x) => x !== "ยังไม่เคยขาย") ? 1 : 0),
    collector: (buys ? 1 + Math.min(2, buys * 0.5) : 0) + (BUDGET_POINTS[budget] ?? 0) + (buyer ? 1 : 0),
    maker: (role && !buyer ? 2 : 0) + (a.use === "ลงผลงานแล้ว" ? 1 : 0) + (a.mk_in === NOT_SELLING && !buyer ? 1 : 0) + (OPENS(a.fan_open) || OPENS(a.gift_open) ? 1 : 0),
    supporter:
      (LIKE_POINTS[String(a.fan_like ?? "")] ?? 0) +
      (LIKE_POINTS[String(a.gift_like ?? "")] ?? 0) +
      (a.fan_price || a.gift_amt ? 1 : 0),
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
