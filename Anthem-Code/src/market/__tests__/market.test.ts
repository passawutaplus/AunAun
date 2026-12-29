import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Market } from "../../../api/_market/market.js";
import { WHO } from "../../../api/_market/people.js";
import { QUERIES } from "../../../api/_market/queries.js";
import { seed } from "../../../api/_market/seed.js";
import { shipping } from "../cart";

const sql = ["001_market", "002_autopilot", "003_shops_shipping", "004_chat_links", "005_care", "006_social", "007_translate", "008_part_refund", "009_pay", "010_stock", "011_specs", "012_addresses", "013_reviews", "014_after_bots", "015_options"].map((f) => readFileSync(resolve(__dirname, `../../../market/sql/${f}.sql`), "utf8")).join("\n");
const { buyer, nok, ton, ploy, admin } = WHO;
let m: Market;
beforeEach(async () => {
  const db = new PGlite();
  await db.exec(sql);
  m = new Market(db);
  await seed(m, true);
}, 60000);
// Whatever a test did, the books must still add up.
afterEach(async () => {
  expect(await m.q("service", "select * from books_check()")).toEqual([]);
});

const PIC = "/images/market/sample-pack.webp";
const FORM = { name: "Ploy", bio: "", legal_name: "Ploy", card: PIC, face: PIC, bank: "KBank", account_name: "Ploy", account_no: "0123451234" };
const uuid = () => crypto.randomUUID();
const work = async (title: string) => (await m.q("service", "select * from listings where title = $1", [title]))[0];
const add = async (title: string, qty = 1, who = buyer) => m.call(who, "cart_set", (await work(title)).id, qty);
const start = (who = buyer, req = uuid()) => m.call<string>(who, "checkout_start", req, "Mina T", "0812345678", "99 Sukhumvit Bangkok 10110");
const orders = (c: string) => m.q("service", "select o.*, s.name from orders o join shops s on s.id = o.shop_id where checkout_id = $1 order by s.name, digital", [c]);
const order = async (id: string) => (await m.q("service", "select * from orders where id = $1", [id]))[0];
const wallet = async (who: string) => (await m.q(who, "select * from wallet()"))[0];
const bal = (a: string) => m.call<number>("service", "balance", a, null);
async function buy(...titles: string[]) {
  for (const t of titles) await add(t);
  const c = await start();
  await m.pay(c);
  return orders(c);
}
async function shipped(title: string) {
  const [o] = await buy(title);
  await m.call(o.shop_id, "order_accept", o.id);
  await m.call(o.shop_id, "order_ship", o.id, "Flash", "TH12345", "pack.jpg", true);
  return o;
}

