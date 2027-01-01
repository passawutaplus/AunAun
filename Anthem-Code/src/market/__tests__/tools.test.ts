import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Market } from "../../../api/_market/market.js";
import { WHO } from "../../../api/_market/people.js";
import { LATER, QUERIES } from "../../../api/_market/queries.js";
import { list, seed } from "../../../api/_market/seed.js";
import { ROUNDS, seedMock } from "../../../api/_market/mock.js";
import type { Row } from "../market";

const dir = resolve(__dirname, "../../../market/sql");
const sql = readdirSync(dir).sort().map((f) => readFileSync(resolve(dir, f), "utf8")).join("\n");
const { buyer, nok, ton, ploy, admin } = WHO;
let m: Market;
beforeAll(async () => { const db = new PGlite(); await db.exec(sql); m = new Market(db); }, 60000);
beforeEach(async () => { await m.call("service", "reset_all"); await seed(m, true); });
afterEach(async () => expect(await m.q("service", "select * from books_check()")).toEqual([]));

const one = async (title: string): Promise<Row> => (await m.q("service", "select * from listings where title = $1 and variant_of is null and for_buyer is null", [title]))[0];
const put = (who: string, id: string, qty = 1) => m.call(who, "cart_set", id, qty);
const cartTotal = async (who: string, code = "") => {
  const cart = await m.q(who, QUERIES.cart), cut = await m.q(who, QUERIES.cartSale);
  const goods = cart.reduce((n, l) => n + l.qty * (cut.find((c) => c.listing_id === l.id && !c.wrong)?.cut ?? l.price_satang), 0);
  const ship = (await m.q("service", "select * from cart_shipping($1)", [who])).reduce((n, s) => n + (s.ship ?? 0), 0);
  return (await m.q(who, QUERIES.billQuote, [goods, ship, "qr", code]))[0].total;
};
const start = async (who: string) => m.call(who, "checkout_start", crypto.randomUUID(), "Mina T", "0812345678", "1 Test Road, Pathum Wan, Bangkok 10330", null);
const buy = async (who: string) => { const c = await start(who); await m.pay(c); return m.q("service", "select * from orders where checkout_id = $1 order by no", [c]); };

