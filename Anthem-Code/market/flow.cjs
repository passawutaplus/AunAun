/** Clicks through the whole preview as buyer, artists and admin. From the main site's home page. Usage: node market/flow.cjs <url> [folder for pictures] [--phone] [--stripe] */
const { chromium } = require("playwright");
const [url, out] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const stripe = process.argv.includes("--stripe");
const phone = process.argv.includes("--phone");
const problems = [];
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
  const page = await browser.newPage({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 860 }, hasTouch: phone, isMobile: phone });
  page.setDefaultTimeout(8000);
  
  page.on("pageerror", (e) => problems.push(`error: ${e.message}`));
  // A build with a made-up Supabase address can't load the main site's own data: not ours to test here.
  page.on("console", (m) => m.type() === "error" && !/Failed to load resource|supabase/i.test(m.text()) && problems.push(`console: ${m.text()}`));
  const pay = async () => {
    if (!stripe) return press("Simulate payment");
    const [tab] = await Promise.all([page.waitForEvent("popup"), page.getByRole("link", { name: "Pay on Stripe" }).click()]);
    await tab.getByRole("button", { name: "Authorize" }).click();
    await tab.getByText("succeeded").waitFor();
    await tab.close();
  };
  let n = 0;
  const shot = async (name) => {
    await page.waitForTimeout(650);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    const cut = await page.evaluate(() => [...document.querySelectorAll(".mk .card")].filter((c) => c.getBoundingClientRect().right > innerWidth).length);
    if (cut) problems.push(`${name}: ${cut} cards run off the screen`);
    if (wide > 0) problems.push(`${name}: ${wide}px wider than the screen`);
    if (out) await page.screenshot({ path: `${out}/${phone ? "m" : "d"}${String(++n).padStart(2, "0")}-${name}.png` });
  };
  const press = (name, opts = {}) => page.getByRole("button", { name, exact: true, ...opts }).click();
  const as = async (role, path = "") => {
    const base = role === "buyer" ? "/market" : role === "admin" ? "/market/admin" : "/market/studio";
    await page.goto(`${url}${base}${path && `/${path}`}${base === "/market/studio" ? `?as=${role}` : ""}`);
    await page.locator(".mk-page > *").first().waitFor();
  };
  const skip = async (label) => { await page.locator(".pv > button").click(); await press(label); await page.locator(".toast span").waitFor(); await press("Close"); };
  const says = (t) => page.locator(".toast", { hasText: t }).waitFor();
  const confirm = async (label, ok, text) => { await press(label); const d = page.locator("dialog[open]"); if (text) await d.locator("input").fill(text); await d.getByRole("button", { name: ok, exact: true }).click(); await d.waitFor({ state: "detached" }); };

  await page.goto(url);
  await page.getByRole("button", { name: /Essential only|เฉพาะที่จำเป็น/ }).click();
  await page.locator(".mn-modes").getByRole("link", { name: "Shop" }).waitFor(); await shot("home");
  await page.locator(".mn-modes").getByRole("link", { name: "Shop" }).click();
  await page.getByText("Seven Suns").waitFor({ timeout: 60000 });
  await shot("shop");
  for (const t of ["Seven Suns", "Night Garden", "Paper Grain Pack"]) {
    await as("buyer");
    await page.getByRole("button", { name: new RegExp(t) }).click();
    if (t === "Seven Suns") await shot("work");
    await press("Add to cart");
    await page.getByRole("button", { name: /In your cart/ }).waitFor();
  }
  await as("buyer", "cart"); await shot("cart");
  await press("Checkout"); await shot("checkout");
  await page.getByRole("button", { name: /^Pay ฿/ }).click();
  await page.getByText("Scan to pay").waitFor(); await shot("pay");
  await pay();
  await press("View orders"); await shot("orders");

  await as("nok"); await shot("artist-overview");
  await as("nok", "orders"); await page.locator(".order", { hasText: "Seven Suns" }).click();
  await press("Accept order"); await press("Ship it");
  await page.getByLabel("Tracking number").fill("TH0123456789");
  await press("Mark as shipped"); await says("แนบรูปแพ็ก"); await shot("artist-ship");
  await press("Use a sample photo"); await page.getByLabel("ซื้อประกันขนส่งแล้ว").check(); await press("Mark as shipped"); await says("แจ้งส่งแล้ว");
  await shot("artist-order");
  await as("ton", "orders"); await page.locator(".order", { hasText: "Night Garden" }).click();
  await press("Accept order"); await press("Ship it"); await page.getByLabel("Tracking number").fill("TH999999");
  await press("Use a sample photo"); await page.getByLabel("ซื้อประกันขนส่งแล้ว").check(); await press("Mark as shipped"); await says("แจ้งส่งแล้ว");

  await as("admin", "orders"); await page.locator(".order", { hasText: "Seven Suns" }).click(); await press("Mark delivered"); await says("ของถึงแล้ว");
  await as("buyer", "orders"); await page.locator(".order", { hasText: "Seven Suns" }).click(); await shot("order-delivered");
  await confirm("I received it", "Yes, received"); await page.getByText("Completed").first().waitFor();
  await press("Write a review"); await page.getByLabel("Your words").fill("พิมพ์สวยมาก สีตรง"); await press("Post"); await says("ลงรีวิวแล้ว");
  await page.locator(".order", { hasText: "SCA-" }).click(); await page.getByText("Valid", { exact: true }).waitFor(); await shot("certificate");

  await as("buyer", "orders"); await page.locator(".order", { hasText: "Night Garden" }).click();
  await press("Report a problem"); await page.getByLabel("Details").fill("มุมกระดาษยับมา"); await shot("report"); await press("Send"); await says("ส่งเรื่องแล้ว");
  await as("ton", "orders"); await page.locator(".order", { hasText: "Night Garden" }).click(); await confirm("Reply", "Send", "แพ็กสองชั้นแล้ว");
  await as("admin"); await page.locator(".order", { hasText: "Night Garden" }).click(); await press("Decide"); await page.getByRole("button", { name: /work is gone/ }).click();
  await page.getByLabel("Reason").fill("ขนส่งทำยับ คืนเต็มจำนวน"); await shot("decide"); await press("Confirm"); await says("สรุปผลแล้ว");

  await skip("+7 days");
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
  await as("buyer", "orders"); await page.locator(".order", { hasText: "Seven Suns" }).click(); await page.getByRole("button", { name: /^Receipt/ }).click(); await shot("receipt"); await press("Close");

  await as("nok", "settings"); await press("Plan vacation"); await says("ตั้งพักร้อนแล้ว"); await skip("+1 day"); await skip("+1 hour"); await shot("vacation");
  await as("buyer"); await page.getByText("On vacation").first().waitFor(); await shot("shop-vacation");
  await as("ploy"); await shot("apply"); await page.getByLabel(/ยืนยันตัวตนแล้ว/).check(); await page.getByLabel("Last 4 digits").fill("1234"); await press("Send for review"); await says("ส่งให้ทีมตรวจแล้ว");
  await as("admin"); await press("Approve"); await says("อนุมัติแล้ว");
  await as("ploy", "works"); await press("Add a work"); await page.getByLabel("Title").fill("Clay Moon"); await page.getByLabel("Size").fill("A4"); await page.getByLabel("Price (THB)").fill("900"); await shot("add-work"); await press("Save"); await says("บันทึกแล้ว"); await page.waitForTimeout(500);
  await as("admin", "shops"); await shot("shops");
  await page.reload(); await page.getByText("Clay Moon").waitFor({ timeout: 30000 }); // kept after a refresh


  // Paying after the 30 minutes: still in stock here, so the order goes through.
  await as("buyer", "orders"); await as("buyer"); await page.getByRole("button", { name: /Vessel Study/ }).click(); await press("Add to cart");
  await page.getByRole("button", { name: /In your cart/ }).click(); await press("Checkout"); await page.getByRole("button", { name: /^Pay ฿/ }).click(); await page.getByText("Scan to pay").waitFor();
  await skip("+1 hour"); await page.getByText("Time is up").waitFor(); await shot("time-up");
  if (!stripe) { await page.getByText("ลองเคสเงินเข้าหลังหมดเวลา").click(); await page.getByText("จ่ายสำเร็จ แยกเป็น 1 ออเดอร์").waitFor(); }
  await page.locator(".pv > button").click(); await shot("preview-tools"); await press("Clear everything");
  await page.waitForTimeout(1500); await page.getByText("Vessel Study").waitFor({ timeout: 30000 });
  await as("buyer", "orders"); await page.getByText("ยังไม่มีออเดอร์").waitFor();

  await browser.close();
  if (problems.length) { console.log(problems.join("\n")); process.exit(1); }
  console.log(`PASS ${phone ? "phone" : "desktop"} flow`);
})().catch((e) => { console.error("FAIL", e.message, problems.join("\n")); process.exit(1); });
