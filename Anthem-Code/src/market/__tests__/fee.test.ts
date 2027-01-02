import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Market } from "../../../api/_market/market.js";
import { WHO } from "../../../api/_market/people.js";
import { QUERIES } from "../../../api/_market/queries.js";
import { seed } from "../../../api/_market/seed.js";
import { feeOn, type Fee } from "../fee";

const dir = resolve(__dirname, "../../../market/sql");
const { buyer, nok, ton } = WHO;
let m: Market;
beforeAll(async () => { const db = new PGlite(); await db.exec(readdirSync(dir).sort().map((f) => readFileSync(resolve(dir, f), "utf8")).join("\n")); m = new Market(db); }, 60000);
beforeEach(async () => { await m.call("service", "reset_all"); await seed(m, true); });
afterEach(async () => expect(await m.q("service", "select * from books_check()")).toEqual([]));

const set = (title: string, baht: number) => m.q("service", "update listings set price_satang = $2 where title = $1", [title, baht * 100]);
const free = (baht: number) => m.q("service", "update settings set free_satang = $1", [baht * 100]);
const start = async (...titles: string[]) => {
  for (const t of titles) await m.call(buyer, "cart_set", (await m.q("service", "select id from listings where title = $1", [t]))[0].id, 1);
  return m.call<string>(buyer, "checkout_start", crypto.randomUUID(), "Mina T", "0812345678", "1 Test Road, Pathum Wan, Bangkok 10330", null);
};
const fees = async (c: string) => (await m.q("service", "select commission_satang f from orders where checkout_id = $1 order by shop_id, digital", [c])).map((o) => o.f);
const buy = async (...titles: string[]) => { const c = await start(...titles); await m.pay(c); return c; };
const now = async (who: string | null = nok) => (await m.q(who, QUERIES.feeNow))[0] as Fee;
const until = (year: number) => m.q("service", "update settings set clock_offset = $1::timestamptz - now()", [`${year}-01-01 00:00+07`]);

describe("what a shop pays us", () => {
  it("is nothing on its first ฿100,000, then 3 % of what is above, and the page says the same", async () => {
    expect(await now()).toMatchObject({ free: 10000000, free_left: 10000000, bps: 300, months: 12, later: [{ bps: 500 }, { bps: 700 }, { bps: 1000 }] });
    await set("Seven Suns", 90000); await set("Quiet Hills", 30000);
    expect(await fees(await buy("Seven Suns"))).toEqual([0]);
    const fee = await now();
    expect(fee.free_left).toBe(1000000);
    expect(feeOn(3000000, fee)).toBe(60000);
    expect(await fees(await buy("Quiet Hills"))).toEqual([60000]); // 20,000 above the line
    expect((await now()).free_left).toBe(0);
    expect((await now(ton)).free_left).toBe(10000000); // each shop has its own
  });
  it("is 5 %, 7 % and 10 % in the years after", async () => {
    await free(1000); await set("Seven Suns", 1000); await set("Quiet Hills", 1000);
    await buy("Seven Suns");
    for (const [year, bps, left] of [[2028, 500, 2], [2029, 700, 1], [2030, 1000, 0]]) {
      await until(year);
      const fee = await now();
      expect([fee.bps, fee.later.length, fee.free_left]).toEqual([bps, left, 0]);
      expect(await fees(await start("Quiet Hills"))).toEqual([bps * 10]);
    }
  });
  it("is free for 12 months from the day a shop opens, or for good when the setting says so", async () => {
    const at = new Date((await m.q("service", "select opened_at from shops where id = $1", [nok]))[0].opened_at);
    const fee = await now();
    at.setUTCMonth(at.getUTCMonth() + 12);
    expect(+new Date(fee.until!)).toBe(+at);
    await m.q("service", "update settings set clock_offset = interval '12 months' + interval '1 day'");
    expect(await now()).toMatchObject({ free_left: 0 });
    await set("Seven Suns", 1000);
    expect((await fees(await start("Seven Suns")))[0]).toBeGreaterThan(0);
    await m.q("service", "update settings set free_months = null");
    expect(await now()).toMatchObject({ free_left: 10000000, until: null });
    await m.q("service", "update settings set free_months = 12");
    await m.q("service", "update shops set status = 'suspended' where id = $1", [nok]);
    await m.q("service", "update shops set status = 'approved' where id = $1", [nok]);
    expect((await now()).free_left).toBe(0); // no second free year
  });
  it("lets the buyer pay all of a card's fee, and none of PromptPay's", async () => {
    const quote = async (how: string) => (await m.q(buyer, QUERIES.billQuote, [129000, 8000, how, ""]))[0];
    expect(await quote("qr")).toMatchObject({ fee: 2419, help: 2419, total: 137000 });
    expect(await quote("card")).toMatchObject({ fee: 6681, help: 0, total: 143681 });
  });
  it("counts the free part once for a parcel and a file in one cart", async () => {
    await free(1000); await set("Seven Suns", 1000); await set("Paper Grain Pack", 1000);
    expect((await fees(await start("Seven Suns", "Paper Grain Pack"))).sort()).toEqual([0, 3000]);
  });
  it("leaves the free part alone until somebody pays, and gives it back with a refund", async () => {
    await start("Seven Suns");
    expect((await now()).free_left).toBe(10000000);
    const c = await buy("Seven Suns");
    expect((await now()).free_left).toBeLessThan(10000000);
    const [o] = await m.q("service", "select id from orders where checkout_id = $1", [c]);
    await m.call(nok, "order_reject", o.id, "broken");
    expect((await now()).free_left).toBe(10000000);
  });
  it("writes no fee paper for a free order, and a visitor sees the rule", async () => {
    const c = await buy("Seven Suns");
    await m.q("service", "update orders set status = 'received' where checkout_id = $1", [c]);
    await m.q("service", "select order_finish(id) from orders where checkout_id = $1", [c]);
    expect(await m.q("service", "select 1 from documents where kind = 'fee'")).toEqual([]);
    expect(await now(null)).toMatchObject({ free: 10000000, bps: 300 });
    await expect(m.q(nok, "select free_left($1)", [ton])).rejects.toThrow("permission denied");
  });
});