describe("shop codes", () => {
  it("lower the price itself: totals, our share, the receipt and the refund follow", async () => {
    const suns = await one("Seven Suns"); // 1,290
    await put(buyer, suns.id);
    await m.call(buyer, "shop_code_use", " nok10 ");
    const [cut] = await m.q(buyer, QUERIES.cartSale);
    expect(cut).toMatchObject({ price: 129000, cut: 116100, wrong: "", code: "NOK10" });
    const [o] = await buy(buyer);
    expect(o).toMatchObject({ goods_satang: 116100, sale_satang: 12900, sale_code: "NOK10", commission_satang: 11610 });
    const [r] = await m.q(buyer, QUERIES.myDocs, [buyer, "buyer"]);
    const lines = r.data.lines as [string, number, string][];
    expect(lines.find((l) => l[0] === "Shop code NOK10")?.[1]).toBe(-12900);
    expect(lines.reduce((n, l) => n + l[1], 0)).toBe(r.total_satang);
    // Gone from the cart, and not a second time.
    expect(await m.q(buyer, QUERIES.cartCodes, [buyer])).toEqual([]);
    await put(buyer, suns.id);
    await expect(m.call(buyer, "shop_code_use", "NOK10")).rejects.toThrow("code_used");
    await m.call(buyer, "order_cancel", o.id);
    expect((await m.q("service", "select amount_satang from refunds where order_id = $1", [o.id]))[0].amount_satang).toBe(o.total_satang);
  });
  it("only change their own shop's works, and wait for the smallest total", async () => {
    await put(buyer, (await one("Quiet Hills")).id); // 690 < 1,000
    await put(buyer, (await one("Bangkok Grid No. 4")).id);
    await m.call(buyer, "shop_code_use", "NOK10");
    expect((await m.q(buyer, QUERIES.cartSale)).map((c) => c.wrong)).toEqual(["code_minimum"]);
    let orders = await buy(buyer);
    expect(orders.map((o) => o.sale_satang)).toEqual([0, 0]);
    await put(buyer, (await one("Quiet Hills")).id, 2);
    await put(buyer, (await one("Bangkok Grid No. 4")).id);
    orders = await buy(buyer);
    expect(orders.map((o) => o.goods_satang).sort()).toEqual([124200, 85000].sort());
    expect(orders.reduce((n, o) => n + o.sale_satang, 0)).toBe(13800);
  });
  it("are made by the shop alone, with a name nobody else has", async () => {
    const ok = { code: "TON25", pct: 25, days: 30 };
    await expect(m.call(ploy, "shop_code_save", ok)).rejects.toThrow();
    for (const [bad, why] of [[{ code: "A" }, "code_letters"], [{ pct: 90 }, "code_pct"], [{ days: 0 }, "missing_fields"], [{ uses: 0 }, "missing_fields"], [{ code: "NOK10" }, "code_exists"], [{ code: "SHIP20" }, "code_exists"], [{ pct: "x" }, "bad_value"]] as const)
      await expect(m.call(ton, "shop_code_save", { ...ok, ...bad })).rejects.toThrow(why);
    await expect(m.call(ton, "shop_code_save", { ...ok, listing_id: (await one("Seven Suns")).id })).rejects.toThrow("not_found");
    await m.call(ton, "shop_code_save", ok);
    await expect(m.call(ton, "shop_code_save", ok)).rejects.toThrow("code_exists");
    await m.call(ton, "shop_code_save", { ...ok, pct: 30 }, true);
    await expect(m.call(nok, "shop_code_save", ok, true)).rejects.toThrow("code_exists");
    await expect(m.call(nok, "shop_code_stop", "TON25")).rejects.toThrow("not_found");
    await expect(m.call(admin, "code_save", "TON25", 2000, 30000, null, 90)).rejects.toThrow("code_exists");
    await expect(m.call(ton, "shop_code_use", "TON25")).rejects.toThrow("code_unknown");
    expect(await m.q(buyer, QUERIES.shopCodes, [ton])).toEqual([]);
    expect(await m.q(nok, QUERIES.shopCodes, [ton])).toEqual([]);
    expect((await m.q(null, QUERIES.codesFor, [nok, null])).map((c) => c.code)).toEqual(["NOK10", "NOK200", "NOKSHIP"]);
    expect(await m.q(buyer, QUERIES.codesFor, [ton, null])).toEqual([]);
    await m.call(ton, "shop_code_stop", "TON25");
    await expect(m.call(buyer, "shop_code_use", "TON25")).rejects.toThrow("code_unknown");
  });
  it("stop at the last use, and come back when nobody pays", async () => {
    await m.call(ton, "shop_code_save", { code: "ONCE", pct: 50, days: 30, uses: 1 });
    const grid = (await one("Bangkok Grid No. 4")).id;
    for (const who of [buyer, ploy]) { await put(who, grid); await m.call(who, "shop_code_use", "ONCE"); }
    await start(buyer);
    expect((await m.q(ploy, QUERIES.cartSale))[0].wrong).toBe("code_gone");
    await m.skip(2);
    expect((await m.q(ploy, QUERIES.cartSale))[0].wrong).toBe("");
    const [o] = await buy(ploy);
    expect(o.goods_satang).toBe(42500);
    await expect(m.call(buyer, "shop_code_use", "ONCE")).rejects.toThrow("code_gone");
  });
  it("keep the price while paying is started again", async () => {
    const tide = await one("Low Tide, Morning"); // one of one
    await put(buyer, tide.id);
    await m.call(buyer, "shop_code_use", "NOK10");
    await start(buyer);
    expect((await m.q(buyer, QUERIES.cartSale))[0].cut).toBe(1125000);
    const c = await start(buyer);
    expect((await m.q("service", "select sale_satang from orders where checkout_id = $1", [c]))[0].sale_satang).toBe(125000);
  });
  it("go to who liked a work, once a week, without naming them", async () => {
    const suns = await one("Seven Suns");
    await expect(m.call(nok, "shop_code_send", suns.id, 15, 7)).rejects.toThrow("nobody_likes");
    await m.call(buyer, "like_set", suns.id, true);
    await m.call(ploy, "like_set", suns.id, true);
    await expect(m.call(ton, "shop_code_send", suns.id, 15, 7)).rejects.toThrow("not_found");
    expect(await m.call(nok, "shop_code_send", suns.id, 15, 7)).toBe(2);
    await expect(m.call(nok, "shop_code_send", suns.id, 15, 7)).rejects.toThrow("sent_lately");
    const [n] = (await m.q(buyer, QUERIES.notices)).filter((x) => x.kind === "like.sale");
    expect(n.path).toBe(`/market/work/${suns.id}`);
    const [c] = await m.q(buyer, QUERIES.codesFor, [nok, suns.id]);
    expect(c).toMatchObject({ pct: 15, likers: true });
    await expect(m.call(admin, "shop_code_use", c.code)).rejects.toThrow("code_unknown");
    await m.call(admin, "like_set", suns.id, true);
    await m.skip(1);
    await put(ploy, suns.id);
    await put(ploy, (await one("Quiet Hills")).id);
    await m.call(ploy, "shop_code_use", c.code);
    expect((await m.q(ploy, QUERIES.cartSale)).map((x) => x.listing_id)).toEqual([suns.id]);
  });
  it("go together with our shipping code", async () => {
    await put(buyer, (await one("Seven Suns")).id);
    await m.call(buyer, "shop_code_use", "NOK10");
    const total = await cartTotal(buyer, "SHIP30");
    const c = await m.call(buyer, "checkout_pay", crypto.randomUUID(), "Mina T", "0812345678", "1 Test Road, Pathum Wan, Bangkok 10330", total, "qr", "SHIP30");
    await m.pay(c);
    const [o] = await m.q("service", "select * from orders where checkout_id = $1", [c]);
    expect([o.sale_satang, o.off_satang > 0]).toEqual([12900, true]);
  });
});

