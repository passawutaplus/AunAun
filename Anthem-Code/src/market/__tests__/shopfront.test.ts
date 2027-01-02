import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Market } from "../../../api/_market/market.js";
import { WHO } from "../../../api/_market/people.js";
import { QUERIES } from "../../../api/_market/queries.js";
import { seed } from "../../../api/_market/seed.js";
import type { Row } from "../market";

const dir = resolve(__dirname, "../../../market/sql");
const { buyer, nok, ton, ploy, admin } = WHO;
let m: Market;
beforeAll(async () => { const db = new PGlite(); await db.exec(readdirSync(dir).sort().map((f) => readFileSync(resolve(dir, f), "utf8")).join("\n")); m = new Market(db); }, 60000);
beforeEach(async () => { await m.call("service", "reset_all"); await seed(m, true); });

const one = async (title: string): Promise<Row> => (await m.q("service", "select * from listings where title = $1 and variant_of is null and for_buyer is null", [title]))[0];
const price = async (title: string) => (await one(title)).price_satang;
const cats = (shop = nok) => m.q(null, QUERIES.shopCats, [shop]);
const buy = async (who: string, title: string) => { await m.call(who, "cart_set", (await one(title)).id, 1); const c = await m.call(who, "checkout_start", crypto.randomUUID(), "Mina T", "0812345678", "1 Test Road, Pathum Wan, Bangkok 10330", null); await m.pay(c); return c; };
const talk = async (who = buyer) => (await m.q(who, QUERIES.thread, [buyer, nok])) as Row[];

describe("categories the artist makes", () => {
  it("are theirs alone, in their order, with their own works only", async () => {
    const suns = (await one("Seven Suns")).id, hills = (await one("Quiet Hills")).id, grid = (await one("Bangkok Grid No. 4")).id;
    const a = await m.call(nok, "shop_cat_save", null, "  Prints   A3 ", [hills, suns, hills, grid]);
    const b = await m.call(nok, "shop_cat_save", null, "สติกเกอร์", []);
    expect(await cats()).toMatchObject([{ title: "Prints A3", works: [hills, suns] }, { title: "สติกเกอร์", works: [] }]);
    await m.call(nok, "shop_cats_order", [b, a]);
    expect((await cats()).map((c) => c.id)).toEqual([b, a]);
    await expect(m.call(nok, "shop_cat_save", null, "prints a3", [])).rejects.toThrow("cat_twice");
    await expect(m.call(nok, "shop_cat_save", null, "New", [])).rejects.toThrow("cat_twice");
    await expect(m.call(nok, "shop_cat_save", null, " ", [])).rejects.toThrow("cat_name");
    await expect(m.call(ton, "shop_cat_save", a, "Mine now", [])).rejects.toThrow("not_found");
    await expect(m.call(ton, "shop_cat_remove", a)).rejects.toThrow("not_found");
    await expect(m.call(buyer, "shop_cat_save", null, "X", [])).rejects.toThrow("shop_not_approved");
    await m.call(nok, "shop_cats_of", suns, [b]);
    expect((await cats()).map((c) => c.works)).toEqual([[suns], [hills]]);
    await m.call(nok, "shop_cat_remove", a);
    expect(await cats()).toHaveLength(1);
  });
  it("stop at twelve", async () => {
    for (let i = 0; i < 12; i++) await m.call(nok, "shop_cat_save", null, `C${i}`, []);
    await expect(m.call(nok, "shop_cat_save", null, "C12", [])).rejects.toThrow("cats_full");
  });
});

