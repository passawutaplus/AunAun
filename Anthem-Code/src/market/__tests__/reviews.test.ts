import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Market } from "../../../api/_market/market.js";
import { WHO } from "../../../api/_market/people.js";
import { QUERIES } from "../../../api/_market/queries.js";
import { seed } from "../../../api/_market/seed.js";

const sql = ["001_market", "002_autopilot", "003_shops_shipping", "004_chat_links", "005_care", "006_social", "007_translate", "008_part_refund", "009_pay", "010_stock", "011_specs", "012_addresses", "013_reviews", "014_after_bots", "015_options"].map((f) => readFileSync(resolve(__dirname, `../../../market/sql/${f}.sql`), "utf8")).join("\n");
const { buyer, nok, ton, ploy, admin } = WHO;
const PIC = "/images/market/sample-pack.webp", CLIP = "data:video/mp4;base64,AAAA";
let m: Market;
beforeEach(async () => { const db = new PGlite(); await db.exec(sql); m = new Market(db); await seed(m, true); }, 60000);
afterEach(async () => { expect(await m.q("service", "select * from books_check()")).toEqual([]); });

async function buy() {
  const l = (await m.q("service", "select * from listings where title = 'Seven Suns'"))[0];
  await m.call(buyer, "cart_set", l.id, 1);
  const c = await m.call(buyer, "checkout_start", crypto.randomUUID(), "Mina T", "0812345678", "99 Sukhumvit Bangkok 10110");
  await m.pay(c);
  const o = (await m.q("service", "select o.*, i.id item from orders o join order_items i on i.order_id = o.id where o.checkout_id = $1", [c]))[0];
  return { ...o, listing: l.id };
}
const see = async (id: string) => (await m.q(buyer, QUERIES.buyerOrder, [id]))[0];

describe("the order's timeline", () => {
  it("fills one step at a time", async () => {
    const o = await buy();
    const steps = async () => { const x = await see(o.id); return ["accepted_at", "packed_at", "shipped_at", "delivered_at", "received_at", "reviewed_at"].filter((k) => x[k]).length; };
    expect(await steps()).toBe(0);
    await expect(m.call(o.shop_id, "order_packed", o.id)).rejects.toThrow("wrong_status");
    await m.call(o.shop_id, "order_accept", o.id); expect(await steps()).toBe(1);
    await expect(m.call(o.shop_id === nok ? ton : nok, "order_packed", o.id)).rejects.toThrow("not_found");
    await expect(m.call(buyer, "order_packed", o.id)).rejects.toThrow("not_found");
    await m.call(o.shop_id, "order_packed", o.id); expect(await steps()).toBe(2);
    await expect(m.call(o.shop_id, "order_packed", o.id)).rejects.toThrow("wrong_status");
    await m.call(o.shop_id, "order_ship", o.id, "Flash Express", "TH0123456789", PIC, true); expect(await steps()).toBe(3);
    await m.call(admin, "order_delivered", o.id); expect(await steps()).toBe(4);
    await expect(m.call(buyer, "review_save", o.item, 5, 5, 5, "")).rejects.toThrow("wrong_status");
    await m.call(buyer, "order_receive", o.id); expect(await steps()).toBe(5);
    await m.call(buyer, "review_save", o.item, 5, 5, 5, ""); expect(await steps()).toBe(6);
  });
  it("shipping straight away counts as accepted and packed", async () => {
    const o = await buy();
    await m.call(o.shop_id, "order_ship", o.id, "Flash Express", "TH0123456789", PIC, true);
    const x = await see(o.id);
    expect(x.accepted_at && x.packed_at && x.shipped_at).toBeTruthy();
  });
  it("can be reviewed when we confirmed for the buyer", async () => {
    const o = await buy();
    await m.call(o.shop_id, "order_ship", o.id, "Flash Express", "TH0123456789", PIC, true);
    await m.call(admin, "order_delivered", o.id);
    await m.skip(24 * 7 + 1);
    expect((await see(o.id)).status).toBe("received");
    await m.call(buyer, "review_save", o.item, 4, 4, 4, "");
  });
});