describe("messages and links to the main site", () => {
  const say = (from: string, b: string, s: string, text: string, listing: string | null = null) => m.call(from, "message_send", b, s, text, listing);
  it("lets a buyer ask and the shop answer, with one unread notice per conversation", async () => {
    await say(buyer, buyer, nok, "ใส่กรอบได้ไหม", (await work("Seven Suns")).id);
    await say(buyer, buyer, nok, "ขอสีเข้ม");
    const mine = await m.q(nok, "select kind, body from notices where from_id = $1", [buyer]);
    expect(mine).toEqual([{ kind: "chat.shop", body: "ขอสีเข้ม" }]);
    expect((await m.q(nok, QUERIES.threads, [nok, false])).map((t) => [t.name, t.unread])).toEqual([["Mina", 2]]);
    await say(nok, buyer, nok, "ได้ครับ");
    await m.call(nok, "messages_read", buyer, nok);
    expect((await m.q(nok, QUERIES.unreadChats, [nok, false]))[0].n).toBe(0);
    expect((await m.q(buyer, QUERIES.unreadChats, [buyer, true]))[0].n).toBe(1);
    expect((await m.q(buyer, QUERIES.thread, [buyer, nok])).map((r) => [r.body, r.title])).toEqual([["ได้ครับ", null], ["ขอสีเข้ม", null], ["ใส่กรอบได้ไหม", "Seven Suns"]]);
  });
  it("keeps strangers, other people's names and empty messages out", async () => {
    await expect(say(nok, buyer, nok, "ซื้อไหม")).rejects.toThrow("not_allowed");
    await expect(say(ton, buyer, nok, "x")).rejects.toThrow("not_allowed");
    await expect(say(buyer, buyer, ploy, "x")).rejects.toThrow("not_found");
    await expect(say(nok, nok, nok, "x")).rejects.toThrow("not_allowed");
    await expect(say(buyer, buyer, nok, "  ")).rejects.toThrow("message_empty");
    await say(buyer, buyer, nok, "สวัสดี");
    for (const who of [ton, admin]) expect(await m.q(who, QUERIES.thread, [buyer, nok])).toEqual([]);
    await expect(m.q(null, QUERIES.thread, [buyer, nok])).rejects.toThrow("permission denied");
    await expect(m.call(ton, "messages_read", buyer, nok)).rejects.toThrow("not_allowed");
    await expect(m.q(buyer, "insert into messages (buyer_id, shop_id, sender, body, at) values ($1, $2, $1, 'x', now())", [buyer, nok])).rejects.toThrow("permission denied");
    for (let i = 0; i < 19; i++) await say(buyer, buyer, nok, `${i}`);
    await expect(say(buyer, buyer, nok, "อีกข้อความ")).rejects.toThrow("slow_down");
  });
  it("lets a shop write to its buyer, and our team read it once a problem is reported", async () => {
    const o = await shipped("Quiet Hills");
    await say(nok, buyer, nok, "ส่งแล้วนะครับ");
    expect(await m.q(admin, QUERIES.thread, [buyer, nok])).toEqual([]);
    await m.call(buyer, "dispute_open", o.id, "damaged", "มุมกระดาษยับมา", [PIC]);
    expect((await m.q(admin, QUERIES.thread, [buyer, nok])).length).toBe(1);
  });
  it("ties a listing to a post and a shop to a profile, only by their owner", async () => {
    const id = (await work("Seven Suns")).id, post = "0a1b2c3d-0000-4000-8000-00000000abcd";
    await m.call(nok, "listing_post", id, post);
    await m.call(nok, "shop_profile", "@Nok.Studio");
    expect((await m.q(null, QUERIES.forPost, [post])).map((l) => [l.title, l.profile])).toEqual([["Seven Suns", "Nok.Studio"]]);
    expect((await m.q(null, QUERIES.shopOfProfile, ["nok.studio"])).map((s) => [s.name, s.works])).toEqual([["Nok Studio", 4]]);
    expect(await m.q(null, QUERIES.shopOfProfile, [""])).toEqual([]);
    await expect(m.call(ton, "listing_post", id, post)).rejects.toThrow("not_found");
    await expect(m.call(nok, "listing_post", id, "javascript:alert(1)")).rejects.toThrow("post_link");
    await expect(m.call(nok, "shop_profile", "a/../b")).rejects.toThrow("profile_handle");
  });
});

