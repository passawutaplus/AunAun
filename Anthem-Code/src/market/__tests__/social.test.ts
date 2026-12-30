import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { Market } from "../../../api/_market/market.js";
import { WHO } from "../../../api/_market/people.js";
import { QUERIES } from "../../../api/_market/queries.js";
import { seed } from "../../../api/_market/seed.js";

const sql = ["001_market", "002_autopilot", "003_shops_shipping", "004_chat_links", "005_care", "006_social", "007_translate", "008_part_refund", "009_pay", "010_stock", "011_specs", "012_addresses", "013_reviews", "014_after_bots", "015_options"].map((f) => readFileSync(resolve(__dirname, `../../../market/sql/${f}.sql`), "utf8")).join("\n");
const { buyer, nok, ploy } = WHO;
let m: Market;
beforeEach(async () => {
  const db = new PGlite();
  await db.exec(sql);
  m = new Market(db);
  await seed(m, true);
}, 60000);

const work = async (title: string) => (await m.q("service", "select * from listings where title = $1", [title]))[0];
const told = async (who: string, kind: string) => (await m.q(who, QUERIES.notices)).filter((n) => n.kind === kind);
const add = (title: string) => m.call(nok, "listing_save", null, { kind: "print", title, story: "", medium: "Ink", size: "A4", image: "/images/market/suns.webp", file_name: "", ai_use: "none", price_satang: 50000, shipping_satang: 5000, shipping_extra_satang: null, weight_g: null, parcel: "", edition_total: 5 });

describe("likes", () => {
  it("counts each person once and shows only your own", async () => {
    const l = await work("Seven Suns");
    await m.call(buyer, "like_set", l.id, true);
    await m.call(buyer, "like_set", l.id, true);
    await m.call(ploy, "like_set", l.id, true);
    const see = async (who: string | null) => { const [r] = await m.q(who, QUERIES.work, [l.id]); return [r.likes, r.liked]; };
    expect(await see(buyer)).toEqual([2, true]);
    expect(await see(null)).toEqual([2, false]);
    expect(await m.q(null, "select * from likes")).toEqual([]);
    expect((await m.q(buyer, "select * from likes")).length).toBe(1);
    expect((await m.q(buyer, QUERIES.myLikes, [buyer])).map((r) => r.title)).toEqual(["Seven Suns"]);
    expect(await m.q(ploy, QUERIES.myLikes, [buyer])).toEqual([]);
    await m.call(buyer, "like_set", l.id, false);
    expect(await see(buyer)).toEqual([1, false]);
    await expect(m.call(nok, "like_set", l.id, true)).rejects.toThrow("own_like");
    await expect(m.call(null, "like_set", l.id, true)).rejects.toThrow();
  });

  it("tells who likes a work when it costs less, once a day", async () => {
    const l = await work("Quiet Hills");
    await m.call(buyer, "like_set", l.id, true);
    await m.call(nok, "listing_save", l.id, { ...l, price_satang: 79000 });
    expect(await told(buyer, "like.price")).toEqual([]);
    await m.call(nok, "listing_save", l.id, { ...l, price_satang: 59000 });
    await m.call(nok, "listing_save", l.id, { ...l, price_satang: 49000 });
    const [n, more] = await told(buyer, "like.price");
    expect([n.path, more]).toEqual([`/market/work/${l.id}`, undefined]);
    expect(n.body).toContain("Quiet Hills");
  });
});

describe("follows", () => {
  it("keeps the shop and the artist apart", async () => {
    await m.call(buyer, "follow_set", nok, "shop", true);
    await m.call(buyer, "follow_set", nok, "artist", true);
    await m.call(ploy, "follow_set", nok, "shop", true);
    await m.call(buyer, "follow_set", nok, "artist", false);
    const [s] = await m.q(buyer, QUERIES.shop, [nok]);
    expect([s.followers, s.fans, s.following, s.handle]).toEqual([2, 0, ["shop"], "nokstudio"]);
    expect((await m.q(buyer, QUERIES.myFollows, [buyer])).map((r) => [r.name, r.following])).toEqual([["Nok Studio", ["shop"]]]);
    expect((await told(nok, "follow.new")).length).toBe(2);
    await expect(m.call(nok, "follow_set", nok, "shop", true)).rejects.toThrow("own_follow");
    await expect(m.call(buyer, "follow_set", ploy, "shop", true)).rejects.toThrow("not_allowed");
  });

  it("tells followers of the shop about new works, once a day, and nobody else", async () => {
    await m.call(buyer, "follow_set", nok, "shop", true);
    await m.call(ploy, "follow_set", nok, "artist", true);
    const id = await add("Red Boat");
    await add("Blue Boat");
    const got = await told(buyer, "shop.new_work");
    expect(got.map((n) => [n.body, n.path])).toEqual([["Nok Studio · Red Boat", `/market/work/${id}`]]);
    expect(await told(ploy, "shop.new_work")).toEqual([]);
    await m.skip(25);
    await add("Green Boat");
    expect((await told(buyer, "shop.new_work")).length).toBe(2);
  });

  it("starts empty again after a reset", async () => {
    await m.call(buyer, "follow_set", nok, "shop", true);
    await m.call("service", "reset_all");
    await seed(m, true);
    expect(await m.q("service", "select * from follows")).toEqual([]);
  });

  it("says when a work bought now leaves, to guests too", async () => {
    const [{ t }] = await m.q(null, QUERIES.leavesBy);
    expect(+new Date(t) - Date.now()).toBeGreaterThan(4 * 864e5);
  });
});
