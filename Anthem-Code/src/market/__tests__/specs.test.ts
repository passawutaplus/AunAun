import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { Market } from "../../../api/_market/market.js";
import { WHO } from "../../../api/_market/people.js";
import { QUERIES } from "../../../api/_market/queries.js";
import { seed } from "../../../api/_market/seed.js";
import { asked, CATEGORIES, categoryOf, clean, mediumText, plain, sizeText, wrong } from "../specs";
import { FILE_LINK, FILES, KINDS, num } from "../words";

const sql = ["001_market", "002_autopilot", "003_shops_shipping", "004_chat_links", "005_care", "006_social", "007_translate", "008_part_refund", "009_pay", "010_stock", "011_specs", "012_addresses", "013_reviews", "014_after_bots", "015_options"].map((f) => readFileSync(resolve(__dirname, `../../../market/sql/${f}.sql`), "utf8")).join("\n");
const { buyer, nok, ton, admin } = WHO;
let m: Market;
beforeEach(async () => {
  const db = new PGlite();
  await db.exec(sql);
  m = new Market(db);
  await seed(m, true);
}, 60000);

const one = async (q: string, ...a: unknown[]) => (await m.q("service", q, a))[0];
const work = (id: string) => one("select * from listings where id = $1", id);
const make = (specs: object, more: object = {}): Promise<string> => m.call(nok, "listing_save", null, { kind: "print", title: "Test print", category: "art_print", specs, medium: "Giclée", size: "A3", image: "/images/market/suns.webp", ai_use: "none", price_satang: 100000, shipping_satang: 5000, edition_total: 10, ...more });
const buy = async (id: string) => { await m.call(buyer, "cart_set", id, 1); await m.pay(await m.call(buyer, "checkout_start", crypto.randomUUID(), "Mina T", "0812345678", "99 Sukhumvit Bangkok 10110")); };
const edit = async (id: string, more: object) => { const l = await work(id); return m.call(nok, "listing_save", id, { kind: l.kind, title: l.title, medium: l.medium, size: l.size, image: l.image, ai_use: l.ai_use, price_satang: l.price_satang, shipping_satang: l.shipping_satang, edition_total: l.edition_size, ...more }); };

describe("categories", () => {
  it("opens with works that go in a parcel, no files", async () => {
    const db = new PGlite();
    await db.exec(sql);
    const fresh = new Market(db);
    await seed(fresh);
    const rows = await fresh.q("service", "select kind from listings where variant_of is null");
    expect(rows).toHaveLength(7);
    expect(rows.some((l) => l.kind === "digital")).toBe(false);
    expect(KINDS.map(([k]) => k)).toEqual(["original", "print"]);
  }, 60000);

  it("ask each thing once, with keys the database takes, and need what a buyer must know", () => {
    for (const c of CATEGORIES) {
      expect(c.key).toMatch(/^[a-z_]{1,30}$/);
      const keys = c.specs.map((s) => s.key);
      expect(new Set(keys).size, c.key).toBe(keys.length);
      for (const s of c.specs) { expect(s.key).toMatch(/^[a-z_]{1,30}$/); expect(s.th).not.toBe(""); }
      if (c.kind !== "digital") expect(c.specs[0]).toMatchObject({ type: "size", need: true });
      else expect(c.specs.filter((s) => s.need).map((s) => s.key)).toEqual(expect.arrayContaining(["formats", "licence"]));
    }
  });
  it("the sample works pass their own questions", async () => {
    for (const l of await m.q("service", "select * from listings")) {
      const c = categoryOf(l.category)!;
      expect(c.kind).toBe(l.kind);
      expect(asked(c, l.specs).filter((s) => wrong(s, l.specs, c.deep)).map((s) => s.key), l.title).toEqual([]);
      expect(clean(c, l.specs)).toEqual(l.specs);
    }
  });
  it("write the size and the medium themselves", () => {
    const c = categoryOf("art_print")!;
    const s = { w: "42", h: "29.7", technique: "Giclée", paper: "Cotton paper", gsm: "310", border: "", frame: "Not framed", frame_about: "left over" };
    expect(sizeText(s)).toBe("A3 · 42 × 29.7 cm");
    expect(mediumText(c, s)).toBe("Giclée on cotton paper, 310 gsm");
    expect(clean(c, s)).toEqual({ w: 42, h: 29.7, technique: "Giclée", paper: "Cotton paper", gsm: 310, frame: "Not framed" });
    expect(mediumText(categoryOf("ceramic")!, { technique: "Wheel-thrown", material: "Stoneware" })).toBe("Stoneware, wheel-thrown");
    expect(sizeText({ w: 10, h: 20, d: 5 })).toBe("10 × 20 × 5 cm");
  });
  it("name what is missing or out of range", () => {
    const c = categoryOf("art_print")!;
    const bad = (s: object) => asked(c, s as never).filter((x) => wrong(x, s as never)).map((x) => x.key);
    expect(bad({})).toEqual(["size", "technique", "paper"]);
    expect(bad({ w: 10, h: 10, technique: "x", paper: "y", gsm: "5000" })).toEqual(["gsm"]);
  });
});