describe("text on a work", () => {
  const cup = { kind: "print", title: "Cup", category: "ceramic", specs: { w: 9, h: 10, d: 9, material: "Stoneware", technique: "Slip-cast", use: "Decoration only" }, medium: "Stoneware", size: "9 cm", baht: 300, ship: 50, more: 10, g: 300, stock: 20, img: "vessel", story: "A cup", ask: { ask: "Name", ask_max: 10, ask_must: true } };
  it("goes from the cart to the artist, and is needed where the artist says so", async () => {
    const id = await list(m, ton, cup as never);
    await put(buyer, id, 2);
    await expect(start(buyer)).rejects.toThrow("text_needed");
    await expect(m.call(buyer, "cart_text", id, "12345678901")).rejects.toThrow("text_long");
    await expect(m.call(ploy, "cart_text", id, "Mi")).rejects.toThrow("text_off");
    await m.call(buyer, "cart_text", id, "  มีนา\u202e ");
    const [o] = await buy(buyer);
    const [{ v }] = await m.q(ton, QUERIES.orderExtra, [o.id]);
    expect(Object.values(v.items)).toEqual([{ text: "มีนา", list: 30000 }]);
    expect((await m.q(nok, QUERIES.orderExtra, [o.id]))[0].v).toBeNull();
    await m.call(ton, "order_accept", o.id);
    await m.call(ton, "order_ship", o.id, "Flash", "TH0123456789", "/images/market/sample-pack.webp", false).catch(async () => m.q("service", "update orders set status = 'shipped', shipped_at = clock() where id = $1", [o.id]));
    await m.q("service", "update orders set status = 'received', received_at = clock(), guard_until = clock() + interval '3 days' where id = $1", [o.id]);
    await expect(m.call(buyer, "dispute_open", o.id, "changed_mind", "เปลี่ยนใจแล้ว", [])).rejects.toThrow("text_stays");
  });
});

describe("notify me", () => {
  it("tells everyone who waits once, when it is free again", async () => {
    const tide = await one("Low Tide, Morning");
    await expect(m.call(nok, "wait_set", tide.id, true)).rejects.toThrow("own_work");
    await expect(m.call(null, "wait_set", tide.id, true)).rejects.toThrow();
    await put(buyer, tide.id);
    const c = await start(buyer);
    await m.call(ploy, "wait_set", tide.id, true);
    await m.call(ploy, "wait_set", tide.id, true);
    expect(await m.q(nok, "select * from waits")).toEqual([]);
    expect((await m.q(nok, QUERIES.numbers, [30])).find((n) => n.id === tide.id).waiting).toBe(1);
    expect((await m.q(ploy, QUERIES.myWaits, [ploy])).map((l) => l.id)).toEqual([tide.id]);
    await m.skip(2);
    expect((await m.q("service", "select status from checkouts where id = $1", [c]))[0].status).not.toBe("pending");
    const told = (await m.q(ploy, QUERIES.notices)).filter((n) => n.kind === "wait.back");
    expect(told.map((n) => n.path)).toEqual([`/market/work/${tide.id}`]);
    expect(await m.q(ploy, QUERIES.waiting, [ploy])).toEqual([]);
  });
});

