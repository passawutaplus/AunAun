/** Clicks through what 019_decide_and_tools.sql adds: wall, notify me, gift, filters and sets, numbers, shop codes, text on a work. Clears that copy first. Usage: node market/tools.cjs <url> [folder for pictures] [--phone | --tablet | --tablet-wide] [--only=part of a step's name] */
const { chromium } = require("playwright");
const [url, out] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const phone = process.argv.includes("--phone"), wide = process.argv.includes("--tablet-wide"), tablet = wide || process.argv.includes("--tablet"), touch = phone || tablet;
const viewport = phone ? { width: 390, height: 844 } : wide ? { width: 1180, height: 820 } : tablet ? { width: 820, height: 1180 } : { width: 1440, height: 900 };
const problems = [];
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch });
  page.setDefaultTimeout(7000);
  page.on("pageerror", (e) => problems.push(`error: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && !/Failed to load resource|Failed to fetch|supabase/i.test(m.text()) && problems.push(`console: ${m.text().slice(0, 300)}`));
  const api = (body) => page.evaluate(async (b) => (await fetch("/api/market", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) })).json(), body);
  let n = 0;
  const shot = async (name) => {
    await page.waitForTimeout(out ? 700 : 250);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (over > 0) problems.push(`${name}: ${over}px wider than the screen`);
    if (touch) for (const s of await page.evaluate(() => [...document.querySelectorAll(".wall-pick button, .wall-add .btn, .codes, .ticket button, button.code-on, .pick.row button, .paints button, .ask-line button, .numbers button, .code-row button")].filter((b) => b.checkVisibility() && b.getBoundingClientRect().height < 43).map((b) => `${b.textContent || b.ariaLabel} ${Math.round(b.getBoundingClientRect().height)}px`))) problems.push(`${name}: small to touch: ${s}`);
    if (out) await page.screenshot({ path: `${out}/${phone ? "m" : wide ? "l" : tablet ? "t" : "d"}${String(++n).padStart(2, "0")}-${name}.png` });
  };
  const sheet = page.locator("dialog[open]");
  const press = (name, at = page) => at.getByRole("button", { name, exact: true }).click();
  const at = async (who, path = "") => { await page.waitForTimeout(150); await page.goto(`${url}/market${path && `/${path}`}${path.includes("?") ? "&" : "?"}as=${who}`); await page.locator(".mk-page > *").first().waitFor(); };
  const works = () => page.locator(".grid .work").count();
  const open = async (who, title) => { await at(who); const w = (await api({ op: "read", actor: null, name: "shopWindow", args: [] })).v.find((x) => x.title === title); if (w) await at(who, `work/${w.id}`); else await page.locator(".work", { hasText: title }).first().click(); await page.locator(".hero").waitFor(); await page.waitForTimeout(900); };
  const want = (what, is, should) => { if (is !== should) problems.push(`${what}: ${is}, should be ${should}`); };
  const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7);
  const step = async (name, run) => { if (only && !name.includes(only)) return; const t = Date.now(); try { await run(); console.log(`ok   ${name} ${Date.now() - t} ms`); } catch (e) { problems.push(`${name}: ${e.message.split("\n").slice(0, 3).join(" ")}`); if (out) await page.screenshot({ path: `${out}/FAIL-${name.replace(/\W+/g, "-")}.png` }); console.log(`FAIL ${name}`); } };

  await page.goto(`${url}/market?as=buyer`);
  await api({ op: "reset" });
  await api({ op: "mock", round: 2 }); await api({ op: "mock", round: 5 });
  // The made-up deals would change the sums below.
  for (const d of (await api({ op: "read", actor: null, name: "deals", args: [] })).v ?? []) await api({ op: "call", actor: d.shop_id, name: "deal_end", args: [d.id] });
  await page.reload();
  await page.getByRole("button", { name: /Essential only|เฉพาะที่จำเป็น/ }).click({ timeout: 4000 }).catch(() => undefined);

  // Nothing loads: no use in trying the rest.
  await page.locator(".grid .work").first().waitFor().catch(() => { console.log(`The shop doesn't open\n- ${problems.join("\n- ")}`); process.exit(1); });
  await step("filters", async () => {
    const all = await works();
    const from = touch ? sheet : page.locator(".filter-side");
    const show = async () => { if (touch) { await page.getByRole("button", { name: /^Filters/ }).click(); await sheet.waitFor(); } };
    const done = async () => { if (touch) await sheet.getByRole("button", { name: /^Show \d+ works/ }).click(); };
    await show(); await from.getByRole("button", { name: "Blue", exact: true }).click(); await from.getByRole("button", { name: "Upright", exact: true }).click(); await shot("filters"); await done();
    const some = await works();
    if (!(some > 0 && some < all)) problems.push(`colour and shape: ${some} of ${all}`);
    await shot("filtered");
    await show(); await from.getByRole("button", { name: "Blue", exact: true }).click(); await from.getByRole("button", { name: "Upright", exact: true }).click(); await from.getByRole("button", { name: "Small walls", exact: true }).click(); await done();
    await page.locator(".set-head h2", { hasText: "Small walls" }).waitFor(); await shot("set");
    await show(); await from.getByRole("button", { name: "Small walls", exact: true }).click(); await done(); want("all works again", await works(), all);
  });
  const finger = async (x, y, x2, y2, n = 18) => {
    const cdp = await page.context().newCDPSession(page), touchAt = (type, k) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: x + ((x2 - x) * k) / n, y: y + ((y2 - y) * k) / n, id: 1 }] });
    await touchAt("touchStart", 0); for (let k = 1; k <= n; k++) { await touchAt("touchMove", k); await page.waitForTimeout(16); } await touchAt("touchEnd"); await page.waitForTimeout(700);
  };
  await step("pictures side by side", async () => {
    await open("buyer", "Low Tide, Morning"); const hero = page.locator(".hero").first(), n = () => hero.locator(".count").innerText(), on = () => page.locator('.hero-side .thumbs button[aria-pressed="true"]').getAttribute("aria-label");
    want("first picture", await n(), "1 / 2"); const b = await hero.boundingBox();
    if (touch) { await finger(b.x + b.width * 0.8, b.y + 200, b.x + b.width * 0.15, b.y + 205); want("after a swipe", await n(), "2 / 2"); want("its thumb", await on(), "Picture 2"); await shot("picture-2"); await finger(b.x + b.width * 0.2, b.y + 200, b.x + b.width * 0.85, b.y + 205); want("and back", await n(), "1 / 2"); want("arrows on touch", await hero.locator(".turn.next").isVisible(), false); }
    else { await page.getByRole("button", { name: "Next picture" }).click(); await page.waitForTimeout(500); want("after the arrow", await n(), "2 / 2"); await shot("picture-2"); await page.getByRole("button", { name: "Previous picture" }).click(); await page.waitForTimeout(500); want("and back", await n(), "1 / 2"); }
    await page.getByRole("button", { name: "Picture 2", exact: true }).click(); await page.waitForTimeout(500); want("by its thumb", await n(), "2 / 2");
    await page.getByRole("button", { name: "Zoom" }).click(); await sheet.locator(".in-big .count", { hasText: "2 / 2" }).waitFor(); await page.waitForTimeout(300); await shot("picture-big"); await press("Close", sheet);
  });
  await step("wall", async () => {
    await open("buyer", "Low Tide, Morning"); await press("See it: on a wall"); await sheet.locator("image").waitFor(); await shot("wall");
    const place = () => sheet.locator(".wall-work").getAttribute("transform");
    const was = await place(), box = await sheet.locator(".wall-work").boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2 - 10, { steps: 4 }); await page.mouse.up();
    if (await place() === was) problems.push("the work on the wall didn't move");
    // 60 cm of a 320 cm wall.
    const svg = await sheet.locator(".wall-view > svg").boundingBox(), vb = (await sheet.locator(".wall-view > svg").getAttribute("viewBox")).split(" ").map(Number), per = Math.min(svg.width / vb[2], svg.height / vb[3]);
    const art = await sheet.locator(".wall-work image").first().boundingBox();
    if (Math.abs(art.width / per - 60) > 2.5) problems.push(`60 cm shows as ${art.width / per}`);
    // With a finger, far and slowly, as a browser sees it: it must keep up to the end, not hand the finger over to scrolling.
    if (touch) { const a = await sheet.locator(".wall-work").boundingBox(), x0 = a.x + a.width / 2, y0 = a.y + a.height / 2; await finger(x0, y0, x0 - 90, y0 + 24); const e = await sheet.locator(".wall-work").boundingBox(), went = [Math.round(e.x - a.x), Math.round(e.y - a.y)]; if (Math.abs(went[0] + 90) > 4 || Math.abs(went[1] - 24) > 4) problems.push(`the finger went -90,24 and the work ${went}`); }
    await press("Bed", sheet); await shot("wall-bed");
    // Their own wall: nothing may leave the page.
    let sent = 0; const count = (r) => { if (r.method() === "POST" && (r.postData() || "").length > 5000) sent++; }; page.on("request", count);
    want("camera button", await sheet.getByText("Take a photo").isVisible(), touch);
    await sheet.locator(".wall-add label", { hasText: "Upload" }).locator("input").setInputFiles(process.env.WALL_PHOTO || `${__dirname}/../public/images/market/sample-pack.webp`); await sheet.locator(".wall-photo").waitFor(); await shot("wall-photo");
    const wide = async () => (await sheet.locator(".wall-work image").boundingBox()).width, w0 = await wide(), p0 = await place();
    await sheet.getByLabel("Size of the work").focus(); for (let i = 0; i < 20; i++) await page.keyboard.press("ArrowRight"); const w1 = await wide(); if (!(w1 > w0 * 1.1)) problems.push(`the Size bar: ${w0} to ${w1}`);
    const g = await sheet.locator(".wall-grip").boundingBox(), gx = g.x + g.width / 2, gy = g.y + g.height / 2;
    await page.mouse.move(gx, gy); await page.mouse.down(); await page.mouse.move(gx - 20, gy - 20, { steps: 4 }); await page.mouse.up(); const w2 = await wide(); if (!(w2 < w1 - 5)) problems.push(`the corner: ${w1} to ${w2}`);
    const b = await sheet.locator(".wall-work image").boundingBox(), cx = b.x + b.width / 2, cy = b.y + b.height / 2;
    await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx - 50, cy + 20, { steps: 4 }); await page.mouse.up(); if (await place() === p0) problems.push("the work on the photo didn't move");
    if (touch) {
      const cdp = await page.context().newCDPSession(page), two = (type, d) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: cx - d, y: cy, id: 1 }, { x: cx + d, y: cy, id: 2 }] });
      await two("touchStart", 30); for (const d of [40, 50, 60]) await two("touchMove", d); await two("touchEnd"); const w3 = await wide(); if (!(w3 > w2 * 1.5 && w3 < w2 * 2.5)) problems.push(`two fingers: ${w2} to ${w3}`);
    }
    // A line as long as they say sets the scale of the whole photo.
    await press("Set the real size", sheet); want("Set before the line is on anything", await sheet.getByRole("button", { name: "Set", exact: true }).isDisabled(), true); await sheet.locator(".wall-end").first().press("ArrowUp"); await sheet.getByLabel("Its length in cm").fill("100"); await shot("wall-measure");
    { const ends = await sheet.locator(".wall-rule circle:last-child").evaluateAll((c) => c.map((x) => { const b = x.getBoundingClientRect(); return b.y + b.height / 2; })), px = Math.abs(ends[0] - ends[1]); await press("Set", sheet); await page.waitForTimeout(250); const now = (await wide()) / (px / 100); if (Math.abs(now - 60) > 2.5) problems.push(`measured: 60 cm shows as ${now}`); await sheet.getByText("true to scale").waitFor(); }
    await sheet.getByLabel("Size of the work").focus(); for (let i = 0; i < 10; i++) await page.keyboard.press("ArrowLeft");
    await shot("wall-photo-sized"); { const save = async (name) => { const [d] = await Promise.all([page.waitForEvent("download"), press("Save", sheet)]); const f = `${out || require("os").tmpdir()}/${name}.jpg`; await d.saveAs(f); const size = require("fs").statSync(f).size; if (size < 20000) problems.push(`${name}: only ${size} bytes`); };
      await save("saved-photo"); const a = await place(), ratio = async () => { const b = await sheet.locator(".wall-work image").boundingBox(); return b.width / b.height; }, r0 = await ratio(); await press("Turn 90°", sheet); const r1 = await ratio(); if (Math.abs(r0 * r1 - 1) > 0.02) problems.push(`turned: ${r0} to ${r1}`); await shot("wall-turned"); for (let i = 0; i < 3; i++) await press("Turn 90°", sheet); if (Math.abs((await ratio()) - r0) > 0.01) problems.push("four turns are not a full one"); void a;
      const big = await wide(); await press("Back to the first size", sheet); await page.waitForTimeout(250); if (Math.abs((await wide()) - big) < 2) problems.push("the size did not go back"); want("reset when at the first size", await sheet.getByRole("button", { name: "Back to the first size" }).isDisabled(), true); } await press("Sofa", sheet); { const [d] = await Promise.all([page.waitForEvent("download"), press("Save", sheet)]); await d.saveAs(`${out || require("os").tmpdir()}/saved-room.jpg`); } await press("Your photo", sheet); await sheet.locator(".wall-photo").waitFor(); page.off("request", count); want("photos sent", sent, 0); await press("Close", sheet);
    await press("See it: on a wall"); want("photo after closing", await sheet.locator(".wall-photo").count(), 0); await press("Close", sheet);
    await open("buyer", "Loop"); await press("See it: on a wall"); await sheet.getByRole("button", { name: "42 × 59.4 cm" }).click(); want("the button has the size in view", await sheet.locator(".wall-buy").innerText().then((t) => /A2|59\.4|Choose/.test(t)), true); await shot("wall-sizes"); await press("Close", sheet);
  });
  await step("code on a work and in the cart", async () => {
    await open("buyer", "Seven Suns"); await shot("work-code"); await page.locator(".codes").click(); await sheet.locator(".ticket", { hasText: "Free shipping" }).waitFor(); await shot("work-coupons");
    for (const c of ["NOK10", "NOK200", "NOKSHIP"]) await press(`Collect ${c}`, sheet); await sheet.locator(".got").nth(2).waitFor(); await shot("work-collected"); await press("Close", sheet);
    await at("buyer", "my/likes"); want("my coupons", await page.locator(".ticket").count(), 3); await shot("my-coupons"); await open("buyer", "Seven Suns");
    await page.getByRole("button", { name: /^Add to cart/ }).click(); await press("In your cart · View"); await page.locator(".code-on", { hasText: "NOK10" }).waitFor();
    await page.locator(".line", { hasText: "฿1,161" }).waitFor(); await shot("cart-code");
    // Two more of a work: the amount and the free shipping wake up.
    await page.getByText(/Add ฿|เพิ่มอีก ฿/).first().waitFor(); await press("More Seven Suns"); await page.locator(".code-on", { hasText: "NOKSHIP" }).waitFor(); await page.locator(".code-on").click(); await press("Use NOK200", sheet); await press("Remove NOK200", sheet); await press("Use NOK200", sheet); await press("Use NOK10", sheet); await shot("cart-coupons"); await press("Close", sheet);
    await page.locator("dt, .kv", { hasText: "Shipping coupon" }).first().waitFor(); await shot("cart-both"); await press("Less Seven Suns"); await page.locator(".code-on", { hasText: "NOKSHIP" }).waitFor({ state: "detached" });
  });
  await step("text on a work", async () => {
    await open("buyer", "แก้วกาแฟ"); await page.locator(".options button", { hasText: "Ocean" }).click(); await page.locator(".ask-text input").fill("มีนา"); await shot("work-text"); await page.getByRole("button", { name: /^Add to cart/ }).click(); await page.getByRole("button", { name: "In your cart · View" }).waitFor();
    await open("buyer", "Moji Keychain"); await page.getByRole("button", { name: /^Add to cart/ }).click(); await page.getByText(/Write something first|พิมพ์ข้อความก่อน/).waitFor(); await page.locator(".ask-text input").fill("Mina"); await page.getByRole("button", { name: /^Add to cart/ }).click(); await press("In your cart · View");
    await page.locator(".ask-line", { hasText: "มีนา" }).getByRole("button", { name: "Edit" }).click(); await sheet.locator("input").fill("มีนา ♥"); await press("Save", sheet); await page.locator(".ask-line", { hasText: "มีนา ♥" }).waitFor(); await shot("cart-text");
  });
  await step("gift and paying", async () => {
    await page.getByRole("button", { name: "Checkout" }).click(); await page.getByText("This is a gift").click(); await page.getByLabel("Message on the card").fill("สุขสันต์วันเกิดนะ\nจากมีนา");
    await page.getByLabel("Discount code").fill("SHIP30"); await press("Use"); await page.locator(".bill-row", { hasText: "Code SHIP30" }).waitFor(); await page.locator(".bill-row", { hasText: "Shop coupon NOK10" }).waitFor(); await shot("checkout");
    await page.getByRole("button", { name: /^Pay ฿/ }).click(); await press("Simulate payment"); await page.getByText("Payment received").waitFor(); await shot("paid");
  });
  await step("the artist sees the gift, the code and the text", async () => {
    await at("nok", "my-store/orders"); await page.locator(".order", { hasText: "Seven Suns" }).click(); await page.locator(".gift-words", { hasText: "สุขสันต์วันเกิดนะ" }).waitFor(); await page.locator(".bill-row", { hasText: "Shop coupon NOK10" }).waitFor(); await shot("seller-gift");
    await at("buyer", "my/orders"); await page.locator(".order", { hasText: "แก้วกาแฟ" }).first().click(); await page.locator(".their-text", { hasText: "มีนา ♥" }).waitFor(); await shot("buyer-order-text");
  });
  await step("notify me", async () => {
    await open("buyer", "Low Tide, Morning"); await page.getByRole("button", { name: /^Add to cart/ }).click(); await press("In your cart · View"); await press("Checkout"); await page.getByRole("button", { name: /^Pay ฿/ }).click(); await page.getByRole("button", { name: "Simulate payment" }).waitFor();
    await open("ton", "Low Tide, Morning"); await page.getByRole("button", { name: /Notify me$/ }).click(); await page.getByRole("button", { name: /Stop$/ }).waitFor(); await shot("notify");
    await at("ton", "my/likes"); await page.locator(".card", { hasText: "Waiting for" }).locator(".work").waitFor(); await shot("waiting");
    await at("nok", "my-store/numbers"); await page.locator(".numbers tr", { hasText: "Low Tide" }).waitFor(); want("waiting", (await page.locator(".numbers tr", { hasText: "Low Tide" }).locator("td").nth(4).textContent()).trim(), "1"); await shot("numbers");
    await api({ op: "skip", hours: 1 });
    await open("ton", "Low Tide, Morning"); await page.getByRole("button", { name: /^Add to cart/ }).waitFor();
    await page.getByRole("button", { name: /^Notifications, \d+ new/ }).click(); await page.locator(".bells button", { hasText: "Low Tide, Morning" }).first().waitFor(); await shot("notice");
  });
  await step("shop discounts", async () => {
    await at("nok", "my-store/discounts"); await press("New coupon");
    await sheet.getByRole("button", { name: /^฿ off/ }).click(); await page.getByLabel("Discount (THB)").fill("150"); await page.getByLabel("From (THB)").fill("100"); await sheet.getByText(/At least|อย่างน้อย/).first().waitFor(); await shot("new-amount"); await page.getByLabel("From (THB)").fill("900"); await press("Save", sheet); await page.locator(".code-row", { hasText: "OFF150" }).waitFor();
    await press("New coupon"); await sheet.getByRole("button", { name: /^Shipping discount/ }).click(); await page.getByLabel("Off the shipping (THB)").fill("40"); await shot("new-ship"); await press("Save", sheet); await page.locator(".code-row", { hasText: "SHIP40" }).waitFor();
    await press("New coupon"); await page.getByLabel("Code", { exact: true }).fill("sea20"); await press("20%", sheet); await shot("new-code"); await press("Save", sheet); await page.locator(".code-row", { hasText: "SEA20" }).waitFor();
    await open("buyer", "Quiet Hills"); await page.locator(".heart, .counted").first().waitFor(); await page.locator(".acts.stick").getByRole("button", { name: /^Like Quiet Hills/ }).click(); await page.locator(".counted[aria-pressed=true]").waitFor();
    await at("nok", "my-store/discounts"); await page.locator(".line", { hasText: "Quiet Hills" }).getByRole("button", { name: "Send" }).click(); await press("15%", sheet); await shot("send-code"); await press("Send", sheet); await page.locator(".code-row", { hasText: "LIKE" }).waitFor(); await shot("discounts");
    await open("buyer", "Quiet Hills"); await page.locator(".codes").click(); await sheet.locator(".ticket", { hasText: "15% off" }).getByRole("button").click(); await sheet.locator(".ticket", { hasText: "15% off" }).locator(".got").waitFor(); await shot("like-code"); await press("Close", sheet);
    await at("nok", "my-store/discounts"); await page.locator(".code-row", { hasText: "SEA20" }).getByRole("button", { name: "Stop" }).click(); await press("Stop it"); await page.locator(".code-row", { hasText: "Stopped" }).waitFor();
  });
  await step("listing a work", async () => {
    await at("nok", "my-store/works"); await page.locator(".own", { hasText: "Quiet Hills" }).getByRole("button", { name: "Edit" }).click(); await sheet.waitFor();
    const part = async (key, row) => { const p = sheet.locator(`[data-part="${key}"]`); if (phone) await p.locator(".part-row").click(); await p.locator(row).first().scrollIntoViewIfNeeded(); return p; };
    let p = await part("finds", ".paints"); want("colours read", await p.locator('.paints [aria-pressed="true"]').count(), 3); await press("Hallway", p); await shot("listing-finds"); if (phone) await press("Done", p);
    p = await part("ask", "input"); await p.getByText("The buyer writes something on it").click(); await p.getByPlaceholder("Name on the cup").fill("Name on the back"); await shot("listing-text"); if (phone) await press("Done", p);
    p = await part("place", ".side-pics"); await p.getByLabel("Picture: Straight on").setInputFiles(`${__dirname}/../public/images/market/mock-24.webp`); await p.locator(".clear img").waitFor({ timeout: 30000 }); await shot("listing-place");
    want("the background is cut", (await p.locator(".clear img").getAttribute("src")).startsWith("data:image/jpeg"), false);
    await p.getByRole("button", { name: "Try it" }).click(); const tried = page.locator("dialog[open]").last(); await tried.locator(".wall:not([data-busy])").waitFor(); await shot("listing-try"); await tried.getByRole("button", { name: "Close", exact: true }).click(); if (phone) await press("Done", p);
    await press("Save", sheet); await sheet.waitFor({ state: "detached" });
    await open("buyer", "Quiet Hills"); await page.locator(".on-wall").click(); await sheet.locator(".wall:not([data-busy])").waitFor(); want("the artist's own picture", (await sheet.locator(".wall-work image").getAttribute("href")).startsWith("data:image/"), true); await press("Close", sheet); await page.getByLabel(/Name on the back/).waitFor();
  });
  await step("sets", async () => {
    await at("admin", "admin/slides"); await press("Add a set"); await page.getByLabel("Title").fill("Blue rooms"); for (const i of [0, 1, 2]) await sheet.locator(".set-pick button").nth(i).click(); await shot("set-edit"); await press("Save · 3 works", sheet); await page.locator(".set-own", { hasText: "Blue rooms" }).waitFor(); await shot("sets");
    await page.locator(".set-own", { hasText: "Blue rooms" }).getByRole("button", { name: "View" }).click(); await page.locator(".set-head", { hasText: "Blue rooms" }).waitFor(); want("works in the set", await works(), 3);
  });
  await step("a guest", async () => {
    // The set from the step before is still on.
    await at("guest"); await page.getByRole("button", { name: /Blue rooms/ }).first().click(); await page.locator(".set-head").waitFor({ state: "detached" });
    await open("guest", "Moji Keychain"); await page.locator(".ask-text input").fill("Guest"); await page.getByRole("button", { name: /^Add to cart/ }).click(); await press("In your cart · View"); await page.locator(".ask-line", { hasText: "Guest" }).waitFor(); await press("Log in to pay"); await sheet.getByRole("button", { name: /^Mina/ }).click();
    await page.getByRole("button", { name: /^Pay ฿/ }).waitFor(); await at("buyer", "cart"); await page.locator(".ask-line", { hasText: "Guest" }).waitFor();
  });
  await step("places", async () => {
    for (const round of [1, 3, 4, 6, 7, 8]) await api({ op: "mock", round });
    const all = (await api({ op: "read", actor: null, name: "shopWindow", args: [] })).v;
    const openIt = async (title) => { await at("buyer", `work/${all.find((w) => w.title.includes(title)).id}`); await page.locator(".hero").waitFor(); };
    for (const [title, label, cm] of [["Tiny Dragon", "on a table", 9], ["Painted Vase", "on a table", 30], ["Moji Keychain", "on a bag", 6], ["Hoodie", "on a hanger", 72], ["Skate Deck", "in a room", 80], ["Clay Earrings", "on a stand", 7]]) {
      await openIt(title); await press(`See it: ${label}`); await sheet.locator(".wall:not([data-busy])").waitFor({ timeout: 30000 });
      const svg = await sheet.locator(".wall-view > svg").boundingBox(), vb = (await sheet.locator(".wall-view > svg").getAttribute("viewBox")).split(" ").map(Number), b = await sheet.locator(".wall-work image").boundingBox();
      const per = Math.min(svg.width / vb[2], svg.height / vb[3]); if (Math.abs(b.height / per - cm) > cm * 0.06) problems.push(`${title}: ${cm} cm shows as ${b.height / per}`);
      if (!(await sheet.locator(".wall-work image").getAttribute("href")).startsWith("data:image/")) problems.push(`${title}: its background is still there`);
      await shot(`place-${title.split(" ")[0]}`); await press("Close", sheet);
    }
    await openIt("สติกเกอร์แมว"); await press("See it: on a laptop"); await sheet.locator(".wall:not([data-busy])").waitFor({ timeout: 30000 });
    if ((await sheet.getByRole("button", { name: /^Add sticker/ }).count()) < 6) problems.push("the sheet didn't come apart");
    for (const i of [2, 3, 4]) await press(`Add sticker ${i}`, sheet); want("stickers on it", await sheet.locator(".wall-work").count(), 4);
    const last = sheet.locator(".wall-work").nth(3), a = await last.boundingBox(), x = a.x + a.width / 2, y = a.y + a.height / 2;
    if (touch) await finger(x, y, x + 50, y - 30); else { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 50, y - 30, { steps: 5 }); await page.mouse.up(); }
    const e = await last.boundingBox(); if (Math.abs(e.x - a.x - 50) > 4 || Math.abs(e.y - a.y + 30) > 4) problems.push(`the sticker went ${e.x - a.x},${e.y - a.y}`);
    await shot("place-stickers"); await press("Take this one off", sheet); want("one taken off", await sheet.locator(".wall-work").count(), 3); await press("Close", sheet);
  });
  await browser.close();
  console.log(problems.length ? `\n${problems.length} problems\n- ${problems.join("\n- ")}` : "\nNo problems");
  process.exit(problems.length ? 1 : 0);
})();
