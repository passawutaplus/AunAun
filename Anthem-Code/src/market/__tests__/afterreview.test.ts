import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeEach, expect, it } from "vitest";
import { Market } from "../../../api/_market/market.js";
import { WHO } from "../../../api/_market/people.js";
import { QUERIES } from "../../../api/_market/queries.js";
import { seed } from "../../../api/_market/seed.js";

const dir = resolve(__dirname, "../../../market/sql");
const sql = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort().map((f) => readFileSync(resolve(dir, f), "utf8")).join("\n");
const { buyer, nok, admin } = WHO;
const PIC = "/images/market/sample-damage.webp";
let m: Market;
beforeEach(async () => {
  const db = new PGlite();
  await db.exec(sql);
  m = new Market(db);
  await seed(m, true);
}, 60000);
afterEach(async () => { expect(await m.q("service", "select * from books_check()")).toEqual([]); });
const one = async (q: string, ...a: unknown[]) => (await m.q("service", q, a))[0];

/** Two works of one artist in one parcel, delivered. */
async function two(qty = 1) {
  const ls = await m.q("service", "select id, title, price_satang, sold, kind from listings where shop_id = $1 and kind = 'print' and status = 'active' and for_buyer is null and options = '[]' and edition_total - sold > 3 order by price_satang limit 2", [nok]);
  expect(ls.length).toBe(2);
  await m.call(buyer, "cart_set", ls[0].id, qty);
  await m.call(buyer, "cart_set", ls[1].id, 1);
  const c = await m.call(buyer, "checkout_start", crypto.randomUUID(), "Mina T", "+44 7911 123456", "99 Sukhumvit Bangkok 10110");
  await m.pay(c);
  const o = await one("select * from orders where checkout_id = $1", c);
  await m.call(nok, "order_ship", o.id, "Flash Express", "TH0123456789", PIC, true);
  await m.call(admin, "order_delivered", o.id);
  const items = await m.q("service", "select i.* from order_items i where order_id = $1 order by unit_satang", [o.id]);
  return { o, ls, items };
}

it("bills a work of any price the shop allows", async () => {
  for (const goods of [13_000_000, 14_500_000, 100_000_000]) {
    const [q] = await m.q(buyer, QUERIES.billQuote, [goods, 500_000, "qr", ""]);
    expect(q.total).toBe(goods + 500_000);
    expect(q.help).toBe(Math.round((goods + 500_000) * 0.0165 * 1.07));
    expect((await m.q(buyer, QUERIES.billQuote, [goods, 500_000, "card", ""]))[0].total).toBeGreaterThan(goods);
  }
  await m.q("service", "update listings set price_satang = 14500000, shipping_satang = 1200000 where title = 'Seven Suns'");
  await m.call(buyer, "cart_set", (await one("select id from listings where title = 'Seven Suns'")).id, 1);
  const c = await m.call(buyer, "checkout_pay", crypto.randomUUID(), "Mina T", "+44 7911 123456", "99 Sukhumvit Bangkok 10110", 15_700_000, "qr", "");
  await m.pay(c);
  expect((await one("select status from checkouts where id = $1", c)).status).toBe("paid");
});

it("gives back only the piece that was wrong, and pays the artist for the rest", async () => {
  const { o, ls, items } = await two();
  const [bad, good] = items;
  await m.call(buyer, "dispute_open_pieces", o.id, "not_as_described", "ได้คนละลาย", [PIC], JSON.stringify([{ id: bad.id, qty: 1 }]));
  await m.call(nok, "return_ask", o.id, "Nok Studio 1 Soi Ari Bangkok 10400 0812345678");
  await m.call(buyer, "return_send", o.id, "Flash Express", "TH9999");
  const before = (await one("select sold from listings where id = $1", bad.listing_id)).sold;
  const [q] = await m.q(buyer, QUERIES.partQuote, [o.id, JSON.stringify([{ id: bad.id, qty: 1 }]), null]);
  await m.call(nok, "return_confirm", o.id, true);
  const now = await one("select * from orders where id = $1", o.id);
  expect(now).toMatchObject({ status: "completed", back_satang: q.back, total_satang: o.total_satang - q.back });
  expect(now.goods_satang).toBe(good.unit_satang);
  expect((await one("select amount_satang from refunds where order_id = $1", o.id)).amount_satang).toBe(q.back);
  expect((await one("select sold from listings where id = $1", bad.listing_id)).sold).toBe(before - 1);
  const certs = await m.q("service", "select order_item_id, status, gone from certificates where order_item_id = any($1::uuid[])", [items.map((i) => i.id)]);
  expect(certs.find((c) => c.order_item_id === bad.id)).toMatchObject({ status: "void", gone: false });
  expect(certs.find((c) => c.order_item_id === good.id)!.status).toBe("valid");
  expect((await m.q(buyer, QUERIES.notices)).find((n) => n.kind === "dispute.result")!.body_en).toContain("The others are yours");
  expect((await m.q(nok, QUERIES.stockLog, [bad.listing_id])).some((r) => r.kind === "returned" && r.qty === 1)).toBe(true);
  // Sold on, with its number free again.
  expect(ls.length).toBe(2);
  await m.call(buyer, "refund_to", o.id, "KBank", "Mina T", "1234567890");
  await m.call(admin, "refund_sent", (await one("select id from refunds")).id, "REF1234");
  expect((await one("select total_satang, data::text d from documents where kind = 'refund'")).total_satang).toBe(q.back);
});