describe("cart and checkout", () => {
  it("splits one payment into one order per artist, files apart from parcels", async () => {
    for (const t of ["Seven Suns", "Quiet Hills", "Paper Grain Pack", "Night Garden"]) await add(t);
    const c = await start();
    const os = await orders(c);
    expect(os.map((o) => [o.name, o.digital, o.goods_satang, o.shipping_satang, o.commission_satang, o.net_satang])).toEqual([
      ["Nok Studio", false, 198000, 9500, 19800, 187700],
      ["Nok Studio", true, 19000, 0, 1900, 17100],
      ["Ton Press", false, 240000, 12000, 24000, 228000],
    ]);
    const [co] = await m.q("service", "select total_satang from checkouts where id = $1", [c]);
    expect(co.total_satang).toBe(478500);
  });

  it("charges shipping by the piece, one full price per parcel, and the page counts the same", async () => {
    for (const [title, qty] of [["Low Tide, Morning", 1], ["Seven Suns", 3], ["Quiet Hills", 2], ["Paper Grain Pack", 1], ["Vessel Study", 1], ["Night Garden", 2]] as const) await add(title, qty);
    const page = shipping(await m.q(buyer, QUERIES.cart));
    const c = await start();
    const items = await m.q("service", "select i.listing_id, i.title, i.shipping_satang, i.weight_g from order_items i join orders o on o.id = i.order_id where o.checkout_id = $1", [c]);
    const ship = Object.fromEntries(items.map((i) => [i.title, i.shipping_satang / 100]));
    // Nok: the canvas pays 350 in full, the rest their extra-piece price. Ton: 150 in full, then 2 × 30.
    expect(ship).toEqual({ "Low Tide, Morning": 350, "Seven Suns": 60, "Quiet Hills": 30, "Paper Grain Pack": 0, "Vessel Study": 150, "Night Garden": 60 });
    for (const i of items) expect(page.get(i.listing_id) ?? 0).toBe(i.shipping_satang);
    const os = await orders(c);
    for (const o of os) expect(o.commission_satang).toBe(Math.round(o.goods_satang / 10));
    expect(os.reduce((n, o) => n + o.shipping_satang, 0)).toBe(65000);
    expect(items.find((i) => i.title === "Low Tide, Morning")!.weight_g).toBe(4200);
  });

  it("asks full shipping for every piece when the artist gives no extra-piece price", async () => {
    const l = await work("Seven Suns");
    const save = (p: object) => m.call(nok, "listing_save", l.id, { ...l, ...p });
    await expect(save({ shipping_extra_satang: 9000 })).rejects.toThrow("extra_too_high");
    await expect(save({ weight_g: 0 })).rejects.toThrow("weight_range");
    await save({ shipping_extra_satang: null });
    await add("Seven Suns", 2);
    expect((await orders(await start()))[0].shipping_satang).toBe(16000);
  });

  it("holds the only copy for one buyer and frees it when time is up", async () => {
    await add("Vessel Study");
    await add("Vessel Study", 1, ploy);
    await start();
    await expect(start(ploy)).rejects.toThrow("sold_out");
    await m.skip(1);
    await start(ploy);
  });

  it("answers a repeated tap with the same checkout, and a new one replaces the old", async () => {
    await add("Vessel Study");
    const req = uuid();
    const a = await start(buyer, req);
    expect(await start(buyer, req)).toBe(a);
    const b = await start();
    expect(b).not.toBe(a);
    expect((await work("Vessel Study")).reserved).toBe(1);
  });

  it("counts a payment once, refuses a wrong amount, flags a second payment", async () => {
    await add("Seven Suns");
    const c = await start();
    await expect(m.q("service", "select payment_succeeded('e0', $1, 'pi', 100, 'thb', 0, now())", [c])).rejects.toThrow("amount_mismatch");
    expect(await m.pay(c, "e1", "pi1")).toBe("paid");
    expect(await m.pay(c, "e1", "pi1")).toBe("seen");
    expect(await m.pay(c, "e2", "pi1")).toBe("already_paid");
    expect(await m.pay(c, "e3", "pi2")).toBe("double_payment");
    expect((await work("Seven Suns")).sold).toBe(1);
    expect(await m.q(buyer, "select * from cart_items")).toEqual([]);
  });

  it("refunds only the part that sold out when a payment comes late", async () => {
    await add("Vessel Study");
    await add("Seven Suns");
    const late = await start();
    await m.skip(1);
    await add("Vessel Study", 1, ploy);
    await m.pay(await start(ploy));
    expect(await m.pay(late)).toBe("paid_late_part_refunded");
    expect((await orders(late)).map((o) => o.status)).toEqual(["paid", "refunded"]);
    expect((await work("Vessel Study")).sold).toBe(1);
  });

  it("asks for an address for parcels but not for files", async () => {
    await add("Paper Grain Pack");
    await m.call(buyer, "checkout_start", uuid(), "", "", "");
    await add("Seven Suns");
    await expect(m.call(buyer, "checkout_start", uuid(), "", "", "")).rejects.toThrow("address_needed");
  });
});

