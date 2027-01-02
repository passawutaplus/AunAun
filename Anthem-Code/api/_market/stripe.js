/**
 * Stripe PromptPay and cards in test mode, by plain requests (same approach as creator gifts in Anthem-Code/api/_stripe-gift.js).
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
      throw new Error(data?.error?.code === "amount_too_large" ? "amount_high" : "stripe_failed");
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

/** Once per checkout and turn: pressing twice, or in two tabs, gives the same payment. @param {any} c */
const keyOf = (c, kind = "") => `market${kind}-${c.id}${c.turn ? `-${c.turn}` : ""}`;
/** @param {import("./market.js").Market} m @param {string} id */
const again = async (m, id) => (await m.q("service", "select * from checkouts where id = $1", [id]))[0];

/** Write down what Stripe just opened. If the buyer changed the way to pay meanwhile, this one is closed again and nobody sees it.
 * @param {import("./market.js").Market} m @param {Ask} ask @param {any} c @param {string} id @param {() => Promise<any>} close */
async function keep(m, ask, c, id, close) {
  await m.call("service", "checkout_intent", c.id, id, true).catch(async (e) => {
    await close().catch((x) => console.error("[stripe] close", id, x.message));
    throw e.message === "not_found" ? new Error("wrong_status") : e;
  });
  // Cancelled in another tab while Stripe was opening it: nobody may pay it any more.
  const now = await again(m, c.id);
  if (now?.status !== "pending") {
    await syncOne(m, ask, now, true);
    throw new Error("wrong_status");
  }
}
/** The last payment of this checkout was closed while the bill still stands: open a new turn. Needs 022_pay_popup.sql. @param {import("./market.js").Market} m @param {any} c @param {string} closed */
async function turn(m, c, closed) {
  if (c.status !== "pending") throw new Error("wrong_status");
  await m.call("service", "checkout_switch", c.id, c.method, closed);
  return again(m, c.id);
}

/** The QR for a checkout: one PaymentIntent each, however often the page asks. `state` = "paid" when the money is there already.
 * @param {import("./market.js").Market} m @param {Ask} ask @param {any} c @returns {Promise<any>} */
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
      }, keyOf(c));
  if (!c.intent_id) await keep(m, ask, c, intent.id, () => ask(`/payment_intents/${encodeURIComponent(intent.id)}/cancel`, { cancellation_reason: "abandoned" }));
  if (intent.status === "canceled" && c.turn !== undefined) return qrFor(m, ask, await turn(m, c, intent.id));
  if (intent.status === "succeeded" || intent.status === "processing") return { data: null, qr: null, testUrl: null, state: await syncOne(m, ask, { ...c, intent_id: intent.id }) };
  // The last QR ran out or was refused: ask for a new one on the same PaymentIntent.
  if (intent.status === "requires_payment_method") intent = await ask(`/payment_intents/${encodeURIComponent(intent.id)}/confirm`, PROMPTPAY);
  const qr = intent.next_action?.promptpay_display_qr_code;
  return { data: qr?.data ?? null, qr: qr?.image_url_png ?? null, testUrl: qr?.hosted_instructions_url ?? null };
}

/** Stripe's own card page for a checkout: card numbers never touch us, and Stripe asks the bank to check (3-D Secure) when needed.
 * Test money only: stripeWith() takes no live key, and a fee on top of a card waits for Stripe's written word.
 * @param {import("./market.js").Market} m @param {Ask} ask @param {any} c @param {string} site where the buyer comes back to @returns {Promise<any>} */
