import crypto from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import checkout from "../../api/gift-checkout.js";
import webhook from "../../api/stripe-gift-webhook.js";
import { stripeKeyFor, verifyStripeSignature } from "../../api/_stripe-gift.js";

const ME = "00000000-0000-4000-8000-00000000000c";
const ARTIST = "00000000-0000-4000-8000-00000000000b";
const GIFT = "00000000-0000-4000-8000-000000000001";
const sign = (body, secret, t = Math.floor(Date.now() / 1000)) =>
  `t=${t},v1=${crypto.createHmac("sha256", secret).update(`${t}.${body}`).digest("hex")}`;

const reply = () => ({ headers: {}, setHeader() {}, end(s) { this.body = JSON.parse(s); } });
async function call(handler, req) {
  const res = reply();
  await handler({ method: "POST", headers: { authorization: "Bearer jwt" }, ...req }, res);
  return { status: res.statusCode, body: res.body };
}

let intent, gift, calls;
beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubEnv("VITE_MARKET_PREVIEW", "true");
  vi.stubEnv("VITE_SUPABASE_URL", "https://db.test");
  vi.stubEnv("SUPABASE_URL", "");
  vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "anon");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service");
  vi.stubEnv("STRIPE_SANDBOX_API_KEY", "sk_test_x");
  vi.stubEnv("STRIPE_LIVE_API_KEY", "");
  vi.stubEnv("STRIPE_GIFT_WEBHOOK_SECRET_TEST", "whsec_t");
  vi.stubEnv("STRIPE_GIFT_WEBHOOK_SECRET_LIVE", "");
  calls = [];
  gift = { id: GIFT, livemode: false, sender_id: ME, gift_key: "coffee", amount_satang: 5000, status: "pending", stripe_payment_intent: "pi_1" };
  intent = {
    id: "pi_1", livemode: false, status: "requires_action", amount_received: 0, currency: "thb",
    metadata: { kind: "samecor_gift", gift_id: GIFT },
    next_action: { promptpay_display_qr_code: { image_url_png: "https://qr.stripe.com/a.png", hosted_instructions_url: "https://payments.stripe.com/x" } },
  };
  vi.stubGlobal("fetch", async (url, init = {}) => {
    const u = String(url);
    const ok = (data) => new Response(JSON.stringify(data), { status: 200 });
    if (u.endsWith("/auth/v1/user")) return ok({ id: ME, email: "me@x.th" });
    if (u.startsWith("https://api.stripe.com/")) {
      calls.push({ stripe: u.slice(26), params: init.body ? new URLSearchParams(init.body) : null, headers: init.headers });
      return ok(intent);
    }
    const fn = u.split("/rpc/")[1];
    calls.push({ rpc: fn, args: JSON.parse(init.body) });
    if (fn === "money_gift_settle") return ok({ ...gift, status: "paid" });
    if (fn === "money_gift_refund") return ok({ ...gift, status: "refunded" });
    if (fn === "money_gift_create" && gift.closed) return new Response(JSON.stringify({ message: gift.closed }), { status: 400 });
    return ok(fn === "money_gift_create" || fn === "money_gift_get" ? gift : null);
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
const rpcs = () => calls.filter((c) => c.rpc).map((c) => c.rpc);

describe("preview only", () => {
  it("does not exist on samecor.com, or without the preview's setting", async () => {
    for (const handler of [checkout, webhook]) {
      expect((await call(handler, { headers: { host: "samecor.com" }, body: {} })).status).toBe(404);
      expect((await call(handler, { headers: { host: "www.samecor.com" }, body: {} })).status).toBe(404);
      vi.stubEnv("VITE_MARKET_PREVIEW", "");
      expect((await call(handler, { headers: { host: "x.vercel.app" }, body: {} })).status).toBe(404);
      vi.stubEnv("VITE_MARKET_PREVIEW", "true");
    }
    expect(calls).toEqual([]);
  });
});

describe("Stripe keys and signatures", () => {
  it("never uses a live key for a test gift, or the reverse", () => {
    vi.stubEnv("STRIPE_SANDBOX_API_KEY", "sk_live_x");
    vi.stubEnv("STRIPE_LIVE_API_KEY", "sk_test_x");
    expect(stripeKeyFor(false)).toBe("");
    expect(stripeKeyFor(true)).toBe("");
  });
  it("accepts only a fresh signature made with our secret", () => {
    expect(verifyStripeSignature("{}", sign("{}", "s"), "s")).toBe(true);
    expect(verifyStripeSignature("{ }", sign("{}", "s"), "s")).toBe(false);
    expect(verifyStripeSignature("{}", sign("{}", "other"), "s")).toBe(false);
    expect(verifyStripeSignature("{}", sign("{}", "s", Math.floor(Date.now() / 1000) - 600), "s")).toBe(false);
    expect(verifyStripeSignature("{}", sign("{}", ""), "")).toBe(false);
    expect(verifyStripeSignature("{}", "junk", "s")).toBe(false);
  });
});

describe("gift-checkout", () => {
  const start = { recipientId: ARTIST, gift: "coffee", message: "hi", requestId: GIFT };
  it("charges the database's price, whatever the browser sends, and returns the QR", async () => {
    const r = await call(checkout, { body: { ...start, amount: 1, sender: "someone" } });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ giftId: GIFT, amountSatang: 5000, test: true, qr: "https://qr.stripe.com/a.png" });
    const s = calls.find((c) => c.stripe);
    expect(s.params.get("amount")).toBe("5000");
    expect(s.headers["Idempotency-Key"]).toBe(`gift-${GIFT}`);
    expect(calls[0].args.p_sender).toBe(ME);
    expect(rpcs()).toEqual(["money_gift_create", "money_gift_attach"]);
  });
  it("passes known reasons on and hides the rest", async () => {
    gift.closed = "gifts_closed";
    expect(await call(checkout, { body: start })).toEqual({ status: 400, body: { error: "gifts_closed" } });
    gift.closed = "relation secret does not exist";
    expect(await call(checkout, { body: start })).toEqual({ status: 502, body: { error: "gift_failed" } });
  });
  it("needs a sign-in and a key", async () => {
    expect((await call(checkout, { headers: {}, body: start })).status).toBe(401);
    vi.stubEnv("STRIPE_SANDBOX_API_KEY", "");
    expect((await call(checkout, { body: start })).status).toBe(503);
  });
  it("sync shows only my own gift", async () => {
    gift.sender_id = ARTIST;
    expect((await call(checkout, { body: { action: "sync", giftId: GIFT } })).status).toBe(404);
    expect(calls.some((c) => c.stripe)).toBe(false);
  });
  it("sync settles a paid gift and fails one that ran out", async () => {
    intent.status = "requires_payment_method";
    expect((await call(checkout, { body: { action: "sync", giftId: GIFT } })).body.status).toBe("failed");
    Object.assign(intent, { status: "succeeded", amount_received: 5000, latest_charge: { amount_refunded: 0, balance_transaction: { fee: 88, available_on: 1798000000 } } });
    expect((await call(checkout, { body: { action: "sync", giftId: GIFT } })).body.status).toBe("paid");
    expect(calls.at(-1).args).toMatchObject({ p_amount: 5000, p_livemode: false, p_stripe_fee: 88, p_available_on: new Date(1798000000000).toISOString() });
  });
});

