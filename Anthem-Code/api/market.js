/**
 * The marketplace's only server address. POST JSON, answers { v } or { error }.
 * PREVIEW ONLY: the visitor picks which made-up person to be, so it answers 404 unless this deployment is the
 * preview (see isPreview), and only to somebody who came by the owner's or the testers' link (see _market/pass.js).
 * Before samecor.com gets it, `actor` must come from the session.
 */
import { connect } from "./_market/db.js";
import { Market } from "./_market/market.js";
import { LATER, QUERIES } from "./_market/queries.js";
import { WHO } from "./_market/people.js";
import { seed, seedTester } from "./_market/seed.js";
import { ROUNDS, seedMock } from "./_market/mock.js";
import { cookieOf, gate, setCookie, TESTER_OPS } from "./_market/pass.js";
import { postBelongs, postsOf, profileOf } from "./_market/samecor.js";
import { SELLS_FILES } from "../src/market/sells.js";
import { cardPage, findExtra, qrFor, refundCards, shut, stripeWith, syncAll, syncOne } from "./_market/stripe.js";

const PEOPLE = new Set(Object.values(WHO));
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
/** @type {Market | undefined} */
let market;
let lastRound = 0, lastExtra = 0;
/** No such table, column or function: a file in market/sql that isn't installed yet. */
const MISSING = new Set(["42P01", "42703", "42883"]);
const FIRST_SLIDES = [["Painted by hand", "ต้นฉบับ มีชิ้นเดียว", "tide", "painting"], ["Ton Press", "ภาพพิมพ์มือจากกรุงเทพฯ", "grid", "handmade_print"], ["Prints for your wall", "เริ่มต้นหลักร้อย", "suns", "art_print"]]
  .map(([title, line, img, cat]) => ({ id: img, title, line, image: `/images/market/${img}.webp`, link: `/market?cat=${cat}`, shown: true }));

/** What a server clock would do: once a minute at most, on the back of a visit. @param {Market} m @param {import("./_market/stripe.js").Ask | null} ask */
async function round(m, ask, now = Date.now()) {
  if (now - lastRound < 60_000) return;
  lastRound = now;
  // Money first: something paid in time must not expire.
  if (ask) await syncAll(m, ask);
  await m.call("service", "tick");
  await refundCards(m, ask);
  if (ask && now - lastExtra > 600_000) {
    lastExtra = now;
    await findExtra(m, ask, now).catch((e) => MISSING.has(e.code) || console.error("[stripe] extra", e.message));
  }
}

/** Changing the way to pay needs 022_pay_popup.sql. Until then a checkout keeps the one it started with. @type {boolean | undefined} */
let turns;
const canTurn = async (/** @type {Market} */ m) => (turns ||= (await m.q("service", "select to_regprocedure('mkt_preview.checkout_switch(uuid, text, text)') is not null v"))[0].v);

/** Before this person pays for anything new: is something they already paid for still on its way here? Answers with that payment.
 * What can still be paid is closed first. @param {Market} m @param {import("./_market/stripe.js").Ask | null} ask @param {string} who @param {unknown} request */
async function paidAlready(m, ask, who, request) {
  for (const c of await m.q("service", "select * from checkouts where buyer_id = $1 and request_id <> $2 and (status = 'pending' or intent_open) order by created_at desc limit 5", [who, request]))
    if ((await shut(m, ask, c)) === "paid") return c.id;
  return null;
}

/** Nobody changes things forty times in ten seconds by hand. Each server counts for itself, so this slows a script down; it is not a wall. @type {Map<string, number[]>} */
const lately = new Map();
function calm(/** @type {string | null} */ who, now = Date.now()) {
  if (!who) return;
  const at = (lately.get(who) ?? []).filter((t) => now - t < 10_000);
  if (at.length >= 40) throw new Error("slow_down");
  lately.set(who, [...at, now]);
  if (lately.size > 5000) lately.clear();
}
/** What calls itself a picture must begin like one. @param {unknown} v */
function realPictures(v) {
  if (Array.isArray(v)) return v.forEach(realPictures);
  if (v && typeof v === "object") return Object.values(v).forEach(realPictures);
  const [, type, data] = typeof v === "string" ? v.match(/^data:image\/(\w+);base64,([A-Za-z0-9+/=]{0,24})/) ?? [] : [];
  if (!type) return;
  const head = Buffer.from(data, "base64").toString("latin1");
  if (!(type === "jpeg" ? head.startsWith("\xff\xd8\xff") : type === "png" ? head.startsWith("\x89PNG") : type === "webp" && head.startsWith("RIFF") && head.slice(8, 12) === "WEBP")) throw new Error("photo_wrong");
}