describe("how the shop looks", () => {
  it("keeps a cover and the rows that are switched off", async () => {
    await m.call(nok, "shop_cover", "/images/market/tide.webp");
    await m.call(nok, "shop_row", "best", false); await m.call(nok, "shop_row", "best", false); await m.call(nok, "shop_row", "new", false); await m.call(nok, "shop_row", "new", true);
    expect(await m.q(null, QUERIES.shopLook, [nok])).toEqual([{ shop_id: nok, cover: "/images/market/tide.webp", cover_y: 50, hide: ["best"] }]);
    await m.call(nok, "shop_cover_at", 20); await expect(m.call(nok, "shop_cover_at", 101)).rejects.toThrow("missing_fields");
    expect((await m.q(null, QUERIES.shopLook, [nok]))[0].cover_y).toBe(20);
    await expect(m.call(nok, "shop_cover", "https://x.test/a.png")).rejects.toThrow("photo_wrong");
    await expect(m.call(nok, "shop_row", "other", false)).rejects.toThrow("missing_fields");
  });
  it("counts what sold, and says nothing else", async () => {
    await buy(buyer, "Seven Suns");
    expect(await m.q(null, QUERIES.shopBest, [nok])).toEqual([{ id: (await one("Seven Suns")).id, n: 1 }]);
  });
});

describe("a deal", () => {
  it("lowers the price, holds it, and gives the old one back on time", async () => {
    const id = (await one("Seven Suns")).id;
    await m.call(nok, "deal_set", id, 20, 7);
    expect(await price("Seven Suns")).toBe(103200);
    expect(await m.q(null, QUERIES.deals)).toMatchObject([{ id, pct: 20, was: { [id]: 129000 } }]);
    await expect(m.q("service", "update listings set price_satang = 50000 where id = $1", [id])).rejects.toThrow("deal_on");
    const c = await buy(buyer, "Seven Suns");
    expect((await m.q("service", "select goods_satang g, commission_satang c from orders where checkout_id = $1", [c]))[0]).toEqual({ g: 103200, c: 10320 });
    await m.skip(167); expect(await price("Seven Suns")).toBe(103200);
    await m.skip(25); expect(await price("Seven Suns")).toBe(129000);
    expect((await m.q("service", "select body from notices where user_id = $1 and kind = 'deal.ended'", [nok])).map((n) => n.body)).toEqual(["Seven Suns"]);
    expect(await m.q(null, QUERIES.deals)).toEqual([]);
    // What was paid stays what was paid.
    expect((await m.q("service", "select goods_satang g from orders where checkout_id = $1", [c]))[0].g).toBe(103200);
    await expect(m.call(nok, "deal_set", id, 20, 7)).rejects.toThrow("deal_soon");
    await m.skip(168); await m.call(nok, "deal_set", id, 10, 3);
  });
  it("covers every option, and each gets its own price back", async () => {
    const before = await m.q("service", "select id, price_satang p from listings where title like 'Loop%' and shop_id = $1 and kind = 'print' order by id", [ton]);
    const root = (await m.q("service", "select id from listings where title = 'Loop' and kind = 'print'"))[0].id;
    await m.call(ton, "deal_set", root, 30, 3);
    const during = await m.q("service", "select id, price_satang p from listings where id = any($1::uuid[]) order by id", [before.map((l) => l.id)]);
    during.forEach((l, i) => expect(l.p).toBe(Math.round((before[i].p * 70) / 10000) * 100));
    await m.call(ton, "deal_end", root);
    expect(await m.q("service", "select id, price_satang p from listings where id = any($1::uuid[]) order by id", [before.map((l) => l.id)])).toEqual(before);
  });
  it("is a real one: not after a raise, not for others, not under ฿20, not for ever", async () => {
    const id = (await one("Quiet Hills")).id;
    await expect(m.call(ton, "deal_set", id, 20, 7)).rejects.toThrow("not_found");
    await expect(m.call(nok, "deal_set", id, 80, 7)).rejects.toThrow("code_pct");
    await m.call(nok, "deal_set", id, 20, 7); await m.call(nok, "deal_set", id, 40, 30);
    expect(await price("Quiet Hills")).toBe(41400);
    await m.skip(48); await m.call(nok, "deal_set", id, 40, 30);
    expect((await m.q("service", "select ends_at - starts_at = interval '31 days' v from deals where listing_id = $1", [id]))[0].v).toBe(true);
    // A new percentage alone keeps the day, and a hidden work can still be changed.
    const ends = async () => String((await m.q("service", "select ends_at from deals where listing_id = $1", [id]))[0].ends_at), was = await ends();
    await m.call(nok, "listing_show", id, false); await m.call(nok, "deal_set", id, 30, 0); expect(await ends()).toBe(was); await m.call(nok, "listing_show", id, true);
    await m.call(nok, "deal_end", id); expect(await price("Quiet Hills")).toBe(69000);
    await expect(m.call(nok, "deal_set", id, 20, 1)).rejects.toThrow("deal_soon");
    await m.q("service", "update listings set price_satang = 90000 where id = $1", [(await one("Seven Suns")).id]);
    await m.call(nok, "deal_set", (await one("Seven Suns")).id, 20, 7);
    await m.call(nok, "deal_end", (await one("Seven Suns")).id);
    await m.q("service", "update listings set price_satang = 95000 where id = $1", [(await one("Seven Suns")).id]);
    await expect(m.call(nok, "deal_set", (await one("Seven Suns")).id, 20, 7)).rejects.toThrow("deal_raised");
  });
});

