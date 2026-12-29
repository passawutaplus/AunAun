import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { Market } from "../../../api/_market/market.js";
import { WHO } from "../../../api/_market/people.js";
import { QUERIES } from "../../../api/_market/queries.js";
import { seed } from "../../../api/_market/seed.js";
import { copyNo } from "../words";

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
const numbers = async () => (await m.q("service", "select edition_no from certificates where status <> 'void' order by issued_at, edition_no")).map((c) => c.edition_no as number);
const log = async (id: string) => (await m.q(nok, QUERIES.stockLog, [id])).map((r) => [r.kind, r.qty, r.numbers]);
const make = (more: object = {}): Promise<string> => m.call(nok, "listing_save", null, { kind: "print", title: "Test print", medium: "Giclée", size: "A3", image: "/images/market/suns.webp", ai_use: "none", price_satang: 100000, shipping_satang: 5000, edition_total: 10, ...more });
async function start(id: string, qty = 1) {
  await m.call(buyer, "cart_set", id, qty);
  return m.call(buyer, "checkout_start", crypto.randomUUID(), "Mina T", "+44 7911 123456", "99 Sukhumvit Bangkok 10110");
}
const buy = async (id: string, qty = 1) => { const c = await start(id, qty); await m.pay(c); return one("select * from orders where checkout_id = $1", c); };

describe("selling in other places too", () => {
  it("takes copies and their numbers out, so they can't be sold here", async () => {
    const id = await make();
    await m.call(nok, "stock_out", id, "elsewhere", 2, [1, 7], "Bangkok Art Fair");
    expect(await work(id)).toMatchObject({ sold: 2, away: 2, edition_total: 10, edition_size: 10 });
    await buy(id, 2);
    expect(await numbers()).toEqual([2, 3]);
    expect(await log(id)).toEqual([["here", 2, [2, 3]], ["elsewhere", 2, [1, 7]]]);
    await m.call(nok, "stock_out", id, "broken", 6);
    await expect(m.call(buyer, "cart_set", id, 1)).rejects.toThrow("sold_out");
    await expect(m.call(nok, "stock_out", id, "kept", 1)).rejects.toThrow("stock_short");
  });

  it("puts a mistake back, once", async () => {
    const id = await make();
    await m.call(nok, "stock_out", id, "elsewhere", 1, [], "");
    const v = (await m.q(nok, QUERIES.stockLog, [id]))[0];
    await expect(m.call(ton, "stock_undo", v.id)).rejects.toThrow("not_found");
    await m.call(nok, "stock_undo", v.id);
    await expect(m.call(nok, "stock_undo", v.id)).rejects.toThrow("not_found");
    expect(await work(id)).toMatchObject({ sold: 0, away: 0 });
    await buy(id);
    expect(await numbers()).toEqual([1]);
  });

  it("never takes the copy somebody is paying for", async () => {
    const original = await make({ kind: "original", edition_total: null });
    await start(original);
    await expect(m.call(nok, "stock_out", original, "elsewhere", 1)).rejects.toThrow("stock_paying");
    await m.skip(1);
    await m.call(nok, "stock_out", original, "elsewhere", 1);
    expect(await work(original)).toMatchObject({ sold: 1, reserved: 0, away: 1 });
  });

  it("is only for the artist's own prints and originals, and refuses numbers that are taken", async () => {
    const id = await make();
    await expect(m.call(ton, "stock_out", id, "elsewhere", 1)).rejects.toThrow("not_found");
    await expect(m.call(buyer, "stock_set", id, 3)).rejects.toThrow();
    await expect(m.call(nok, "stock_out", id, "elsewhere", 2, [3])).rejects.toThrow("number_count");
    await expect(m.call(nok, "stock_out", id, "elsewhere", 1, [11])).rejects.toThrow("number_range");
    await m.call(nok, "stock_out", id, "elsewhere", 1, [3]);
    await expect(m.call(nok, "stock_out", id, "elsewhere", 1, [3])).rejects.toThrow("number_taken");
    expect(await m.q(ton, QUERIES.stockLog, [id])).toEqual([]);
    const file = await one("select id from listings where kind = 'digital' and shop_id = $1", nok);
    if (file) await expect(m.call(nok, "stock_out", file.id, "elsewhere", 1)).rejects.toThrow("stock_digital");
  });
});

