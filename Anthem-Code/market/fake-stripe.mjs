/** Stands in for Stripe on this computer: PromptPay and card payments, refunds, and their test page. Usage: node market/fake-stripe.mjs [port] */
import http from "node:http";

const port = Number(process.argv[2] ?? 8790);
const intents = new Map();
const byKey = new Map();
/** Money that came in on top of a payment: POST /extra/<satang>. */
const extra = [];
/** POST /slow/<ms>: answer late; over 2000, late and with an error. */
let slow = 0;
const flat = { data: "FAKE STRIPE: not a payment", image_url_png: "data:image/gif;base64,R0lGODlhAQABAAAAACw=", hosted_instructions_url: "" };
const ready = (i) => {
  i.status = "requires_action";
  i.next_action = { promptpay_display_qr_code: { ...flat, hosted_instructions_url: `http://127.0.0.1:${port}/test/${i.id}` } };
};
http.createServer(async (req, res) => {
  let body = "";
  for await (const part of req) body += part;
  const p = new URLSearchParams(body);
  const { pathname } = new URL(req.url, "http://x");
  const say = (code, data) => res.writeHead(code, { "Content-Type": "application/json" }).end(JSON.stringify(data));
  const [, , kind, id, verb] = pathname.split("/");

  if (kind === "balance_transactions") return say(200, { data: extra });
  if (pathname.startsWith("/extra/")) { extra.push({ id: `txn_fake${extra.length + 1}_${Date.now()}`, type: "payment_unreconciled", amount: Number(kind), currency: "thb", available_on: Math.floor(Date.now() / 1000) + 7 * 86400, description: "Excess funds" }); return say(200, {}); }
  if (pathname.startsWith("/slow/")) { slow = Number(kind); return say(200, {}); }
  if (slow && pathname.startsWith("/v1/")) { await new Promise((ok) => setTimeout(ok, slow)); if (slow > 2000) return say(500, { error: { type: "api_error" } }); }
  if (pathname.startsWith("/card/")) {
    const s = intents.get(kind);
    if (req.method === "POST" && s.status === "open") {
      Object.assign(s, { status: "complete", payment_status: "paid", payment_intent: { id: `pi_card_${s.id}`, status: "succeeded", amount_received: s.amount, currency: "thb",
        latest_charge: { balance_transaction: { fee: Math.round((s.amount * 0.0365 + 1000) * 1.07), available_on: Math.floor(Date.now() / 1000) + 7 * 86400 } } } });
      return res.writeHead(303, { Location: s.back }).end();
    }
    return res.writeHead(200, { "Content-Type": "text/html" }).end(`<p>${s.status}</p><form method="post"><button>Pay</button></form>`);
  }
  if (pathname.startsWith("/test/")) {
    const i = intents.get(kind);
    if (req.method === "POST" && i.status === "requires_action") {
      if (p.get("do") === "Fail") Object.assign(i, { status: "requires_payment_method", next_action: null });
      else Object.assign(i, {
        status: "succeeded", next_action: null, amount_received: i.amount,
        latest_charge: { balance_transaction: { fee: Math.round(i.amount * 0.0165 * 1.07), available_on: Math.floor(Date.now() / 1000) + 7 * 86400 } },
      });
    }
    return res.writeHead(200, { "Content-Type": "text/html" }).end(`<p>${i.status}</p><form method="post"><button name="do" value="Authorize">Authorize</button><button name="do" value="Fail">Fail</button></form>`);
  }
  if (kind === "checkout") {
    // /v1/checkout/sessions[/id[/expire]]: a card page. Pay with POST /card/<id>.
    const [, , , , sid, what] = pathname.split("/");
    if (!sid) {
      const key = req.headers["idempotency-key"];
      if (byKey.has(key)) return say(200, byKey.get(key));
      const s = { id: `cs_fake${intents.size + 1}_${Date.now()}`, livemode: false, status: "open", payment_status: "unpaid", amount: Number(p.get("line_items[0][price_data][unit_amount]")), back: p.get("success_url"),
        metadata: { kind: p.get("metadata[kind]"), checkout_id: p.get("metadata[checkout_id]") } };
      s.url = `http://127.0.0.1:${port}/card/${s.id}`;
      intents.set(s.id, s);
      byKey.set(key, s);
      return say(200, s);
    }
    const s = intents.get(sid);
    if (!s) return say(404, { error: { code: "resource_missing" } });
    if (what === "expire") {
      if (s.status === "complete") return say(400, { error: { code: "resource_invalid" } });
      s.status = "expired";
    }
    return say(200, s);
  }
  if (kind === "refunds") return say(200, { id: `re_fake${Date.now()}`, livemode: false, amount: Number(p.get("amount")) });
  if (!/^Bearer (sk|rk)_test_/.test(req.headers.authorization ?? "") || kind !== "payment_intents") return say(401, { error: { type: "auth" } });
  if (!id) {
    const key = req.headers["idempotency-key"];
    if (byKey.has(key)) return say(200, byKey.get(key));
    const i = {
      id: `pi_fake${intents.size + 1}_${Date.now()}`, livemode: false, amount: Number(p.get("amount")), currency: p.get("currency"),
      metadata: { kind: p.get("metadata[kind]"), checkout_id: p.get("metadata[checkout_id]") },
    };
    ready(i);
    intents.set(i.id, i);
    byKey.set(key, i);
    return say(200, i);
  }
  const i = intents.get(id);
  if (!i) return say(404, { error: { code: "resource_missing" } });
  if (verb === "confirm") ready(i);
  if (verb === "cancel") {
    if (i.status === "succeeded") return say(400, { error: { code: "payment_intent_unexpected_state" } });
    Object.assign(i, { status: "canceled", next_action: null });
  }
  say(200, i);
}).listen(port, "127.0.0.1", () => console.log(`fake Stripe on ${port}`));
