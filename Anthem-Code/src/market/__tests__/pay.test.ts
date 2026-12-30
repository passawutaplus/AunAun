import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Market } from "../../../api/_market/market.js";
import { WHO } from "../../../api/_market/people.js";
import { QUERIES } from "../../../api/_market/queries.js";
import { seed } from "../../../api/_market/seed.js";
import { cardPage, refundCards, syncOne } from "../../../api/_market/stripe.js";

const sql = ["001_market", "002_autopilot", "003_shops_shipping", "004_chat_links", "005_care", "006_social", "007_translate", "008_part_refund", "009_pay", "010_stock", "011_specs", "012_addresses", "013_reviews", "014_after_bots", "015_options"].map((f) => readFileSync(resolve(__dirname, `../../../market/sql/${f}.sql`), "utf8")).join("\n");
const { buyer, nok, ton, ploy, admin } = WHO;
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
const quote = async (goods: number, ship: number, method: string, code = "", who = buyer) => (await m.q(who, QUERIES.billQuote, [goods, ship, method, code]))[0];
async function start(titles: string[], method = "qr", code = "", who = buyer) {
  let goods = 0;
  for (const t of titles) { const l = await one("select id, price_satang from listings where title = $1", t); goods += l.price_satang; await m.call(who, "cart_set", l.id, 1); }
  const ship = (await one("select coalesce(sum(ship), 0)::int n from cart_shipping($1)", who)).n;
  return m.call(who, "checkout_pay", crypto.randomUUID(), "Mina T", "+44 7911 123456", "99 Sukhumvit Bangkok 10110", (await quote(goods, ship, method, code, who)).total, method, code);
}
const orders = (c: string) => m.q("service", "select * from orders where checkout_id = $1 order by no", [c]);
const account = async (a: string) => (await one("select coalesce(sum(amount_satang), 0)::int n from ledger where account = $1", a)).n;
/** Bought and finished; what the artist can withdraw and what is left for us. */
async function through(c: string) {
  await m.pay(c);
  for (const o of await orders(c)) {
    await m.call(o.shop_id, "order_ship", o.id, "Flash Express", "TH0123456789", PIC, true);
    await m.call(admin, "order_delivered", o.id);
    await m.call(buyer, "order_receive", o.id);
  }
  await m.skip(200);
  return { artist: -(await account("seller_available")), ours: -(await account("commission")) - (await account("psp_fee")) - (await account("promo")) };
}

describe("PromptPay is free, a card pays the difference", () => {
  it("leaves the artist and us the same either way", async () => {
    expect(await quote(129000, 8000, "qr")).toMatchObject({ fee: 2419, help: 2419, total: 137000 });
    expect(await quote(129000, 8000, "card")).toMatchObject({ fee: 6583, help: 2419, total: 141164 });
    const qr = await through(await start(["Seven Suns"]));
    expect(qr).toEqual({ artist: 124100, ours: 10481 });
    const both = await through(await start(["Seven Suns"], "card"));
    expect({ artist: both.artist - qr.artist, ours: both.ours - qr.ours }).toEqual(qr);
  });

  it("is on until the artist turns it off, and one shop without cards keeps the whole cart to PromptPay", async () => {
    expect((await one("select bool_and(card) v from shops")).v).toBe(true);
    await m.call(ton, "shop_card", false);
    await expect(start(["Seven Suns", "Bangkok Grid No. 4"], "card")).rejects.toThrow("card_off");
    await start(["Seven Suns", "Bangkok Grid No. 4"], "qr");
    await expect(m.call(ploy, "shop_card", false)).rejects.toThrow();
  });

  it("sends a full refund back to the card by itself, fee included, and asks nobody for a bank account", async () => {
    const c = await start(["Seven Suns"], "card");
    await m.pay(c);
    const [o] = await orders(c);
    await m.call(buyer, "order_cancel", o.id);
    expect(await one("select amount_satang, to_card from refunds")).toEqual({ amount_satang: 141164, to_card: true });
    expect((await one("select jsonb_array_length(todo()->'refunds') n")).n).toBe(0);
    await expect(m.call(buyer, "refund_to", o.id, "KBank", "Mina T", "1234567890")).rejects.toThrow("wrong_status");
    await expect(m.call(admin, "refund_sent", (await one("select id from refunds")).id, "REF1234")).rejects.toThrow("wrong_status");
    await refundCards(m, null);
    expect((await one("select status from refunds")).status).toBe("sent");
    await m.skip(200); // Stripe settles without that money
    expect(await account("psp")).toBe(0);
    const said = (await m.q(buyer, QUERIES.notices)).map((n) => n.title_en);
    expect(said).toContain("We are refunding ฿1,411.64 to your card");
    expect(await m.q(buyer, QUERIES.notices).then((n) => n.map((x) => x.kind))).not.toContain("refund.need_account");
  });

  it("gives part of it back to the card too", async () => {
    const c = await start(["Seven Suns"], "card");
    await m.pay(c);
    const [o] = await orders(c);
    await m.call(nok, "order_ship", o.id, "Flash Express", "TH0123456789", PIC, true);
    await m.call(buyer, "part_ask", o.id, 30, JSON.stringify([{ id: (await one("select id from order_items")).id, qty: 1 }]), "มุมขวาบนยับ", [PIC, PIC, PIC]);
    await m.call(nok, "part_answer", o.id, "accept");
    await refundCards(m, null);
    expect(await one("select amount_satang, status from refunds")).toEqual({ amount_satang: 38700, status: "sent" });
    await m.skip(200);
    expect(-(await account("seller_available"))).toBe(89270);
  });
});

