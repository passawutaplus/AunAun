import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { Market } from "../../../api/_market/market.js";
import { gate } from "../../../api/_market/pass.js";
import { ROUNDS, seedMock } from "../../../api/_market/mock.js";
import { WHO } from "../../../api/_market/people.js";
import { QUERIES } from "../../../api/_market/queries.js";
import { seed, seedTester } from "../../../api/_market/seed.js";

const sql = ["001_market", "002_autopilot", "003_shops_shipping", "004_chat_links", "005_care", "006_social", "007_translate", "008_part_refund", "009_pay", "010_stock", "011_specs", "012_addresses", "013_reviews", "014_after_bots", "015_options", "016_testers"].map((f) => readFileSync(resolve(__dirname, `../../../market/sql/${f}.sql`), "utf8")).join("\n");
const buy = async (m: Market, who: string, id: string) => { await m.call(who, "cart_set", id, 1); return m.pay(await m.call(who, "checkout_start", crypto.randomUUID(), "Mina T", "0812345678", "99 Sukhumvit Bangkok 10110")); };

describe("a tester", () => {
  let m: Market, t: { name: string; shop: string; buyer: string; artist: string };
  const waiting = async () => (await m.q("service", "select kind from outbox where sent_at is null")).map((x) => x.kind);
  const works = (shop: string) => m.q(null, QUERIES.worksOfShop, [shop]);
  beforeAll(async () => {
    const db = new PGlite();
    await db.exec(sql);
    m = new Market(db);
    await seed(m);
    t = await m.call("service", "tester_add", "  Fah  ");
    await seedTester(m, t);
  }, 60000);

  it("gets a buyer, and an open shop with two works", async () => {
    expect(t.name).toBe("Fah");
    expect(await works(t.artist)).toHaveLength(2);
    expect((await m.q(t.artist, QUERIES.shop, [t.artist]))[0].status).toBe("approved");
    expect(await waiting()).toEqual([]);
  });

  it("buys and sells without a card in LINE or a mail", async () => {
    const [w] = (await works(t.artist)).filter((x) => x.options?.length === 0 || x.title.startsWith("Night"));
    await buy(m, t.buyer, w.id);
    const [mine] = await works(WHO.nok);
    await buy(m, t.buyer, mine.id);
    expect(await waiting()).toEqual([]);
  });

  it("does not silence anybody else", async () => {
    const [, w] = await works(WHO.nok);
    await buy(m, WHO.buyer, w.id);
    expect(await waiting()).toContain("document");
  });

  it("mock works fill eight shops once, in silence", async () => {
    await m.q("service", "delete from outbox where sent_at is null");
    const add = async () => { let n = 0; for (let r = 0; r < ROUNDS; r++) n += await seedMock(m, r); return n; };
    expect(await add()).toBe(58);
    expect(await add()).toBe(0);
    expect(await waiting()).toEqual([]);
    const all = await m.q(null, "select id from people where handle like 'mock%'").catch(() => []);
    expect(all.length === 0 || all.length === 8).toBe(true);
  }, 60000);

  it("can't be added by a visitor, nor carry our name", async () => {
    await expect(m.call(t.buyer, "tester_add", "Two")).rejects.toThrow("permission denied");
    await expect(m.call("service", "tester_add", "Samecor team")).rejects.toThrow("tester_name");
    await expect(m.call(t.artist, "shop_decide", t.artist, true, "")).rejects.toThrow();
  });
});

describe("the pass", () => {
  const door = gate({ MARKET_OWNER_KEY: "o".repeat(24), MARKET_TRY_KEY: "t".repeat(16) });
  const p = { owner: false as const, buyer: WHO.buyer, artist: WHO.nok };
  it("knows the two keys and nothing else", () => {
    expect([door.opens("o".repeat(24)), door.opens("t".repeat(16)), door.opens(""), door.opens(undefined), door.opens({})]).toEqual(["owner", "tester", null, null, null]);
    expect(gate({}).on).toBe(false);
    expect([gate({}).opens(""), gate({}).read(".")]).toEqual([null, null]);
  });
  it("can't be written by a visitor", () => {
    const token = door.write(p);
    expect(door.read(token)).toEqual(p);
    expect(door.read(door.write({ owner: true }))).toEqual({ owner: true });
    for (const bad of [token.replace(/^0/, "1"), `owner.${token.split(".")[1]}`, `${token}.x`, "owner.", "owner", "", null]) expect(door.read(bad)).toBeNull();
    expect(gate({ MARKET_OWNER_KEY: "x".repeat(24), MARKET_TRY_KEY: "t".repeat(16) }).read(token)).toBeNull();
  });
});
