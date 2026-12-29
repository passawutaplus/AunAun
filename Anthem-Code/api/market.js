/**
 * The marketplace's only server address. POST JSON, answers { v } or { error }.
 * PREVIEW ONLY: the visitor picks which made-up person to be, so it answers 404 unless this deployment is the
 * preview (see isPreview), which sits behind Vercel's login. Before samecor.com gets it, `actor` must come from the session.
 */
import { connect } from "./_market/db.js";
import { Market } from "./_market/market.js";
import { QUERIES } from "./_market/queries.js";
import { WHO } from "./_market/people.js";
import { seed } from "./_market/seed.js";
import { postBelongs, profileOf } from "./_market/samecor.js";
import { SELLS_FILES } from "../src/market/sells.js";
import { cardPage, qrFor, refundCards, stripeWith, syncAll, syncOne } from "./_market/stripe.js";

const PEOPLE = new Set(Object.values(WHO));
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
/** @type {Market | undefined} */
let market;
let lastRound = 0;

/** What a server clock would do: once a minute at most, on the back of a visit. @param {Market} m @param {import("./_market/stripe.js").Ask | null} ask */
async function round(m, ask, now = Date.now()) {
  if (now - lastRound < 60_000) return;
  lastRound = now;
  // Money first: something paid in time must not expire.
  if (ask) await syncAll(m, ask);
  await m.call("service", "tick");
  await refundCards(m, ask);
}

/** @param {any} b @param {string} site @returns {Promise<any>} */
async function run(b, site) {
  const m = (market ??= new Market(connect(process.env.MARKET_DATABASE_URL ?? "")));
  const ask = stripeWith(process.env.STRIPE_SANDBOX_API_KEY, process.env.STRIPE_FAKE_URL);
  const actor = b.actor ?? null;
  if (actor !== null && !PEOPLE.has(actor)) throw new Error("bad_request");
  const list = Array.isArray(b.args) ? b.args : [];

  if (b.op === "start") {
    if (!(await m.q("service", "select 1 from people limit 1")).length) await seed(m);
    await round(m, ask);
    return { stripe: !!ask };
  }
  if (b.op === "read") {
    if (!Object.hasOwn(QUERIES, b.name)) throw new Error("bad_request");
    return m.q(actor, QUERIES[/** @type {keyof typeof QUERIES} */ (b.name)], list);
  }
  // Links to the main site are checked there first. "post_check" only looks, so a form can ask before it saves.
  if (b.op === "post_check" || (b.op === "call" && b.name === "listing_post" && list[1])) {
    const post = String(b.op === "call" ? list[1] : b.post).toLowerCase();
    if (!UUID.test(post)) throw new Error("post_wrong");
    const [shop] = await m.q(actor, QUERIES.shop, [actor]);
    await postBelongs(post, shop?.profile ?? "");
    if (b.op === "post_check") return null;
  }
  if (b.op === "call" && b.name === "listing_save" && !SELLS_FILES) {
    if (typeof list[1] !== "object") throw new Error("bad_request");
    if (list[1]?.kind === "digital") throw new Error("files_later");
  }
  if (b.op === "call" && b.name === "shop_profile") return m.call(actor, "shop_profile", await profileOf(list[0]));
  if (b.op === "call") {
    const v = await m.call(actor, String(b.name), ...list);
    // Whatever just started a refund to a card: send it now, not on the next round.
    if (/^(order_|part_|dispute_|return_|shop_refund)/.test(b.name)) await refundCards(m, ask);
    return v;
  }
  if (b.op === "tick") return round(m, ask);
  if (b.op === "skip") {
    if (![1, 24, 168].includes(b.hours)) throw new Error("bad_request");
    if (ask) await syncAll(m, ask);
    await m.skip(b.hours);
    return refundCards(m, ask);
  }
  if (b.op === "reset") {
    if (ask) {
      // Old QR codes must stop working before their checkouts are gone.
      await m.q("service", "update checkouts set expires_at = clock() where status = 'pending'");
      await m.call("service", "tick");
      await syncAll(m, ask);
    }
    await m.call("service", "reset_all");
    return seed(m);
  }
  if (b.op === "pay" || b.op === "sync") {
    if (!UUID.test(b.id)) throw new Error("bad_request");
    const [c] = await m.q(actor, QUERIES.checkout, [b.id]);
    if (!c) throw new Error("not_found");
    if (b.op === "pay") {
      if (!ask) {
        await m.pay(c.id);
        return null;
      }
      if (c.status !== "pending") throw new Error("wrong_status");
      return c.method === "card" ? cardPage(m, ask, c, site) : qrFor(m, ask, c);
    }
    if (ask && c.intent_id && c.status !== "paid") await syncOne(m, ask, c);
    return null;
  }
  throw new Error("bad_request");
}

/** Never on samecor.com, whatever its settings say. @param {any} req */
const isPreview = (req) =>
  process.env.VITE_MARKET_PREVIEW === "true" && !!process.env.MARKET_DATABASE_URL && !/(^|\.)samecor\.com(:|$)/i.test(String(req.headers.host));

/** Where this page is, to come back to from Stripe. @param {any} req */
const siteOf = (req) => { const h = String(req.headers.host); return `${/^(127\.0\.0\.1|localhost)(:|$)/.test(h) ? "http" : "https"}://${h}`; };

/** @param {any} req @param {any} res */
export default async function handler(req, res) {
  if (!isPreview(req)) return res.status(404).json({ error: "not_found" });
  res.setHeader("Cache-Control", "no-store");
  // Opened in a browser: is the shop up? Says nothing but that.
  if (req.method === "GET") return run({ op: "start" }, "").then((v) => res.status(200).json({ ok: true, ...v }), (e) => (console.error("[market]", e.code, e.message), res.status(500).json({ ok: false })));
  if (req.method !== "POST" || !String(req.headers["content-type"]).startsWith("application/json")) return res.status(405).json({ error: "bad_request" });
  try {
    res.status(200).json({ v: (await run(req.body ?? {}, siteOf(req))) ?? null });
  } catch (e) {
    const err = /** @type {any} */ (e);
    // P0001 = a rule of ours said no; its message is a code the page has words for.
    const ours = err.code === "P0001" || (!err.code && /^[a-z_]+$/.test(err.message));
    if (!ours) console.error("[market]", err.code, err.message);
    res.status(ours ? 400 : 500).json({ error: ours ? err.message : "server_error" });
  }
}