describe("a review", () => {
  const done = async () => { const o = await buy(); await m.call(o.shop_id, "order_ship", o.id, "Flash Express", "TH0123456789", PIC, true); await m.call(buyer, "order_receive", o.id); return o; };
  it("has three marks, their average, and the reviewer's picture", async () => {
    const o = await done();
    for (const bad of [[0, 5, 5], [5, 6, 5], [5, 5, null]]) await expect(m.call(buyer, "review_save", o.item, ...bad, "")).rejects.toThrow("missing_fields");
    await expect(m.call(ploy, "review_save", o.item, 5, 5, 5, "")).rejects.toThrow("wrong_status");
    await m.call(buyer, "review_save", o.item, 5, 3, 5, " สวยมาก ");
    const [r] = await m.q(null, QUERIES.reviewsOfWork, [o.listing]);
    expect(r).toMatchObject({ stars: 4.3, stars_work: 5, stars_ship: 3, stars_shop: 5, body: "สวยมาก", avatar: "/images/market/garden.webp", media: null });
    await m.call(buyer, "review_save", o.item, 5, 5, 5, "x");
    expect((await m.q(null, QUERIES.reviewsOfWork, [o.listing])).map((x) => x.stars)).toEqual([5]);
  });
  it("takes 5 photos and one clip, from its writer only", async () => {
    const o = await done();
    const add = (who: string, kind: string, data: string, thumb = PIC) => m.call(who, "review_media_add", o.item, kind, thumb, data);
    await expect(add(buyer, "photo", PIC)).rejects.toThrow("not_found");
    await m.call(buyer, "review_save", o.item, 5, 5, 5, "");
    await expect(add(ploy, "photo", PIC)).rejects.toThrow("not_found");
    for (const bad of ["", "https://evil.test/a.jpg", "data:text/html;base64,AAAA", "data:image/svg+xml;base64,AAAA", CLIP]) await expect(add(buyer, "photo", bad)).rejects.toThrow("photo_wrong");
    for (const bad of ["", PIC, "data:video/mp4;base64,<b>", "data:text/html;base64,AAAA", "data:video/mp4;base64," + "A".repeat(4_200_000)]) await expect(add(buyer, "video", bad)).rejects.toThrow("video_wrong");
    await expect(add(buyer, "photo", PIC, "javascript:1")).rejects.toThrow("photo_wrong");
    await expect(add(buyer, "other", PIC)).rejects.toThrow();
    const clip = await add(buyer, "video", CLIP);
    await expect(add(buyer, "video", CLIP)).rejects.toThrow("media_full");
    for (let i = 0; i < 5; i++) await add(buyer, "photo", PIC);
    await expect(add(buyer, "photo", PIC)).rejects.toThrow("media_full");
    const [r] = await m.q(null, QUERIES.reviewsOfWork, [o.listing]);
    expect(r.media.map((x: any) => x.kind)).toEqual(["video", "photo", "photo", "photo", "photo", "photo"]);
    expect(JSON.stringify(r.media)).not.toContain(CLIP);
    expect((await m.q(null, QUERIES.reviewMedia, [clip]))[0].data).toBe(CLIP);
    await expect(m.call(o.shop_id, "review_media_remove", clip)).rejects.toThrow("not_found");
    await m.call(admin, "review_media_remove", clip);
    await m.call(buyer, "review_media_remove", r.media[1].id);
    expect((await m.q(null, QUERIES.reviewsOfWork, [o.listing]))[0].media).toHaveLength(4);
    await expect(m.q(buyer, "insert into review_media (order_item_id, kind, thumb, data, at) values ($1, 'photo', $2, $2, now())", [o.item, PIC])).rejects.toThrow();
    await m.call("service", "reset_all");
    expect(await m.q("service", "select * from review_media")).toEqual([]);
  });
});
