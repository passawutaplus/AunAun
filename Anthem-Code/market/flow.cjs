/** Clicks through the whole preview as buyer, artists and admin. From the main site's home page. Usage: node market/flow.cjs <url> [folder for pictures] [--phone | --tablet | --tablet-wide] [--stripe] */
const { chromium } = require("playwright");
const [url, out] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const stripe = process.argv.includes("--stripe");
const phone = process.argv.includes("--phone");
const tablet = process.argv.some((a) => a.startsWith("--tablet")), wide = process.argv.includes("--tablet-wide");
const touch = phone || tablet;
const screen = phone ? { width: 390, height: 844 } : wide ? { width: 1180, height: 820 } : tablet ? { width: 820, height: 1180 } : { width: 1280, height: 860 };
const kind = phone ? "phone" : wide ? "tablet, on its side" : tablet ? "tablet" : "desktop";
const problems = [];
const SAMPLE = "Use a sample photo (preview)";
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
  const page = await browser.newPage({ viewport: screen, deviceScaleFactor: out ? 2 : 1, hasTouch: touch, isMobile: touch });
  page.setDefaultTimeout(8000);
  await page.context().grantPermissions(["notifications"]);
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
  /** The payment popup, over the cart. */
  const open = () => page.locator("#pay-title", { hasText: /^Payment$/ }).waitFor();
  const byCard = async () => { await page.locator("input[value=card]").check(); await page.getByRole("button", { name: /^Pay .* by card$/ }).click(); };
  let n = 0;
  const shot = async (name) => {
    await page.waitForTimeout(out ? 1500 : 650); // the loader fades out
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    const cut = await page.evaluate(() => [...document.querySelectorAll(".mk .card")].filter((c) => c.getBoundingClientRect().right > innerWidth).length);
    if (cut) problems.push(`${name}: ${cut} cards run off the screen`);
    if (wide > 0) problems.push(`${name}: ${wide}px wider than the screen`);
    if (out) await page.screenshot({ path: `${out}/${phone ? "m" : wide ? "l" : tablet ? "t" : "d"}${String(++n).padStart(2, "0")}-${name}.png` });
  };
  const press = (name, opts = {}) => page.getByRole("button", { name, exact: true, ...opts }).click();
  /** Be someone, somewhere: a buyer's things are in My Shopping, an artist's in My Store. */
  // A sheet that just closed takes its step out of the history first.
  const at = async (who, path) => { await page.waitForTimeout(250); await page.goto(`${url}/market${path && `/${path}`}${path.includes("?") ? "&" : "?"}as=${who}`); await page.locator(".mk-page > *").first().waitFor(); };
  const shop = (who = "buyer", path = "") => at(who, path);
  const my = (path = "", who = "buyer") => at(who, `my${path && `/${path}`}`);
  const as = (who, path = "") => at(who, `${who === "admin" ? "admin" : "my-store"}${path && `/${path}`}`);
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
  if ((await page.locator(".sc-tb:visible").count()) !== (touch ? 1 : 0)) problems.push("wrong tab bar");
  // Files wait: nowhere to pick them, and the server says no as well.
  if (await page.getByRole("button", { name: /^Digital/ }).count() || await page.locator(".work", { hasText: "Paper Grain Pack" }).count()) problems.push("files are on sale");
  const no = await page.evaluate(async () => (await fetch("/api/market", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "call", actor: null, name: "listing_save", args: [null, { kind: "digital" }] }) })).json());
  if (no.error !== "files_later") problems.push(`a file can be listed: ${JSON.stringify(no)}`);
  // A guest: fills a cart, may not pay, has no My Shopping.
  for (const t of ["Seven Suns", "Quiet Hills", "Night Garden"]) {
    await shop("guest");
    await page.locator(".work", { hasText: t }).click();
    if (t === "Seven Suns") { await shot("work"); await press("Money held safely"); await page.locator(".g-art").waitFor(); await shot("popup"); await press("Got it"); }
    await press("Add to cart");
    await page.getByRole("button", { name: /In your cart/ }).waitFor();
  }
  await shop("guest", "cart"); await shot("guest-cart");
  await my("", "guest"); await page.getByText("To see your orders").waitFor(); await shot("guest-my-shopping");
  await shop("guest", "checkout"); await page.getByText("Your cart is kept").waitFor();
  await shop("guest", "cart"); await press("Log in to pay"); await shot("login");
  await page.locator("dialog[open]").getByRole("button", { name: /^Mina/ }).click();
  await page.getByText("Discount code").waitFor(); await page.getByText("Quiet Hills").first().waitFor(); await shot("checkout");
  await shop("buyer", "cart"); await shot("cart"); await press("Checkout");
  // A code takes ฿30 off the shipping; a card costs more, PromptPay nothing.
  await page.getByLabel("Discount code").fill("nope"); await press("Use"); await page.getByText("We don't know this code").waitFor(); await page.getByLabel("Discount code").fill("ship30"); await press("Use"); await page.locator(".code-on").waitFor(); await page.locator(".bill summary", { hasText: "Shipping" }).click(); await page.getByText("Code SHIP30").waitFor();
  await page.getByText("Choose QR or card next").waitFor();
  await page.getByRole("button", { name: /^Pay ฿/ }).click();
  await open(); await shot("pay");
  { const [file] = touch ? [] : await Promise.all([page.waitForEvent("download"), press("Save QR")]); if (file && out) await file.saveAs(`${out}/saved-qr.png`); }
  await pay();
  await press("View orders"); await page.locator(".order").first().waitFor(); await shot("my-orders"); await my(); await shot("my-shopping");

  // A question before buying more, answered by the artist; the bell leads there.
  await shop(); await page.locator(".cell", { hasText: "Night Garden" }).locator(".heart").click(); await says("Liked"); await page.locator(".work", { hasText: "Seven Suns" }).click();
  // Like, follow, share; then all of it in My Shopping.
  await page.getByRole("button", { name: /^Like Seven Suns/ }).click(); await page.locator(".counted[aria-pressed=true]").waitFor(); await page.getByRole("button", { name: "Follow Nok Studio" }).click(); await page.getByRole("button", { name: "Following Nok Studio" }).waitFor();
  await page.getByRole("button", { name: /^Share Seven Suns/ }).click(); await page.locator(".sh-box").getByRole("button", { name: /Copy|คัดลอก/ }).waitFor(); await shot("share"); await page.keyboard.press("Escape");
  await page.locator(".by").click(); await page.getByRole("button", { name: "Following Nok Studio" }).waitFor(); await shot("shop-page");
  await my("likes"); await page.locator(".work").nth(1).waitFor(); await page.locator(".followed").waitFor(); await shot("likes");
  await shop(); await page.locator(".work", { hasText: "Seven Suns" }).click(); await press("Ask the artist");
  await page.getByLabel("Message", { exact: true }).fill("ใส่กรอบให้ได้ไหม"); await press("Send"); await page.locator(".talk li").first().waitFor();
  await as("nok"); await page.getByRole("button", { name: /^Notifications, \d+ new/ }).click(); await shot("notices"); await page.locator(".bells button", { hasText: "ใส่กรอบให้ได้ไหม" }).click();
  await page.locator(".talk li").first().waitFor(); await page.getByLabel("Message", { exact: true }).fill("ได้ค่ะ กรอบไม้โอ๊ก เพิ่ม 450 บาท"); await press("Send"); await page.locator(".talk li.mine").waitFor(); await shot("artist-chat");
  await as("nok", "messages"); await page.locator(".order").first().waitFor(); await shot("artist-messages");
  await my("messages"); await page.locator(".order").first().click(); await page.locator(".talk li").nth(1).waitFor(); await shot("buyer-chat");

  // Told to pay elsewhere: reported, read and closed by our team.
  await press("Details"); await page.locator(".mch-info").getByRole("button", { name: "Report" }).click(); await page.locator("dialog[open] input").fill("Wants a bank transfer"); await press("Confirm"); await says("Our team will look");
  await as("admin"); await page.getByText("Reported conversation").waitFor(); await shot("chat-report"); await press("Close"); await page.getByLabel("What we did").fill("Told the shop to use the cart only"); await press("Confirm"); await says("Closed");
  // The parcel hasn't left: another address.
  await my("orders"); await page.locator(".order", { hasText: "Night Garden" }).click(); await press("Change address"); await page.locator("dialog[open] .roles.pick").waitFor(); await shot("change-address-saved"); await page.getByRole("button", { name: /^Another address/ }).click(); { const d = page.locator("dialog[open]"); await d.getByLabel("Name").fill("มินา ตัวอย่าง"); await d.getByLabel("Phone").fill("0812345678"); await d.getByLabel("Address", { exact: true }).fill("5 ถนนทดสอบ อำเภอเมือง"); } await page.getByLabel("Postcode").fill("50200"); await page.getByText("Chiang Mai").waitFor(); await shot("change-address"); await press("Save"); await says("Address changed");

  // A price made for her: bought in the chat, never arrives, our team decides.
  await as("nok", "messages"); await page.locator(".order").first().click(); await press("Send something"); await page.getByRole("tab", { name: "Offer" }).click(); await page.getByLabel("What it is").fill("Seven Suns, oak frame"); await page.getByLabel("Price (THB)").fill("900"); await page.getByLabel("Shipping (THB)").fill("120"); await shot("offer"); await press("Send offer"); await says("Offer sent");
  await my("messages"); await page.locator(".order").first().click(); await shot("offer-in-chat"); await press("Buy"); await press("Checkout"); await page.getByRole("button", { name: /^Pay ฿/ }).click(); await open(); await pay(); await page.getByText("Payment received").waitFor();
  await as("nok", "orders"); await page.locator(".order", { hasText: "oak frame" }).click(); await press("Ship it"); await page.getByLabel("Tracking number").fill("TH0000000001"); await press("Mark as shipped"); await says("Shipped");
  await press("Fix number"); await page.getByRole("textbox", { name: "Tracking number" }).fill("TH0000000002"); await press("Save"); await says("Fixed");
  await my("orders"); await page.locator(".order", { hasText: "oak frame" }).click(); await page.getByText("TH0000000002").waitFor(); await press("Report a problem"); await press("It never arrived"); await page.getByLabel("What happened").fill("Nothing for two weeks"); await press("Send"); await says("Report sent");
  await as("admin"); await page.locator(".order", { hasText: "oak frame" }).click(); await press("Decide"); await page.getByRole("button", { name: /work is gone/ }).click(); await page.getByLabel("Reason").fill("Lost by the carrier"); await shot("decide"); await press("Refund, work is gone"); await says("Decided");

  // Two copies sold at a fair, with their numbers; one taken back.
  await as("nok", "works"); await press("Stock of Seven Suns"); await page.locator(".shelf").waitFor(); await shot("stock");
  await press("More about Seven Suns"); await press("More"); await page.getByLabel("Where").fill("Bangkok Art Fair"); await page.getByLabel("Their numbers").fill("28, 29"); await shot("stock-out");
  await page.getByRole("button", { name: /^Take out 2/ }).click(); await page.locator(".stock-log li").first().waitFor(); await press("Undo"); await press("Yes, put back"); await page.locator(".stock-log .undone").waitFor(); await shot("stock-history");
  await press("Numbers"); await shot("stock-numbers"); await page.keyboard.press("Escape");

  await as("nok"); await shot("artist-overview");
  await as("nok", "orders"); await page.locator(".order", { hasText: "Quiet Hills" }).click();
  await press("Ship it");
  await page.getByLabel("Tracking number").fill("TH0123456789");
  await press("Mark as shipped"); await says("Works over");
  await press(SAMPLE); await shot("artist-ship"); await page.getByLabel(/^Insured/).check(); await press("Mark as shipped"); await says("Shipped");
  await shot("artist-order");
  await as("ton", "orders"); await page.locator(".order", { hasText: "Night Garden" }).click();
  await press("Accept, ship later"); await press("Packed"); await says("packed"); await press("Print label"); await page.locator(".label-pics img").waitFor(); await shot("label"); await press("Close"); await press("Ship it"); await page.getByLabel("Tracking number").fill("TH999999");
  await press(SAMPLE); await page.getByLabel(/^Insured/).check(); await press("Mark as shipped"); await says("Shipped");

  await my("orders"); await page.locator(".order", { hasText: "Quiet Hills" }).click(); await page.getByText("TH0123456789").waitFor();
  await page.getByRole("link", { name: /^Track on/ }).waitFor(); await page.getByRole("button", { name: "Confirm received" }).waitFor(); await shot("order-on-the-way");
  await as("admin", "orders"); await page.locator(".order", { hasText: "Quiet Hills" }).click(); await press("Mark delivered"); await says("Marked delivered");
  await my("orders"); await page.locator(".order", { hasText: "Quiet Hills" }).click(); await shot("order-delivered");
  // Received: the review opens by itself, with three questions, a photo, and the marks kept for the next work.
  await press("Confirm received"); await press("Yes, received"); const box = page.locator("dialog[open]", { hasText: "How was it?" }); await box.waitFor();
  const rate = async (name, n) => box.getByRole("group", { name }).getByRole("button", { name: `${n} of 5` }).click();
  await rate("Quality", 5); if (await box.getByRole("button", { name: "Post" }).isEnabled()) problems.push("a review with one answer can be posted");
  await rate("Packing and delivery", 4); await rate("Buying experience", 5); await page.getByLabel("Your words").fill("พิมพ์สวยมาก สีตรง");
  await page.getByLabel("Add photos").setInputFiles([`${__dirname}/../public/images/market/suns.webp`, `${__dirname}/../public/images/market/sample-pack.webp`]); await box.locator(".thumbs > span").nth(1).waitFor(); await shot("review");
  await press("Post"); await says("Review posted"); await page.waitForTimeout(400); if (await page.locator("dialog[open]").count()) { await page.keyboard.press("Escape"); }
  await page.locator(".path li.done", { hasText: "Reviewed" }).waitFor(); await shot("order-reviewed");
  await page.locator(".order", { hasText: "SCA-" }).first().click(); await page.getByText("Certificate of authenticity").waitFor(); await page.getByText("Valid", { exact: true }).waitFor(); await shot("certificate");

  // Damaged: a photo, an answer, the way back, and the refund to her account.
  const night = async (who) => { await (who === "ton" ? as("ton", "orders") : my("orders")); await page.locator(".order", { hasText: "Night Garden" }).click(); };
  await night("buyer"); await press("Report a problem"); await press("It is damaged"); await page.getByRole("button", { name: /^Send it back/ }).click(); await page.getByLabel("What happened").fill("มุมกระดาษยับมา"); await press("Send"); await says("at least one photo"); await press(SAMPLE); await shot("report"); await press("Send"); await says("Report sent");
  await night("ton"); await press("Answer"); await page.getByLabel("What happened, what you offer").fill("ขอโทษครับ ส่งคืนได้เลย"); await press("Send"); await says("Answer sent"); await page.waitForTimeout(400);
  await press("Ask for it back"); await page.getByLabel("Return address").fill("Ton Press 12 ซอยตัวอย่าง กรุงเทพฯ 10200"); await press("Send"); await says("The buyer knows"); await shot("problem-artist");
  await night("buyer"); await shot("problem-buyer"); await press("I sent it back"); await page.getByLabel("Tracking number").fill("RT55555555"); await press("Save"); await says("The shop knows");
  await night("ton"); await confirm("I have it back", "Yes, refund"); await says("Refund started");
  for (const t of ["Night Garden", "oak frame"]) {
    await my("orders"); await page.locator(".order", { hasText: t }).click();
    if (t === "Night Garden") { await page.getByLabel("Account name").fill("Mina T."); await page.getByLabel("Account number").fill("0998887776"); await shot("refund-account"); await press("Send it here"); await says("Saved"); }
    else { await press("Change account"); await page.getByLabel("Account name").fill("Mina T."); await page.getByLabel("Account number").fill("0998887776"); await press("Send it here"); await says("Saved"); }
  }

  await skip("+7 days");
  await my("settings/receipts"); await shot("my-receipts"); await my("orders?view=certificates"); await page.getByText("Valid").first().waitFor(); await shot("my-certificates");
  await as("nok", "wallet"); await shot("wallet");
  await press("Withdraw"); await page.locator("dialog[open]").getByRole("button", { name: "Withdraw", exact: true }).click(); await says("On its way");
  await as("admin"); await shot("admin-todo");
  await page.getByRole("button", { name: "Test slip" }).first().click(); await page.getByAltText("Test slip").waitFor(); await shot("test-slip"); await press("Close");
  await page.getByRole("button", { name: "Mark as sent", exact: true }).first().click(); await page.locator("dialog[open] input").fill("KB20261228"); await press("Confirm"); await page.locator("dialog[open]").waitFor({ state: "detached" }); await as("admin"); await page.getByRole("button", { name: "Mark as sent", exact: true }).first().click(); await page.locator("dialog[open] input").fill("KB20261229"); await press("Confirm"); await page.locator("dialog[open]").waitFor({ state: "detached" });
  await as("admin", "books"); await page.getByText("Balanced").waitFor(); await shot("books");
  await as("admin", "tax"); await page.getByText("Month by month").waitFor(); await shot("tax");
  await page.getByLabel("Tax ID").fill("123"); await press("Save"); await says("13 digits");
  await page.getByLabel("Tax ID").fill("1234567890121"); await press("Save"); await says("Saved"); await page.waitForTimeout(500);
  await as("admin", "receipts"); await page.getByText("Refund note").first().waitFor(); await shot("receipts");
  await as("nok", "wallet"); await page.locator(".free-part").waitFor(); await page.locator(".card", { has: page.locator(".free-part") }).locator(".info").click(); await page.getByText("Free", { exact: true }).first().waitFor(); await shot("fee-rule"); await press("Got it");
  await my("orders"); await page.locator(".order", { hasText: "Quiet Hills" }).click(); await page.getByRole("button", { name: /^Receipt/ }).click(); await shot("receipt"); await press("Close");

  await as("nok", "settings/vacation"); await press("Plan vacation"); await says("Vacation planned"); await skip("+1 day"); await skip("+1 hour"); await shot("vacation");
  await shop(); await page.getByText("On vacation").first().waitFor(); await shot("shop-vacation");
  await as("ploy"); if (await page.locator(".tabs").count()) problems.push("shop tools before approval");
  await shot("apply-start"); await page.getByRole("button", { name: "Apply to sell", exact: true }).first().click(); await page.getByLabel("Shop name").fill("Ploy Ceramics"); await page.getByLabel("About").fill("ปั้นมือ เคลือบเอง"); await shot("apply-shop"); await press("Next");
  await page.getByLabel("Full name on ID card").fill("Ploy Sample"); await page.getByRole("button", { name: SAMPLE }).first().click(); await page.getByRole("button", { name: SAMPLE }).first().click(); await shot("apply-identity"); await press("Next");
  await page.getByLabel("Account number").fill("0112223334"); await shot("apply-bank"); await press("Next"); await page.locator(".check input").check(); await shot("apply-review"); await press("Send for review"); await says("Sent for review");
  await shot("in-review"); if (await page.locator(".tabs").count()) problems.push("shop tools while in review");
  await as("admin"); await shot("admin-review"); await confirm("Approve", "Approve"); await says("Approved");
  await as("ploy"); await page.locator(".tabs:visible, .store-go:visible").first().waitFor(); await shot("shop-open");
  // The form. Computers: one long page. Phones: a section at a time, each a page of its own.
  const add = async () => { await page.getByRole("button", { name: "Add a work", exact: true }).last().click(); await page.locator(".listing").waitFor(); };
  const part = async (key) => { const p = page.locator(`[data-part="${key}"]`); if (phone) await p.locator(".part-row").click(); return p; };
  const ok = async () => { if (phone) await page.locator(".part-of.open").getByRole("button", { name: "Done" }).click(); };
  await as("ploy", "works"); await add(); await shot("add-empty"); await page.getByLabel("Title", { exact: true }).fill("Clay Moon"); await press("Save"); await says("marked fields"); await press("vessel");
  await part("category"); await page.getByLabel("Category", { exact: true }).selectOption("handmade_print"); await ok();
  await part("details"); await press("A4"); await page.getByLabel("Print technique", { exact: true }).selectOption("Linocut"); await page.getByLabel("Paper", { exact: true }).selectOption("Japanese paper"); await page.locator(".specs summary").click(); await page.getByLabel("Paper weight", { exact: true }).fill("120"); await shot("add-details"); await ok();
  await part("price"); await page.getByLabel("Price (THB)").fill("900"); await ok();
  await part("shipping"); await page.getByLabel("Packed weight (g)").fill("900"); await page.getByLabel("Packed size").fill("30 × 30 × 15 cm"); await page.getByLabel("Shipping (THB)").fill("95"); await page.getByLabel("Each extra piece").fill("40"); await ok();
  await shot("add-work"); await press("Save"); await says("Saved"); await page.locator(".listing").waitFor({ state: "detached" }); await page.waitForTimeout(300);

  // One work in two sizes and two papers, each with its own price and stock; then a buyer picks one.
  await add(); await page.getByLabel("Title", { exact: true }).fill("Two Moons"); await press("garden");
  await part("category"); await page.getByLabel("Category", { exact: true }).selectOption("art_print"); await ok();
  await part("details"); await page.getByLabel("Print technique", { exact: true }).selectOption("Giclée"); await page.getByLabel("Paper", { exact: true }).selectOption("Cotton paper"); await ok();
  await part("options"); await page.getByLabel("This work has options").check(); await page.locator(".opt-head").getByRole("button", { name: "Size", exact: true }).click(); await press("+ A4"); await press("+ A3");
  await press("+ Add option"); await page.getByLabel("Name of option 2").fill("Paper"); await page.getByLabel("Option 2, choice 1").fill("Matte"); await page.getByLabel("Option 2, choice 2").fill("Gloss"); await shot("options"); await ok();
  await part("price"); await page.getByLabel("Price, all").fill("500"); await page.getByLabel("Edition, all").fill("20"); await press("Apply"); await page.getByLabel("Price, A3, Matte").fill("900"); await page.getByLabel("Price, A3, Gloss").fill("950"); await page.getByLabel("Ready now, A3, Gloss").fill("1"); await shot("options-price"); await ok();
  await part("shipping"); await page.getByLabel("Shipping (THB)").fill("60"); await page.getByLabel("Shipping differs by option").check(); await page.getByLabel("Shipping, A3, Matte").fill("90"); await page.getByLabel("Shipping, A3, Gloss").fill("90"); await shot("options-shipping"); await ok();
  await shot("add-options"); await press("Save"); await says("Saved"); await page.locator(".listing").waitFor({ state: "detached" }); await page.getByText("4 options").waitFor(); await shot("works-options");
  await page.locator(".own", { hasText: "Two Moons" }).getByRole("button", { name: "Edit", exact: true }).click(); await part("price"); if (await page.getByLabel("Price, A3, Gloss").inputValue() !== "950") problems.push("options: price not kept"); await ok(); await page.keyboard.press("Escape"); await page.locator(".listing").waitFor({ state: "detached" });
  await as("ploy", "works"); await press("Stock of Two Moons"); await page.locator(".shelf").getByText("A3, Gloss").waitFor(); await shot("stock-options");
  await shop(); await page.locator(".work", { hasText: "Two Moons" }).getByText("฿500").waitFor(); await page.locator(".work", { hasText: "Two Moons" }).click(); if (await page.getByRole("button", { name: "Add to cart" }).count()) problems.push("options: can add without choosing"); await shot("pick");
  await press("A3"); await press("Gloss"); await page.getByText("Only 1 left").waitFor(); await shot("picked"); await press("Add to cart"); await page.getByRole("button", { name: /In your cart/ }).click(); await page.getByText("Two Moons · A3, Gloss").waitFor(); await page.getByText("฿950").first().waitFor(); await shot("cart-option");
  await press("Checkout"); await page.getByRole("button", { name: /^Pay ฿/ }).click(); await open(); await pay(); await page.getByText("Payment received").waitFor();
  await shop(); await page.locator(".work", { hasText: "Two Moons" }).click(); await press("A3"); await page.getByRole("button", { name: "Gloss, sold out" }).waitFor(); await press("Gloss, sold out"); await page.getByRole("button", { name: "Out of stock" }).waitFor();
  // Notices: off by topic, on for this device; the other language.
  await my("notifications"); await page.getByRole("switch", { name: "Messages push" }).click(); await page.locator("[aria-label='Messages push'][aria-checked=false]").waitFor(); await press("Turn on"); await press("Turn off"); await shot("notifications");
  await press("ภาษาไทย"); await page.getByText("ของออก ของถึง ครบกำหนด").waitFor(); await shot("thai"); await page.getByLabel("Language", { exact: true }).getByRole("button", { name: "English" }).click();
  await as("admin", "shops"); await shot("shops");
  await page.reload(); await page.getByText("Clay Moon").waitFor({ timeout: 30000 }); // kept after a refresh

  // Two of one print, by card. One came bent: she keeps it, the artist offers less, she takes it, and the money goes back to the card.
  await as("nok", "settings/vacation"); if (await page.getByRole("button", { name: "Open now" }).count()) { await page.getByRole("button", { name: "Open now" }).first().click(); await page.locator("dialog[open]").getByRole("button", { name: "Open now" }).click(); await says("Your shop is open"); } await as("nok", "settings"); await page.getByRole("switch", { name: "Take credit cards" }).click(); await says("Cards are off");
  await shop(); await page.locator(".work", { hasText: "Quiet Hills" }).click(); await press("Add to cart"); await page.getByRole("button", { name: /In your cart/ }).click(); await page.getByRole("button", { name: "More Quiet Hills" }).click(); await press("Checkout");
  await page.getByText("takes PromptPay only").waitFor(); await page.getByRole("button", { name: /^Pay ฿/ }).click(); await open(); await shot("pay-no-card");
  if (await page.locator("input[value=card]").isEnabled()) problems.push("card offered for a shop that takes none");
  await as("nok", "settings"); await page.getByRole("switch", { name: "Take credit cards" }).click(); await says("Cards are on"); await shot("card-switch");
  await shop("buyer", "checkout"); await page.getByRole("button", { name: /^Pay ฿/ }).click(); await open(); await byCard(); await shot("pay-card");
  if (stripe) await page.getByRole("button", { name: "Pay", exact: true }).click(); else await pay();
  await page.getByText("Payment received").waitFor(); await shot("paid-card"); await press("View order"); await page.getByText("Payment fee", { exact: true }).waitFor(); const hills = page.url().split("/orders/")[1].split("?")[0];
  await as("nok", `orders/${hills}`); await press("Ship it"); await page.getByLabel("Tracking number").fill("TH0000000777"); await press(SAMPLE); await page.getByLabel(/^Insured/).check(); await press("Mark as shipped"); await says("Shipped");
  await my(`orders/${hills}`); await press("Report a problem"); await press("It is damaged"); await page.getByRole("button", { name: /^Keep it/ }).click(); await page.getByRole("button", { name: "More Quiet Hills" }).click(); await page.getByRole("button", { name: /^On the picture/ }).click(); await page.getByLabel("What happened").fill("มีรอยพับกลางภาพ");
  for (let i = 0; i < 3; i++) await press(SAMPLE);
  await shot("part-ask"); await page.getByRole("button", { name: /^Ask for ฿/ }).click(); await says("Report sent"); await shot("part-asked");
  await as("nok", `orders/${hills}`); await shot("part-artist"); await press("Change amount"); await page.getByRole("button", { name: /^Outside the picture/ }).click(); await page.getByLabel("Why").fill("รอยอยู่ที่ขอบกระดาษ"); await shot("part-change"); await page.getByRole("button", { name: /^Offer ฿/ }).click(); await says("Offer sent");
  await my(`orders/${hills}`); await page.getByText("The artist offers").waitFor(); await shot("part-offer"); await page.getByRole("button", { name: /^Take ฿/ }).click(); await press("Yes, take it"); await says("Agreed"); await page.getByText("The card you paid with").waitFor(); await shot("part-done");
  await as("admin", `orders/${hills}`); await page.getByText("Left for us").waitFor(); await shot("part-admin");
  await as("admin", "books"); await page.getByText("Balanced").waitFor(); await press("Codes"); await press("New code"); await page.getByLabel("Code", { exact: true }).fill("ART50"); await page.getByLabel("Takes off (฿)").fill("50"); await shot("new-code"); await page.getByText("Set the minimum to").click(); await press("Save"); await says("The code works now"); await page.getByText("ART50").waitFor(); await shot("codes");

  // Paying after the 30 minutes: still in stock here, so the order goes through.
  await my("orders"); await shop(); await page.locator(".work", { hasText: "Vessel Study" }).click(); await press("Add to cart");
  await page.getByRole("button", { name: /In your cart/ }).click(); await press("Checkout"); await page.getByRole("button", { name: /^Pay ฿/ }).click(); await open();
  await page.evaluate(() => fetch("/api/market", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "skip", hours: 1 }) })); await page.reload(); await page.getByText("Time is up").waitFor(); await shot("time-up");
  if (!stripe) { await page.getByText("simulate a late payment").click(); await page.getByText("Payment received").waitFor(); await shot("paid"); }
  await page.locator(".p-close").click(); await page.locator(".paypop").waitFor({ state: "detached" });
  await page.locator(".pv > button").click(); await shot("preview-tools"); await press("Clear everything");
  await page.waitForTimeout(1500); await page.getByText("Vessel Study").waitFor({ timeout: 30000 });
  await my("orders"); await page.getByText("No orders yet").waitFor();

  await browser.close();
  if (problems.length) { console.log(problems.join("\n")); process.exit(1); }
  console.log(`PASS ${kind} flow`);
})().catch((e) => { console.error("FAIL", e.message, problems.join("\n")); process.exit(1); });
