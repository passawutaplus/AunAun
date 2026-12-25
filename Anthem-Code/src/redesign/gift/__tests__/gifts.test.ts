import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { GIFT_NAMES } from "../../../../api/_stripe-gift.js";
import { baht, GIFTS, parseBaht, splitGift } from "../gifts";

const sql = readFileSync(resolve(__dirname, "../../../../../Solo-Code/supabase/migrations/20261225140000_money_gifts.sql"), "utf8");

describe("creator gifts", () => {
  it("shows the prices the database charges, and the names Stripe gets", () => {
    const inDb = Object.fromEntries([...sql.matchAll(/when '(\w+)' then (\d+)/g)].map((m) => [m[1], Number(m[2])]));
    expect(Object.fromEntries(GIFTS.map((g) => [g.key, g.satang]))).toEqual(inDb);
    expect(Object.fromEntries(GIFTS.map((g) => [g.key, g.name]))).toEqual(GIFT_NAMES);
  });
  it("splits 10% so both parts add up", () => {
    expect(splitGift(30000, 1000)).toEqual({ fee: 3000, net: 27000 });
    for (const g of GIFTS) {
      const { fee, net } = splitGift(g.satang, 1000);
      expect(fee + net).toBe(g.satang);
    }
  });
  it("writes and reads baht", () => {
    expect([135000, 135050, 0, -500].map(baht)).toEqual(["฿1,350", "฿1,350.50", "฿0", "-฿5"]);
    expect(["1,350", " ฿500.5 ", "0.29"].map(parseBaht)).toEqual([135000, 50050, 29]);
    expect(["", "abc", "-5", "1.234", "1e5"].map(parseBaht)).toEqual([null, null, null, null, null]);
  });
});