describe("stripe-gift-webhook", () => {
  const send = (event, secret = "whsec_t") => {
    const body = JSON.stringify(event);
    return call(webhook, { headers: { "stripe-signature": sign(body, secret) }, body });
  };
  it("refuses an unsigned event", async () => {
    expect((await send({ type: "payment_intent.succeeded", data: { object: { id: "pi_1" } } }, "nope")).status).toBe(401);
    expect(calls).toEqual([]);
  });
  it("trusts Stripe's answer, not the event: 'succeeded' in the event alone settles nothing", async () => {
    const r = await send({ type: "payment_intent.succeeded", data: { object: { id: "pi_1", status: "succeeded" } } });
    expect(r.body.status).toBe("pending");
    expect(rpcs()).toEqual([]);
  });
  it("ignores So1o payments and other events on the same account", async () => {
    intent.metadata = { userId: "x" };
    intent.status = "succeeded";
    expect((await send({ type: "payment_intent.succeeded", data: { object: { id: "pi_1" } } })).body).toEqual({ ignored: true });
    expect((await send({ type: "invoice.paid", data: { object: { id: "in_1" } } })).body).toEqual({ ignored: true });
    expect(rpcs()).toEqual([]);
  });
  it("takes a refund back", async () => {
    Object.assign(intent, { status: "succeeded", amount_received: 5000, latest_charge: { amount_refunded: 5000 } });
    expect((await send({ type: "charge.refunded", data: { object: { id: "ch_1", payment_intent: "pi_1" } } })).body.status).toBe("refunded");
    expect(rpcs()).toEqual(["money_gift_settle", "money_gift_refund"]);
  });
  it("answers 5xx when saving fails, so Stripe tries again", async () => {
    intent.status = "succeeded";
    const real = globalThis.fetch;
    vi.stubGlobal("fetch", async (u, i) => (String(u).includes("/rpc/") ? new Response("{}", { status: 503 }) : real(u, i)));
    expect((await send({ type: "payment_intent.succeeded", data: { object: { id: "pi_1" } } })).status).toBe(500);
  });
});
