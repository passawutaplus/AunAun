import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Market } from "../../../api/_market/market.js";
import { WHO } from "../../../api/_market/people.js";
import { QUERIES } from "../../../api/_market/queries.js";
import { seed } from "../../../api/_market/seed.js";
import type { Row } from "../market";

const dir = resolve(__dirname, "../../../market/sql");
const files = readdirSync(dir).sort();
const text = (f: string) => readFileSync(resolve(dir, f), "utf8");
const { buyer, nok, ton, ploy } = WHO;
let m: Market;
beforeAll(async () => { const db = new PGlite(); await db.exec(files.map(text).join("\n")); m = new Market(db); }, 60000);
beforeEach(async () => { await m.call("service", "reset_all"); await seed(m, true); });
afterEach(async () => expect(await m.q("service", "select * from books_check()")).toEqual([]));

const one = async (title: string): Promise<Row> => (await m.q("service", "select * from listings where title = $1 and variant_of is null and for_buyer is null", [title]))[0];
const put = async (who: string, title: string, qty = 1) => m.call(who, "cart_set", (await one(title)).id, qty);
const save = (who: string, p: Row, again = false) => m.call(who, "shop_code_save", { days: 30, ...p }, again);
const start = (who: string) => m.call(who, "checkout_start", crypto.randomUUID(), "Mina T", "0812345678", "1 Test Road, Pathum Wan, Bangkok 10330", null);
const buy = async (who: string): Promise<Row[]> => { const c = await start(who); await m.pay(c); return m.q("service", "select * from orders where checkout_id = $1 order by no", [c]); };
const items = (o: Row) => m.q("service", "select * from order_items where order_id = $1", [o.id]);
const offers = async (who = buyer) => Object.fromEntries((await m.q(who, QUERIES.cartOffers)).map((c) => [c.code, c]));
const receipt = async () => { const [r] = await m.q(buyer, QUERIES.myDocs, [buyer, "buyer"]); return { total: r.total_satang, lines: r.data.lines as [string, number, string][] }; };

describe("an amount off", () => {
  it("comes off exactly, shared over the works, and our share follows", async () => {
    await put(buyer, "Seven Suns"); await put(buyer, "Quiet Hills", 2); // 1,290 + 2 × 690 = 2,670
    await m.call(buyer, "shop_code_use", "NOK200");
    const [o] = await buy(buyer);
    expect(o).toMatchObject({ goods_satang: 247000, sale_satang: 20000, sale_code: "NOK200", commission_satang: 24700 });
    const rows = await items(o);
    expect(rows.reduce((n, i) => n + i.unit_satang * i.qty, 0)).toBe(o.goods_satang);
    for (const i of rows) expect(i.unit_satang % 100).toBe(0);
    const r = await receipt();
    expect(r.lines.reduce((n, l) => n + l[1], 0)).toBe(r.total);
  });
  it("gives a baht or two more when copies can't share it evenly, never less", async () => {
    await save(nok, { code: "HUNDRED", kind: "amount", off_satang: 10000, min_satang: 150000 });
    await put(buyer, "Quiet Hills", 3);
    await m.call(buyer, "shop_code_use", "HUNDRED");
    const [o] = await buy(buyer);
    expect(o.sale_satang).toBe(10200);
  });
  it("waits for its total, and asks for a sensible one", async () => {
    await put(buyer, "Seven Suns");
    await m.call(buyer, "shop_code_use", "NOK200");
    expect((await offers()).NOK200).toMatchObject({ wrong: "code_minimum", goods: 129000, min_satang: 200000, off: 0 });
    expect((await buy(buyer))[0].sale_satang).toBe(0);
    await expect(save(nok, { code: "LOSS", kind: "amount", off_satang: 80000, min_satang: 100000 })).rejects.toThrow("code_low_minimum");
    await expect(save(nok, { code: "LOSS", kind: "amount", off_satang: 80000 })).rejects.toThrow("code_low_minimum");
    await expect(save(nok, { code: "LOSS", kind: "amount", min_satang: 100000 })).rejects.toThrow("bad_value");
    await expect(save(nok, { code: "LOSS", kind: "amount", off_satang: 1050, min_satang: 100000 })).rejects.toThrow("bad_value");
    await expect(save(nok, { code: "LOSS", kind: "gift", off_satang: 1000, min_satang: 100000 })).rejects.toThrow("bad_value");
  });
});