export async function cardPage(m, ask, c, site) {
  const back = `${site}/market/pay/${c.id}`;
  const s = c.intent_id
    ? await ask(`/checkout/sessions/${encodeURIComponent(c.intent_id)}`)
    : await ask("/checkout/sessions", {
        mode: "payment",
        "payment_method_types[]": "card",
        "line_items[0][quantity]": "1",
        "line_items[0][price_data][currency]": "thb",
        "line_items[0][price_data][unit_amount]": String(c.total_satang),
        "line_items[0][price_data][product_data][name]": `SAMECOR ${c.id.slice(0, 8).toUpperCase()}`,
        success_url: back,
        cancel_url: back,
        "metadata[kind]": KIND,
        "metadata[checkout_id]": c.id,
      }, keyOf(c, "-card"));
  if (!c.intent_id) await keep(m, ask, c, s.id, () => ask(`/checkout/sessions/${encodeURIComponent(s.id)}/expire`, {}));
  if (s.status === "expired" && c.turn !== undefined) return cardPage(m, ask, await turn(m, c, s.id), site);
  if (s.status === "complete") return { data: null, qr: null, testUrl: null, state: await syncOne(m, ask, { ...c, intent_id: s.id }) };
  return { data: null, qr: null, testUrl: null, cardUrl: s.url ?? null };
}

/** A card session, seen as the payment inside it. @param {Ask} ask @param {any} c */
async function sessionAsIntent(ask, c) {
  const s = await ask(`/checkout/sessions/${encodeURIComponent(c.intent_id)}?expand[]=payment_intent.latest_charge.balance_transaction`);
  if (s.payment_status === "paid") return { ...s.payment_intent, metadata: s.metadata };
  if (s.status === "expired") return { id: s.id, metadata: s.metadata, status: "canceled" };
  return { id: s.id, metadata: s.metadata, status: s.status };
}

/** Money back to the cards it came from. Without Stripe (or for a made-up payment) it only says so. @param {import("./market.js").Market} m @param {Ask | null} ask */
export async function refundCards(m, ask) {
  for (const r of await m.q("service", "select r.id, r.amount_satang, c.provider_ref from refunds r join orders o on o.id = r.order_id join checkouts c on c.id = o.checkout_id where r.to_card and r.status = 'pending' order by r.created_at limit 10")) {
    try {
      const sim = !ask || String(r.provider_ref).startsWith("pi_sim_");
      const id = sim ? `re_sim_${r.id.slice(0, 8)}` : (await ask("/refunds", { payment_intent: r.provider_ref, amount: String(r.amount_satang), "metadata[kind]": KIND, "metadata[refund_id]": r.id }, `market-refund-${r.id}`)).id;
      await m.call("service", "refund_card_done", r.id, id);
    } catch (e) { console.error("[stripe] refund", r.id, /** @type {Error} */ (e).message); }
  }
}

/** What Stripe says about a checkout. paid: booked. wait: Stripe has the money or is busy with it, ask again. open: can still be paid. closed: can't be paid any more.
 * @typedef {"paid" | "wait" | "open" | "closed"} State */

/** Bring one checkout in line with Stripe. Safe to repeat. `shut` = also close what is still open, so that something else can take its place.
 * @param {import("./market.js").Market} m @param {Ask} ask @param {any} c checkout @returns {Promise<State>} */
export async function syncOne(m, ask, c, shut = false) {
  const card = c.intent_id.startsWith("cs_");
  const look = () => (card ? sessionAsIntent(ask, c) : read(ask, c.intent_id));
  /** @param {any} intent @returns {Promise<State>} */
  const settle = async (intent) => {
    if (intent.metadata?.kind !== KIND || intent.metadata?.checkout_id !== c.id) throw new Error("stripe_failed");
    if (intent.status === "succeeded") {
      const bt = intent.latest_charge?.balance_transaction;
      if (typeof bt?.fee !== "number" || !bt.available_on) return "wait"; // Stripe hasn't worked out its fee yet: next time.
      // available_on is real time; the preview's clock may be ahead of it.
      await m.q("service", "select payment_succeeded($1, $2, $3, $4, $5, $6, clock() + ($7::timestamptz - now()))",
        [`${intent.id}:succeeded`, c.id, intent.id, intent.amount_received, intent.currency, bt.fee, new Date(bt.available_on * 1000).toISOString()]);
      await m.call("service", "checkout_intent", c.id, c.intent_id, false);
      return "paid";
    }
    if (intent.status === "canceled") {
      await m.call("service", "checkout_intent", c.id, c.intent_id, false);
      return "closed";
    }
    // "complete" without the money yet is a card page that was just sent.
    return intent.status === "processing" || intent.status === "complete" ? "wait" : "open";
  };
  const now = await settle(await look());
  if (now !== "open" || (c.status === "pending" && !shut)) return now;
  // The work is back on sale, or the buyer wants another way to pay: this one must stop working first.
  // Paid this very second? Then Stripe refuses to close it, and the second look finds the money.
  await (card ? ask(`/checkout/sessions/${encodeURIComponent(c.intent_id)}/expire`, {}) : ask(`/payment_intents/${encodeURIComponent(c.intent_id)}/cancel`, { cancellation_reason: "abandoned" })).catch(() => undefined);
  return settle(await look());
}