describe("from payment to the artist's bank", () => {
  it("runs the whole way: receive, clear, withdraw, transfer", async () => {
    const o = await shipped("Low Tide, Morning");
    expect(await wallet(nok)).toMatchObject({ held: 1160000, clearing: 0, available: 0 });
    await m.call("service", "order_delivered", o.id);
    await m.call(buyer, "order_receive", o.id);
    expect(await wallet(nok)).toMatchObject({ held: 0, clearing: 1160000, available: 0 });
    await expect(m.call(nok, "payout_request", 1160000, uuid())).rejects.toThrow("payout_too_much");
    await m.skip(24 * 7);
    expect(await wallet(nok)).toMatchObject({ clearing: 0, available: 1160000 });
    const p = await m.call(nok, "payout_request", 1160000, uuid());
    await expect(m.call(nok, "payout_request", 50000, uuid())).rejects.toThrow("payout_too_much");
    await m.call(admin, "payout_close", p, true, "KB-0001");
    await expect(m.call(admin, "payout_close", p, true, "KB-0001")).rejects.toThrow("wrong_status");
    expect(await wallet(nok)).toMatchObject({ available: 0, pending: 0, paid: 1160000 });
    expect(await bal("commission")).toBe(-125000);
  });

  it("receives by itself after 7 days, then waits 3 more", async () => {
    const o = await shipped("Seven Suns");
    await m.skip(24 * 9);
    expect((await order(o.id)).status).toBe("shipped");
    await m.skip(24 * 2); // nobody told us it arrived: 10 days after shipping it counts as delivered
    expect(await order(o.id)).toMatchObject({ status: "delivered", money: "held" });
    await m.skip(24 * 7);
    expect(await order(o.id)).toMatchObject({ status: "received", received_by: "auto", money: "held" });
    await m.skip(24 * 3);
    expect(await order(o.id)).toMatchObject({ status: "completed", money: "released" });
  });

  it("asks for a packing photo and insurance above 1,000 baht", async () => {
    const [o] = await buy("Seven Suns");
    await expect(m.call(nok, "order_ship", o.id, "Flash", "TH12345", "", false)).rejects.toThrow("proof_needed");
    const [cheap] = await buy("Quiet Hills");
    await m.call(nok, "order_ship", cheap.id, "Flash", "TH12345", "", false);
  });

  it("gives files at once and releases after the guard days", async () => {
    const [o] = await buy("Paper Grain Pack");
    const [i] = await m.q("service", "select id from order_items where order_id = $1", [o.id]);
    expect(await m.call(buyer, "file_for", i.id)).toBe("paper-grain-pack.zip");
    await expect(m.call(ploy, "file_for", i.id)).rejects.toThrow("not_found");
    await m.skip(24 * 7);
    expect((await order(o.id)).money).toBe("released");
  });

  it("stops withdrawals for 72 hours after the bank account changes", async () => {
    const o = await shipped("Seven Suns");
    await m.call(buyer, "order_receive", o.id);
    await m.skip(24 * 7);
    await m.call(nok, "bank_change", "SCB", "Nok Studio", "0123451111");
    await expect(m.call(nok, "payout_request", 50000, uuid())).rejects.toThrow("bank_just_changed");
    await m.skip(73);
    await expect(m.call(nok, "payout_request", 40000, uuid())).rejects.toThrow("payout_minimum");
    await m.call(nok, "payout_request", 50000, uuid());
  });
});

