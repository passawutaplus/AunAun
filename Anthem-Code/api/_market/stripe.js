/**
 * Stripe PromptPay in test mode, by plain requests (same approach as creator gifts in Anthem-Code/api/_stripe-gift.js).
 * There is no webhook here: the preview sits behind a login, so Stripe can't call it. We ask Stripe instead,
 * while the buyer waits and on later visits. A public site needs the webhook as well.
 */
const KIND = "samecor_market_preview";

/** @typedef {{ (path: string, params?: Record<string, string>, idempotencyKey?: string): Promise<any> }} Ask */

/** Only a test key counts: a live key here is treated as no key. @param {string | undefined} key @returns {Ask | null} */
export function stripeWith(key, base = "https://api.stripe.com") {
  const k = (key ?? "").trim();
  if (!/^(sk|rk)_test_/.test(k)) return null;
  return async (path, params, idempotencyKey) => {
    const res = await fetch(`${base}/v1${path}`, {
      method: params ? "POST" : "GET",
      headers: {
        Authorization: `Bearer ${k}`,
        "Stripe-Version": "2024-06-20",
        ...(params && { "Content-Type": "application/x-www-form-urlencoded" }),
        ...(idempotencyKey && { "Idempotency-Key": idempotencyKey }),
      },
      body: params && new URLSearchParams(params).toString(),
      signal: AbortSignal.timeout(10_000),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data) {
      console.error("[stripe]", path, res.status, data?.error?.type, data?.error?.code, data?.error?.message);
      throw new Error("stripe_failed");
    }
    if (data.livemode === true) throw new Error("stripe_failed");
    return data;
  };
}

const PROMPTPAY = {
  "payment_method_data[type]": "promptpay",
  "payment_method_data[billing_details][email]": "support@samecor.com",
};
/** @param {Ask} ask @param {string} id */
const read = (ask, id) => ask(`/payment_intents/${encodeURIComponent(id)}?expand[]=latest_charge.balance_transaction`);

/** The QR for a checkout: one PaymentIntent each, however often the page asks. @param {import("./market.js").Market} m @param {Ask} ask @param {any} c */
export async function qrFor(m, ask, c) {
  let intent = c.intent_id
    ? await read(ask, c.intent_id)
    : await ask("/payment_intents", {
        ...PROMPTPAY,
        amount: String(c.total_satang),
        currency: "thb",
        "payment_method_types[]": "promptpay",
        confirm: "true",
        description: "SAMECOR marketplace preview",
        "metadata[kind]": KIND,
        "metadata[checkout_id]": c.id,
      }, `market-${c.id}`);
  if (!c.intent_id) await m.call("service", "checkout_intent", c.id, intent.id, true);
  // The last QR ran out or was refused: ask for a new one on the same PaymentIntent.
  if (intent.status === "requires_payment_method") intent = await ask(`/payment_intents/${encodeURIComponent(intent.id)}/confirm`, PROMPTPAY);
  const qr = intent.next_action?.promptpay_display_qr_code;
  return { data: qr?.data ?? null, qr: qr?.image_url_png ?? null, testUrl: qr?.hosted_instructions_url ?? null };
}

/** Bring one checkout in line with Stripe. Safe to repeat. @param {import("./market.js").Market} m @param {Ask} ask @param {any} c checkout */
export async function syncOne(m, ask, c) {
  const intent = await read(ask, c.intent_id);
  if (intent.metadata?.kind !== KIND || intent.metadata?.checkout_id !== c.id) throw new Error("stripe_failed");
  if (intent.status === "succeeded") {
    const bt = intent.latest_charge?.balance_transaction;
    if (typeof bt?.fee !== "number" || !bt.available_on) return; // Stripe hasn't worked out its fee yet: next time.
    // available_on is real time; the preview's clock may be ahead of it.
    await m.q("service", "select payment_succeeded($1, $2, $3, $4, $5, $6, clock() + ($7::timestamptz - now()))",
      [`${intent.id}:succeeded`, c.id, intent.id, intent.amount_received, intent.currency, bt.fee, new Date(bt.available_on * 1000).toISOString()]);
    await m.call("service", "checkout_intent", c.id, intent.id, false);
  } else if (intent.status === "canceled") {
    await m.call("service", "checkout_intent", c.id, intent.id, false);
  } else if (c.status !== "pending") {
    // The work is back on sale, so the old QR must stop working. If it was paid this second, Stripe refuses and the next round sees it.
    await ask(`/payment_intents/${encodeURIComponent(intent.id)}/cancel`, { cancellation_reason: "abandoned" });
    await m.call("service", "checkout_intent", c.id, intent.id, false);
  }
}

/** @param {import("./market.js").Market} m @param {Ask} ask */
export async function syncAll(m, ask) {
  for (const c of await m.q("service", "select id, status, intent_id from checkouts where intent_open order by created_at limit 10")) {
    await syncOne(m, ask, c).catch((e) => console.error("[stripe] sync", c.id, e.message));
  }
}