describe("cards in a conversation", () => {
  const hello = () => m.call(buyer, "message_send", buyer, nok, "มีสติกเกอร์ไหม");
  it("the shop sends works, a coupon and a post; the buyer works only", async () => {
    await hello();
    const suns = (await one("Seven Suns")).id, hills = (await one("Quiet Hills")).id, grid = (await one("Bangkok Grid No. 4")).id;
    await m.call(nok, "card_send", buyer, nok, { kind: "works", works: [suns, hills] });
    await m.call(nok, "card_send", buyer, nok, { kind: "code", code: "NOK10" });
    await m.call(nok, "card_send", buyer, nok, { kind: "post", id: suns, title: "Studio day", image: "https://x.test/a.webp" });
    const rows = await talk();
    expect(rows.map((r) => r.card?.kind)).toEqual(["post", "code", "works", undefined]);
    expect(rows[2].card.works.map((w: Row) => w.title)).toEqual(["Seven Suns", "Quiet Hills"]); expect(rows[2].body).toBe("Seven Suns +1");
    expect(await m.q(buyer, QUERIES.chatCodes, [buyer, nok])).toMatchObject([{ code: "NOK10", pct: 10, open: true, used: false }]);
    await m.call(buyer, "shop_code_keep", "NOK10");
    expect(await m.q(buyer, QUERIES.chatCodes, [buyer, nok])).toMatchObject([{ used: true }]);
    expect(await m.q(ploy, QUERIES.chatCodes, [buyer, nok])).toEqual([]);
    await m.call(buyer, "card_send", buyer, nok, { kind: "works", works: [hills] });
    await expect(m.call(buyer, "card_send", buyer, nok, { kind: "code", code: "NOK10" })).rejects.toThrow("not_allowed");
    await expect(m.call(nok, "card_send", buyer, nok, { kind: "works", works: [grid] })).rejects.toThrow("not_found");
    await expect(m.call(nok, "card_send", buyer, nok, { kind: "works", works: [] })).rejects.toThrow("card_works");
    await expect(m.call(nok, "card_send", buyer, nok, { kind: "code", code: "NOPE" })).rejects.toThrow("code_unknown");
    await expect(m.call(nok, "card_send", buyer, nok, { kind: "post", id: suns, title: "x", image: "javascript:alert(1)" })).rejects.toThrow("post_wrong");
  });
  it("never goes to a stranger", async () => {
    await expect(m.call(nok, "card_send", ploy, nok, { kind: "code", code: "NOK10" })).rejects.toThrow("not_allowed");
    await expect(m.call(ploy, "card_send", buyer, nok, { kind: "works", works: [(await one("Seven Suns")).id] })).rejects.toThrow("not_allowed");
  });
  it("keeps ready replies", async () => {
    await m.call(nok, "replies_save", ["พร้อมส่ง", "ขอบคุณ"]);
    expect(await m.q(nok, QUERIES.replies)).toEqual([{ replies: ["พร้อมส่ง", "ขอบคุณ"], hello: "" }]);
    expect(await m.q(buyer, QUERIES.replies)).toEqual([]);
    await expect(m.q(buyer, "select replies from shop_look")).rejects.toThrow(/permission/);
    for (const nothing of ["", "\u200b\u200b"]) await expect(m.call(nok, "replies_save", [nothing])).rejects.toThrow("reply_length");
  });
});