describe("when things go wrong", () => {
  it("refunds a rejected order and puts the work back on sale", async () => {
    const [o] = await buy("Vessel Study");
    await m.call(ton, "order_reject", o.id, "กรอบแตก");
    expect((await work("Vessel Study")).sold).toBe(0);
    const [r] = await m.q(admin, "select * from refunds");
    expect(r.amount_satang).toBe(495000);
    await m.call(admin, "refund_sent", r.id, "KB-9999");
    expect(await bal("bank")).toBe(1000000 - 495000); // the reserve pays until Stripe clears
    await buy("Vessel Study");
  });

  it("freezes the money during a dispute, refund or release", async () => {
    const a = await shipped("Seven Suns");
    await m.call("service", "order_delivered", a.id);
    await m.call(buyer, "dispute_open", a.id, "damaged", "มุมกระดาษยับ", [PIC]);
    await m.skip(24 * 60);
    expect((await order(a.id)).money).toBe("held");
    await m.call(nok, "dispute_reply", a.id, "แพ็กแน่นแล้ว");
    await m.call(admin, "dispute_resolve", a.id, "refund_kept", "ขนส่งทำยับ คืนเต็มจำนวน");
    expect(await order(a.id)).toMatchObject({ status: "refunded", money: "refunded" });
    expect((await work("Seven Suns")).sold).toBe(1);

    const b = await shipped("Night Garden");
    await m.call(buyer, "dispute_open", b.id, "changed_mind", "เปลี่ยนใจแล้ว");
    await m.call(admin, "dispute_resolve", b.id, "release", "ตกลงกันได้แล้ว");
    expect((await order(b.id)).status).toBe("completed");
  });

  it("lets the buyer cancel before packing or when the artist is late, not in between", async () => {
    const [o] = await buy("Quiet Hills");
    await m.call(nok, "order_accept", o.id);
    await expect(m.call(buyer, "order_cancel", o.id)).rejects.toThrow("too_late_to_cancel");
    await m.skip(24 * 8);
    await m.call(buyer, "order_cancel", o.id);
    expect((await order(o.id)).status).toBe("cancelled");
  });

  it("does not allow a report once the order is finished", async () => {
    const o = await shipped("Seven Suns");
    await m.call(buyer, "order_receive", o.id);
    await expect(m.call(buyer, "dispute_open", o.id, "damaged", "ของแตกมา", [PIC])).rejects.toThrow("too_late_to_report");
  });
});

describe("vacation", () => {
  const inHours = async (h: number) => (await m.q<{ t: Date }>("service", "select clock() + make_interval(hours => $1) t", [h]))[0].t;
  it("needs 24 hours, stops new sales, keeps old orders, ends by itself", async () => {
    const [o] = await buy("Seven Suns");
    await expect(m.call(nok, "vacation_set", await inHours(2), 10, "")).rejects.toThrow("vacation_notice");
    await expect(m.call(nok, "vacation_set", await inHours(24), 31, "")).rejects.toThrow("vacation_too_long");
    await m.call(nok, "vacation_set", await inHours(24), 10, "ไปทะเล");
    await add("Quiet Hills");
    await m.call(buyer, "checkout_cancel", await start());
    await m.skip(25);
    await expect(start()).rejects.toThrow("shop_on_vacation");
    await m.call(nok, "order_ship", o.id, "Flash", "TH12345", "p.jpg", true);
    await m.skip(24 * 10);
    await start();
  });
  it("stops at 60 days a year", async () => {
    for (let i = 0; i < 2; i++) {
      await m.call(nok, "vacation_set", await inHours(24), 30, "");
      await m.skip(24 * 32);
    }
    await expect(m.call(nok, "vacation_set", await inHours(24), 1, "")).rejects.toThrow("vacation_year_limit");
  });
});

describe("certificates", () => {
  it("numbers each copy, valid only once the order is finished, number free again after a refund", async () => {
    await add("Seven Suns", 2);
    const c = await start();
    await m.pay(c);
    const [o] = await orders(c);
    const certs = () => m.q("service", "select edition_no, status, code from certificates order by issued_at nulls last, edition_no");
    expect((await certs()).map((x) => [x.edition_no, x.status])).toEqual([[1, "reserved"], [2, "reserved"]]);
    await m.call(nok, "order_reject", o.id, "พิมพ์เสีย");
    const p = await shipped("Seven Suns");
    await m.call(buyer, "order_receive", p.id);
    const good = (await certs()).find((x) => x.status === "valid")!;
    expect(good.edition_no).toBe(1);
    expect((await m.q(null, "select * from certificate_find($1)", [good.code.toLowerCase()]))[0]).toMatchObject({ title: "Seven Suns", artist: "Nok Studio", status: "valid" });
  });
});

