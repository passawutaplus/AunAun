/** The payment popup from every side: closing, refreshing, changing between QR and card, Stripe silent, late, paid. A local copy with market/fake-stripe.mjs only; it clears everything first.
 * Usage: node market/pay.cjs <url> [phone|ipad|wide|pc] [folder for pictures] [--en] */
const { chromium } = require("playwright");
const [url, which = "phone", out] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url ?? "")) throw new Error("local copies only");
const start = async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM }), pc = which === "pc";
  const page = await b.newPage({ viewport: { phone: { width: 390, height: 844 }, ipad: { width: 820, height: 1180 }, wide: { width: 1180, height: 820 }, pc: { width: 1440, height: 900 } }[which], hasTouch: !pc, isMobile: !pc, deviceScaleFactor: out ? 2 : 1 });
  page.setDefaultTimeout(9000);
  page.on("pageerror", (e) => console.log("FAIL page error", e.message));
  await page.goto(`${url}/market?as=buyer`);
  await page.getByRole("button", { name: /Essential only|เฉพาะที่จำเป็น/ }).click({ timeout: 4000 }).catch(() => 0);
  const api = (o) => page.evaluate(async (o) => (await fetch("/api/market", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(o) })).json(), o);
  return { page, api, url, close: () => b.close(), shot: async (n) => { if (out) { await page.waitForTimeout(500); await page.screenshot({ path: `${out}/${n}.png` }); } },
    openWork: async (t) => { const w = (await api({ op: "read", actor: null, name: "shopWindow", args: [] })).v.find((x) => x.title.includes(t)); await page.goto(`${url}/market/work/${w.id}`); await page.locator(".hero").waitFor(); } };
};
let bad = 0;
const ok = (n, v, x = "") => { if (!v) bad++; console.log(v ? "ok  " : "FAIL", n, v ? "" : x); };
(async () => {
  const h = await start(), p = h.page;
  const title = async (w) => { await p.locator("#pay-title", { hasText: w }).waitFor({ timeout: 12000 }); };
  const S = (path) => fetch("http://127.0.0.1:8790" + path, { method: "POST", redirect: "manual", headers: { "content-type": "application/x-www-form-urlencoded" }, body: "do=Authorize" });
  const shot = (n) => h.shot(`${which}-${n}`);
  const fill = async (names) => { for (const n of names) { await h.openWork(n); await p.getByRole("button", { name: "Add to cart", exact: true }).click(); await p.getByRole("button", { name: /In your cart/ }).waitFor(); } await p.goto(h.url + "/market/cart"); await p.getByRole("button", { name: "Checkout", exact: true }).click(); await p.getByText("This is a gift").waitFor(); };
  const fields = async () => { for (const [l, v] of [["Name", "มินา ตัวอย่าง"], ["Phone", "0812345678"], ["Address", "99 ถนนสุขุมวิท เขตวัฒนา"], ["Postcode", "10110"]]) { const f = p.getByLabel(l, { exact: true }).first(); if (await f.count() && !(await f.inputValue())) await f.fill(v); } };
  const pay = async () => { await fields(); await p.getByRole("button", { name: /^Pay ฿/ }).click(); await title("Payment"); await p.locator(".p-qr svg").first().waitFor(); };
  const qrPage = () => p.getByRole("link", { name: "Pay on Stripe" }).getAttribute("href");

  await p.evaluate((l) => localStorage.setItem("aplus1:locale-prefs", JSON.stringify({ ...JSON.parse(localStorage.getItem("aplus1:locale-prefs") ?? "{}"), locale: l })), process.argv.includes("--en") ? "en" : "th"); await h.api({ op: "reset" }); await p.reload();
  await fill(["Seven Suns"]); await shot("checkout"); await pay(); await shot("qr");
  const link = p.url(), first = await qrPage();
  ok("wide enough", await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  // close three ways; the payment stays
  for (const how of ["x", "esc", "back"]) { if (how === "x") await p.locator(".p-close").click(); else if (how === "esc") await p.keyboard.press("Escape"); else await p.goBack(); await p.locator(".pay-wait").waitFor(); if (how === "x") await shot("waiting"); ok(how + " -> cart", p.url().endsWith("/market/cart"), p.url()); await p.getByRole("button", { name: "Continue" }).click(); await p.locator(".p-qr svg").first().waitFor(); ok(how + " same link", p.url() === link); }
  await p.reload(); await p.locator(".p-qr svg").first().waitFor(); ok("refresh, same QR", (await qrPage()) === first && p.url() === link);
  // card: compare prices, closes the QR first
  await p.locator("input[value=card]").check(); await shot("card"); ok("still open QR after marking card", !(await (await fetch(first)).text()).includes("canceled"));
  await p.getByRole("button", { name: /by card$/ }).click();
  if ((await p.locator("#pay-sw").count())) await p.getByRole("button", { name: /by card/ }).click();
  await p.waitForURL(/8790\/card/); ok("QR closed before the card page", (await (await fetch(first)).text()).includes("canceled"));
  const cardUrl = p.url(); await p.goBack(); await title("Payment"); await p.locator(".p-hero, .p-payee").first().waitFor({ state: "attached" }); ok("back from Stripe: card option", await p.locator("input[value=card]").isChecked());
  await p.locator("input[value=qr]").check(); await shot("newqr-ask"); await p.getByRole("button", { name: "Get a new QR" }).click(); await p.locator(".p-qr svg").first().waitFor(); await shot("newqr");
  ok("card page closed", (await (await fetch(cardUrl)).text()).includes("expired"));
  const second = await qrPage(); ok("another QR", second !== first);
  // saved -> question on switching
  if (which === "pc") { const [d] = await Promise.all([p.waitForEvent("download"), p.getByRole("button", { name: "Save QR" }).click()]); await d.path(); } else { await p.evaluate(() => { navigator.share = async () => {}; }); await p.getByRole("button", { name: "Save QR" }).click(); }
  await p.locator(".p-saved").waitFor(); await shot("saved");
  await p.getByRole("button", { name: /Check my payment/ }).click(); await p.getByText(/เช็กเมื่อ|Checked at/).waitFor();
  await p.locator("input[value=card]").check(); await p.getByRole("button", { name: /by card$/ }).click(); await p.locator("#pay-sw").waitFor(); await shot("switch"); await p.getByRole("button", { name: /Keep QR/ }).click();
  // Stripe silent
  await S("/slow/2500"); await p.getByRole("button", { name: "Cancel payment" }).click(); await shot("cancel"); await p.getByRole("button", { name: /Yes, cancel/ }).click(); await title("Still checking"); await shot("stuck"); await S("/slow/0");
  // paid while asking to cancel
  await S(new URL(second).pathname); await p.getByRole("button", { name: "Try again" }).click(); await title("Payment received"); await shot("paid"); ok("paid wins over cancel", true);
  await p.goBack(); await p.waitForTimeout(600); ok("Back after paying: no QR", !(await p.locator(".p-qr").count())); await p.goForward(); await title("Payment received");
  await p.getByRole("button", { name: /^View order/ }).click(); await p.waitForURL(/my\/orders\//); ok("to the order", true); await p.goBack(); await p.waitForTimeout(600); ok("Back from the order: no QR", !(await p.locator(".p-qr").count()), p.url());
  // two shops, pay by card
  await fill(["Quiet Hills", "Bangkok Grid No. 4"]); await pay(); await p.locator("input[value=card]").check(); await p.locator(".p-bill summary").click(); await shot("two-card"); await p.getByRole("button", { name: /by card$/ }).click(); await p.waitForTimeout(400); if (await p.locator("#pay-sw").count()) await p.getByRole("button", { name: /by card/ }).click();
  await p.waitForURL(/8790\/card/); await p.getByRole("button", { name: "Pay" }).click(); await title("Payment received"); await shot("paid-card"); ok("card paid, same link", /pay\//.test(p.url()));
  // money on top
  await S("/extra/137000");
  // cancel for real, then time out
  await fill(["Night Garden"]); await pay(); await p.getByRole("button", { name: "Cancel payment" }).click(); await p.getByRole("button", { name: /Yes, cancel/ }).click(); await title("Payment cancelled"); await p.getByRole("button", { name: "Back to cart" }).click(); await p.getByRole("button", { name: "Checkout", exact: true }).waitFor();
  await p.getByRole("button", { name: "Checkout", exact: true }).click(); await p.getByText("This is a gift").waitFor(); await pay(); const third = await qrPage(), old = p.url();
  await h.api({ op: "skip", hours: 1 }); await p.reload(); await title("Time is up"); await p.waitForTimeout(600); await shot("expired"); ok("QR closed when time is up", (await (await fetch(third)).text()).includes("canceled"));
  await p.getByRole("button", { name: /Check my payment/ }).click(); await p.getByText(/เช็กเมื่อ|Checked at/).waitFor();
  await p.getByRole("button", { name: /Start a new payment/ }).click(); await title("Payment"); await p.locator(".p-qr svg").first().waitFor(); ok("a new payment", p.url() !== old); await S(new URL(await qrPage()).pathname);
  await title("Payment received"); ok("moves on by itself", true);
  const books = (await h.api({ op: "read", actor: null, name: "clock", args: [] })); ok("still answering", !!books.v);
  await h.close();
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.log("STOP", e.message.slice(0, 400), e.stack.match(/pay\.cjs:\d+/g)?.join()); process.exit(1); });
