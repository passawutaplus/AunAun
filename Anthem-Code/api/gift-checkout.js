/**
 * Pay for a creator gift by PromptPay. The price comes from the database, never from the browser.
 * POST /api/gift-checkout
 * Start: { recipientId, gift, message?, requestId } → { giftId, status, amountSatang, test, qr, testUrl }
 * Check: { action: "sync", giftId }                 → { giftId, status }
 */
import { isUuid, json, parseJsonBody, requireSupabaseUser, restRpc, supabaseServiceConfig } from "./_helpers.js";
import { applyIntent, createGiftIntent, getIntent, giftsOn, stripeKeyFor } from "./_stripe-gift.js";

/** Errors of the database functions that the page has words for. Anything else is reported as "gift_failed". */
const KNOWN = new Set([
  "gifts_closed",
  "invalid_gift",
  "message_too_long",
  "cannot_gift_yourself",
  "recipient_unavailable",
  "too_many_gifts",
]);

export default async function handler(req, res) {
  try {
    if (!giftsOn(req)) return json(res, 404, { error: "not_found" });
    if (req.method !== "POST") return json(res, 405, { error: "method_not_allowed" });
    const user = await requireSupabaseUser(req);
    if (!user) return json(res, 401, { error: "auth_required" });
    const body = parseJsonBody(req);
    if (!body) return json(res, 400, { error: "invalid_json" });
    const cfg = supabaseServiceConfig();
    if (!cfg) return json(res, 503, { error: "not_configured" });

    if (body.action === "sync") {
      if (!isUuid(body.giftId)) return json(res, 400, { error: "invalid_request" });
      const gift = await restRpc(cfg, "public", "money_gift_get", { p_id: body.giftId });
      if (!gift || gift.sender_id !== user.id) return json(res, 404, { error: "gift_missing" });
      if (gift.status !== "pending" || !gift.stripe_payment_intent) return json(res, 200, { giftId: gift.id, status: gift.status });
      const key = stripeKeyFor(gift.livemode);
      if (!key) return json(res, 503, { error: "not_configured" });
      const status = await applyIntent(cfg, await getIntent(key, gift.stripe_payment_intent));
      return json(res, 200, { giftId: gift.id, status });
    }

    if (!isUuid(body.recipientId) || !isUuid(body.requestId)) return json(res, 400, { error: "invalid_request" });
    const gift = await restRpc(cfg, "public", "money_gift_create", {
      p_sender: user.id,
      p_recipient: body.recipientId,
      p_gift: String(body.gift ?? ""),
      p_message: String(body.message ?? ""),
      p_request_id: body.requestId,
    });
    const key = stripeKeyFor(gift.livemode);
    if (!key) return json(res, 503, { error: "not_configured" });
    // Stripe asks for an e-mail with PromptPay; accounts made with LINE may have none.
    const intent = await createGiftIntent(key, gift, user.email || "support@samecor.com");
    if ((intent.livemode === true) !== gift.livemode) return json(res, 503, { error: "not_configured" });
    await restRpc(cfg, "public", "money_gift_attach", { p_id: gift.id, p_intent: intent.id });
    const qr = intent.next_action?.promptpay_display_qr_code;
    return json(res, 200, {
      giftId: gift.id,
      status: gift.status,
      amountSatang: gift.amount_satang,
      test: !gift.livemode,
      qr: qr?.image_url_png ?? null,
      // Stripe's own page, where a test payment can be marked as paid.
      testUrl: gift.livemode ? null : (qr?.hosted_instructions_url ?? null),
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "";
    if (KNOWN.has(message)) return json(res, message === "too_many_gifts" ? 429 : 400, { error: message });
    console.error("[gift-checkout]", message);
    return json(res, 502, { error: "gift_failed" });
  }
}