describe("shipping codes", () => {
  it("take a set amount off the shipping, out of our share", async () => {
    const c = await start(["Seven Suns"], "qr", "ship30");
    expect((await one("select total_satang, code from checkouts where id = $1", c))).toEqual({ total_satang: 134000, code: "SHIP30" });
    const r = await through(c);
    expect(r.artist).toBe(124100); // the same as without a code
    expect(r.ours).toBe(12900 - 3000 - 2366);
  });

  it("never take off more than the shipping, and say why they don't work", async () => {
    await m.call(admin, "code_save", "BIG", 50000, 0, null, null);
    expect(await quote(129000, 8000, "qr", "BIG")).toMatchObject({ off: 8000, total: 129000 });
    await expect(m.call(admin, "code_save", "BIG", 100, 0, null, null)).rejects.toThrow("code_exists");
    await m.call(admin, "code_save", "BIG", 50000, 0, null, null, true);
    expect(await quote(29000, 5000, "qr", "SHIP30")).toMatchObject({ wrong: "code_minimum", need: 50000 });
    expect((await quote(129000, 0, "qr", "SHIP30")).wrong).toBe("code_no_shipping");
    expect((await quote(129000, 8000, "qr", "NOPE")).wrong).toBe("code_unknown");
    await expect(start(["Seven Suns"], "qr", "NOPE")).rejects.toThrow("code_unknown");
  });

  it("work once per member, up to a number of times, until we stop them", async () => {
    await m.call(admin, "code_save", "ONE", 2000, 0, 1, null);
    await start(["Seven Suns"], "qr", "ONE"); // waiting to be paid: it holds the code
    expect((await quote(129000, 8000, "qr", "ONE", ploy)).wrong).toBe("code_gone");
    await m.pay(await start(["Seven Suns"], "qr", "ONE"));
    expect((await quote(129000, 8000, "qr", "ONE")).wrong).toBe("code_used");
    await m.call(admin, "code_stop", "SHIP20");
    expect((await quote(129000, 8000, "qr", "SHIP20")).wrong).toBe("code_unknown");
    await expect(m.call(buyer, "code_save", "MINE", 9000, 0, null, null)).rejects.toThrow();
    expect(await m.q(buyer, "select * from codes")).toEqual([]);
  });

  it("are not paid out as money when an order is refunded", async () => {
    const c = await start(["Seven Suns"], "qr", "SHIP30");
    await m.pay(c);
    await m.call(buyer, "order_cancel", (await orders(c))[0].id);
    expect((await one("select amount_satang from refunds")).amount_satang).toBe(134000);
    expect(await account("promo")).toBe(0);
  });
});

