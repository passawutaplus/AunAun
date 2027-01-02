import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { Market } from "../../../api/_market/market.js";
import { WHO } from "../../../api/_market/people.js";
import { QUERIES } from "../../../api/_market/queries.js";
import { seed } from "../../../api/_market/seed.js";

const sql = ["001_market", "002_autopilot", "003_shops_shipping", "004_chat_links", "005_care", "006_social", "007_translate", "008_part_refund", "009_pay", "010_stock", "011_specs", "012_addresses", "013_reviews", "014_after_bots", "015_options"].map((f) => readFileSync(resolve(__dirname, `../../../market/sql/${f}.sql`), "utf8")).join("\n");
const { buyer, nok, ton, admin } = WHO;
let m: Market;
beforeEach(async () => {
  const db = new PGlite();
  await db.exec(sql);
  m = new Market(db);
  await seed(m, true);
}, 60000);

type Any = Record<string, any>;
const facts = { kind: "print", category: "art_print", title: "River", medium: "Giclée", size: "A4 · 21 × 29.7 cm", specs: { w: 21, h: 29.7, technique: "Giclée" }, image: "/images/market/suns.webp", ai_use: "none", price_satang: 0, shipping_satang: 5000, weight_g: 200, parcel: "Tube" };
const SIZES = { name: "Size", values: ["A4", "A3"] }, PAPERS = { name: "Paper", values: ["Matte", "Gloss"] };
const v = (pick: string[], baht: number, more: Any = {}) => ({ pick, price_satang: baht * 100, edition_total: 10, stock: null, ...more });
const four = () => [v(["A4", "Matte"], 500), v(["A4", "Gloss"], 550), v(["A3", "Matte"], 900, { size: "A3 · 29.7 × 42 cm", specs: { w: 29.7, h: 42 }, shipping_satang: 8000, shipping_extra_satang: 2000, weight_g: 350 }), v(["A3", "Gloss"], 950, { stock: 3 })];
const save = (id: string | null = null, more: Any = {}): Promise<string> => m.call(nok, "listing_save", id, { ...facts, options: [SIZES, PAPERS], variants: four(), ...more });
const work = async (id: string, who: string | null = buyer) => (await m.q(who, QUERIES.work, [id]))[0];
const part = async (id: string, ...pick: string[]) => (await work(id)).variants.find((x: Any) => String(x.pick) === String(pick)) as Any;
const raw = async (id: string) => (await m.q("service", "select * from listings where id = $1", [id]))[0];
const start = async (id: string, qty = 1) => { await m.call(buyer, "cart_set", id, qty); return m.call(buyer, "checkout_start", crypto.randomUUID(), "Mina T", "0812345678", "99 Sukhumvit Bangkok 10110"); };
const buy = async (id: string, qty = 1) => m.pay(await start(id, qty));
const mine = async (id: string) => (await m.q(nok, QUERIES.myWorks, [nok])).find((x) => x.id === id)!;