describe("who can do what", () => {
  it("keeps other people out", async () => {
    const [o] = await buy("Seven Suns");
    for (const t of ["orders", "order_items", "checkouts", "certificates", "shop_private", "ledger", "audit"])
      expect(await m.q(ploy, `select * from ${t}`), t).toEqual([]);
    for (const t of ["orders", "checkouts", "shop_private", "ledger"]) await expect(m.q(null, `select * from ${t}`), t).rejects.toThrow("permission denied");
    await expect(m.q(ploy, "select file_name from listings")).rejects.toThrow("permission denied");
    expect(await m.q(ton, "select * from orders")).toEqual([]);
    expect(await m.q(ton, "select * from ship_to($1)", [o.id])).toEqual([]);
    expect(await m.q(nok, "select * from checkouts")).toEqual([]);
    expect((await m.q(nok, "select * from ship_to($1)", [o.id]))[0].phone).toBe("0812345678");
    await expect(m.call(ton, "order_accept", o.id)).rejects.toThrow("not_found");
    await expect(m.call(ploy, "order_receive", o.id)).rejects.toThrow("not_found");
  });

  it("lets nobody write money or status directly", async () => {
    const [o] = await buy("Seven Suns");
    for (const who of [buyer, nok, admin]) {
      await expect(m.q(who, "update orders set status = 'completed' where id = $1", [o.id])).rejects.toThrow("permission denied");
      await expect(m.q(who, "update listings set price_satang = 2000")).rejects.toThrow("permission denied");
      for (const f of ["tick()", "clock_skip(99)", `order_finish('${o.id}')`, `order_refund('${o.id}','refunded','x',true)`, "post('x',null,null,'[]')", "balance('bank',null)"])
        await expect(m.q(who, `select ${f}`), f).rejects.toThrow("permission denied");
    }
    for (const f of ["books_check()", `payout_close('${uuid()}',true,'xxxx')`, "reserve_add(100)", `dispute_resolve('${o.id}','release','xxx')`, `order_delivered('${o.id}')`])
      await expect(m.q(nok, `select ${f}`), f).rejects.toThrow("admin_only");
  });

  it("lets any member apply, and opens the shop only when we approve", async () => {
    const apply = (who: string | null) => m.call(who, "shop_apply", { ...FORM, name: "Ploy Ceramics" });
    const add = () => m.call(ploy, "listing_save", null, { kind: "print", title: "A", size: "A4", price_satang: 50000, edition_total: 3 });
    const shop = async () => (await m.q(ploy, "select status, review_note from shops where id = $1", [ploy]))[0];
    await expect(apply(null)).rejects.toThrow();
    await expect(apply(admin)).rejects.toThrow("not_allowed");
    await expect(add()).rejects.toThrow("shop_not_approved");
    await apply(ploy);
    await expect(apply(ploy)).rejects.toThrow("wrong_status");
    await expect(add()).rejects.toThrow("shop_not_approved");
    await expect(m.call(ploy, "shop_decide", ploy, true, "")).rejects.toThrow();
    await m.call(admin, "shop_decide", ploy, false, "ชื่อบัญชีไม่ตรง");
    expect(await shop()).toEqual({ status: "invited", review_note: "ชื่อบัญชีไม่ตรง" });
    await apply(ploy);
    await m.call(admin, "shop_decide", ploy, true, "");
    expect(await shop()).toEqual({ status: "approved", review_note: "" });
    await add();
    // Without a shop: buying works all the same.
    await buy("Quiet Hills");
  });

  it("shows a guest the works but neither a cart nor a checkout", async () => {
    const l = await work("Seven Suns");
    expect(await m.q(null, QUERIES.cartGuest, [[l.id]])).toHaveLength(1);
    await expect(m.call(null, "cart_set", l.id, 1)).rejects.toThrow();
    await expect(m.call(null, "checkout_start", uuid(), "Mina T", "0812345678", "99 Sukhumvit Bangkok 10110")).rejects.toThrow();
  });
});