it("a percentage stops at its most", async () => {
  await save(nok, { code: "HALF", pct: 50, max_satang: 30000 });
  await put(buyer, "Low Tide, Morning");
  await m.call(buyer, "shop_code_use", "HALF");
  const [o] = await buy(buyer);
  expect(o).toMatchObject({ goods_satang: 1220000, sale_satang: 30000 });
});

describe("shipping", () => {
  it("is free, next to a coupon for the works, and the artist pays for both", async () => {
    await put(buyer, "Seven Suns"); await put(buyer, "Quiet Hills", 2);
    const full = (await m.q("service", "select sum(ship)::int n from cart_shipping_full($1)", [buyer]))[0].n;
    expect(full).toBeGreaterThan(0);
    for (const c of ["NOK200", "NOKSHIP"]) await m.call(buyer, "shop_code_use", c);
    expect((await offers()).NOKSHIP).toMatchObject({ used: true, off: full, wrong: "" });
    const [o] = await buy(buyer);
    expect(o).toMatchObject({ goods_satang: 247000, shipping_satang: 0, ship_sale_satang: full, ship_code: "NOKSHIP", sale_code: "NOK200", total_satang: 247000, net_satang: 247000 - 24700 });
    const r = await receipt();
    expect(r.lines.find((l) => l[0] === "Shipping")?.[1]).toBe(full);
    expect(r.lines.find((l) => l[0] === "Shipping coupon NOKSHIP")?.[1]).toBe(-full);
    expect(r.lines.reduce((n, l) => n + l[1], 0)).toBe(r.total);
    expect((await m.q(buyer, QUERIES.orderExtra, [o.id]))[0].v).toMatchObject({ ship_sale: full, ship_code: "NOKSHIP" });
    // Both are spent.
    expect([await m.q(buyer, QUERIES.cartCodes, [buyer]), await m.q(buyer, QUERIES.myCodes)]).toEqual([[], []]);
    await expect(m.call(buyer, "shop_code_use", "NOKSHIP")).rejects.toThrow("code_used");
    const mine = Object.fromEntries((await m.q(nok, QUERIES.shopCodes, [nok])).map((c) => [c.code, [c.used, c.given]]));
    expect(mine).toMatchObject({ NOK10: [0, 0], NOK200: [1, 20000], NOKSHIP: [1, full] });
    // A refund is what was paid, no more.
    await m.call(buyer, "order_cancel", o.id);
    expect((await m.q("service", "select amount_satang from refunds where order_id = $1", [o.id]))[0].amount_satang).toBe(247000);
  });
  it("costs less by an amount, and each line carries its part", async () => {
    await save(nok, { code: "POST33", kind: "ship", off_satang: 3300 });
    await put(buyer, "Seven Suns"); await put(buyer, "Quiet Hills"); await put(buyer, "Bangkok Grid No. 4");
    await m.call(buyer, "shop_code_use", "POST33");
    const orders = await buy(buyer), mine = orders.find((o) => o.shop_id === nok)!, other = orders.find((o) => o.shop_id === ton)!;
    expect(mine.ship_sale_satang).toBe(3300);
    expect((await items(mine)).reduce((n, i) => n + i.shipping_satang, 0)).toBe(mine.shipping_satang);
    expect(other).toMatchObject({ ship_sale_satang: 0, ship_code: "" });
  });
  it("never goes below nothing, and our own code pays only what is left", async () => {
    await save(nok, { code: "POST999", kind: "ship", off_satang: 99900 });
    await put(buyer, "Seven Suns");
    await m.call(buyer, "shop_code_use", "POST999");
    const [q] = await m.q(buyer, QUERIES.billQuote, [129000, 0, "qr", "SHIP30"]);
    expect(q.off).toBe(0);
    const [o] = await buy(buyer);
    expect([o.shipping_satang, o.total_satang]).toEqual([0, 129000]);
  });
  it("with our code on top: the page and the checkout agree to the satang", async () => {
    await save(nok, { code: "POST40", kind: "ship", off_satang: 4000 });
    await put(buyer, "Seven Suns");
    for (const c of ["NOK10", "POST40"]) await m.call(buyer, "shop_code_use", c);
    const ship = (await m.q("service", "select sum(ship)::int n from cart_shipping($1)", [buyer]))[0].n;
    const [q] = await m.q(buyer, QUERIES.billQuote, [116100, ship, "qr", "SHIP30"]);
    const c = await m.call(buyer, "checkout_pay", crypto.randomUUID(), "Mina T", "0812345678", "1 Test Road, Pathum Wan, Bangkok 10330", q.total, "qr", "SHIP30");
    await m.pay(c);
    const [o] = await m.q("service", "select * from orders where checkout_id = $1", [c]);
    expect(o).toMatchObject({ sale_satang: 12900, ship_sale_satang: 4000, off_satang: 3000, paid_satang: q.total });
  });
});

