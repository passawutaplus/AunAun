import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Market } from "../../../api/_market/market.js";
import { WHO } from "../../../api/_market/people.js";
import { QUERIES } from "../../../api/_market/queries.js";
import { seed } from "../../../api/_market/seed.js";

const sql = ["001_market", "002_autopilot", "003_shops_shipping", "004_chat_links", "005_care"].map((f) => readFileSync(resolve(__dirname, `../../../market/sql/${f}.sql`), "utf8")).join("\n");
const { buyer, nok, ton, ploy, admin } = WHO;
const PIC = "/images/market/sample-pack.webp";
let m: Market;
beforeEach(async () => {
  const db = new PGlite();
  await db.exec(sql);
  m = new Market(db);
  await seed(m);
}, 60000);
afterEach(async () => { expect(await m.q("service", "select * from books_check()")).toEqual([]); });

const work = async (title: string) => (await m.q("service", "select * from listings where title = $1", [title]))[0];
const notices = async (who: string) => (await m.q(who, QUERIES.notices)).map((n) => n.kind as string).reverse();
const mails = async () => (await m.q("service", "select n.kind from outbox o join notices n on n.id = (o.data->>'id')::bigint where o.kind = 'notice' order by o.id")).map((r) => r.kind);
const order = async (id: string) => (await m.q("service", "select * from orders where id = $1", [id]))[0];
async function buy(title: string, who = buyer) {
  await m.call(who, "cart_set", (await work(title)).id, 1);
  const c = await m.call(who, "checkout_start", crypto.randomUUID(), "Mina T", "+44 7911 123456", "99 Sukhumvit Bangkok 10110");
  await m.pay(c);
  return (await m.q("service", "select * from orders where checkout_id = $1", [c]))[0];
}
const ship = (o: { id: string; shop_id: string }) => m.call(o.shop_id, "order_ship", o.id, "Flash Express", "TH0123456789", PIC, true);
/** A form as the page sends it, saved over an old listing. */
const save = async (title: string, over: object) => { const l = await work(title); return m.call(l.shop_id, "listing_save", l.id, { ...l, ...over }); };

describe("what people are told", () => {
  it("walks both sides through a sale, in both languages, with a place to go", async () => {
    const o = await buy("Seven Suns");
    await m.call(nok, "order_accept", o.id);
    await ship(o);
    await m.call(nok, "order_track_fix", o.id, "Flash Express", "TH9999999999");
    await m.call(admin, "order_delivered", o.id);
    await m.call(buyer, "order_receive", o.id);
    await m.call(buyer, "review_save", (await m.q("service", "select id from order_items"))[0].id, 5, "สวย");
    await m.skip(168);
    expect(await notices(buyer)).toEqual(["payment.ok", "order.preparing", "shipping.sent", "shipping.fixed", "shipping.delivered", "order.completed"]);
    expect(await notices(nok)).toEqual(["order.new", "shipping.arrived", "wallet.clearing", "review.new", "wallet.in"]);
    expect(await mails()).toEqual(["order.new", "shipping.sent", "shipping.delivered"]);
    const all = [...await m.q(buyer, QUERIES.notices), ...await m.q(nok, QUERIES.notices)];
    for (const n of all) {
      expect(`${n.title}${n.body}${n.title_en}${n.body_en}`).not.toMatch(/[{}]/);
      expect(`${n.title_en} ${n.body_en}`.replace("สวย", "")).not.toMatch(/[ก-ฺเ-๙]/);
      expect(n.path).toMatch(/^\/market\/my/);
    }
    expect(all.find((n) => n.kind === "order.new")!.body).toContain("Seven Suns · SC-1001 ส่งภายใน");
    expect(all.find((n) => n.kind === "wallet.in")!.title).toBe("เงินเข้ากระเป๋า ฿1,241.00");
  });

  it("warns before a deadline and after it, each once", async () => {
    const a = await buy("Quiet Hills");
    for (let d = 0; d < 9; d++) await m.skip(24);
    expect(await notices(nok)).toEqual(["order.new", "order.ship_soon", "order.ship_late"]);
    expect(await notices(buyer)).toEqual(["payment.ok", "order.late"]);
    await ship(a);
    for (let d = 0; d < 5; d++) await m.skip(24);
    await m.call(admin, "order_delivered", a.id);
    for (let d = 0; d < 11; d++) await m.skip(24);
    expect((await notices(buyer)).slice(2)).toEqual(["shipping.sent", "shipping.ask", "shipping.delivered", "order.receive_soon", "order.auto_received", "order.guard_soon", "order.completed"]);
  });

  it("says when a QR ran out, a print sold out, and mails a message left unread for a day", async () => {
    await m.call(buyer, "cart_set", (await work("Night Garden")).id, 2);
    await m.call(buyer, "checkout_start", crypto.randomUUID(), "Mina T", "0812345678", "99 Sukhumvit Bangkok 10110");
    await m.skip(1);
    expect(await notices(buyer)).toEqual(["payment.expired"]);
    await m.q("service", "update listings set edition_total = 1 where title = 'Quiet Hills'");
    await buy("Quiet Hills");
    expect(await notices(nok)).toContain("work.sold_out");
    await m.call(buyer, "message_send", buyer, ton, "ถามหน่อย");
    await m.skip(24); await m.skip(24);
    expect((await mails()).filter((k) => k.startsWith("chat"))).toEqual(["chat.shop"]);
    expect((await m.q(ton, QUERIES.notices))[0]).toMatchObject({ title: "Mina", body: "ถามหน่อย", path: `/market/my-shop/messages/${buyer}` });
  });

  it("lets people switch off tips, not money", async () => {
    await m.call(nok, "prefs_save", ["orders"], ["orders"]);
    await expect(m.call(nok, "prefs_save", ["money"], [])).rejects.toThrow();
    await buy("Seven Suns");
    expect((await m.q(nok, QUERIES.notices))[0]).toMatchObject({ kind: "order.new", push: false });
    expect(await mails()).toEqual([]);
    expect(await m.q(ton, QUERIES.prefs, [nok])).toEqual([]);
  });
});

