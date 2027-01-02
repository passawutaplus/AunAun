import crypto from "node:crypto";
import { readEnv, restRpc } from "./_helpers.js";

/**
 * Stripe for creator gifts (tables: migration 20261225140000_money_gifts).
 * Same Stripe account and key names as So1o (Solo-Code/src/lib/stripe.server.ts), without its SDK:
 * PromptPay needs three plain requests. The account is shared, so everything of ours carries GIFT_KIND
 * in its metadata and anything without it is ignored.
 */
const STRIPE_VERSION = "2024-06-20";
export const GIFT_KIND = "samecor_gift";

/** Gifts are developed in the preview only: never on samecor.com, whatever its settings say (src/redesign/gift/flag.ts is the same switch for the pages). */
export const giftsOn = (req) =>
  process.env.VITE_MARKET_PREVIEW === "true" && !/(^|\.)samecor\.com(:|$)/i.test(String(req.headers?.host ?? ""));

export const GIFT_NAMES = {
  pencil: "Pencil",
  coffee: "Coffee",
  marker: "Marker",
  palette: "Palette",
  tablet: "Tablet",
  studio: "Studio",
};

/** The key for the gift's mode. A live key in the test slot (or the reverse) counts as no key. */
export function stripeKeyFor(livemode) {
  const key = readEnv(livemode ? "STRIPE_LIVE_API_KEY" : "STRIPE_SANDBOX_API_KEY").trim();
  return (livemode ? /^(sk|rk)_live_/ : /^(sk|rk)_test_/).test(key) ? key : "";
}

async function stripeRequest(key, path, { params, idempotencyKey } = {}) {
  const headers = { Authorization: `Bearer ${key}`, "Stripe-Version": STRIPE_VERSION };
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  const res = await fetch(`https://api.stripe.com/v1${path}`, {
    method: params ? "POST" : "GET",
    headers: params ? { ...headers, "Content-Type": "application/x-www-form-urlencoded" } : headers,
    body: params ? new URLSearchParams(params).toString() : undefined,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    // The detail stays in the server log; the browser only gets a code.
    console.error("[stripe-gift]", path, res.status, data?.error?.type, data?.error?.code, data?.error?.message);
    const err = new Error("stripe_request_failed");
    err.status = 502;
    throw err;
  }
  return data;
}

/** One PaymentIntent per gift: the idempotency key makes a repeated tap return the same QR. */
export function createGiftIntent(key, gift, email) {
  return stripeRequest(key, "/payment_intents", {
    idempotencyKey: `gift-${gift.id}`,
    params: {
      amount: String(gift.amount_satang),
      currency: "thb",
      "payment_method_types[]": "promptpay",
      "payment_method_data[type]": "promptpay",
      "payment_method_data[billing_details][email]": email,
      confirm: "true",
      description: `SAMECOR gift: ${GIFT_NAMES[gift.gift_key] ?? gift.gift_key}`,
      "metadata[kind]": GIFT_KIND,
      "metadata[gift_id]": gift.id,
    },
  });
}

export function getIntent(key, id) {
  return stripeRequest(key, `/payment_intents/${encodeURIComponent(id)}?expand[]=latest_charge.balance_transaction`);
}

/** Bring one gift in line with what Stripe says. Safe to repeat: the database functions ignore what they already know. */
export async function applyIntent(cfg, intent) {
  const giftId = intent.metadata.gift_id;
  if (intent.status === "succeeded") {
    const charge = intent.latest_charge && typeof intent.latest_charge === "object" ? intent.latest_charge : null;
    const bt = charge?.balance_transaction && typeof charge.balance_transaction === "object" ? charge.balance_transaction : null;
    let gift = await restRpc(cfg, "public", "money_gift_settle", {
      p_id: giftId,
      p_intent: intent.id,
      p_amount: intent.amount_received,
      p_currency: intent.currency,
      p_livemode: intent.livemode === true,
      p_stripe_fee: bt?.fee ?? null,
      p_available_on: bt?.available_on ? new Date(bt.available_on * 1000).toISOString() : null,
    });
    if (charge?.amount_refunded > 0) {
      gift = await restRpc(cfg, "public", "money_gift_refund", {
        p_id: giftId,
        p_intent: intent.id,
        p_refunded_total: charge.amount_refunded,
      });
    }
    return gift.status;
  }
  // An unpaid QR goes back to requires_payment_method when it runs out.
  if (intent.status === "requires_payment_method" || intent.status === "canceled") {
    await restRpc(cfg, "public", "money_gift_fail", { p_id: giftId, p_intent: intent.id });
    return "failed";
  }
  return "pending";
}

/** Stripe-Signature check: HMAC-SHA256 of `<t>.<raw body>`, at most 5 minutes old. */
export function verifyStripeSignature(rawBody, header, secret, nowSeconds = Date.now() / 1000) {
  if (!secret || !header) return false;
  let timestamp = "";
  const signatures = [];
  for (const part of String(header).split(",")) {
    const [k, v] = part.trim().split("=", 2);
    if (k === "t") timestamp = v;
    if (k === "v1" && v) signatures.push(v);
  }
  if (!/^\d+$/.test(timestamp) || Math.abs(nowSeconds - Number(timestamp)) > 300) return false;
  const expected = crypto.createHmac("sha256", secret).update(`${timestamp}.${rawBody}`, "utf8").digest();
  return signatures.some((s) => {
    const got = Buffer.from(s, "hex");
    return got.length === expected.length && crypto.timingSafeEqual(got, expected);
  });
}