describe("collecting", () => {
  it("keeps every one, and puts the better one to work", async () => {
    await put(buyer, "Seven Suns"); await put(buyer, "Quiet Hills", 2); // 2,670: 10 % = 267
    for (const c of ["NOK200", "NOK10"]) await m.call(buyer, "shop_code_keep", c);
    let o = await offers();
    expect([o.NOK200.used, o.NOK10.used, o.NOK10.off]).toEqual([false, true, 26700]);
    expect((await m.q(buyer, QUERIES.myCodes)).map((c) => c.code).sort()).toEqual(["NOK10", "NOK200"]);
    await m.call(buyer, "shop_code_use", "NOK200");
    o = await offers();
    expect([o.NOK200.used, o.NOK10.used]).toEqual([true, false]);
    // A worse one doesn't push it out.
    await m.call(buyer, "shop_code_use", "NOK10"); await m.call(buyer, "shop_code_keep", "NOK200");
    expect((await offers()).NOK10.used).toBe(true);
    await m.call(buyer, "shop_code_drop", nok, "works");
    expect(Object.values(await offers()).some((c) => c.used)).toBe(false);
    expect((await m.q(buyer, QUERIES.codesFor, [nok, null])).filter((c) => c.used).length).toBe(2);
    expect(await m.q(ploy, QUERIES.myCodes)).toEqual([]);
    await expect(m.call(nok, "shop_code_keep", "NOK200")).rejects.toThrow("code_unknown");
    await expect(m.call(buyer, "shop_code_keep", "NOPE")).rejects.toThrow("code_unknown");
  });
  it("is private, and only the shop changes its coupons", async () => {
    await m.call(buyer, "shop_code_keep", "NOK200");
    await expect(m.q(ploy, "select * from kept_codes")).rejects.toThrow();
    await expect(m.q(buyer, "select * from code_lines($1, 'NOK200')", [ploy])).rejects.toThrow();
    await expect(save(ton, { code: "NOKSHIP", kind: "ship" }, true)).rejects.toThrow("code_exists");
    await expect(save(nok, { code: "NOKSHIP", kind: "pct", pct: 10 }, true)).rejects.toThrow("bad_value");
    await save(nok, { code: "NOKSHIP", kind: "ship", off_satang: 5000, min_satang: 10000 }, true);
    expect((await m.q(nok, QUERIES.shopCodes, [nok])).find((c) => c.code === "NOKSHIP")).toMatchObject({ off_satang: 5000, min_satang: 10000 });
  });
});

it("installs on a shop already at work, with a code in a cart", async () => {
  const db = new PGlite();
  await db.exec(files.filter((f) => f < "020").map(text).join("\n"));
  const old = new Market(db);
  await seed(old, true);
  // What the page asks for before it is there.
  for (const q of [QUERIES.cartOffers, QUERIES.myCodes]) await expect(old.q(buyer, q)).rejects.toMatchObject({ code: "42883" });
  const suns = (await old.q("service", "select id from listings where title = 'Seven Suns'"))[0].id;
  await old.call(buyer, "cart_set", suns, 1); await old.call(buyer, "shop_code_use", "NOK10");
  expect((await old.q(buyer, QUERIES.cartCodes, [buyer]))[0]).toMatchObject({ code: "NOK10", slot: "works" });
  expect((await old.q(nok, QUERIES.shopCodes, [nok]))[0]).toMatchObject({ code: "NOK10", used: 0, given: 0 });
  await db.exec(text("020_coupons.sql"));
  expect((await old.q(buyer, QUERIES.cartSale))[0].cut).toBe(116100);
  expect((await old.q(buyer, QUERIES.myCodes)).map((c) => c.code)).toEqual(["NOK10"]);
  expect((await old.q(null, QUERIES.codesFor, [nok, null])).map((c) => c.code).sort()).toEqual(["NOK10", "NOK200", "NOKSHIP"]);
}, 60000);