describe("rules against cheating and mistakes", () => {
  it("keeps the edition as it was once a copy is sold", async () => {
    await save("Seven Suns", { edition_total: 40 });
    await buy("Seven Suns");
    for (const n of [null, 0, 41, 10]) await expect(save("Seven Suns", { edition_total: n || null }), String(n)).rejects.toThrow("edition_locked");
    await save("Seven Suns", { edition_total: 40, title: "Seven Suns II" });
  });

  it("wants the bank account in the name on the ID, one name per shop and one profile per shop", async () => {
    const form = { name: "nok  STUDIO", bio: "", legal_name: "นาย Ploy S", card: PIC, face: PIC, bank: "SCB", account_name: "Ploy S", account_no: "012-345-1234" };
    await expect(m.call(ploy, "shop_apply", form)).rejects.toThrow("shop_name_taken");
    await expect(m.call(ploy, "shop_apply", { ...form, name: "SAMECOR Shop" })).rejects.toThrow("shop_name_taken");
    await expect(m.call(ploy, "shop_apply", { ...form, name: "Ploy", account_name: "Somchai" })).rejects.toThrow("bank_name_differs");
    await expect(m.call(ploy, "shop_apply", { ...form, name: "Ploy", card: "javascript:x" })).rejects.toThrow("photo_wrong");
    await m.call(ploy, "shop_apply", { ...form, name: "Ploy" });
    expect(await m.q(admin, QUERIES.kycOf, [ploy])).toMatchObject([{ legal_name: "นาย Ploy S", account_no: "0123451234" }]);
    for (const who of [buyer, nok]) expect(await m.q(who, "select * from kyc where shop_id = $1", [ploy])).toEqual([]);
    await expect(m.call(nok, "bank_change", "SCB", "Somebody", "0123456789")).rejects.toThrow("bank_name_differs");
    await expect(m.call(nok, "shop_edit", "Ton Press", "", "")).rejects.toThrow("shop_name_taken");
    await m.call(nok, "shop_edit", "Nok Atelier", "ทะเล", "1 ถนนทดสอบ กรุงเทพ");
    await m.call(nok, "shop_profile", "nok");
    await expect(m.call(ton, "shop_profile", "NOK")).rejects.toThrow("profile_taken");
  });

  it("refuses a message made of blanks, takes a photo alone", async () => {
    await expect(m.call(buyer, "message_send", buyer, nok, " \n\u200b\u00a0 ")).rejects.toThrow("message_empty");
    await expect(m.call(buyer, "message_send", buyer, nok, "x", null, "https://bad.example/x.png")).rejects.toThrow("photo_wrong");
    await m.call(buyer, "message_send", buyer, nok, "", null, PIC);
    const [r] = await m.q(nok, QUERIES.thread, [buyer, nok]);
    expect(r).toMatchObject({ body: "", has_photo: true });
    expect(await m.q(nok, QUERIES.photo, [r.id])).toEqual([{ photo: PIC }]);
    expect(await m.q(ton, QUERIES.photo, [r.id])).toEqual([]);
  });

  it("sells an offer to the one buyer it was made for, without a certificate", async () => {
    await expect(m.call(nok, "offer_send", buyer, "Oak frame", 45000, 0)).rejects.toThrow("not_allowed");
    await m.call(buyer, "message_send", buyer, nok, "ใส่กรอบได้ไหม");
    const id = await m.call(nok, "offer_send", buyer, "Oak frame", 45000, 0);
    for (const who of [null, ton]) expect(await m.q(who, QUERIES.work, [id])).toEqual([]);
    expect((await m.q(buyer, QUERIES.shopWindow)).some((l) => l.id === id)).toBe(false);
    await expect(m.call(ton, "cart_set", id, 1)).rejects.toThrow("not_for_sale");
    const o = await buy("Oak frame");
    expect(o.total_satang).toBe(45000);
    expect(await m.q("service", "select * from certificates")).toEqual([]);
  });

  it("counts only what can still be bought in a cart, and clears the rest", async () => {
    for (const t of ["Seven Suns", "Night Garden"]) await m.call(buyer, "cart_set", (await work(t)).id, 1);
    await m.call(nok, "listing_show", (await work("Seven Suns")).id, false);
    expect(await m.q(buyer, QUERIES.cartCount)).toEqual([{ n: 1, gone: 1 }]);
    expect((await m.q(buyer, QUERIES.cart)).length).toBe(1);
    await m.call(buyer, "cart_tidy");
    expect(await m.q(buyer, QUERIES.cartCount)).toEqual([{ n: 1, gone: 0 }]);
  });
});

