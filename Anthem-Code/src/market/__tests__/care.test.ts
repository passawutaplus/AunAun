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
const PIC = "/images/market/sample-pack.webp";
let m: Market;
beforeEach(async () => {
  const db = new PGlite();
  await db.exec(sql);
  m = new Market(db);
  await seed(m, true);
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
    await m.call(buyer, "review_save", (await m.q("service", "select id from order_items"))[0].id, 5, 4, 5, "สวย");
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
    expect(await notices(nok)).toEqual(["order.new", "order.ship_soon", "order.ship_today", "order.ship_late"]);
    expect(await notices(buyer)).toEqual(["payment.ok", "order.late"]);
    await ship(a);
    for (let d = 0; d < 5; d++) await m.skip(24);
    await m.call(admin, "order_delivered", a.id);
    for (let d = 0; d < 11; d++) await m.skip(24);
    expect((await notices(buyer)).slice(2)).toEqual(["shipping.sent", "shipping.ask", "shipping.delivered", "order.receive_soon", "order.auto_received", "order.guard_soon", "order.completed"]);
  });

  it("reminds the artist on the calendar day before, never on the day itself as 'tomorrow'", async () => {
    const o = await buy("Quiet Hills");
    const bkk = "(($1::timestamptz at time zone 'Asia/Bangkok')::date - (at at time zone 'Asia/Bangkok')::date) d";
    for (let h = 0; h < 9 * 24; h += 6) await m.skip(6);
    const days = async (kind: string) => (await m.q("service", `select ${bkk} from notices where kind = $2 and order_id = $3`, [(await order(o.id)).ship_by, kind, o.id])).map((r) => r.d);
    expect(await days("order.ship_soon")).toEqual([1]);
    expect(await days("order.ship_today")).toEqual([0]);
  });

  it("tells both sides when we are late to decide, and the artist when we confirm for the buyer", async () => {
    const a = await buy("Seven Suns");
    await ship(a);
    await m.call(admin, "order_delivered", a.id);
    for (let d = 0; d < 8; d++) await m.skip(24);
    expect(await notices(nok)).toContain("order.auto_shop");
    const b = await buy("Quiet Hills");
    await ship(b);
    await m.call(admin, "order_delivered", b.id);
    await m.call(buyer, "dispute_open", b.id, "damaged", "มุมกระดาษยับ", [PIC]);
    await m.call(nok, "dispute_reply", b.id, "แพ็กแน่นแล้ว");
    for (let d = 0; d < 9; d++) await m.skip(24);
    expect((await notices(buyer)).filter((k) => k === "dispute.late")).toHaveLength(1);
    expect(await notices(admin)).toContain("dispute.overdue");
  });

  it("tells who has the works in the cart before a shop goes away, once", async () => {
    await m.call(buyer, "cart_set", (await work("Seven Suns")).id, 1);
    for (let i = 0; i < 2; i++) {
      await m.call(nok, "vacation_set", new Date(Date.now() + 48 * 36e5).toISOString(), 7, "ทะเล");
      if (!i) await m.call(nok, "vacation_end");
    }
    const rows = await m.q(buyer, QUERIES.notices);
    expect(rows.map((n) => n.kind)).toEqual(["cart.vacation"]);
    expect(rows[0].body).toContain("Nok Studio");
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
    expect((await m.q(ton, QUERIES.notices))[0]).toMatchObject({ title: "Mina", body: "ถามหน่อย", path: `/market/my-store/messages/${buyer}` });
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
    await save("Seven Suns", { edition_total: 40, story: "The second wall" });
    await expect(save("Seven Suns", { edition_total: 40, title: "Seven Suns II" })).rejects.toThrow("work_sold_locked");
  });

  it("keeps a work as it is while somebody is paying, and its price once all are sold", async () => {
    await m.call(buyer, "cart_set", (await work("Vessel Study")).id, 1);
    const c = await m.call(buyer, "checkout_start", crypto.randomUUID(), "Mina T", "0812345678", "99 Sukhumvit Bangkok 10110");
    await expect(save("Vessel Study", { title: "Vase" })).rejects.toThrow("work_sold_locked");
    await m.pay(c);
    await expect(save("Vessel Study", { price_satang: 9900 })).rejects.toThrow("work_sold_locked");
  });

  it("puts one copy in the cart: the offer takes the place of the usual price", async () => {
    const l = await work("Low Tide, Morning");
    await m.call(buyer, "message_send", buyer, nok, "ลดได้ไหม");
    await m.call(buyer, "cart_set", l.id, 1);
    await expect(m.call(nok, "offer_send", buyer, "Low Tide", 1100000, null, l.id)).rejects.toThrow("price_missing");
    const offer = await m.call(nok, "offer_send", buyer, "Low Tide", 1100000, 0, l.id);
    await m.call(buyer, "cart_set", offer, 1);
    await m.call(buyer, "cart_set", l.id, 1);
    expect((await m.q(buyer, QUERIES.cart)).map((r) => r.id)).toEqual([offer]);
  });

  it("lets an artist who can't make it keep the spoiled copy off sale", async () => {
    const o = await buy("Vessel Study");
    await m.call(ton, "order_reject", o.id, "เปื้อน", false);
    expect((await work("Vessel Study")).sold).toBe(1);
    await m.call(buyer, "refund_to", o.id, "KBank", "Mina T", "0123457776");
    const [n] = await m.q(buyer, QUERIES.notices);
    expect(n).toMatchObject({ kind: "security.refund", title: "บัญชีรับเงินคืนคือ KBank ••7776" });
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
    await expect(m.call(nok, "shop_edit", "Ton Press", "")).rejects.toThrow("shop_name_taken");
    await m.call(nok, "shop_edit", "Nok Atelier", "ทะเล");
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

describe("orders that go sideways", () => {
  const start = (who: string, total: number | null = null, phone = "0812345678", address = "99 Sukhumvit Bangkok 10110") => m.call(who, "checkout_start", crypto.randomUUID(), "Mina T", phone, address, total);

  it("pays for what can be bought and leaves the rest in the cart", async () => {
    const [suns, hills] = [await work("Seven Suns"), await work("Quiet Hills")];
    for (const l of [suns, hills]) await m.call(buyer, "cart_set", l.id, 1);
    await m.q("service", "update listings set edition_total = 1, sold = 1 where id = $1", [suns.id]);
    await expect(start(buyer, 1)).rejects.toThrow("cart_changed");
    const c = await start(buyer, hills.price_satang + hills.shipping_satang);
    await m.pay(c);
    expect(await m.q("service", "select i.title from order_items i join orders o on o.id = i.order_id where o.checkout_id = $1", [c])).toEqual([{ title: "Quiet Hills" }]);
    expect((await m.q(buyer, QUERIES.cart)).map((l) => l.title)).toEqual(["Seven Suns"]);
  });

  it("wants a Thai address, and lets it be corrected until it ships", async () => {
    await m.call(buyer, "cart_set", (await work("Quiet Hills")).id, 1);
    await expect(start(buyer, null, "812345678")).rejects.toThrow("phone_wrong");
    await expect(start(buyer, null, "0812345678", "10 Downing Street London 99999")).rejects.toThrow("address_thai");
    await m.pay(await start(buyer));
    const [o] = await m.q("service", "select * from orders where paid_at is not null");
    await expect(m.call(ploy, "order_address", o.id, "Mina T", "0812345678", "1 New Road Chiang Mai 50200")).rejects.toThrow("not_found");
    await m.call(buyer, "order_address", o.id, "Mina T", "0812345678", "1 New Road Chiang Mai 50200");
    expect(await m.q(nok, QUERIES.shipTo, [o.id])).toMatchObject([{ address: "1 New Road Chiang Mai 50200" }]);
    await ship(o);
    await expect(m.call(buyer, "order_address", o.id, "Mina T", "0812345678", "2 New Road Chiang Mai 50200")).rejects.toThrow("too_late_for_address");
  });

  it("sells an original once, whether from the shop or through an offer", async () => {
    const vessel = (await m.q("service", "select * from listings where kind = 'original' and status = 'active' order by title limit 1"))[0];
    await m.call(buyer, "message_send", buyer, vessel.shop_id, "ใส่กรอบได้ไหม");
    const offer = await m.call(vessel.shop_id, "offer_send", buyer, `${vessel.title}, framed`, 500000, 10000, vessel.id);
    await m.call(buyer, "cart_set", offer, 1);
    await m.pay(await start(buyer));
    expect(await work(vessel.title)).toMatchObject({ sold: 1 });
    await m.call(ploy, "cart_set", vessel.id, 1).catch(() => undefined);
    await expect(start(ploy)).rejects.toThrow(/sold_out|cart_empty/);
  });

  it("lets both sides add to a report, and only them", async () => {
    const o = await buy("Seven Suns");
    await ship(o); await m.call(admin, "order_delivered", o.id);
    await m.call(buyer, "dispute_open", o.id, "damaged", "มุมยับ", [PIC]);
    await m.call(buyer, "dispute_add", o.id, "อีกมุมก็ยับ", [PIC]);
    await m.call(nok, "dispute_add", o.id, "ขอดูกล่องหน่อย", []);
    await expect(m.call(ploy, "dispute_add", o.id, "hello", [])).rejects.toThrow("wrong_status");
    expect((await m.q(admin, QUERIES.disputeOf, [o.id]))[0].more.map((x: { by: string }) => x.by)).toEqual(["buyer", "shop"]);
  });

  it("opens a conversation to our team only while it is reported", async () => {
    await m.call(buyer, "message_send", buyer, nok, "ราคาเท่าไหร่");
    await m.call(nok, "message_send", buyer, nok, "โอนตรงมาเลย");
    expect(await m.q(admin, QUERIES.thread, [buyer, nok])).toEqual([]);
    await expect(m.call(ploy, "chat_report", buyer, nok, "nosy")).rejects.toThrow("not_allowed");
    await m.call(buyer, "chat_report", buyer, nok, "ให้โอนนอกระบบ");
    expect(await m.q(admin, QUERIES.thread, [buyer, nok])).toHaveLength(2);
    const [r] = await m.q(admin, QUERIES.chatReports);
    expect(r).toMatchObject({ buyer: "Mina", note: "ให้โอนนอกระบบ" });
    expect(await m.q(nok, QUERIES.chatReports)).toEqual([]);
    expect(await m.q(buyer, QUERIES.myReport, [buyer, nok, buyer])).toHaveLength(1);
    expect(await m.q(nok, QUERIES.myReport, [buyer, nok, buyer])).toEqual([]);
    await expect(m.call(admin, "chat_report_close", r.id, "")).rejects.toThrow("reason_needed");
    await m.call(admin, "chat_report_close", r.id, "เตือนร้านแล้ว");
    expect((await notices(buyer)).slice(-2)).toEqual(["chat.reported", "chat.report_done"]);
    expect(await m.q(admin, QUERIES.thread, [buyer, nok])).toEqual([]);
  });

  it("lets our team stop a stuck order, with a reason, and never uses a bank reference twice", async () => {
    const [a, b] = [await buy("Quiet Hills"), await buy("Seven Suns")];
    await expect(m.call(nok, "order_stop", a.id, "no")).rejects.toThrow();
    await expect(m.call(admin, "order_stop", a.id, " ")).rejects.toThrow("reason_needed");
    for (const o of [a, b]) await m.call(admin, "order_stop", o.id, "ศิลปินติดต่อไม่ได้");
    await m.call(buyer, "refund_to", a.id, "SCB", "Mina T", "0123456789");
    const [x, y] = await m.q("service", "select id from refunds order by created_at");
    await m.call(admin, "refund_sent", x.id, "REF123456");
    await expect(m.call(admin, "refund_sent", y.id, "REF123456")).rejects.toThrow("reference_used");
  });

  it("pauses a shop with a reason it can read, and gives a removed work back hidden", async () => {
    await expect(m.call(admin, "shop_suspend", nok, true, "")).rejects.toThrow("reason_needed");
    await m.call(admin, "shop_suspend", nok, true, "ขายงานคนอื่น");
    expect((await m.q(nok, QUERIES.shop, [nok]))[0]).toMatchObject({ status: "suspended", review_note: "ขายงานคนอื่น" });
    expect((await m.q(nok, QUERIES.notices))[0]).toMatchObject({ kind: expect.stringMatching(/^security/) });
    await m.call(admin, "shop_suspend", nok, false);
    const l = await work("Quiet Hills");
    await m.call(admin, "listing_remove", l.id, "รูปไม่ใช่ของร้าน");
    expect((await m.q(admin, QUERIES.removedWorks, [nok])).map((x) => x.title)).toEqual(["Quiet Hills"]);
    await m.call(admin, "listing_restore", l.id);
    expect(await work("Quiet Hills")).toMatchObject({ status: "hidden" });
  });
});
