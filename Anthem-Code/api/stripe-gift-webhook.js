/**
 * Stripe tells us a gift was paid, ran out or was refunded.
 * POST /api/stripe-gift-webhook
 * Events: payment_intent.succeeded, payment_intent.payment_failed, payment_intent.canceled, charge.refunded
 * Any error answers 5xx, so Stripe sends the event again.
 */
import { json, readEnv, supabaseServiceConfig } from "./_helpers.js";
import { applyIntent, getIntent, GIFT_KIND, giftsOn, stripeKeyFor, verifyStripeSignature } from "./_stripe-gift.js";

/** Keep the exact bytes Stripe signed. */
export const config = { api: { bodyParser: false } };

async function readRawBody(req) {
  if (typeof req.on !== "function" || req.readableEnded) {
    return Buffer.isBuffer(req.body) ? req.body.toString("utf8") : typeof req.body === "string" ? req.body : "";
  }
  const chunks = [];
  for await (const c of req) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
  return Buffer.concat(chunks).toString("utf8");
}

export default async function handler(req, res) {
  try {
    if (!giftsOn(req)) return json(res, 404, { error: "not_found" });
    if (req.method !== "POST") return json(res, 405, { error: "method_not_allowed" });
    const raw = await readRawBody(req);
    const signature = req.headers["stripe-signature"];
    const livemode = verifyStripeSignature(raw, signature, readEnv("STRIPE_GIFT_WEBHOOK_SECRET_LIVE").trim());
    if (!livemode && !verifyStripeSignature(raw, signature, readEnv("STRIPE_GIFT_WEBHOOK_SECRET_TEST").trim())) {
      return json(res, 401, { error: "invalid_signature" });
    }

    const event = JSON.parse(raw);
    const object = event?.data?.object;
    const intentId =
      event?.type === "charge.refunded"
        ? object?.payment_intent
        : ["payment_intent.succeeded", "payment_intent.payment_failed", "payment_intent.canceled"].includes(event?.type)
          ? object?.id
          : null;
    if (typeof intentId !== "string") return json(res, 200, { ignored: true });

    const key = stripeKeyFor(livemode);
    const cfg = supabaseServiceConfig();
    if (!key || !cfg) return json(res, 503, { error: "not_configured" });
    // Read it again from Stripe: events can come late or out of order.
    const intent = await getIntent(key, intentId);
    // So1o payments run on the same account.
    if (intent.metadata?.kind !== GIFT_KIND) return json(res, 200, { ignored: true });
    return json(res, 200, { status: await applyIntent(cfg, intent) });
  } catch (e) {
    console.error("[stripe-gift-webhook]", e instanceof Error ? e.message : e);
    return json(res, 500, { error: "webhook_failed" });
  }
}
