import { WHO } from "./people.js";
import { lookOf } from "./looks.js";
import { SELLS_FILES } from "../../src/market/sells.js";

/** @type {{ by: string, kind: string, title: string, category: string, specs: Record<string, any>, photos?: string[], medium: string, size?: string, baht: number, ship?: number, more?: number, g?: number, parcel?: string, of?: number, stock?: number, img: string, file?: string, ai?: string, story: string, options?: { name: string, values: string[] }[], each?: { pick: string[], baht: number, of: number, ship?: number, more?: number, g?: number, cm?: [number, number] }[] }[]} */
const WORKS = [
  { by: WHO.nok, kind: "original", title: "Low Tide, Morning", category: "painting", specs: { w: 60, h: 80, d: 3, technique: "Acrylic", surface: "Canvas", frame: "Not framed", ready_to_hang: true, varnish: "Satin", signed: "By hand, on the back", year: 2026, subject: "Landscape", condition: "New", weight_kg: 2.4, care: "Keep out of direct sun" }, photos: ["/images/market/sample-pack.webp"], medium: "Acrylic on canvas", size: "60 × 80 cm", baht: 12500, ship: 350, g: 4200, parcel: "70 × 90 × 8 cm", img: "tide", story: "ทะเลตอนน้ำลง วาดจากความทรงจำที่ประจวบฯ มีเท็กซ์เจอร์สีหนาช่วงขอบฟ้า\nLow tide in Prachuap, painted from memory, with thick paint along the horizon. Signed, unframed." },
  { by: WHO.nok, kind: "print", title: "Seven Suns", category: "art_print", specs: { w: 29.7, h: 42, technique: "Giclée", paper: "Cotton paper", gsm: 310, finish: "Matte", ink: "Pigment", border: 1, signed: "By hand, on the front", numbered: true, frame: "Not framed", subject: "Abstract", year: 2026, printer: "Me, in my studio", made_in: "Thailand", care: "Keep out of direct sun" }, medium: "Giclée on cotton paper 310 gsm", size: "A3 · 29.7 × 42 cm", baht: 1290, ship: 80, more: 20, g: 350, parcel: "Tube 45 cm", of: 30, img: "suns", story: "พิมพ์จำกัด 30 ใบ เซ็นและใส่เลขด้วยมือทุกใบ\nThirty prints, each signed and numbered by hand. Unframed." },
  { by: WHO.nok, kind: "print", title: "Quiet Hills", category: "art_print", specs: { w: 21, h: 29.7, technique: "Giclée", paper: "Cotton paper", gsm: 310, finish: "Matte", signed: "By hand, on the front", numbered: true, frame: "Not framed", subject: "Landscape", year: 2026, made_in: "Thailand" }, medium: "Giclée on cotton paper 310 gsm", size: "A4 · 21 × 29.7 cm", baht: 690, ship: 60, more: 15, g: 200, parcel: "Tube 32 cm", of: 50, img: "hills", story: "เนินเขาซ้อนกันห้าชั้น จากสมุดสเก็ตช์ทริปน่าน\nFive layers of hills from a Nan sketchbook. Signed, unframed." },
  { by: WHO.nok, kind: "digital", title: "Paper Grain Pack", category: "brushes", specs: { formats: ["PNG"], licence: "Personal and small business", software: "Photoshop, Procreate, Affinity", what: "Textures", count: 12, files: 12, pixels: "6000 × 6000 px", seamless: false, mb: 480 }, medium: "12 textures · PNG 6000 px", baht: 190, img: "grain", file: "paper-grain-pack.zip", story: "พื้นผิวกระดาษ 12 แบบ สแกนเอง ใช้กับงานลูกค้าได้\nTwelve scanned paper textures. Client work is fine, reselling the files is not." },
  { by: WHO.ton, kind: "print", title: "Bangkok Grid No. 4", category: "handmade_print", specs: { w: 29.7, h: 42, technique: "Risograph", paper: "Uncoated paper", gsm: 180, ink: "Soy", colours: 2, signed: "Not signed", numbered: false, frame: "Not framed", subject: "City", year: 2026, made_in: "Thailand" }, medium: "2-colour risograph", size: "A3 · 29.7 × 42 cm", baht: 850, ship: 80, more: 20, g: 300, parcel: "Flat 32 × 45 cm", of: 100, img: "grid", story: "ริโซสองสี แต่ละใบสีเหลื่อมไม่เท่ากัน\nTwo-colour riso. The colours shift a little, so no two are the same." },
  { by: WHO.ton, kind: "original", title: "Vessel Study", category: "painting", specs: { w: 30, h: 40, technique: "Gouache", surface: "Paper", frame: "Framed", frame_about: "Oak, 36 × 46 cm, acrylic glass", ready_to_hang: true, varnish: "None", signed: "By hand, on the front", year: 2025, subject: "Still life", condition: "New", weight_kg: 1.3 }, medium: "Gouache on paper", size: "30 × 40 cm", baht: 4800, ship: 150, g: 1800, parcel: "40 × 50 × 6 cm", img: "vessel", story: "งานศึกษารูปทรงภาชนะ ใส่กรอบไม้โอ๊กพร้อมแขวน\nA study of vessels, framed in oak and ready to hang. Signed." },
  { by: WHO.ton, kind: "print", title: "Night Garden", category: "handmade_print", specs: { w: 50, h: 70, technique: "Screen print", paper: "Fine art paper", gsm: 250, ink: "Water-based", colours: 4, signed: "By hand, on the front", numbered: true, frame: "Not framed", subject: "Botanical", year: 2026, printer: "Me, in my studio", made_in: "Thailand" }, medium: "Screen print, 4 colours", size: "50 × 70 cm", baht: 2400, ship: 120, more: 30, g: 450, parcel: "Tube 55 cm", of: 25, img: "garden", story: "ซิลก์สกรีน 4 สี พิมพ์มือที่สตูดิโอ\nFour-colour screen print, pulled by hand in our studio. Signed, unframed." },
  { by: WHO.ton, kind: "digital", title: "Loop Poster File", category: "printable", specs: { formats: ["PDF"], licence: "Personal use only", w: 42, h: 59.4, dpi: 300, colour_mode: "CMYK", files: 1, mb: 38 }, medium: "Print-ready PDF · A2", baht: 250, img: "loop", file: "loop-poster-a2.pdf", ai: "assisted", story: "ไฟล์พร้อมพิมพ์ ใช้ส่วนตัวเท่านั้น\nReady to print at A2, for personal use only." },
  { by: WHO.ton, kind: "print", title: "Loop", category: "art_print", specs: { w: 29.7, h: 42, technique: "Digital print", paper: "Fine art paper", gsm: 250, ink: "Pigment", signed: "Not signed", numbered: false, frame: "Not framed", subject: "Abstract", year: 2026, made_in: "Thailand" }, medium: "Digital print on fine art paper, 250 gsm", size: "A3 · 29.7 × 42 cm", baht: 590, ship: 80, more: 20, g: 300, parcel: "Tube 65 cm", img: "loop", story: "เลือกขนาดและผิวกระดาษได้\nPick a size and a surface.",
    options: [{ name: "Size", values: ["A3", "A2"] }, { name: "Surface", values: ["Matte", "Gloss"] }],
    each: [{ pick: ["A3", "Matte"], baht: 590, of: 30 }, { pick: ["A3", "Gloss"], baht: 640, of: 30 }, { pick: ["A2", "Matte"], baht: 990, of: 15, ship: 120, more: 30, g: 450, cm: [42, 59.4] }, { pick: ["A2", "Gloss"], baht: 1090, of: 1, ship: 120, more: 30, g: 450, cm: [42, 59.4] }] },
];

