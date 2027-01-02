import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeEach, expect, it } from "vitest";
import { Market } from "../../../api/_market/market.js";
import { WHO } from "../../../api/_market/people.js";
import { QUERIES } from "../../../api/_market/queries.js";
import { seed } from "../../../api/_market/seed.js";

const sql = ["001_market", "002_autopilot", "003_shops_shipping", "004_chat_links", "005_care", "006_social", "007_translate", "008_part_refund", "009_pay", "010_stock", "011_specs", "012_addresses", "013_reviews", "014_after_bots", "015_options"].map((f) => readFileSync(resolve(__dirname, `../../../market/sql/${f}.sql`), "utf8")).join("\n");
const { buyer, nok, ton, ploy, admin } = WHO;
const PIC = "/images/market/sample-pack.webp";
let m: Market;
beforeEach(async () => { const db = new PGlite(); await db.exec(sql); m = new Market(db); await seed(m, true); }, 60000);
afterEach(async () => { expect(await m.q("service", "select * from books_check()")).toEqual([]); });
const one = async (q: string, ...a: unknown[]) => (await m.q("service", q, a))[0];
async function buy(titles: string[], qty = 1) {
  for (const t of titles) await m.call(buyer, "cart_set", (await one("select id from listings where title = $1", t)).id, qty);
  const c = await m.call(buyer, "checkout_start", crypto.randomUUID(), "Mina T", "0812345678", "99 Sukhumvit Bangkok 10110");
  await m.pay(c);
  return one("select * from orders where checkout_id = $1", c);
}
const ship = (o: any) => m.call(o.shop_id, "order_ship", o.id, "Flash Express", "TH0123456789", PIC, true);
const last = async (who: string) => (await m.q(who, QUERIES.notices))[0];

it("lets the artist answer a review, and our team hide one", async () => {
  const o = await buy(["Seven Suns"]); await ship(o); await m.call(buyer, "order_receive", o.id);
  const item = (await one("select id from order_items where order_id = $1", o.id)).id, list = (await one("select listing_id id from order_items where id = $1", item)).id;
  const see = () => m.q(null, QUERIES.reviewsOfWork, [list]);
  await m.call(buyer, "review_save", item, 5, 4, 5, "โทร 081");
  expect((await last(o.shop_id)).body).toContain("★ 4.7");
  await expect(m.call(o.shop_id === nok ? ton : nok, "review_reply", item, "hi")).rejects.toThrow("not_found");
  await m.call(o.shop_id, "review_reply", item, "ขอบคุณค่ะ");
  expect((await see())[0]).toMatchObject({ reply: "ขอบคุณค่ะ", edited_at: null });
  expect((await last(buyer)).kind).toBe("review.reply");
  await m.call(buyer, "review_save", item, 5, 4, 5, "โทร 081"); expect((await see())[0].edited_at).toBeNull();
  await m.call(buyer, "review_save", item, 1, 4, 5, "โทร 082"); expect((await see())[0].edited_at).toBeTruthy();
  expect((await last(o.shop_id)).kind).toBe("review.edited");
  await expect(m.call(ploy, "review_report", item, "abc")).rejects.toThrow("not_found");
  await m.call(o.shop_id, "review_report", item, "มีเบอร์โทร");
  expect(await m.q(admin, QUERIES.reviewsReported)).toHaveLength(1);
  await expect(m.call(o.shop_id, "review_judge", item, true)).rejects.toThrow();
  await m.call(admin, "review_judge", item, true);
  expect(await see()).toEqual([]);
  expect(await m.q(admin, QUERIES.reviewsReported)).toEqual([]);
});