describe("in the database", () => {
  it("keeps facts, pictures and category, and shows them to buyers", async () => {
    const id = await make({ w: 29.7, h: 42, numbered: true, formats: ["PDF"] }, { photos: ["/images/market/sample-pack.webp"] });
    const [l] = await m.q(null, QUERIES.work, [id]);
    expect(l).toMatchObject({ category: "art_print", specs: { w: 29.7, h: 42, numbered: true }, photos: ["/images/market/sample-pack.webp"] });
    expect((await m.q(null, QUERIES.shopWindow))[0]).not.toHaveProperty("photos");
  });
  it("refuses facts and pictures of the wrong shape", async () => {
    await expect(make({ a: { b: 1 } })).rejects.toThrow("spec_wrong");
    await expect(make({ "<b>": "x" })).rejects.toThrow("spec_wrong");
    await expect(make({ list: [1] })).rejects.toThrow("spec_wrong");
    await expect(make({}, { photos: ["javascript:alert(1)"] })).rejects.toThrow("photo_wrong");
  });
  it("after a sale: what was said stays, blanks may be filled, and a call without facts leaves them", async () => {
    const id = await make({ w: 29.7, h: 42, gsm: 310 });
    await buy(id);
    await edit(id, { price_satang: 120000 });
    expect((await work(id)).specs.gsm).toBe(310);
    await expect(edit(id, { specs: { w: 29.7, h: 42, gsm: 200 } })).rejects.toThrow("work_sold_locked");
    await expect(edit(id, { specs: { w: 29.7, h: 42 } })).rejects.toThrow("work_sold_locked");
    await expect(edit(id, { category: "poster" })).rejects.toThrow("work_sold_locked");
    await edit(id, { specs: { w: 29.7, h: 42, gsm: 310, finish: "Matte" } });
    expect((await work(id)).specs.finish).toBe("Matte");
  });
  it("the artist pins works for the profile, their own only", async () => {
    const id = await make({ w: 10, h: 10 });
    await expect(m.call(ton, "listing_pin", id, true)).rejects.toThrow("not_found");
    await m.call(nok, "listing_pin", id, true);
    expect((await m.q(null, QUERIES.worksOfShop, [nok])).find((l) => l.pinned_at)!.id).toBe(id);
    await m.call(nok, "listing_pin", id, false);
    expect((await work(id)).pinned_at).toBeNull();
  });
  it("nobody but the shop writes them", async () => {
    const id = await make({ w: 10, h: 10 });
    await expect(m.call(ton, "listing_save", id, { kind: "print", title: "x", size: "x", price_satang: 100000, specs: {} })).rejects.toThrow("not_found");
    await expect(m.call(nok, "listing_save_core", id, {})).rejects.toThrow();
    await expect(m.call(admin, "listing_save", id, {})).rejects.toThrow();
  });
});

describe("what people really type", () => {
  it("reads units, commas, Thai digits and Buddhist years as numbers, and leaves words wrong", () => {
    const year = { key: "year" } as any;
    expect(["1,200 บาท", "300 gsm", "๑๒๐", "8.5"].map((v) => plain(v))).toEqual(["1200", "300", "120", "8.5"]);
    expect(["2569", "พ.ศ. 2567", "2026"].map((v) => plain(v, year))).toEqual(["2026", "2024", "2026"]);
    expect(Number.isNaN(Number(plain("หนา")))).toBe(true);
    expect(Number.isNaN(Number(plain("250-310")))).toBe(true);
    expect([num("150 บาท"), num("350 กรัม"), num("20 ภาพ")]).toEqual([150, 350, 20]);
  });
  it("takes the files and links artists sell", () => {
    for (const f of ["a.brushset", "b.swatches", "c.WOFF2", "d.mp4", "e.zip"]) expect(FILES.test(f)).toBe(true);
    expect(FILES.test("x.exe")).toBe(false);
    expect(FILE_LINK.test("https://www.canva.com/design/abc/view")).toBe(true);
    for (const f of ["http://canva.com/x", "https://evilcanva.com/x", "https://canva.com.evil.io/x", "javascript:alert(1)"]) expect(FILE_LINK.test(f)).toBe(false);
  });
});