const db = () => (market ??= new Market(connect(process.env.MARKET_DATABASE_URL ?? "")));

/** Pictures of real ID cards and real bank accounts have no place in a trial. @param {any} p */
const madeUp = (p) => ({ ...p, card: "/images/market/sample-id.webp", face: "/images/market/sample-selfie.webp", account_no: "0000000000" });

/** What our team does by hand is done at once for a tester: opening a shop, sending a withdrawal. @param {Market} m @param {string} fn @param {string} who @param {any} v */
async function teamFor(m, fn, who, v) {
  if (fn === "shop_apply") await m.call(WHO.admin, "shop_decide", who, true, "");
  // The pretend bank may be empty; then it waits for us like any other.
  if (fn === "payout_request") await m.call(WHO.admin, "payout_close", v, true, `TEST-${String(v).slice(0, 8)}`).catch((e) => console.error("[market] payout", e.message));
}

/** @param {any} b @param {string} site @param {import("./_market/pass.js").Pass} pass @returns {Promise<any>} */
async function run(b, site, pass) {
  const m = db();
  const ask = stripeWith(process.env.STRIPE_SANDBOX_API_KEY, process.env.STRIPE_FAKE_URL);
  const actor = b.actor ?? null;
  if (actor !== null && !(pass.owner ? PEOPLE.has(actor) : actor === pass.buyer || actor === pass.artist)) throw new Error("not_allowed");
  if (!pass.owner && !TESTER_OPS.has(b.op)) throw new Error("not_allowed");
  const list = Array.isArray(b.args) ? b.args : [];
  if (b.op === "call") { calm(actor); realPictures(list); }

  if (b.op === "start") {
    if (!(await m.q("service", "select 1 from people limit 1")).length) await seed(m);
    await round(m, ask);
    const can = { stripe: !!ask, turns: await canTurn(m) };
    if (pass.owner) return { ...can, you: null };
    const two = await m.q("service", "select id, name from people where tester and id = any($1::uuid[])", [[pass.buyer, pass.artist]]);
    // Everything was cleared since: come in again.
    if (two.length < 2) throw new Error("need_link");
    const name = (/** @type {string} */ id) => two.find((p) => p.id === id)?.name;
    return { ...can, you: { buyer: pass.buyer, artist: pass.artist, name: name(pass.buyer), shop: name(pass.artist) } };
  }
  if (b.op === "read") {
    if (!Object.hasOwn(QUERIES, b.name)) throw new Error("bad_request");
    return m.q(actor, QUERIES[/** @type {keyof typeof QUERIES} */ (b.name)], list).catch((e) => {
      // Until 017_slides.sql is installed: the same three it starts with.
      if (b.name === "slides" && e.code === "42P01") return FIRST_SLIDES;
      if (LATER.has(b.name) && MISSING.has(e.code)) return [];
      throw e;
    });
  }
  // Links to the main site are checked there first. "post_check" only looks, so a form can ask before it saves.
  if (b.op === "post_check" || (b.op === "call" && b.name === "listing_post" && list[1])) {
    const post = String(b.op === "call" ? list[1] : b.post).toLowerCase();
    if (!UUID.test(post)) throw new Error("post_wrong");
    const [shop] = await m.q(actor, QUERIES.shop, [actor]);
    await postBelongs(post, shop?.profile ?? "");
    if (b.op === "post_check") return null;
  }
  // The artist's own posts, to send into a chat. What is sent is looked up here again: the page says only which one.
  if (b.op === "posts" || (b.op === "call" && b.name === "card_send" && list[2]?.kind === "post")) {
    const [shop] = actor ? await m.q(actor, QUERIES.shop, [actor]) : [];
    if (!shop?.profile) throw new Error("profile_first");
    if (b.op === "posts") return postsOf(shop.profile);
    const post = String(list[2].id).toLowerCase();
    if (!UUID.test(post)) throw new Error("post_wrong");
    list[2] = { kind: "post", id: post, ...(await postBelongs(post, shop.profile)) };
  }
  if (b.op === "call" && b.name === "listing_save" && !SELLS_FILES) {
    if (typeof list[1] !== "object") throw new Error("bad_request");
    if (list[1]?.kind === "digital") throw new Error("files_later");
  }
  if (b.op === "call" && b.name === "shop_profile") return m.call(actor, "shop_profile", await profileOf(list[0]));
  if (b.op === "call") {
    if (!pass.owner && b.name === "shop_apply") list[0] = madeUp(list[0]);
    // A tester's account number is never kept, but one that can't be right is still refused.
    if (!pass.owner && ["bank_change", "refund_to"].includes(b.name)) {
      const at = b.name === "bank_change" ? 2 : 3;
      if (/^\d{10,15}$/.test(String(list[at] ?? "").replace(/\D/g, ""))) list[at] = "0000000000";
    }
    if (actor && b.name === "checkout_cancel") return run({ ...b, op: "cancel", id: list[0] }, site, pass);
    if (actor && /^checkout_(pay|start)$/.test(b.name) && UUID.test(String(list[0]))) {
      const paid = await paidAlready(m, ask, actor, list[0]);
      if (paid) return paid;
    }
    const v = await m.call(actor, String(b.name), ...list).catch((e) => {
      // Until 018_after_review.sql is installed: the report is about the whole order, and its words say which pieces.
      if (b.name === "dispute_open_pieces" && e.code === "42883") return m.call(actor, "dispute_open", ...list.slice(0, 4));
      // The same for 019_decide_and_tools.sql. Counting a visit is nobody's worry; the rest says so.
      if (e.code === "42883" && b.name === "view_add") return null;
      if (e.code === "42883") throw new Error("not_yet");
      throw e;
    });
    if (!pass.owner && actor) await teamFor(m, b.name, actor, v);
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
  // One round a call; says how many rounds are left.
  if (b.op === "mock") {
    if (!Number.isInteger(b.round) || b.round < 0 || b.round >= ROUNDS) throw new Error("bad_request");
    return { added: await seedMock(m, b.round), left: ROUNDS - 1 - b.round };
  }
  if (["pay", "sync", "switch", "cancel", "again"].includes(b.op)) {
    if (!UUID.test(b.id)) throw new Error("bad_request");
    const [c] = await m.q(actor, QUERIES.checkout, [b.id]);
    if (!c || !actor) throw new Error("not_found");
    if (b.op === "pay") {
      if (c.status !== "pending" && ask) throw new Error("wrong_status");
      if (!ask) {
        await m.pay(c.id);
        return null;
      }
      return c.method === "card" ? cardPage(m, ask, c, site) : qrFor(m, ask, c);
    }
    if (b.op === "sync") {
      if (c.status === "paid") return "paid";
      const late = async () => c.status === "pending" && (await m.q("service", "select expires_at <= clock() v from checkouts where id = $1", [c.id]))[0].v;
      const state = ask && c.intent_id && (c.intent_open || c.status === "pending") ? await syncOne(m, ask, c) : c.status === "pending" ? "open" : "closed";
      // Time is up and there is no money: say so now, not on the next round.
      if (state !== "paid" && state !== "wait" && (await late())) {
        await m.call("service", "tick");
        if (ask && c.intent_id) await syncOne(m, ask, { ...c, status: "expired" }).catch((e) => console.error("[stripe] sync", c.id, e.message));
      }
      return state;
    }
    if (b.op === "switch") {
      if (!["qr", "card"].includes(b.method)) throw new Error("bad_request");
      if (!(await canTurn(m))) throw new Error("not_yet");
      if (c.method === b.method && c.status === "pending") return null;
      // Said no before anything is closed, so a shop without cards never costs the buyer their QR.
      const [price] = await m.q(actor, "select off_by from checkout_prices($1) where method = $2", [c.id, b.method]);
      if (price?.off_by) throw new Error(price.off_by === "too_high" ? "amount_high" : "card_off");
      if ((await shut(m, ask, c)) === "paid") return "paid";
      await m.call("service", "checkout_switch", c.id, b.method, c.intent_id);
      return null;
    }
    if (b.op === "cancel") {
      if ((await shut(m, ask, c)) === "paid") return "paid";
      await m.call(actor, "checkout_cancel", c.id);
      return null;
    }
    // "again": the same cart, address and price as the payment that ran out, as a new one. Anything different goes past the buyer's eyes first.
    if (!UUID.test(b.request)) throw new Error("bad_request");
    if (c.status === "pending") throw new Error("wrong_status");
    const paid = (await shut(m, ask, c)) === "paid" ? c.id : await paidAlready(m, ask, actor, b.request);
    if (paid) return paid;
    const id = await m.call(actor, "checkout_pay", b.request, c.ship_name, c.ship_phone, c.ship_address, c.total_satang, c.method ?? "qr", c.code);
    const [gift] = await m.q("service", "select to_jsonb(o)->>'gift' v from orders o where checkout_id = $1 and to_jsonb(o)->>'gift' is not null limit 1", [c.id]).catch(() => []);
    if (gift) await m.call(actor, "gift_set", id, gift.v);
    return id;
  }
  throw new Error("bad_request");
}

/** Never on samecor.com, whatever its settings say. @param {any} req */
const isPreview = (req) =>
  process.env.VITE_MARKET_PREVIEW === "true" && !!process.env.MARKET_DATABASE_URL && !/(^|\.)samecor\.com(:|$)/i.test(String(req.headers.host));

/** Where this page is, to come back to from Stripe. @param {any} req */
const siteOf = (req) => { const h = String(req.headers.host); return `${/^(127\.0\.0\.1|localhost)(:|$)/.test(h) ? "http" : "https"}://${h}`; };

const NAME = "SAMECOR (trial)";
/** The trial app's own card for the home screen. An app added on an iPhone starts without the browser's cookies, so it opens with the pass. @param {string} token */
const manifest = (token) => ({
  id: "/market", name: NAME, short_name: "SAMECOR trial", description: "ทดลองซื้อขายงานศิลปะ เงินจำลองทั้งหมด", start_url: token ? `/?pass=${encodeURIComponent(token)}` : "/", scope: "/", display: "standalone",
  background_color: "#F2F2F0", theme_color: "#F2F2F0", lang: "th", categories: ["shopping", "art"],
  icons: [["192x192", "any", "192"], ["512x512", "any", "512"], ["512x512", "maskable", "maskable-512"]].map(([sizes, purpose, f]) => ({ src: `/icons/market-${f}.png`, sizes, type: "image/png", purpose })),
});

/** @param {any} req @param {any} res */
export default async function handler(req, res) {
  if (!isPreview(req)) return res.status(404).json({ error: "not_found" });
  const door = gate(process.env);
  // On Vercel the preview never opens without its keys. On a developer's own computer it needs none.
  if (!door.on && process.env.VERCEL) return res.status(404).json({ error: "not_found" });
  res.setHeader("Cache-Control", "no-store");
  /** @type {import("./_market/pass.js").Pass | null} */
  let pass = door.on ? door.read(cookieOf(req)) : { owner: true };
  if (req.method === "GET") {
    const app = String(req.url).match(/[?&]app=([^&]*)/);
    if (app) return res.status(200).json(manifest(door.on && door.read(decodeURIComponent(app[1])) ? decodeURIComponent(app[1]) : ""));
    // Opened in a browser: is the shop up? Says nothing but that.
    return db().q("service", "select 1").then(() => res.status(200).json({ ok: true }), (e) => (console.error("[market]", e.code, e.message), res.status(500).json({ ok: false })));
  }
  if (req.method !== "POST" || !String(req.headers["content-type"]).startsWith("application/json")) return res.status(405).json({ error: "bad_request" });
  try {
    const b = req.body ?? {}, site = siteOf(req);
    /** @param {import("./_market/pass.js").Pass} p */
    const welcome = (p) => { pass = p; res.setHeader("Set-Cookie", setCookie(door.write(p), site.startsWith("https"))); };
    if (door.on && b.op === "enter") {
      const back = door.read(b.pass);
      const as = door.opens(b.key);
      if (back) welcome(back);
      else if (as === "owner") welcome({ owner: true });
      else if (as === "tester" && b.name) {
        const m = db();
        if (!(await m.q("service", "select 1 from people limit 1")).length) await seed(m);
        const two = await m.call("service", "tester_add", String(b.name));
        await seedTester(m, two);
        welcome({ owner: false, buyer: two.buyer, artist: two.artist });
      } else throw new Error(as ? "need_name" : "need_link");
      return res.status(200).json({ v: null });
    }
    if (!pass) throw new Error("need_link");
    const v = (await run(b, site, pass)) ?? null;
    res.status(200).json({ v: b.op === "start" ? { ...v, app: door.on ? door.write(pass) : "" } : v });
  } catch (e) {
    const err = /** @type {any} */ (e);
    // P0001 = a rule of ours said no; its message is a code the page has words for.
    // Class 22 = a value that can't be what it should be: words for a price, a number too large.
    // A number over a limit of ours, by the name of the rule it broke.
    if (err.code === "23514" && /shipping/.test(err.message)) return res.status(400).json({ error: "shipping_high" });
    const said = err.code === "P0001" || (!err.code && /^[a-z_]+$/.test(err.message)) ? err.message : /^22/.test(err.code) ? "bad_value" : "";
    if (!said) console.error("[market]", err.code, err.message);
    res.status(said ? 400 : 500).json({ error: said || "server_error" });
  }
}
