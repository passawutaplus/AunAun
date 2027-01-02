import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Market } from "../../../api/_market/market.js";
import { WHO } from "../../../api/_market/people.js";
import { QUERIES } from "../../../api/_market/queries.js";
import { seed } from "../../../api/_market/seed.js";
import { cardPage, findExtra, onlyOne, paidAlready, qrFor, refundCards, shut, syncOne } from "../../../api/_market/stripe.js";

const dir = resolve(__dirname, "../../../market/sql");
const { buyer, nok, ton, admin, ploy } = WHO;
const PIC = "/images/market/sample-damage.webp";
const books = { kind: "samecor_market_preview" };
const sql = readdirSync(dir).sort().map((f) => readFileSync(resolve(dir, f), "utf8")).join("\n");
let m: Market;

/** Stripe as far as this needs it: what is open, closed and paid. */
function stripe() {
  const all = new Map<string, any>(), asked: string[] = [];
  let down = false;
  const ask = async (path: string, params?: Record<string, string>) => {
    const [, kind, a, b, c] = path.split("?")[0].split("/"), card = kind === "checkout", id = card ? b : a, verb = card ? c : b;
    if (down) throw new Error("stripe_failed");
    if (!id) {
      const metadata = { ...books, checkout_id: params!["metadata[checkout_id]"] }, n = all.size + 1;
      const x = card ? { id: `cs_${n}`, url: `https://stripe/${n}`, status: "open", payment_status: "unpaid", metadata, amount: +params!["line_items[0][price_data][unit_amount]"] }
        : { id: `pi_${n}`, status: "requires_action", metadata, currency: "thb", amount: +params!.amount, next_action: { promptpay_display_qr_code: { data: `QR${n}` } } };
      all.set(x.id, x);
      asked.push(`open ${x.id}`);
      return x;
    }
    const x = all.get(id);
    if (verb === "cancel" || verb === "expire") {
      if (["succeeded", "processing", "complete"].includes(x.status)) throw new Error("stripe_failed");
      x.status = card ? "expired" : "canceled";
      asked.push(`close ${id}`);
    }
    return x;
  };
  const money = (amount: number, fee: number) => ({ amount_received: amount, currency: "thb", latest_charge: { balance_transaction: { fee, available_on: Date.now() / 1000 + 7 * 86400 } } });
  const pay = (id: string) => {
    const x = all.get(id);
    if (!["open", "requires_action"].includes(x.status)) throw new Error("closed");
    if (id.startsWith("cs_")) Object.assign(x, { status: "complete", payment_status: "paid", payment_intent: { id: `pi_of_${id}`, status: "succeeded", ...money(x.amount, 6583) } });
    else Object.assign(x, { status: "succeeded", next_action: null, ...money(x.amount, 2419) });
  };
  return { ask, pay, all, asked, fall: (v: boolean) => { down = v; } };
}
let s: ReturnType<typeof stripe>;
beforeEach(async () => {
  const db = new PGlite();
  await db.exec(sql);
  m = new Market(db);
  await seed(m, true);
  s = stripe();
}, 60000);
afterEach(async () => { expect(await m.q("service", "select * from books_check()")).toEqual([]); });

const one = async (q: string, ...a: unknown[]) => (await m.q("service", q, a))[0];
const row = (c: string) => one("select * from checkouts where id = $1", c);
const orders = (c: string) => m.q("service", "select * from orders where checkout_id = $1 order by no", [c]);
const prices = async (c: string) => Object.fromEntries((await m.q(buyer, QUERIES.checkoutPrices, [c])).map((p) => [p.method, p]));
async function start(titles = ["Seven Suns"], method = "qr", code = "") {
  let goods = 0;
  for (const t of titles) { const l = await one("select id, price_satang from listings where title = $1 and variant_of is null", t); goods += l.price_satang; await m.call(buyer, "cart_set", l.id, 1); }
  const ship = (await one("select coalesce(sum(ship), 0)::int n from cart_shipping($1)", buyer)).n;
  const total = (await m.q(buyer, QUERIES.billQuote, [goods, ship, method, code]))[0].total;
  return m.call(buyer, "checkout_pay", crypto.randomUUID(), "Mina T", "+44 7911 123456", "99 Sukhumvit Bangkok 10110", total, method, code) as Promise<string>;
}
const swap = async (c: string, to: string) => { const r = await row(c); const said = await shut(m, s.ask, r); if (said === "closed") await m.call("service", "checkout_switch", c, to, r.intent_id); return said; };