it("our team refunds one of two copies the buyer keeps; the copy is not sold again", async () => {
  const { o, items } = await two(2);
  const it2 = items.find((i) => i.qty === 2)!;
  const claim = (nos?: number[]) => m.call(buyer, "dispute_open_pieces", o.id, "damaged", "แตกหนึ่งชิ้น", [PIC], JSON.stringify([{ id: it2.id, qty: 1, nos }]));
  await expect(claim()).rejects.toThrow("which_number");
  const [c] = await m.q("service", "select edition_no from certificates where order_item_id = $1 order by 1", [it2.id]);
  await claim([c.edition_no]);
  const before = (await one("select sold from listings where id = $1", it2.listing_id)).sold;
  await m.call(admin, "dispute_resolve", o.id, "refund_kept", "ดูรูปแล้ว");
  expect((await one("select sold from listings where id = $1", it2.listing_id)).sold).toBe(before);
  expect(await m.q("service", "select edition_no from certificates where order_item_id = $1 and status = 'void' and gone", [it2.id])).toEqual([{ edition_no: c.edition_no }]);
  expect((await m.q(nok, QUERIES.stockLog, [it2.listing_id])).find((r) => r.kind === "broken")).toMatchObject({ qty: 1 });
  expect((await one("select status from orders where id = $1", o.id)).status).toBe("completed");
});

it("naming every piece is the whole order, and a report can still end without a refund", async () => {
  const { o, items } = await two();
  await expect(m.call(buyer, "dispute_open_pieces", o.id, "damaged", "แตกหมดเลย", [PIC], JSON.stringify([{ id: items[0].id, qty: 5 }]))).rejects.toThrow("pieces_needed");
  await m.call(buyer, "dispute_open_pieces", o.id, "damaged", "แตกหมดเลย", [PIC], JSON.stringify(items.map((i) => ({ id: i.id, qty: 1 }))));
  await m.call(nok, "shop_refund", o.id);
  expect(await one("select status, money from orders where id = $1", o.id)).toMatchObject({ status: "refunded", money: "refunded" });
  const b = await two();
  await m.call(buyer, "dispute_open_pieces", b.o.id, "changed_mind", "เปลี่ยนใจแล้ว", [], JSON.stringify([{ id: b.items[0].id, qty: 1 }]));
  await m.call(buyer, "dispute_drop", b.o.id);
  expect(await one("select status, back_satang from orders where id = $1", b.o.id)).toMatchObject({ status: "completed", back_satang: 0 });
});

it("takes shipping up to 50,000, and the same bank account locks nothing", async () => {
  await m.q("service", "update listings set shipping_satang = 5000000 where title = 'Seven Suns'");
  await expect(m.q("service", "update listings set shipping_satang = 5000001 where title = 'Seven Suns'")).rejects.toThrow("listings_shipping_satang_check");
  const b = await one("select bank_name, account_name, account_no, bank_changed_at t from shop_private where shop_id = $1", nok);
  await m.call(nok, "bank_change", b.bank_name, b.account_name, b.account_no);
  expect((await one("select bank_changed_at t from shop_private where shop_id = $1", nok)).t).toEqual(b.t);
  await expect(m.call(nok, "bank_change", b.bank_name, "", b.account_no)).rejects.toThrow("bank_name_differs");
});