/** Nothing to fill where 019_decide_and_tools.sql isn't installed yet. @param {Promise<any>} p */
const soft = (p) => p.catch((e) => { if (e.code !== "42883") throw e; });
/** Coupons of a kind that 020_coupons.sql adds: before it, a code without a percentage is refused. @param {Promise<any>} p */
const kinds = (p) => soft(p).catch((e) => { if (e.message !== "missing_fields") throw e; });

/** @param {import("./market.js").Market} m */
export async function seed(m, files = SELLS_FILES) {
  for (const [uid, name, handle, role, face] of [
    [WHO.buyer, "Mina", "mina", "member", "garden"],
    [WHO.nok, "Nok Studio", "nokstudio", "member", "tide"],
    [WHO.ton, "Ton Press", "tonpress", "member"],
    [WHO.ploy, "Ploy", "ploy", "member"],
    [WHO.admin, "SAMECOR", "samecor", "admin"],
  ]) await m.q("service", "insert into people (id, name, handle, role, avatar) values ($1, $2, $3, $4, $5)", [uid, name, handle, role, face ? `/images/market/${face}.webp` : ""]);

  for (const [uid, name, bio, bank, account] of [
    [WHO.nok, "Nok Studio", "จิตรกรสีอะคริลิก ทะเลและภูเขา\nAcrylic painter. Sea and mountains", "KBank", "0123454821"],
    [WHO.ton, "Ton Press", "ริโซและซิลก์สกรีน พิมพ์มือที่กรุงเทพฯ\nRisograph and screen prints, made by hand in Bangkok", "SCB", "0009870937"],
  ]) {
    await m.call(uid, "shop_apply", { name, bio, legal_name: name, card: "/images/market/sample-id.webp", face: "/images/market/sample-selfie.webp", bank, account_name: name, account_no: account });
    await m.call(WHO.admin, "shop_decide", uid, true, "");
  }
  // Made-up places: a saved address each, so labels and checkout have something to show.
  for (const [who, side, name, phone, address] of [
    [WHO.buyer, "buyer", "Mina T.", "0812345678", "99/1 ถนนตัวอย่าง แขวงทดสอบ เขตปทุมวัน กรุงเทพฯ 10330"],
    [WHO.nok, "shop", "Nok Studio", "0891112222", "12 ซอยตัวอย่าง 4 ตำบลสุเทพ อำเภอเมือง เชียงใหม่ 50200"],
    [WHO.ton, "shop", "Ton Press", "0863334444", "88 ถนนทดสอบ แขวงบางรัก เขตบางรัก กรุงเทพฯ 10500"],
  ]) await m.call(who, "address_save", null, side, name, phone, address);
  await m.call(WHO.admin, "reserve_add", 1_000_000);
  // Newest first on the page, so the last one listed shows first: alternate the two artists.
  for (const i of [8, 7, 3, 6, 2, 5, 1, 4, 0]) if (WORKS[i].kind !== "digital" || files) await list(m, WORKS[i].by, WORKS[i]);
  await m.call(WHO.admin, "code_save", "SHIP20", 2000, 30000, null, 90);
  await m.call(WHO.admin, "code_save", "SHIP30", 3000, 50000, null, 90);
  await soft(m.call(WHO.nok, "shop_code_save", { code: "NOK10", pct: 10, min_satang: 100000, shown: true, days: 90 }));
  await kinds(m.call(WHO.nok, "shop_code_save", { code: "NOK200", kind: "amount", off_satang: 20000, min_satang: 200000, shown: true, days: 90 }));
  await kinds(m.call(WHO.nok, "shop_code_save", { code: "NOKSHIP", kind: "ship", min_satang: 150000, shown: true, days: 90 }));
  const on = await m.q(null, "select id, title, category, specs from listings where status = 'active' and for_buyer is null and variant_of is null order by created_at");
  for (const [title, line, pick] of /** @type {[string, string, (l: any) => boolean][]} */ ([
    ["Small walls", "งานแขวนผนัง ด้านยาวไม่เกิน 42 ซม.", (l) => l.specs.w <= 42 && l.specs.h <= 42],
    ["Pulled by hand", "ภาพพิมพ์มือ แต่ละใบไม่เหมือนกัน", (l) => l.category === "handmade_print"],
  ])) await soft(m.call(WHO.admin, "set_save", null, title, line, on.filter(pick).map((l) => l.id)));
  await m.q("service", "delete from notices where true");
  await m.q("service", "delete from outbox where sent_at is null");
}