/** Close what a checkout has open at Stripe. "paid" = too late, it is paid. Anything we can't be sure of is an error: nothing changes, and nobody is asked to pay again.
 * @param {import("./market.js").Market} m @param {Ask | null} ask @param {any} c @returns {Promise<"paid" | "closed">} */
export async function shut(m, ask, c) {
  if (c.status === "paid") return "paid";
  if (!ask || !c.intent_id || (!c.intent_open && c.status !== "pending")) return "closed";
  const s = await syncOne(m, ask, c, true);
  if (s === "paid" || s === "closed") return s;
  throw new Error("stripe_busy");
}

/** Before this person pays for anything new: is something they already paid for still on its way here? Answers with that payment.
 * What can still be paid is closed first. @param {import("./market.js").Market} m @param {Ask | null} ask @param {string} who @param {unknown} request */
export async function paidAlready(m, ask, who, request) {
  for (const c of await m.q("service", "select * from checkouts where buyer_id = $1 and request_id <> $2 and (status = 'pending' or intent_open) order by created_at desc limit 5", [who, request]))
    if ((await shut(m, ask, c)) === "paid") return c.id;
  return null;
}

/** A new payment has just taken the place of the ones before it. Another tab may have shown and even paid a QR between our look and that moment,
 * so look once more before this one gets a QR: an old one that is still open closes here, and a paid one wins over the new one.
 * @param {import("./market.js").Market} m @param {Ask | null} ask @param {string} who @param {unknown} request @param {string} id the new one */
export async function onlyOne(m, ask, who, request, id) {
  const paid = ask && (await paidAlready(m, ask, who, request));
  if (!paid) return id;
  await m.call(who, "checkout_cancel", id).catch((e) => console.error("[market] second payment", id, e.message));
  return paid;
}

/** Money Stripe put in our balance that belongs to no payment: a QR scanned twice comes in this way (docs.stripe.com/payments/promptpay, "Repeated payments").
 * Stripe doesn't say which QR it was, so our team is told and looks it up. @param {import("./market.js").Market} m @param {Ask} ask */
const KNOWN = /^(charge|payment|refund|payout|topup|transfer|application_fee|advance|anticipation|issuing|reserve|payment_reversal|payment_refund|payment_failure_refund|payment_network_reserve|payment_unreconciled|risk_reserved|obligation|connect_collection|climate|contribution|stripe_)/;
export async function findExtra(m, ask, now = Date.now()) {
  const { data = [] } = await ask(`/balance_transactions?limit=100&created[gte]=${Math.floor(now / 1000) - 3 * 86400}`);
  for (const t of data) {
    if (!(t.amount > 0) || t.currency !== "thb" || (KNOWN.test(t.type) && t.type !== "payment_unreconciled")) continue;
    await m.q("service", "select overpaid_found($1, null, $2, clock() + ($3::timestamptz - now()), $4)", [t.id, t.amount, new Date((t.available_on ?? now / 1000) * 1000).toISOString(), t.description ?? t.type]);
  }
}

/** @param {import("./market.js").Market} m @param {Ask} ask */
export async function syncAll(m, ask) {
  for (const c of await m.q("service", "select id, status, intent_id from checkouts where intent_open order by created_at limit 10")) {
    await syncOne(m, ask, c).catch((e) => console.error("[stripe] sync", c.id, e.message));
  }
}