describe("changing between QR and card", () => {
  it("closes the QR before the card page opens, and the card page before a new QR", async () => {
    const c = await start();
    await qrFor(m, s.ask, await row(c));
    const until = (await row(c)).expires_at;
    expect(await swap(c, "card")).toBe("closed");
    expect((await cardPage(m, s.ask, await row(c), "https://x")).cardUrl).toBe("https://stripe/2");
    expect(() => s.pay("pi_1")).toThrow("closed");
    expect(await row(c)).toMatchObject({ method: "card", total_satang: 143681, intent_id: "cs_2", turn: 1, expires_at: until });
    expect(await swap(c, "qr")).toBe("closed");
    expect((await qrFor(m, s.ask, await row(c))).data).toBe("QR3");
    expect(() => s.pay("cs_2")).toThrow("closed");
    expect(s.asked).toEqual(["open pi_1", "close pi_1", "open cs_2", "close cs_2", "open pi_3"]);
    s.pay("pi_3");
    expect(await syncOne(m, s.ask, await row(c))).toBe("paid");
    expect(await row(c)).toMatchObject({ status: "paid", method: "qr", total_satang: 137000 });
  });
  it("keeps the QR when it was paid meanwhile, and when Stripe doesn't answer", async () => {
    const c = await start();
    await qrFor(m, s.ask, await row(c));
    s.fall(true);
    await expect(swap(c, "card")).rejects.toThrow("stripe_failed");
    s.fall(false);
    expect(await row(c)).toMatchObject({ method: "qr", intent_id: "pi_1", status: "pending" });
    s.pay("pi_1");
    expect(await swap(c, "card")).toBe("paid");
    expect(await row(c)).toMatchObject({ method: "qr", status: "paid" });
    expect(s.asked).toEqual(["open pi_1"]);
  });
  it("doesn't take a QR that arrives after the change, and closes it", async () => {
    const c = await start(), old = await row(c);
    await m.call("service", "checkout_switch", c, "card", null);
    await expect(qrFor(m, s.ask, old)).rejects.toThrow("wrong_status");
    expect(s.asked).toEqual(["open pi_1", "close pi_1"]);
    expect((await row(c)).intent_id).toBe(null);
  });
  it("closes a QR that arrives after another tab started over", async () => {
    const old = await row(await start());
    await start();
    await expect(qrFor(m, s.ask, old)).rejects.toThrow("wrong_status");
    expect(s.asked).toEqual(["open pi_1", "close pi_1"]);
  });
  it("never leaves two payments when two tabs check out at once", async () => {
    // Tab two looks before tab one has its QR; tab one's QR is shown and paid; then tab two starts.
    const one_ = await start();
    expect(await paidAlready(m, s.ask, buyer, crypto.randomUUID())).toBe(null);
    await qrFor(m, s.ask, await row(one_));
    s.pay("pi_1");
    const two = await start(), request = (await row(two)).request_id;
    expect(await onlyOne(m, s.ask, buyer, request, two)).toBe(one_);
    expect((await row(two)).status).toBe("cancelled");
    expect((await orders(one_)).map((o) => o.money)).toEqual(["held"]);
  });
  it("gives a new QR when Stripe closed the last one", async () => {
    const c = await start();
    await qrFor(m, s.ask, await row(c));
    s.all.get("pi_1").status = "canceled";
    expect((await qrFor(m, s.ask, await row(c))).data).toBe("QR2");
  });
  it("counts the same as choosing it at the start, to the last satang, code and all", async () => {
    const c = await start(["Seven Suns", "Bangkok Grid No. 4"], "qr", "SHIP30"), p = await prices(c);
    for (const how of ["card", "qr"]) {
      await m.call("service", "checkout_switch", c, how, null);
      const all = await orders(c), sum = (k: string) => all.reduce((n, o) => n + o[k], 0);
      expect([sum("paid_satang"), sum("fee_satang"), sum("help_satang")]).toEqual([p[how].total, p[how].fee, p[how].help]);
      expect((await row(c)).total_satang).toBe(p[how].total);
    }
    await m.pay(c);
  });
  it("is the server's to do, and never for a shop without cards or with real money", async () => {
    await m.call(ton, "shop_card", false);
    const c = await start(["Seven Suns", "Bangkok Grid No. 4"]);
    await expect(m.call(buyer, "checkout_switch", c, "card", null)).rejects.toThrow();
    expect((await prices(c)).card.off_by).toBe("Ton Press");
    await expect(m.call("service", "checkout_switch", c, "card", null)).rejects.toThrow("card_off");
    expect(await m.q(ploy, QUERIES.checkoutPrices, [c])).toEqual([]);
    await m.call(buyer, "checkout_cancel", c);
    await m.call(ton, "shop_card", true);
    await m.q("service", "delete from cart_items");
    await m.q("service", "update settings set mode = 'live'");
    await expect(start(["Seven Suns"], "card")).rejects.toThrow("card_off");
  });
});