describe("a work with options", () => {
  it("is one work in the shop, from its lowest price, with every option on its page", async () => {
    const news = async () => (await m.q("service", "select count(*)::int n from notices where user_id = $1", [buyer]))[0].n;
    await m.call(buyer, "follow_set", nok, "shop", true);
    const before = await news();
    const id = await save();
    expect(await news()).toBe(before + 1);
    const seen = (await m.q(null, QUERIES.shopWindow)).filter((l) => l.title.startsWith("River"));
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ id, price_satang: 50000, price_to: 95000, edition_size: 40, edition_total: 33, sold: 0 });
    expect(await part(id, "A3", "Matte")).toMatchObject({ price_satang: 90000, shipping_satang: 8000, weight_g: 350, size: "A3 · 29.7 × 42 cm", specs: { w: 29.7, technique: "Giclée" } });
    expect(await part(id, "A4", "Matte")).toMatchObject({ shipping_satang: 5000, size: facts.size });
    // An option's own address opens the same page.
    expect((await work((await part(id, "A3", "Gloss")).id)).id).toBe(id);
    expect((await m.q(nok, QUERIES.myStock, [nok])).filter((l) => l.title.startsWith("River")).map((l) => l.title)).toEqual(["River · A4, Matte", "River · A4, Gloss", "River · A3, Matte", "River · A3, Gloss"]);
  });

  it("is bought by option: each has its own stock, price, parcel and certificate", async () => {
    const id = await save();
    await expect(m.call(buyer, "cart_set", id, 1)).rejects.toThrow("choose_option");
    const a3 = await part(id, "A3", "Gloss");
    await expect(m.call(buyer, "cart_set", a3.id, 4)).rejects.toThrow("sold_out");
    await buy(a3.id, 3);
    expect(await raw(a3.id)).toMatchObject({ sold: 3, reserved: 0 });
    expect((await part(id, "A4", "Matte")).sold).toBe(0);
    expect(await work(id)).toMatchObject({ sold: 3, edition_total: 33 });
    const [o] = await m.q("service", "select o.goods_satang, i.title from orders o join order_items i on i.order_id = o.id");
    expect(o).toMatchObject({ goods_satang: 285000, title: "River · A3, Gloss" });
    expect((await m.q("service", "select edition_no from certificates order by 1")).map((c) => c.edition_no)).toEqual([1, 2, 3]);
    await expect(m.call(buyer, "cart_set", a3.id, 1)).rejects.toThrow("sold_out");
  });

  it("hides, shows and leaves together", async () => {
    const id = await save();
    const a4 = await part(id, "A4", "Matte");
    await m.call(nok, "listing_show", id, false);
    await expect(m.call(buyer, "cart_set", a4.id, 1)).rejects.toThrow("not_for_sale");
    await save(id, { options: [SIZES], variants: [v(["A4"], 500), v(["A3"], 900)] });
    await m.call(nok, "listing_show", id, true);
    expect((await work(id)).variants.map((x: Any) => x.pick)).toEqual([["A4"], ["A3"]]);
    // The four older ones stay away.
    await expect(m.call(buyer, "cart_set", a4.id, 1)).rejects.toThrow("not_for_sale");
    await m.call(admin, "listing_remove", id, "copied work");
    expect((await m.q("service", "select count(*)::int n from listings where variant_of = $1 and status <> 'removed'", [id]))[0].n).toBe(0);
  });

  it("can change while selling, without touching what was sold", async () => {
    const id = await save();
    const a4 = await part(id, "A4", "Matte");
    await buy(a4.id);
    // Another price, one more size; the four stay the same works.
    const more = { options: [{ ...SIZES, values: ["A4", "A3", "A2"] }, PAPERS], variants: [...four(), v(["A2", "Matte"], 1500), v(["A2", "Gloss"], 1600)] };
    more.variants[0].price_satang = 60000;
    await save(id, more);
    expect(await part(id, "A4", "Matte")).toMatchObject({ id: a4.id, price_satang: 60000, sold: 1 });
    expect((await work(id)).variants).toHaveLength(6);
    await expect(save(id, { title: "Another river" })).rejects.toThrow("work_sold_locked");
    // The sold one can leave the shop; its order and certificate stay.
    await save(id, { options: [PAPERS], variants: [v(["Matte"], 500), v(["Gloss"], 500)] });
    expect(await raw(a4.id)).toMatchObject({ status: "removed", sold: 1 });
    expect(await m.q("service", "select 1 from certificates where listing_id = $1 and status <> 'void'", [a4.id])).toHaveLength(1);
    // And comes back as itself.
    await save(id);
    expect(await part(id, "A4", "Matte")).toMatchObject({ id: a4.id, sold: 1 });
  });

  it("keeps an option somebody is paying for", async () => {
    const id = await save();
    await start((await part(id, "A3", "Matte")).id);
    await expect(save(id, { options: [{ name: "Size", values: ["A4"] }], variants: [v(["A4"], 500)] })).rejects.toThrow("options_paying");
    await expect(save(id, { options: [], price_satang: 50000, edition_total: 5 })).rejects.toThrow("options_sold");
  });

  it("goes back to one price and one stock, and the other way round", async () => {
    const id = await save();
    await save(id, { options: [], variants: [], price_satang: 70000, edition_total: 5 });
    expect(await work(id)).toMatchObject({ options: [], variants: null, price_satang: 70000, edition_total: 5 });
    await m.call(buyer, "cart_set", id, 1);
    await save(id);
    // What lay in a cart as the whole work is gone from it: an option has to be picked.
    expect(await m.q(buyer, QUERIES.cart)).toHaveLength(0);
    await save(id, { options: [], variants: [], price_satang: 70000, edition_total: 5 });
    await buy(id);
    await expect(save(id)).rejects.toThrow("options_late");
  });

  it("takes only options that add up", async () => {
    const wrong = (more: Any, why: string) => expect(save(null, more), why).rejects.toThrow(why);
    await wrong({ kind: "original" }, "options_print");
    await wrong({ variants: four().slice(1) }, "options_wrong");
    await wrong({ variants: [...four().slice(1), v(["A3", "Gloss"], 1)] }, "options_wrong");
    await wrong({ variants: [...four().slice(1), v(["A5", "Gloss"], 1)] }, "options_wrong");
    await wrong({ options: [SIZES, { ...PAPERS, name: "size" }] }, "options_wrong");
    await wrong({ options: [SIZES, { name: "Paper", values: ["Matte", "matte"] }] }, "options_wrong");
    await wrong({ options: [SIZES, PAPERS, { name: "Frame", values: ["No"] }] }, "options_wrong");
    const many = Array.from({ length: 20 }, (_, i) => `v${i}`);
    await wrong({ options: [{ name: "A", values: many }, { name: "B", values: many }], variants: [] }, "options_many");
    await wrong({ variants: [v(["A4", "Matte"], 5), ...four().slice(1)] }, "price_range");
    await expect(m.call(ton, "listing_save", await save(), { ...facts, options: [], price_satang: 50000 })).rejects.toThrow("not_found");
    // The options themselves are not works to edit.
    await expect(save((await part(await save(null, { title: "Lake" }), "A4", "Matte")).id)).rejects.toThrow("not_found");
  });

  it("fits a long title", async () => {
    const id = await save(null, { title: "R".repeat(120) });
    expect((await m.q(nok, QUERIES.myStock, [nok]))[0].title).toMatch(/^R+ · A4, Matte$/);
    expect((await raw(id)).title).toHaveLength(120);
  });

  it("is offered in a chat by option", async () => {
    const id = await save();
    await m.call(buyer, "message_send", buyer, nok, "A3 with a frame?", id);
    await expect(m.call(nok, "offer_send", buyer, "River, framed", 120000, 9000, id)).rejects.toThrow("choose_option");
    const a3 = await part(id, "A3", "Matte");
    const offer = await m.call(nok, "offer_send", buyer, "River A3, framed", 120000, 9000, a3.id);
    await buy(offer);
    expect((await part(id, "A3", "Matte")).sold).toBe(1);
  });

  it("collects the reviews of all its options", async () => {
    const id = await save();
    await buy((await part(id, "A4", "Gloss")).id);
    await m.q("service", "insert into reviews (order_item_id, listing_id, buyer_id, buyer_name, stars, stars_work, stars_ship, stars_shop, body, created_at) select i.id, i.listing_id, $1, 'Mina', 4, 4, 4, 4, 'Lovely', clock() from order_items i", [buyer]);
    expect(await m.q(null, QUERIES.reviewsOfWork, [id])).toHaveLength(1);
    expect((await work(id)).rating).toMatchObject({ n: 1, stars: 4 });
  });
});