describe("a shop that is asleep", () => {
  const talk = () => m.q("service", "select sender, body from messages where buyer_id = $1 and shop_id = $2 order by id", [buyer, nok]);
  it("answers the first message by itself, once a day", async () => {
    await m.q("service", "delete from messages where buyer_id = $1 and shop_id = $2", [buyer, nok]);
    await m.call(nok, "hello_save", "Thanks for writing");
    await m.call(buyer, "message_send", buyer, nok, "Hi"); await m.call(buyer, "message_send", buyer, nok, "Still there?");
    expect((await talk()).map((t) => t.body)).toEqual(["Hi", "Thanks for writing", "Still there?"]);
    await m.skip(25); await m.call(nok, "hello_save", ""); await m.call(buyer, "message_send", buyer, nok, "Hi again");
    expect((await talk()).length).toBe(4);
  });
  it("offers something that is no work of its own without another work's picture", async () => {
    await m.call(buyer, "message_send", buyer, nok, "Could you paint my cat?");
    const id = await m.call(nok, "offer_send", buyer, "Your cat", 300000, 0);
    expect((await m.q("service", "select image from listings where id = $1", [id]))[0].image).toBe("/images/market/offer.webp");
  });
});

describe("a work our team takes down", () => {
  it("stays in its artist's list with the reason, and its return is said", async () => {
    const id = (await one("Quiet Hills")).id;
    await m.call(admin, "listing_remove", id, "Not your own picture");
    expect(await m.q(nok, QUERIES.myDown, [nok])).toMatchObject([{ id, title: "Quiet Hills", why: "Quiet Hills: Not your own picture" }]);
    await m.call(admin, "listing_restore", id);
    expect(await m.q(nok, QUERIES.myDown, [nok])).toEqual([]);
    expect(await m.q("service", "select 1 from notices where user_id = $1 and kind = 'listing.back' and body = 'Quiet Hills'", [nok])).toHaveLength(1);
  });
});

describe("a category in two windows", () => {
  it("keeps what the other one put in", async () => {
    const hills = (await one("Quiet Hills")).id, suns = (await one("Seven Suns")).id;
    const id = await m.call(nok, "shop_cat_save", null, "Two\u200b windows", [hills]);
    await m.call(nok, "shop_cat_save", id, "Two windows", [hills, suns], [hills]);
    await m.call(nok, "shop_cat_save", id, "Two windows", [], [hills]);
    expect((await cats()).find((c) => c.id === id)).toMatchObject({ title: "Two windows", works: [suns] });
    for (const taken of ["Hot deals", "Reviews", "two windows"]) await expect(m.call(nok, "shop_cat_save", null, taken, [])).rejects.toThrow("cat_twice");
    await expect(m.call(nok, "shop_cat_save", null, "\u200b", [])).rejects.toThrow("cat_name");
  });
});

describe("taking a work back", () => {
  it("only while nobody bought it", async () => {
    const hills = (await one("Quiet Hills")).id, suns = (await one("Seven Suns")).id;
    await m.call(nok, "shop_cat_save", null, "All of it", [hills, suns]);
    await m.call(nok, "deal_set", hills, 20, 7);
    await expect(m.call(ton, "listing_drop", hills)).rejects.toThrow("not_found");
    await m.call(buyer, "cart_set", hills, 1);
    await m.call(nok, "listing_drop", hills);
    expect(await one("Quiet Hills")).toMatchObject({ status: "removed", price_satang: 69000 });
    expect((await cats()).at(-1)!.works).toEqual([suns]);
    await expect(m.call(admin, "listing_restore", hills)).rejects.toThrow("not_found");
    await m.call(buyer, "card_send", buyer, nok, { kind: "works", works: [suns] });
    await buy(buyer, "Seven Suns");
    await expect(m.call(nok, "listing_drop", suns)).rejects.toThrow("drop_sold");
  });
});
