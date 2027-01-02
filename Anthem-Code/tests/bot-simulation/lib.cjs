/** What every bot uses: a browser, `ev` to record one event, and the marketplace's API as the page itself calls it. */
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const WHO = Object.fromEntries([["buyer", 1], ["nok", 2], ["ton", 3], ["ploy", 4], ["admin", 9]].map(([k, n]) => [k, `00000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`]));
const SAMPLE = "Use a sample photo (preview)";
const PHONE = { width: 390, height: 844 };

async function runBot(bot, url, out) {
  if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(url)) throw new Error("Only a copy on this computer: it clears everything and fills in made-up orders");
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
  const events = [], loads = [], noise = [], failed = [];
  let page, context, current = "";
  const open = async (viewport = bot.viewport ?? { width: 1280, height: 800 }, more = {}) => {
    const touch = viewport.width < 1000;
    const c = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch, locale: "en-US", reducedMotion: "reduce", ...more });
    c.setDefaultTimeout(6000);
    const p = await c.newPage();
    p.on("pageerror", (e) => noise.push({ at: current, url: p.url(), kind: "exception", text: e.message }));
    // The main site's own data comes from Supabase, which this copy must not touch.
    p.on("console", (m) => m.type() === "error" && !/Failed to load resource|Failed to fetch|supabase|ERR_/i.test(m.text()) && noise.push({ at: current, url: p.url(), kind: "console", text: m.text().slice(0, 300) }));
    p.on("response", (r) => r.url().startsWith(url) && r.status() >= 400 && !r.url().includes("/_vercel/") && failed.push({ at: current, url: r.url().replace(url, ""), status: r.status() }));
    await c.route(/supabase\.co|googletagmanager|google-analytics|sentry/, (r) => r.abort());
    return { c, p };
  };
  const api = async (body) => { const r = await fetch(`${url}/api/market`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); return { status: r.status, ...(await r.json()) }; };
  /** As this person; throws the rule's name. */
  const call = async (who, name, ...args) => { let r; for (let i = 0; i < 12; i++) { r = await api({ op: "call", actor: WHO[who] ?? null, name, args }); if (r.error !== "slow_down") break; await new Promise((ok) => setTimeout(ok, 1000)); } if (r.error) throw new Error(r.error); return r.v; };
  const read = async (who, name, args = []) => { const r = await api({ op: "read", actor: WHO[who] ?? null, name, args }); if (r.error) throw new Error(r.error); return r.v; };
  const refused = async (run, code) => { try { await run(); } catch (e) { if (!code || [].concat(code).includes(e.message)) return true; throw new Error(`refused with ${e.message}, expected ${code}`); } throw new Error("was allowed"); };

  await api({ op: "reset" });
  ({ c: context, p: page } = await open());
  /** One event. `run` throws or returns false = fail; returns { warn } = works, but. */
  const ev = async (title, run) => {
    const t0 = Date.now(); current = title;
    const e = { n: events.length + 1, title, status: "pass" };
    try {
      const v = await Promise.race([run(), new Promise((_, no) => setTimeout(() => no(new Error("took over 25 seconds")), 25000))]);
      if (v === false) throw new Error("not as expected");
      if (v?.warn) Object.assign(e, { status: "warn", actual: v.warn });
    } catch (err) { Object.assign(e, { status: "fail", actual: String(err.message).replace(/\x1b\[\d+m/g, "").split("\n").slice(0, 3).join(" ").slice(0, 400) }); }
    e.ms = Date.now() - t0; e.url = page.url().replace(url, "");
    if (e.status !== "pass") { e.shot = `${bot.id}-${e.n}.png`; await page.screenshot({ path: path.join(out, e.shot) }).catch(() => delete e.shot); }
    events.push(e);
  };
  const h = {
    WHO, SAMPLE, url, api, call, read, refused, ev, open, browser, noise,
    get page() { return page; }, set page(p) { page = p; }, get context() { return context; },
    /** Be someone, somewhere; notes how long until the page stands. */
    at: async (who, to = "") => { const t = Date.now(); await page.goto(`${url}/market${to && `/${to}`}${to.includes("?") ? "&" : "?"}as=${who}`); await page.locator(".mk-page > *").first().waitFor(); loads.push(Date.now() - t); },
    press: (name, o = {}) => page.getByRole("button", { name, exact: true, ...o }).first().click(),
    says: (t) => page.locator(".toast", { hasText: t }).waitFor(),
    sees: (t, o = {}) => page.getByText(t, o).first().waitFor(),
    has: async (t) => (await page.getByText(t).count()) > 0,
    cookies: async () => { const b = page.getByRole("button", { name: /Essential only|เฉพาะที่จำเป็น/ }); await b.waitFor({ timeout: 4000 }).then(() => b.click(), () => {}); },
    work: async (title, who = null) => (await read(who, "shopWindow")).find((l) => l.title === title),
    /** Bought and paid without clicking, for bots whose job starts later. */
    bought: async (title, who = "buyer", qty = 1) => {
      const l = (await read(null, "shopWindow")).find((x) => x.title === title);
      await call(who, "cart_set", l.id, qty);
      const id = await call(who, "checkout_start", crypto.randomUUID(), "[BOT-TEST] Mina", "0812345678", "99 ถนนทดสอบ แขวงทดสอบ เขตปทุมวัน กรุงเทพฯ 10330");
      const r = await api({ op: "pay", actor: WHO[who], id }); if (r.error) throw new Error(r.error);
      return (await read(who, "buyerOrders", [WHO[who]]))[0].id;
    },
    over: (p = page) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  };
  try { await bot.run(h); } catch (e) { events.push({ n: events.length + 1, title: "ทำต่อไม่ได้", status: "fail", actual: String(e.message).slice(0, 400), ms: 0, url: page.url().replace(url, "") }); }
  await browser.close();
  return { id: bot.id, name: bot.name, viewport: bot.viewport ?? { width: 1280, height: 800 }, events, loads, noise, failed };
}

/** node run.cjs <address,address,…> <folder> [bot ids]: each address is a server with a database of its own, so bots run side by side. */
async function main(bots) {
  const [urls, out, only] = process.argv.slice(2);
  fs.mkdirSync(out, { recursive: true });
  const queue = bots.filter((b) => !only || only.split(",").includes(b.id)), done = [];
  await Promise.all(urls.split(",").map(async (u) => { for (let b; (b = queue.shift()); ) { const r = await runBot(b, u, out); done.push(r); const n = (s) => r.events.filter((e) => e.status === s).length; console.log(`${r.id} pass ${n("pass")} warn ${n("warn")} fail ${n("fail")} noise ${r.noise.length}`); for (const e of r.events.filter((x) => x.status !== "pass")) console.log(`   ${e.status} ${e.n} ${e.title}: ${e.actual}`); } }));
  const file = path.join(out, "results.json");
  const before = only && fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)).filter((r) => !done.some((d) => d.id === r.id)) : [];
  fs.writeFileSync(file, JSON.stringify([...before, ...done].sort((a, b) => (a.id < b.id ? -1 : 1)), null, 1));
}
module.exports = { main, PHONE };