describe("sending back and refunds", () => {
  it("takes proof, brings the work back, and refunds by itself when the artist has it", async () => {
    const o = await buy("Seven Suns");
    await ship(o);
    await expect(m.call(buyer, "dispute_open", o.id, "damaged", "มุมยับมาก")).rejects.toThrow("photo_needed");
    await m.call(buyer, "dispute_open", o.id, "damaged", "มุมยับมาก", [PIC, PIC]);
    await expect(m.call(buyer, "return_send", o.id, "EMS", "TH123456")).rejects.toThrow("wrong_status");
    await m.call(nok, "dispute_reply", o.id, "ส่งคืนมาได้เลย", [PIC]);
    await expect(m.call(ton, "return_ask", o.id, "1 ถนนทดสอบ กรุงเทพ")).rejects.toThrow("not_found");
    await m.call(nok, "return_ask", o.id, "1 ถนนทดสอบ กรุงเทพ");
    await m.call(buyer, "return_send", o.id, "EMS", "TH123456");
    await m.call(nok, "return_confirm", o.id, true);
    expect(await order(o.id)).toMatchObject({ status: "refunded", money: "refunded" });
    expect((await work("Seven Suns")).sold).toBe(0);
    expect((await notices(nok)).slice(1)).toEqual(["dispute.opened", "return.sent", "dispute.result"]);
    expect((await notices(buyer)).slice(2)).toEqual(["dispute.sent", "dispute.reply", "return.asked", "refund.started", "dispute.result"]);
    // Nothing to transfer to yet: no LINE card until the buyer names an account.
    const line = () => m.q("service", "select 1 from outbox where kind = 'refund'");
    expect((await line()).length).toBe(0);
    await expect(m.call(nok, "refund_to", o.id, "KBank", "Nok", "0123456789")).rejects.toThrow("not_found");
    await m.call(buyer, "refund_to", o.id, "KBank", "Mina T", "0123456789");
    expect((await line()).length).toBe(1);
    expect((await m.call("service", "todo")).refunds[0]).toMatchObject({ bank: "KBank 0123456789 Mina T" });
    // The next refund remembers the account.
    const b = await buy("Quiet Hills");
    await m.call(buyer, "order_cancel", b.id);
    expect((await m.q(buyer, QUERIES.refundOf, [b.id]))[0].to_account).toBe("0123456789");
    expect((await line()).length).toBe(2);
  });

  it("lets the artist refund at once, and nobody else", async () => {
    const o = await buy("Quiet Hills");
    await ship(o);
    await m.call(buyer, "dispute_open", o.id, "not_arrived", "ยังไม่ถึงเลย");
    for (const who of [ton, buyer]) await expect(m.call(who, "shop_refund", o.id)).rejects.toThrow("not_found");
    await m.call(nok, "shop_refund", o.id);
    expect((await order(o.id)).status).toBe("refunded");
    expect((await work("Quiet Hills")).sold).toBe(1);
    await expect(m.call(nok, "shop_refund", o.id)).rejects.toThrow("wrong_status");
  });

  it("shows the wallet order by order, and sales only to us", async () => {
    await buy("Seven Suns");
    expect(await m.q(nok, QUERIES.walletOrders)).toMatchObject([{ works: "Seven Suns", money: "held", net_satang: 124100 }]);
    expect(await m.q(ton, QUERIES.walletOrders)).toEqual([]);
    expect((await m.q(admin, QUERIES.sales))[0].v.today.sales).toBe(137000);
    await expect(m.q(nok, QUERIES.sales)).rejects.toThrow("admin_only");
    for (const f of ["nudge", "dispute_end", "tell", "tell_once", "shop_opened"]) await expect(m.q(buyer, `select has_function_privilege('mkt_user', oid, 'execute') x from pg_proc where proname = '${f}'`)).resolves.toEqual([{ x: false }]);
  });
});