/** @param {import("./market.js").Market} m @param {string} by @param {(typeof WORKS)[number] & { ask?: { ask: string, ask_max: number, ask_must?: boolean } }} w */
export async function list(m, by, w) {
  const id = await m.call(by, "listing_save", null, {
  kind: w.kind, category: w.category, specs: w.specs, photos: w.photos ?? [], title: w.title, story: w.story, medium: w.medium, size: w.size ?? "", image: `/images/market/${w.img}.webp`, file_name: w.file ?? "",
  ai_use: w.ai ?? "none", price_satang: w.baht * 100, shipping_satang: (w.ship ?? 0) * 100, shipping_extra_satang: w.more ? w.more * 100 : null, weight_g: w.g ?? null, parcel: w.parcel ?? "", edition_total: w.of ?? null, ...(w.stock ? { stock: w.stock } : {}),
  ...(w.options ? { options: w.options, variants: w.each?.map((v) => ({ pick: v.pick, price_satang: v.baht * 100, edition_total: v.of ?? null, stock: v.stock ?? null, ...(v.cm ? { shipping_satang: (v.ship ?? w.ship ?? 0) * 100, shipping_extra_satang: (v.more ?? w.more ?? 0) * 100, weight_g: v.g ?? w.g, specs: { w: v.cm[0], h: v.cm[1] }, size: `${v.pick[0]} · ${v.cm[0]} × ${v.cm[1]} cm` } : {}) })) } : {}),
});
  await soft(m.call(by, "listing_extra", id, lookOf(w)));
  return id;
}

/** A tester's two halves: a buyer with an address, and an artist with an open shop and two works. @param {import("./market.js").Market} m @param {{ name: string, shop: string, buyer: string, artist: string }} t */
export async function seedTester(m, t) {
  await m.call(t.artist, "shop_apply", { name: t.shop, bio: "ร้านทดลอง\nA trial shop", legal_name: t.shop, card: "/images/market/sample-id.webp", face: "/images/market/sample-selfie.webp", bank: "KBank", account_name: t.shop, account_no: "0000000000" });
  await m.call(WHO.admin, "shop_decide", t.artist, true, "");
  await m.call(t.buyer, "address_save", null, "buyer", t.name, "0800000000", "1 ถนนตัวอย่าง แขวงทดสอบ เขตปทุมวัน กรุงเทพฯ 10330");
  await m.call(t.artist, "address_save", null, "shop", t.shop, "0800000000", "2 ถนนตัวอย่าง แขวงทดสอบ เขตบางรัก กรุงเทพฯ 10500");
  for (const i of [6, 8]) await list(m, t.artist, { ...WORKS[i], title: `${WORKS[i].title} by ${t.name}` });
  await m.q("service", "delete from notices where user_id = any($1::uuid[])", [[t.buyer, t.artist]]);
}