describe("shop numbers", () => {
  it("count, without the artist's own visits", async () => {
    const suns = await one("Seven Suns");
    for (const who of [null, buyer, nok]) await m.call(who, "view_add", suns.id);
    await m.call(buyer, "like_set", suns.id, true);
    await put(ploy, suns.id);
    await put(buyer, suns.id, 2);
    await buy(buyer);
    expect((await m.q(nok, QUERIES.numbers, [30]))[0]).toMatchObject({ id: suns.id, viewed: 2, liked: 1, likes: 1, carts: 1, bought: 2, waiting: 0 });
    expect((await m.q(ton, QUERIES.numbers, [30])).every((n) => !n.viewed)).toBe(true);
    await expect(m.q(buyer, QUERIES.numbers, [30])).rejects.toThrow();
    await expect(m.q(nok, "select * from views")).rejects.toThrow();
  });
});

describe("gifts", () => {
  it("keep their message with the order", async () => {
    await put(buyer, (await one("Seven Suns")).id);
    const c = await start(buyer);
    await expect(m.call(ploy, "gift_set", c, "Hi")).rejects.toThrow("not_found");
    await expect(m.call(buyer, "gift_set", c, "x".repeat(301))).rejects.toThrow("gift_long");
    await m.call(buyer, "gift_set", c, " Happy birthday ");
    await m.pay(c);
    const [o] = await m.q("service", "select id from orders where checkout_id = $1", [c]);
    expect((await m.q(nok, QUERIES.orderExtra, [o.id]))[0].v.gift).toBe("Happy birthday");
  });
});

describe("colours, rooms and sets", () => {
  it("are on every sample, and only the artist or our team changes them", async () => {
    const all = await m.q(null, QUERIES.extras);
    expect(all.length).toBe((await m.q(null, QUERIES.shopWindow)).length);
    expect(all.filter((e) => e.sizes).length).toBe(1);
    const suns = await one("Seven Suns");
    await expect(m.call(ton, "listing_extra", suns.id, { colours: ["Red"] })).rejects.toThrow("not_found");
    await expect(m.call(nok, "listing_extra", suns.id, { colours: ["Beige"] })).rejects.toThrow("bad_value");
    const sets = await m.q(null, QUERIES.sets);
    expect(sets.map((s) => s.title)).toEqual(["Small walls", "Pulled by hand"]);
    await expect(m.call(nok, "set_show", sets[0].id, false)).rejects.toThrow();
    await m.call(admin, "set_show", sets[0].id, false);
    expect(await m.q(null, QUERIES.sets)).toHaveLength(1);
    await m.call(admin, "slide_save", null, "Set", "", "/images/market/loop.webp", `/market?set=${sets[1].id}`);
  });
  it("fills the mock works too", async () => {
    for (let i = 0; i < ROUNDS; i++) await seedMock(m, i);
    const all = await m.q(null, QUERIES.extras);
    expect(all.filter((e) => e.asks).length).toBe(2);
    expect(all.filter((e) => !e.colours.length)).toEqual([]);
  }, 30000);
});

it("the shop goes on without 019", async () => {
  const db = new PGlite();
  await db.exec(readdirSync(dir).sort().filter((f) => f < "019").map((f) => readFileSync(resolve(dir, f), "utf8")).join("\n"));
  const old = new Market(db);
  await seed(old, true);
  for (const name of LATER) await expect(old.q(buyer, QUERIES[name as keyof typeof QUERIES], QUERIES[name as keyof typeof QUERIES].includes("$1") ? [name === "numbers" ? 30 : name === "asks" ? [] : buyer, ...(name === "codesFor" ? [null] : [])] : [])).rejects.toMatchObject({ code: expect.stringMatching(/42P01|42703|42883/) });
  // And installed on a shop already at work: the samples get their colours.
  await db.exec(readFileSync(resolve(dir, "019_decide_and_tools.sql"), "utf8"));
  expect((await old.q(null, QUERIES.extras)).length).toBe((await old.q(null, QUERIES.shopWindow)).length);
}, 60000);
