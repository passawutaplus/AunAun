/** Clicks through the whole preview as buyer, artists and admin. From the main site's home page. Usage: node market/flow.cjs <url> [folder for pictures] [--phone] [--stripe] */
const { chromium } = require("playwright");
const [url, out] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const stripe = process.argv.includes("--stripe");
const phone = process.argv.includes("--phone");
const problems = [];
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
  const page = await browser.newPage({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 860 }, deviceScaleFactor: out ? 2 : 1, hasTouch: phone, isMobile: phone });
  page.setDefaultTimeout(8000);
  
  page.on("pageerror", (e) => problems.push(`error: ${e.message}`));
  // "Failed to fetch": this script moved on while the page was still asking.
  // A build with a made-up Supabase address can't load the main site's own data: not ours to test here.
  page.on("console", (m) => m.type() === "error" && !/Failed to load resource|Failed to fetch|supabase/i.test(m.text()) && problems.push(`console: ${m.text()}`));
  const pay = async () => {
    if (!stripe) return press("Simulate payment");
    const [tab] = await Promise.all([page.waitForEvent("popup"), page.getByRole("link", { name: "Pay on Stripe" }).click()]);
    await tab.getByRole("button", { name: "Authorize" }).click();
    await tab.getByText("succeeded").waitFor();
    await tab.close();
  };
  let n = 0;
  const shot = async (name) => {
    await page.waitForTimeout(out ? 1500 : 650); // the loader fades out
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    const cut = await page.evaluate(() => [...document.querySelectorAll(".mk .card")].filter((c) => c.getBoundingClientRect().right > innerWidth).length);
    if (cut) problems.push(`${name}: ${cut} cards run off the screen`);
    if (wide > 0) problems.push(`${name}: ${wide}px wider than the screen`);
    if (out) await page.screenshot({ path: `${out}/${phone ? "m" : "d"}${String(++n).padStart(2, "0")}-${name}.png` });
  };
  const press = (name, opts = {}) => page.getByRole("button", { name, exact: true, ...opts }).click();
  /** Be someone, somewhere: a buyer's things are in My Shopping, an artist's in My Shop. */
  const at = async (who, path) => { await page.goto(`${url}/market${path && `/${path}`}?as=${who}`); await page.locator(".mk-page > *").first().waitFor(); };
  const shop = (who = "buyer", path = "") => at(who, path);
  const my = (path = "", who = "buyer") => at(who, `my${path && `/${path}`}`);
  const as = (who, path = "") => at(who, `${who === "admin" ? "admin" : "my-shop"}${path && `/${path}`}`);
  const skip = async (label) => { await page.locator(".pv > button").click(); await press(label); await page.locator(".toast span").waitFor(); await press("Close"); };
  const says = (t) => page.locator(".toast", { hasText: t }).waitFor();
  const confirm = async (label, ok, text) => { await press(label); const d = page.locator("dialog[open]"); if (text) await d.locator("input").fill(text); await d.getByRole("button", { name: ok, exact: true }).click(); await d.waitFor({ state: "detached" }); };

  await page.goto(url);
  await page.getByRole("button", { name: /Essential only|เฉพาะที่จำเป็น/ }).click();
  await page.locator(".mn-modes").getByRole("link", { name: "Shop" }).waitFor(); await shot("home");
  await page.locator(".mn-modes").getByRole("link", { name: "Shop" }).click();
  await page.getByText("Seven Suns").waitFor({ timeout: 60000 });
  await shot("shop");
  // Only the marketplace's own tab bar shows.
  if ((await page.locator(".sc-tb:visible").count()) !== (phone ? 1 : 0)) problems.push("wrong tab bar");
  // A guest: fills a cart, may not pay, has no My Shopping.
  for (const t of ["Seven Suns", "Quiet Hills", "Night Garden", "Paper Grain Pack"]) {
    await shop("guest");
    await page.getByRole("button", { name: new RegExp(t) }).click();
    if (t === "Seven Suns") await shot("work");
    await press("Add to cart");
    await page.getByRole("button", { name: /In your cart/ }).waitFor();
  }
  await shop("guest", "cart"); await shot("guest-cart");
  await my("", "guest"); await page.getByText("ล็อกอินเพื่อดูออเดอร์").waitFor(); await shot("guest-my-shopping");
  await shop("guest", "checkout"); await page.getByText("ล็อกอินแล้วไปจ่ายต่อ").waitFor();
  await shop("guest", "cart"); await press("Log in to pay"); await shot("login");
  await page.locator("dialog[open]").getByRole("button", { name: /^Mina/ }).click();
  await page.getByText("Pay with PromptPay").waitFor(); await page.getByText("Quiet Hills").waitFor(); await shot("checkout");
  await shop("buyer", "cart"); await shot("cart"); await press("Checkout");
  await page.getByRole("button", { name: /^Pay ฿/ }).click();
  await page.getByText("Waiting for your payment").waitFor(); await shot("pay");
  { const [file] = phone ? [] : await Promise.all([page.waitForEvent("download"), press("Save QR")]); if (file && out) await file.saveAs(`${out}/saved-qr.png`); }
  await pay();
  await press("View orders"); await page.locator(".order").first().waitFor(); await shot("my-orders"); await my(); await shot("my-shopping");

  // A question before buying more, answered by the artist; the bell leads there.
  await shop(); await page.getByRole("button", { name: /Seven Suns/ }).click(); await press("Ask the artist");
  await page.getByLabel("Message").fill("ใส่กรอบให้ได้ไหม"); await press("Send"); await page.locator(".talk li").first().waitFor();
  await as("nok"); await page.getByRole("button", { name: "Notifications, new" }).click(); await shot("notices"); await page.getByRole("button", { name: /ข้อความจาก Mina/ }).click();
  await page.locator(".talk li").first().waitFor(); await page.getByLabel("Message").fill("ได้ค่ะ กรอบไม้โอ๊ก เพิ่ม 450 บาท"); await press("Send"); await page.locator(".talk li.mine").waitFor(); await shot("artist-chat");
  await as("nok", "messages"); await page.locator(".order").first().waitFor(); await shot("artist-messages");
  await my("messages"); await page.locator(".order").first().click(); await page.locator(".talk li").nth(1).waitFor(); await shot("buyer-chat");

  await as("nok"); await shot("artist-overview");
  await as("nok", "orders"); await page.locator(".order", { hasText: "Seven Suns" }).click();
  await press("Accept order"); await press("Ship it");
  await page.getByLabel("Tracking number").fill("TH0123456789");
  await press("Mark as shipped"); await says("แนบรูปแพ็ก");
  await press("Use a sample photo"); await shot("artist-ship"); await page.getByLabel("ซื้อประกันขนส่งแล้ว").check(); await press("Mark as shipped"); await says("แจ้งส่งแล้ว");
  await shot("artist-order");
  await as("ton", "orders"); await page.locator(".order", { hasText: "Night Garden" }).click();
  await press("Accept order"); await press("Ship it"); await page.getByLabel("Tracking number").fill("TH999999");
  await press("Use a sample photo"); await page.getByLabel("ซื้อประกันขนส่งแล้ว").check(); await press("Mark as shipped"); await says("แจ้งส่งแล้ว");

  await my("orders"); await page.locator(".order", { hasText: "Seven Suns" }).click(); await page.getByText("TH0123456789").waitFor();
  await page.getByRole("link", { name: /^Track on/ }).waitFor(); await page.getByRole("button", { name: "It arrived" }).waitFor(); await shot("order-on-the-way");
  await as("admin", "orders"); await page.locator(".order", { hasText: "Seven Suns" }).click(); await press("Mark delivered"); await says("ของถึงแล้ว");
  await my("orders"); await page.locator(".order", { hasText: "Seven Suns" }).click(); await shot("order-delivered");
  await confirm("Confirm received", "Yes, received"); await page.getByText("Completed").first().waitFor();
  await page.getByRole("button", { name: "Write a review" }).first().click(); await page.getByLabel("Your words").fill("พิมพ์สวยมาก สีตรง"); await press("Post"); await says("ลงรีวิวแล้ว");
  await page.locator(".order", { hasText: "SCA-" }).first().click(); await page.getByText("Certificate of authenticity").waitFor(); await page.getByText("Valid", { exact: true }).waitFor(); await shot("certificate");

  await my("orders"); await page.locator(".order", { hasText: "Night Garden" }).click();
  await press("Report a problem"); await page.getByLabel("Details").fill("มุมกระดาษยับมา"); await shot("report"); await press("Send"); await says("ส่งเรื่องแล้ว");
  await as("ton", "orders"); await page.locator(".order", { hasText: "Night Garden" }).click(); await confirm("Reply", "Send", "แพ็กสองชั้นแล้ว");
  await as("admin"); await page.locator(".order", { hasText: "Night Garden" }).click(); await press("Decide"); await page.getByRole("button", { name: /work is gone/ }).click();
  await page.getByLabel("Reason").fill("ขนส่งทำยับ คืนเต็มจำนวน"); await shot("decide"); await press("Confirm"); await says("สรุปผลแล้ว");

  await skip("+7 days");
  await my("receipts"); await shot("my-receipts"); await my("certificates"); await page.getByText("Valid").first().waitFor(); await shot("my-certificates");
  await as("nok", "wallet"); await shot("wallet");
  await press("Withdraw"); await page.locator("dialog[open]").getByRole("button", { name: "Withdraw", exact: true }).click(); await says("ส่งคำขอถอนแล้ว");
  await as("admin"); await shot("admin-todo");
  await page.getByRole("button", { name: "Test slip" }).first().click(); await page.getByAltText("Test slip").waitFor(); await shot("test-slip"); await press("Close");
  await confirm("Transferred", "Confirm", "KB20261228"); await confirm("Refunded", "Confirm", "KB20261229");
  await as("admin", "books"); await page.getByText("ยอดตรงทุกบัญชี").waitFor(); await shot("books");
  await as("admin", "tax"); await page.getByText("Month by month").waitFor(); await shot("tax");
  await page.getByLabel("Tax ID").fill("123"); await press("Save"); await says("13 หลัก");
  await page.getByLabel("Tax ID").fill("1234567890123"); await press("Save"); await says("บันทึกแล้ว"); await page.waitForTimeout(500);
  await as("admin", "receipts"); await page.getByText("Refund note").first().waitFor(); await shot("receipts");
  await as("nok", "wallet"); await page.getByRole("button", { name: /Commission receipt/ }).first().click(); await shot("fee-receipt"); await press("Close");
  await my("orders"); await page.locator(".order", { hasText: "Seven Suns" }).click(); await page.getByRole("button", { name: /^Receipt/ }).click(); await shot("receipt"); await press("Close");

  await as("nok", "settings"); await press("Plan vacation"); await says("ตั้งพักร้อนแล้ว"); await skip("+1 day"); await skip("+1 hour"); await shot("vacation");
  await shop(); await page.getByText("On vacation").first().waitFor(); await shot("shop-vacation");
  await as("ploy"); if (await page.locator(".tabs").count()) problems.push("shop tools before approval");
  await shot("apply-start"); await press("Apply to sell"); await page.getByLabel("Shop name").fill("Ploy Ceramics"); await page.getByLabel("About").fill("ปั้นมือ เคลือบเอง"); await shot("apply-shop"); await press("Next");
  await page.getByLabel("Full name on ID card").fill("Ploy Sample"); await page.getByRole("button", { name: /^ID card/ }).click(); await page.getByRole("button", { name: /^Selfie/ }).click(); await shot("apply-identity"); await press("Next");
  await page.getByLabel("Last 4 digits").fill("1234"); await shot("apply-bank"); await press("Next"); await page.locator(".check input").check(); await shot("apply-review"); await press("Send for review"); await says("ส่งให้ทีมตรวจแล้ว");
  await shot("in-review"); if (await page.locator(".tabs").count()) problems.push("shop tools while in review");
  await as("admin"); await shot("admin-review"); await press("Approve"); await says("อนุมัติแล้ว");
  await as("ploy"); await page.locator(".tabs").waitFor(); await shot("shop-open");
  await as("ploy", "works"); await press("Add a work"); await page.getByLabel("Title").fill("Clay Moon"); await page.getByLabel("Size", { exact: true }).fill("A4"); await page.getByLabel("Price (THB)").fill("900"); await page.getByLabel("Packed weight (g)").fill("900"); await page.getByLabel("Packed size").fill("30 × 30 × 15 cm"); await page.getByLabel("Shipping (THB)").fill("95"); await page.getByLabel("Each extra piece").fill("40"); await page.locator("fieldset").scrollIntoViewIfNeeded(); await shot("add-work"); await press("Save"); await says("บันทึกแล้ว"); await page.waitForTimeout(500);
  await as("admin", "shops"); await shot("shops");
  await page.reload(); await page.getByText("Clay Moon").waitFor({ timeout: 30000 }); // kept after a refresh


  // Paying after the 30 minutes: still in stock here, so the order goes through.
  await my("orders"); await shop(); await page.getByRole("button", { name: /Vessel Study/ }).click(); await press("Add to cart");
  await page.getByRole("button", { name: /In your cart/ }).click(); await press("Checkout"); await page.getByRole("button", { name: /^Pay ฿/ }).click(); await page.getByText("Waiting for your payment").waitFor();
  await skip("+1 hour"); await page.getByText("Time is up").waitFor(); await shot("time-up");
  if (!stripe) { await page.getByText("ลองเคสเงินเข้าหลังหมดเวลา").click(); await page.getByText("Payment received").waitFor(); await shot("paid"); }
  await page.locator(".pv > button").click(); await shot("preview-tools"); await press("Clear everything");
  await page.waitForTimeout(1500); await page.getByText("Vessel Study").waitFor({ timeout: 30000 });
  await my("orders"); await page.getByText("ยังไม่มีออเดอร์").waitFor();

  await browser.close();
  if (problems.length) { console.log(problems.join("\n")); process.exit(1); }
  console.log(`PASS ${phone ? "phone" : "desktop"} flow`);
})().catch((e) => { console.error("FAIL", e.message, problems.join("\n")); process.exit(1); });