describe("how many are ready", () => {
  it("sells what is ready, then more when it is printed, never past the edition", async () => {
    const id = await make({ stock: 2 });
    expect(await work(id)).toMatchObject({ edition_total: 2, edition_size: 10 });
    await buy(id, 2);
    await expect(m.call(buyer, "cart_set", id, 1)).rejects.toThrow("sold_out");
    await expect(m.call(nok, "stock_set", id, 9)).rejects.toThrow("stock_over");
    await m.call(nok, "stock_set", id, 3);
    await buy(id);
    expect(await work(id)).toMatchObject({ sold: 3, edition_total: 5 });
    // Out of stock is not sold out: the price may still change, the size of the edition may not.
    await m.call(nok, "stock_set", id, 0);
    const l = await work(id);
    const same = { kind: "print", title: l.title, medium: l.medium, size: l.size, image: l.image, ai_use: "none", shipping_satang: 5000 };
    await m.call(nok, "listing_save", id, { ...same, price_satang: 120000, edition_total: 10 });
    expect(await work(id)).toMatchObject({ price_satang: 120000, edition_total: 3 });
    await expect(m.call(nok, "listing_save", id, { ...same, price_satang: 120000, edition_total: 20 })).rejects.toThrow("edition_locked");
  });

  it("lets an open edition have a limit for now, or none", async () => {
    const id = await make({ edition_total: null, stock: 1 });
    await buy(id);
    await expect(m.call(buyer, "cart_set", id, 1)).rejects.toThrow("sold_out");
    await m.call(nok, "stock_set", id, null);
    await buy(id, 3);
    await m.call(nok, "stock_out", id, "elsewhere", 4);
    expect(await work(id)).toMatchObject({ sold: 8, away: 4, edition_total: null });
    expect(await numbers()).toEqual([1, 2, 3, 4]);
  });

  it("says when few are left and when none are", async () => {
    const id = await make({ edition_total: 4 });
    await m.call(nok, "stock_out", id, "elsewhere", 2);
    await buy(id, 2);
    expect((await m.q(nok, QUERIES.notices)).map((n) => n.kind).filter((k) => k.startsWith("work."))).toEqual(["work.sold_out", "work.low"]);
  });

  it("gives a refunded copy back to the stock, and shows it in the history", async () => {
    const id = await make();
    const o = await buy(id);
    await m.call(buyer, "order_cancel", o.id);
    expect(await work(id)).toMatchObject({ sold: 0 });
    expect((await log(id)).map((r) => r[0]).sort()).toEqual(["here", "returned"]);
  });
});

describe("numbers", () => {
  it("starts where the artist says, then uses the lower ones", async () => {
    const id = await make({ edition_total: 4 });
    await m.call(nok, "stock_rules", id, "suns-a3", "next", 3, "slash");
    await buy(id, 3);
    expect((await numbers()).sort()).toEqual([1, 3, 4]);
    expect(await work(id)).toMatchObject({ sku: "SUNS-A3" });
    expect(copyNo(await one("select * from certificates where edition_no = 3"))).toBe("3/4");
    await expect(m.call(nok, "stock_rules", id, "", "next", 1, "zero")).rejects.toThrow("number_locked");
    await m.call(nok, "stock_rules", id, "", "random", 1, "slash");
  });

  it("gives every number once when they go at random", async () => {
    const id = await make({ edition_total: 12 });
    await m.call(nok, "stock_rules", id, "R", "random", 1, "no");
    await buy(id, 12);
    expect((await numbers()).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  it("follows the copy in the box until it ships", async () => {
    const id = await make();
    const o = await buy(id, 2);
    const code = (await one("select code from certificates where edition_no = 1")).code;
    await expect(m.call(ton, "certificate_number", code, 8)).rejects.toThrow("number_shipped");
    await expect(m.call(nok, "certificate_number", code, 2)).rejects.toThrow("number_taken");
    await m.call(nok, "certificate_number", code, 8);
    expect((await m.q(null, QUERIES.certificateFind, [code]))[0]).toMatchObject({ edition_no: 8, edition_size: 10 });
    await m.call(nok, "order_ship", o.id, "Flash Express", "TH0123456789", "/images/market/sample-damage.webp", true);
    await expect(m.call(nok, "certificate_number", code, 9)).rejects.toThrow("number_shipped");
  });

  it("writes them four ways", () => {
    const c = { edition_no: 4, edition_size: 50 };
    expect(["no", "slash", "zero", "none"].map((number_look) => copyNo({ ...c, number_look }))).toEqual(["No. 4 of 50", "4/50", "004/050", ""]);
    expect(copyNo({ edition_no: 4, edition_size: null, number_look: "no" })).toBe("No. 4");
  });

  it("gives each work a code of its own", async () => {
    const id = await make(), other = await make({ title: "Another" });
    const a = await work(id), b = await work(other);
    expect(a.sku).toMatch(/^\d{3}$/);
    expect(b.sku).not.toBe(a.sku);
    await expect(m.call(nok, "stock_rules", other, a.sku, "next", 1, "no")).rejects.toThrow("sku_taken");
    await m.call(admin, "reset_all").catch(() => m.call("service", "reset_all"));
    expect((await one("select count(*)::int n from stock_moves")).n).toBe(0);
  });
});