it("writes receipts in the name that was asked for", async () => {
  const o = await buy(["Seven Suns"]);
  const doc = () => one("select * from documents where kind = 'receipt' and order_id = $1", o.id);
  const before = await doc(); expect(before.data.to).toBe("Mina");
  await expect(m.call(buyer, "receipt_rename", before.id)).rejects.toThrow("missing_fields");
  await expect(m.call(buyer, "receipt_to_save", "โรงเรียนตัวอย่าง", "1 ถนนทดสอบ", "123")).rejects.toThrow("tax_id_wrong");
  await m.call(buyer, "receipt_to_save", "โรงเรียนตัวอย่าง", "1 ถนนทดสอบ", "0-9940-00000-00-0");
  await expect(m.call(ploy, "receipt_rename", before.id)).rejects.toThrow();
  await m.call(buyer, "receipt_rename", before.id);
  const after = await doc();
  expect(after.data).toMatchObject({ to: "โรงเรียนตัวอย่าง", to_tax_id: "0994000000000", was: "Mina" });
  expect([after.no, after.total_satang, after.data.lines]).toEqual([before.no, before.total_satang, before.data.lines]);
  await expect(m.call(buyer, "receipt_rename", before.id)).rejects.toThrow("receipt_fixed");
  expect(await m.q(ploy, "select * from receipt_to")).toEqual([]);
  const next = await buy(["Night Garden"]);
  expect((await one("select data from documents where kind = 'receipt' and order_id = $1", next.id)).data.to).toBe("โรงเรียนตัวอย่าง");
});

it("ends a return that never comes: a date for both, then our team", async () => {
  const o = await buy(["Seven Suns"]); await ship(o); await m.call(admin, "order_delivered", o.id);
  await m.call(buyer, "dispute_open", o.id, "not_as_described", "สีผิดหมดเลย", [PIC]);
  await m.call(o.shop_id, "return_ask", o.id, "12 ซอยตัวอย่าง กรุงเทพ 10200");
  expect((await one("select answer_until from disputes")).answer_until).toBeTruthy();
  expect((await last(buyer)).body).toMatch(/ภายใน|by/);
  await m.skip(24 * 9); expect((await one("select return_state from disputes")).return_state).toBe("asked");
  expect((await m.q(buyer, QUERIES.notices)).map((n) => n.kind)).toContain("return.soon");
  await m.skip(24 * 2);
  const d = await one("select * from disputes"); expect(d).toMatchObject({ return_state: "", outcome: "", asked_back: true });
  for (const who of [buyer, o.shop_id, admin]) expect((await m.q(who, QUERIES.notices)).map((n) => n.kind)).toContain("return.late");
  await expect(m.call(buyer, "return_send", o.id, "Flash", "TH12345")).rejects.toThrow("wrong_status");
  await m.call(admin, "dispute_send_back", o.id, "งานไม่ตรงจริง");
  expect((await last(buyer)).title + (await last(buyer)).title_en).toContain("Our team decided");
});

it("names only the missing piece on the refund note, and counts money once it has left", async () => {
  await m.q("service", "update listings set shipping_extra_satang = 2000 where kind <> 'digital'");
  const o = await buy(["Seven Suns"], 2); await ship(o); await m.call(admin, "order_delivered", o.id);
  const item = (await one("select id from order_items where order_id = $1", o.id)).id;
  await m.call(buyer, "part_ask", o.id, null, JSON.stringify([{ id: item, qty: 1, nos: [2] }]), "ได้ใบเดียว", [PIC]);
  await m.call(o.shop_id, "part_answer", o.id, "accept", null, "", []);
  const cash = async () => { const d = new Date(+new Date((await one("select clock() t")).t) + 7 * 36e5).toISOString().slice(0, 10); return (await one("select report($1::date - 30, $1::date) v", d)).v.cash; };
  expect(await cash()).toBe(0);
  await m.call(buyer, "refund_to", o.id, "KBank", "Mina T", "0998887776");
  const r = await one("select * from refunds"); await m.call(admin, "refund_sent", r.id, "REF12345");
  expect(await cash()).toBe(r.amount_satang);
  const doc = await one("select * from documents where kind = 'refund'");
  expect(doc.data.works).toBe("Seven Suns");
  expect(doc.data.lines.map((l: any) => l[0])).toEqual(["Works", "Shipping"]);
  expect(doc.data.lines.reduce((n: number, l: any) => n + l[1], 0)).toBe(doc.total_satang);
});