it("splits one bill over several artists to the last satang, and the receipts add up", async () => {
  const c = await start(["Seven Suns", "Bangkok Grid No. 4", "Paper Grain Pack"], "card", "SHIP30");
  const all = await orders(c);
  expect(all.length).toBe(3);
  expect(all.reduce((n, o) => n + o.paid_satang, 0)).toBe((await one("select total_satang from checkouts where id = $1", c)).total_satang);
  await m.pay(c);
  for (const d of await m.q("service", "select * from documents where kind = 'receipt'")) expect(d.data.lines.reduce((n: number, l: [string, number]) => n + l[1], 0)).toBe(d.total_satang);
  await expect(m.call(buyer, "checkout_pay", crypto.randomUUID(), "Mina T", "+44 7911 123456", "99 Sukhumvit Bangkok 10110", 1, "qr", "")).rejects.toThrow("cart_empty");
});

it("says the PromptPay fee and its discount on the receipt", async () => {
  await m.pay(await start(["Seven Suns"], "qr", "SHIP30"));
  expect((await one("select data->'lines' l from documents where kind = 'receipt'")).l).toEqual([["Seven Suns", 129000, "Works"], ["Shipping", 8000, "Shipping"], ["Code SHIP30", -3000, "Code SHIP30"], ["PromptPay payment fee", 2366, "Payment fee"], ["PromptPay discount", -2366, "Payment fee"]]);
});

it("pays by card on Stripe's page, and refunds through Stripe", async () => {
  const c = await start(["Seven Suns"], "card");
  const row = async () => one("select * from checkouts where id = $1", c);
  const asked: string[] = [];
  let paid = false;
  const ask = async (path: string, params?: Record<string, string>) => {
    asked.push(path.split("?")[0]);
    if (path === "/refunds") { expect(params).toMatchObject({ payment_intent: "pi_1", amount: "141164" }); return { id: "re_1" }; }
    if (params) { expect(params["line_items[0][price_data][unit_amount]"]).toBe("141164"); expect(params.success_url).toBe(`https://x/market/pay/${c}`); }
    const metadata = { kind: "samecor_market_preview", checkout_id: c };
    return { id: "cs_1", url: "https://checkout.stripe.com/x", metadata, status: paid ? "complete" : "open", payment_status: paid ? "paid" : "unpaid",
      payment_intent: paid ? { id: "pi_1", status: "succeeded", amount_received: 141164, currency: "thb", latest_charge: { balance_transaction: { fee: 6583, available_on: Date.now() / 1000 + 7 * 86400 } } } : null };
  };
  expect((await cardPage(m, ask, await row(), "https://x")).cardUrl).toBe("https://checkout.stripe.com/x");
  await syncOne(m, ask, await row());
  expect((await row()).status).toBe("pending");
  paid = true;
  await syncOne(m, ask, await row());
  expect(await row()).toMatchObject({ status: "paid", provider_ref: "pi_1", intent_open: false });
  await m.call(buyer, "order_cancel", (await orders(c))[0].id);
  await refundCards(m, ask);
  expect(await one("select status, reference from refunds")).toEqual({ status: "sent", reference: "re_1" });
  expect(asked).toEqual(["/checkout/sessions", "/checkout/sessions/cs_1", "/checkout/sessions/cs_1", "/refunds"]);
});

it("splits the fee of one bill by what each order really costs, and says how it was paid", async () => {
  await m.call(admin, "code_save", "SHIP30", 3000, 0, null, 30, true);
  const c = await start(["Seven Suns", "Bangkok Grid No. 4"], "qr", "SHIP30");
  await m.pay(c);
  for (const o of await orders(c)) expect(Math.abs(o.fee_satang - Math.round((o.goods_satang + o.shipping_satang - o.off_satang) * 0.017655))).toBeLessThanOrEqual(1);
  expect((await one("select data from documents where kind = 'receipt'")).data).toMatchObject({ method: "PromptPay", reference: c.slice(0, 8).toUpperCase() });
});

it("gives a code back when the order it was used on is refunded in full, and counts sales without it", async () => {
  await m.call(admin, "code_save", "SHIP30", 3000, 0, 1, 30, true);
  const c = await start(["Seven Suns"], "qr", "SHIP30");
  await m.pay(c);
  expect((await quote(129000, 8000, "qr", "SHIP30")).wrong).toBe("code_used");
  await m.call(buyer, "order_cancel", (await orders(c))[0].id);
  expect((await quote(129000, 8000, "qr", "SHIP30")).wrong).toBe("");
  expect((await m.q(admin, QUERIES.sales))[0].v.all).toMatchObject({ sales: 137000, refunds: 137000, net: 0 });
});