describe("money that came in twice", () => {
  it("is owed to the buyer by transfer, and the order stays as it was", async () => {
    const c = await start();
    await qrFor(m, s.ask, await row(c));
    s.pay("pi_1");
    await syncOne(m, s.ask, await row(c));
    const pay = (ref: string, sum: number) => m.q("service", "select payment_succeeded($1, $2, $3, $4, 'thb', 2419, clock() + interval '7 days')", [`${ref}:succeeded`, c, ref, sum]);
    await pay("pi_9", 143681);
    await pay("pi_9", 143681); // said twice, counted once
    const [x] = await m.q(buyer, QUERIES.overpaidOf, [c]);
    expect(x).toMatchObject({ amount_satang: 143681, status: "pending", to_account: "" });
    expect(await m.q(ploy, QUERIES.overpaidOf, [c])).toEqual([]);
    expect((await m.q(buyer, QUERIES.notices)).map((n) => n.title_en)).toContain("You paid ฿1,436.81 too much. You get all of it back");
    await expect(m.call(ploy, "overpaid_to", x.id, "KBank", "Ploy", "1234567890")).rejects.toThrow("not_found");
    await expect(m.call(admin, "overpaid_sent", x.id, "REF123")).rejects.toThrow("wrong_status");
    await m.call(buyer, "overpaid_to", x.id, "KBank", "Mina T", "123-456-7890");
    await m.skip(200);
    await m.call(admin, "overpaid_sent", x.id, "REF123");
    expect((await m.q(buyer, QUERIES.overpaidIn, [(await orders(c))[0].id]))[0]).toMatchObject({ status: "sent", reference: "REF123" });
    expect((await row(c)).status).toBe("paid");
  });
  it("is found in Stripe's balance when the same QR was scanned again, and our team says whose it is", async () => {
    const c = await start();
    await m.pay(c);
    const ask = async () => ({ data: [
      { id: "txn_1", type: "payment_unreconciled", amount: 137000, currency: "thb", description: "Excess funds" },
      { id: "txn_2", type: "charge", amount: 137000, currency: "thb" }, { id: "txn_3", type: "payout", amount: -5000, currency: "thb" },
    ] });
    await findExtra(m, ask);
    await findExtra(m, ask);
    const list = await m.q(admin, QUERIES.overpaidTodo);
    expect(list.map((x) => [x.event_id, x.status])).toEqual([["txn_1", "found"]]);
    await expect(m.call(buyer, "overpaid_whose", list[0].id, "SC-1")).rejects.toThrow("admin_only");
    await expect(m.call(admin, "overpaid_whose", list[0].id, "SC-9")).rejects.toThrow("not_found");
    await m.call(admin, "overpaid_whose", list[0].id, ` ${c.slice(0, 8)} `);
    expect((await m.q(buyer, QUERIES.overpaidOf, [c]))[0]).toMatchObject({ amount_satang: 137000, status: "pending" });
    await m.call("service", "reset_all");
  });
});

it("gives back the card fee's share with part of a card order, out of our side", async () => {
  const ours = async () => -(await one("select coalesce(sum(amount_satang), 0)::int n from ledger where account in ('commission', 'psp_fee', 'promo')")).n;
  const left: number[] = [];
  for (const how of ["qr", "card"]) {
    const c = await start(["Seven Suns"], how), before = await ours();
    await m.pay(c);
    const [o] = await orders(c);
    await m.call(nok, "order_ship", o.id, "Flash Express", "TH0123456789", PIC, true);
    await m.call(buyer, "part_ask", o.id, 30, JSON.stringify([{ id: (await one("select id from order_items where order_id = $1", o.id)).id, qty: 1 }]), "มุมขวาบนยับ", [PIC, PIC, PIC]);
    await m.call(nok, "part_answer", o.id, "accept");
    expect((await one("select amount_satang n from refunds where order_id = $1", o.id)).n).toBe(how === "qr" ? 38700 : 40587);
    expect((await one("select back_fee_satang n from orders where id = $1", o.id)).n).toBe(how === "qr" ? 0 : 1887);
    if (how === "card") {
      await refundCards(m, null);
      const d = await one("select data, total_satang from documents where kind = 'refund' and order_id = $1", o.id);
      expect(d.data.lines.reduce((n: number, l: [string, number]) => n + l[1], 0)).toBe(d.total_satang);
      expect((await m.q(buyer, QUERIES.notices)).map((n) => n.title_en + n.body_en).join()).toContain("405.87");
    }
    left.push((await ours()) - before);
  }
  // Stripe keeps its fee, so what the buyer gets back of it is ours to pay. The artist gives the same either way.
  expect(left[0] - left[1]).toBe(1887 - 2419); // we pay for PromptPay, not for cards
});
