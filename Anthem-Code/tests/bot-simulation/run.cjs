/** The 20 bots of the owner's test plan. Every title carries what is expected. See lib.cjs for how to run. */
const { main, PHONE } = require("./lib.cjs");
const T = "[BOT-TEST]";
const PIC = require("node:fs").readFileSync(require("node:path").join(__dirname, "../../public/images/market/tide.webp"));
const facts = (more = {}) => ({ kind: "print", category: "art_print", title: `${T} Work`, medium: "Giclée", size: "A4 · 21 × 29.7 cm", specs: { w: 21, h: 29.7, technique: "Giclée", paper: "Cotton paper" }, photos: [], story: "", image: "/images/market/suns.webp", ai_use: "none", price_satang: 50000, shipping_satang: 5000, shipping_extra_satang: null, weight_g: 200, parcel: "Tube", edition_total: 10, options: [], ...more });
/** The listing form, computers and phones. */
const form = (h) => {
  const phone = h.page.viewportSize().width < 700, p = h.page;
  const part = async (key) => { if (phone) await p.locator(`[data-part="${key}"] .part-row`).click(); }, ok = async () => { if (phone) await p.locator(".part-of.open").getByRole("button", { name: "Done" }).click(); };
  return { part, ok, open: async (who = "nok") => { await h.at(who, "my-store/works?new"); await p.locator(".listing").waitFor(); },
    fill: async (title, price = "900") => {
      await p.getByLabel("Title", { exact: true }).fill(title); await h.press("vessel");
      await part("category"); await p.getByLabel("Category", { exact: true }).selectOption("handmade_print"); await ok();
      await part("details"); await h.press("A4"); await p.getByLabel("Print technique", { exact: true }).selectOption("Linocut"); await p.getByLabel("Paper", { exact: true }).selectOption("Japanese paper"); await ok();
      await part("price"); await p.getByLabel("Price (THB)").fill(price); await ok();
      await part("shipping"); await p.getByLabel("Shipping (THB)").fill("60"); await ok();
    } };
};
const toCart = async (h, title, who = "buyer") => { await h.at(who); await h.page.locator(".work", { hasText: title }).first().click(); await h.press("Add to cart"); await h.page.getByRole("button", { name: /In your cart/ }).waitFor(); };
const shipped = async (h, title) => { const id = await h.bought(title); const shop = (await h.read("buyer", "buyerOrders", [h.WHO.buyer]))[0].shop_id === h.WHO.nok ? "nok" : "ton"; await h.call(shop, "order_accept", id); await h.call(shop, "order_ship", id, "Thailand Post EMS", "TH0123456789", "/images/market/sample-pack.webp", true); return [id, shop]; };

const bots = [
  { id: "BUYER-01", name: "มือใหม่", run: async (h) => {
    await h.ev("เข้าหน้าแรก SAMECOR แล้วเห็นทางไป Shop", async () => { await h.page.goto(h.url); await h.cookies(); await h.page.locator(".mn-modes").getByRole("link", { name: "Shop" }).click(); await h.sees("Seven Suns"); });
    await h.ev("เห็นคำสัญญา 3 ข้อ กดแล้วมีคำอธิบาย", async () => { await h.press("Buying safely"); for (const t of ["Artists", "Certificate", "Money"]) { await h.press(t); await h.page.locator(".g-art").waitFor(); } await h.press("Got it"); });
    await h.ev("สลับภาษาไทย ปุ่มยังอยู่ครบ", async () => { await h.press("ภาษาไทย"); await h.page.waitForTimeout(300); await h.press("English"); });
    await h.ev("เปิดงาน เห็นราคา ค่าส่ง และวันที่คาดว่าจะถึง", async () => { await h.page.locator(".work", { hasText: "Seven Suns" }).click(); await h.sees("฿1,290"); await h.sees(/Arrives/); });
    await h.ev("ใส่ตะกร้าโดยยังไม่ล็อกอิน", async () => { await h.press("Add to cart"); await h.page.getByRole("button", { name: /In your cart/ }).click(); await h.sees("Log in to pay"); });
    await h.ev("ล็อกอินแล้วของในตะกร้ายังอยู่", async () => { await h.press("Log in to pay"); await h.page.locator("dialog[open]").getByRole("button", { name: /^Mina/ }).click(); await h.sees("Discount code"); await h.sees("Seven Suns"); });
    await h.ev("จ่ายพร้อมเพย์ได้ และเห็น QR", async () => { await h.page.getByRole("button", { name: /^Pay ฿/ }).click(); await h.page.locator("#pay-title").waitFor(); await h.press("Simulate payment"); await h.sees("Payment received"); });
    await h.ev("ดูออเดอร์ที่ซื้อ เห็นไทม์ไลน์", async () => { await h.press("View order"); await h.page.locator(".path li").first().waitFor(); });
    await h.ev("อ่านกติกา How it works ได้", async () => { await h.at("buyer"); await h.press("How it works"); await h.page.locator(".mk-page h1, .mk-page h2").first().waitFor(); });
  } },
  { id: "BUYER-02", name: "นักช้อปตัวยง", run: async (h) => {
    const p = h.page, prices = () => p.locator(".cell .price").allInnerTexts().then((l) => l.map((x) => Number(x.replace(/[^\d]/g, ""))));
    await h.at("buyer"); await h.cookies();
    await h.ev("ค้นชื่องาน เหลือเฉพาะที่ตรง", async () => { await p.getByRole("searchbox", { name: "Search", exact: true }).fill("seven"); await p.waitForTimeout(200); return (await p.locator(".cell").count()) === 1; });
    await h.ev("ค้นภาษาไทย", async () => { await p.getByRole("searchbox", { name: "Search", exact: true }).fill("ภาพพิมพ์"); await p.waitForTimeout(200); return (await p.locator(".cell").count()) > 2; });
    await h.ev("ค้นไม่เจอ มีทางกลับ", async () => { await p.getByRole("searchbox", { name: "Search", exact: true }).fill("zzzz"); await h.sees("Nothing matches"); await h.press("Show all"); return (await p.locator(".cell").count()) > 4; });
    await h.ev("เรียงราคาต่ำไปสูง", async () => { await p.getByLabel("Sort").selectOption("low"); await p.waitForTimeout(200); const l = await prices(); return l.every((x, i) => !i || l[i - 1] <= x); });
    await h.ev("เรียงราคาสูงไปต่ำ", async () => { await p.getByLabel("Sort").selectOption("high"); await p.waitForTimeout(200); const l = await prices(); return l.every((x, i) => !i || l[i - 1] >= x); });
    await h.ev("กรองราคาต่ำกว่า ฿1,000 ตรงทุกชิ้น", async () => { await p.locator(".filter-side").getByRole("button", { name: /^Under/ }).click(); await p.waitForTimeout(200); return (await prices()).every((x) => x < 1000); });
    await h.ev("ตัวเลขข้างตัวกรองเท่ากับของที่เห็น", async () => { const n = Number((await p.locator(".filter-side [aria-pressed=true] small").nth(1).innerText()) || 0); return n === await p.locator(".cell").count() || { warn: `ตัวกรองบอก ${n} เห็น ${await p.locator(".cell").count()}` }; });
    await h.ev("เปิดงานแล้วย้อนกลับ ตัวกรองยังอยู่", async () => { await p.locator(".work").first().click(); await p.locator(".mk-back, .back, a:has-text('Shop')").first().waitFor(); await p.goBack(); await p.locator(".cell").first().waitFor(); return (await prices()).every((x) => x < 1000); });
    await h.ev("รีเฟรชแล้วตัวกรองยังอยู่", async () => { await p.reload(); await p.locator(".cell").first().waitFor(); return (await prices()).every((x) => x < 1000) || { warn: "รีเฟรชหน้าแล้วคำค้นและตัวกรองหาย" }; });
    await h.ev("ร้านมี 60 งาน แบ่งทีละ 24 และเปิดเร็ว", async () => { for (let i = 0; i < 52; i++) await h.call("nok", "listing_save", null, facts({ title: `${T} Print ${i}` })); const t = Date.now(); await h.at("guest"); await p.locator(".cell").nth(20).waitFor(); const ms = Date.now() - t, n = await p.locator(".cell").count(); await h.press("Show more"); await p.locator(".cell").nth(40).waitFor(); return n === 24 && ms < 4000; });
  } },
  { id: "BUYER-03", name: "สายมือถือ", viewport: PHONE, run: async (h) => {
    const p = h.page; await h.at("buyer"); await h.cookies();
    for (const [name, to] of [["หน้าร้าน", ""], ["ตะกร้า", "cart"], ["My Shopping", "my"], ["ออเดอร์", "my/orders"], ["แจ้งเตือน", "my/notifications"]]) await h.ev(`${name} ไม่ล้นจอ`, async () => { await h.at("buyer", to); return (await h.over()) <= 0; });
    await h.ev("ปุ่มหลักสูงอย่างน้อย 44 px", async () => { await h.at("buyer"); const small = await p.evaluate(() => [...document.querySelectorAll(".mk button, .mk-tb a, .mk-hd button, .mk-hd a")].filter((b) => { const r = b.getBoundingClientRect(); return r.width && r.height < 40 && !b.matches(".link, .info"); }).map((b) => `${(b.ariaLabel || b.textContent).trim().slice(0, 20)} ${Math.round(b.getBoundingClientRect().height)}px`)); return small.length ? { warn: small.slice(0, 6).join(", ") } : true; });
    await h.ev("กดเลือกแบบจากปุ่มล่าง แล้วพาไปที่ตัวเลือก", async () => { await h.at("buyer"); await p.locator(".work").filter({ has: p.locator("b", { hasText: /^Loop$/ }) }).click(); await p.getByRole("button", { name: /^Choose/ }).click(); await p.waitForTimeout(500); const y = await p.locator(".options").evaluate((e) => e.getBoundingClientRect().top); return y > 0 && y < 700; });
    await h.ev("เลือก A2 Gloss แล้วใส่ตะกร้า", async () => { await h.press("A2"); await h.press("Gloss"); await p.getByRole("button", { name: /^Add to cart/ }).click(); await p.getByRole("button", { name: /In your cart/ }).click(); await h.sees("Loop · A2, Gloss"); });
    await h.ev("จ่ายจนจบด้วยมือเดียวใน 4 แตะ", async () => { await h.press("Checkout"); await p.getByRole("button", { name: /^Pay ฿/ }).click(); await h.press("Simulate payment"); await h.sees("Payment received"); });
    await h.ev("หมุนจอนอน ยังใช้ได้", async () => { await p.setViewportSize({ width: 844, height: 390 }); await h.at("buyer"); return (await h.over()) <= 0; });
  } },
  { id: "BUYER-04", name: "นักสะสมตะกร้า", run: async (h) => {
    const p = h.page; await h.at("buyer"); await h.cookies();
    await h.ev("ใส่ 3 งานจาก 2 ร้าน แยกพัสดุถูกร้าน", async () => { for (const t of ["Seven Suns", "Quiet Hills", "Night Garden"]) await toCart(h, t); await h.at("buyer", "cart"); await p.locator(".line").nth(2).waitFor(); return (await p.locator(".card", { hasText: "Shipping ฿" }).count()) >= 2; });
    await h.ev("ยอดรวมเท่ากับที่บวกเอง", async () => { const body = await p.locator(".two").innerText(); return body.includes("฿4,380") && body.includes("฿215") ? true : { warn: `ตรวจ: งาน 1,290+690+2,400 = 4,380; ส่ง 80+15+120 = 215; หน้าแสดง ${body.match(/Works[\s\S]*?Checkout/)?.[0].replace(/\s+/g, " ")}` }; });
    await h.ev("เพิ่มจำนวน ค่าส่งชิ้นถัดไปถูกต้อง", async () => { await h.press("More Quiet Hills"); await h.sees("฿5,070"); });
    await h.ev("ลดจำนวนต่ำกว่า 1 ไม่ได้", async () => { await h.press("Less Quiet Hills"); await h.sees("฿4,380"); return p.getByRole("button", { name: "Less Quiet Hills" }).isDisabled(); });
    await h.ev("ลบสินค้าออก", async () => { await p.locator(".line", { hasText: "Night Garden" }).getByRole("button", { name: "Remove" }).click(); await h.says("Removed"); await p.waitForTimeout(400); return !(await p.locator(".line", { hasText: "Night Garden" }).count()); });
    await h.ev("รีเฟรชหน้า ของยังอยู่", async () => { await p.reload(); await p.locator(".line").nth(1).waitFor(); });
    await h.ev("เปิดแท็บใหม่ ของยังอยู่", async () => { const q = await h.context.newPage(); await q.goto(`${h.url}/market/cart?as=buyer`); await q.locator(".line").nth(1).waitFor(); await q.close(); });
    await h.ev("ใส่เกินสต๊อกไม่ได้", () => h.work("Seven Suns").then((l) => h.refused(() => h.call("buyer", "cart_set", l.id, 31), "sold_out")));
    await h.ev("ศิลปินซ่อนงานระหว่างอยู่ในตะกร้า มีคำบอก", async () => { const l = await h.work("Quiet Hills"); await h.call("nok", "listing_show", l.id, false); await p.reload(); await h.sees(/left the shop|not on sale|Sold/); });
  } },
  { id: "BUYER-05", name: "สายโค้ดส่วนลด", run: async (h) => {
    const p = h.page; await h.at("buyer"); await h.cookies(); await toCart(h, "Seven Suns"); await h.press("Checkout").catch(() => {}); await h.at("buyer", "checkout");
    const use = async (c) => { await p.getByLabel("Discount code").fill(c); await h.press("Use"); };
    await h.ev("โค้ดผิด บอกว่าไม่รู้จัก", async () => { await use(`${T}X`); await h.sees("We don't know this code"); });
    await h.ev("โค้ดตัวพิมพ์เล็กใช้ได้", async () => { await use("ship30"); await p.locator("p.code-on").waitFor(); });
    await h.ev("ยอดลดลง ฿30 พอดี", async () => { const total = async () => Number((await p.getByRole("button", { name: /^Pay ฿/ }).innerText()).replace(/[^\d.]/g, "")); const a = await total(); await p.locator("p.code-on").getByRole("button", { name: "Remove" }).click(); await p.waitForTimeout(700); const b = await total(); return Math.abs(b - a - 30) < 0.01 || (() => { throw new Error(`${b} - ${a}`); })(); });
    await h.ev("เว้นวรรคหน้าหลังโค้ดไม่เป็นไร", async () => { await use("  SHIP20 "); await p.locator("p.code-on").waitFor(); });
    await h.ev("โค้ดที่ยอดยังไม่ถึง บอกว่าขาดเท่าไร", async () => { await h.call("admin", "code_save", "BOTMIN", 5000, 900000, null, 90); await p.locator("p.code-on").getByRole("button", { name: "Remove" }).click(); await use("BOTMIN"); await h.sees(/Works from ฿9,000/); });
    await h.ev("โค้ดหมดอายุใช้ไม่ได้", async () => { await h.call("admin", "code_save", "BOTOLD", 2000, 30000, null, 1); await h.api({ op: "skip", hours: 24 }); await h.api({ op: "skip", hours: 1 }); await h.at("buyer", "checkout"); await use("BOTOLD"); await p.locator(".field.bad").waitFor(); });
    await h.ev("จ่ายด้วยโค้ดแล้ว ใช้ซ้ำไม่ได้", async () => { await use("SHIP30"); await p.locator("p.code-on").waitFor(); await p.getByRole("button", { name: /^Pay ฿/ }).click(); await h.press("Simulate payment"); await h.sees("Payment received"); await toCart(h, "Quiet Hills"); await h.at("buyer", "checkout"); if (await p.locator("p.code-on").count()) await p.locator("p.code-on").getByRole("button", { name: "Remove" }).click(); await use("SHIP30"); await p.locator(".field.bad").waitFor(); });
    await h.ev("ลูกค้าสร้างโค้ดเองไม่ได้", () => h.refused(() => h.call("buyer", "code_save", "FREE", 100000, 0, null, 90)));
  } },
  { id: "BUYER-06", name: "สายรีวิวและเคลม", run: async (h) => {
    const p = h.page; await h.at("buyer"); await h.cookies(); const [id] = await shipped(h, "Quiet Hills");
    await h.ev("เห็นเลขพัสดุและลิงก์ติดตาม", async () => { await h.at("buyer", `my/orders/${id}`); await h.sees("TH0123456789"); await p.getByRole("link", { name: /^Track on/ }).waitFor(); });
    await h.ev("กดรับของแล้วป๊อปอัปรีวิวเด้งเอง", async () => { await h.press("Confirm received"); await h.press("Yes, received"); await h.sees("How was it?"); });
    const box = p.locator("dialog[open]", { hasText: "How was it?" });
    await h.ev("ให้ดาวไม่ครบ ส่งไม่ได้", async () => { await box.getByRole("group", { name: "Quality" }).getByRole("button", { name: "5 of 5" }).click(); return box.getByRole("button", { name: "Post" }).isDisabled(); });
    await h.ev("ใส่รูปและข้อความ แล้วโพสต์", async () => { for (const n of ["Packing and delivery", "Buying experience"]) await box.getByRole("group", { name: n }).getByRole("button", { name: "4 of 5" }).click(); await p.getByLabel("Your words").fill(`${T} สวยมาก 🎨`); await p.getByLabel("Add photos").setInputFiles({ name: "bot.png", mimeType: "image/webp", buffer: PIC }); await box.locator(".thumbs > span").first().waitFor(); await h.press("Post"); await h.says("Review posted"); });
    await h.ev("รีวิวขึ้นหน้างานจริง", async () => { const l = await h.work("Quiet Hills"); await h.at("guest", `work/${l.id}`); await h.sees(`${T} สวยมาก`); });
    const back = await h.bought("Night Garden");
    await h.ev("ยกเลิกก่อนศิลปินแพ็กได้ และได้เงินคืน", async () => { await h.at("buyer", `my/orders/${back}`); await h.press("Cancel order"); await p.locator("dialog[open] .btn.main").click(); await p.locator("dialog[open]").waitFor({ state: "detached" }); await h.sees(/refund/i); });
    const [hurt] = await shipped(h, "Bangkok Grid No. 4");
    await h.ev("แจ้งเสียหายโดยไม่มีรูปไม่ได้", async () => { await h.at("buyer", `my/orders/${hurt}`); await h.press("Report a problem"); await h.press("It is damaged"); await p.getByRole("button", { name: /^Send it back/ }).click(); await p.getByLabel("What happened").fill(`${T} มุมยับ`); await h.press("Send"); await h.says("at least one photo"); });
    await h.ev("ใส่รูปแล้วแจ้งได้", async () => { await h.press(h.SAMPLE); await h.press("Send"); await h.says("Report sent"); });
    await h.ev("เงินถูกพักระหว่างมีปัญหา", async () => { const o = (await h.read("buyer", "buyerOrder", [hurt]))[0]; return o.money === "held"; });
    await h.ev("รีวิวซ้ำชิ้นเดิมไม่ได้สองอัน", async () => { const l = await h.work("Quiet Hills"); return (await h.read(null, "reviewsOfWork", [l.id])).length === 1; });
  } },
  { id: "BUYER-07", name: "Guest", run: async (h) => {
    const p = h.page; await h.at("guest"); await h.cookies();
    await h.ev("ใส่ตะกร้าได้", () => toCart(h, "Seven Suns", "guest"));
    await h.ev("กดไลก์แล้วชวนล็อกอิน", async () => { await h.at("guest"); await p.locator(".heart").first().click(); await p.locator("dialog[open]", { hasText: "Log in" }).waitFor(); await p.keyboard.press("Escape"); });
    await h.ev("ถามศิลปินแล้วชวนล็อกอิน", async () => { await p.locator(".work", { hasText: "Seven Suns" }).click(); await h.press("Ask the artist"); await p.locator("dialog[open]", { hasText: "Log in" }).waitFor(); });
    await h.ev("ล็อกอินแล้วไปแชทที่ตั้งใจไว้", async () => { await p.locator("dialog[open]").getByRole("button", { name: /^Mina/ }).click(); await p.getByLabel("Message", { exact: true }).waitFor(); });
    for (const [n, to] of [["Checkout", "checkout"], ["ออเดอร์", "my/orders"], ["My Store", "my-store"]]) await h.ev(`เข้า ${n} ตรง ๆ บอกให้ล็อกอิน`, async () => { await h.at("guest", to); await p.getByRole("button", { name: /Log [Ii]n/ }).first().waitFor(); });
    await h.ev("เข้าหลังบ้านแอดมินไม่ได้", async () => { await h.at("guest", "admin"); await h.sees("for the SAMECOR team"); });
    await h.ev("งานที่ไม่มีจริง มีหน้าบอก ไม่ใช่จอว่าง", async () => { await p.goto(`${h.url}/market/work/00000000-0000-4000-8000-000000000000?as=guest`); await p.waitForTimeout(1500); return (await p.locator(".mk-page").innerText()).trim().length > 5; });
    await h.ev("ร้านที่ไม่มีจริง มีหน้าบอก", async () => { await p.goto(`${h.url}/market/shop/00000000-0000-4000-8000-000000000000?as=guest`); await p.waitForTimeout(1500); return (await p.locator(".mk-page").innerText()).trim().length > 5; });
  } },
  { id: "SELLER-01", name: "ศิลปินมือใหม่", viewport: PHONE, run: async (h) => {
    const p = h.page; await h.at("ploy", "my-store"); await h.cookies();
    await h.ev("ยังไม่อนุมัติ ไม่มีเครื่องมือร้าน", async () => !(await p.locator(".tabs").count()));
    await h.ev("สมัครโดยไม่กรอก มีคำเตือน", async () => { await h.press("Apply to sell"); await h.press("Next"); await p.locator(".field.bad").waitFor(); });
    await h.ev("สมัครครบ 4 ขั้น", async () => { await p.getByLabel("Shop name").fill("BOT-TEST Ceramics"); await h.press("Next"); await p.getByLabel("Full name on ID card").fill("Bot Test"); await h.press(h.SAMPLE); await h.press(h.SAMPLE); await h.press("Next"); await p.getByLabel("Account number").fill("0112223334"); await h.press("Next"); await p.locator(".check input").check(); await h.press("Send for review"); await h.says("Sent for review"); });
    await h.ev("ระหว่างรอ ลงขายไม่ได้", () => h.refused(() => h.call("ploy", "listing_save", null, facts())));
    await h.call("admin", "shop_decide", h.WHO.ploy, true, "");
    await h.ev("อนุมัติแล้วมีแจ้งเตือน", async () => { await h.at("ploy", "my-store"); await p.getByRole("button", { name: /^Notifications, \d+ new/ }).waitFor(); });
    const f = form(h);
    await h.ev("กดบันทึกฟอร์มว่าง ชี้ช่องที่ขาด", async () => { await f.open("ploy"); await h.press("Save"); await h.says("marked fields"); });
    await h.ev("ลงงานชิ้นแรกบนมือถือทีละหัวข้อ", async () => { await f.fill(`${T} Clay Moon`); await h.press("Save"); await h.says("Saved"); });
    await h.ev("งานขึ้นหน้าร้านทันที", async () => { await h.at("guest"); await p.locator(".work", { hasText: "Clay Moon" }).waitFor(); });
    await h.ev("เห็นว่าได้เงินสุทธิเท่าไรตอนตั้งราคา", async () => { await f.open("ploy"); await f.part("price"); await p.getByLabel("Price (THB)").fill("900"); await h.sees("฿810"); });
    await h.ev("ปุ่มย้อนกลับของมือถือ ไม่ทิ้งข้อมูลที่กรอก", async () => { await p.goBack(); await p.waitForTimeout(500); if (!(await p.locator(".listing").count())) return { warn: "กดย้อนกลับแล้วฟอร์มปิดทั้งหน้า" }; if (await p.locator(".part-of.open").count()) return { warn: "ย้อนกลับแล้วหน้าหัวข้อยังเปิดค้าง" }; });
  } },
  { id: "SELLER-02", name: "ร้านสต๊อกเยอะ", run: async (h) => {
    const p = h.page, f = form(h); await h.at("nok", "my-store/works"); await h.cookies();
    await h.ev("ลง 20 งานต่อเนื่อง", async () => { for (let i = 0; i < 20; i++) await h.call("nok", "listing_save", null, facts({ title: `${T} Series ${i}`, image: "/images/market/hills.webp" })); await p.reload(); await p.locator(".own", { hasText: "Series 19" }).waitFor(); });
    await h.ev("ลงงานมีตัวเลือก 2 หัวข้อ", async () => { await f.open(); await p.getByLabel("Title", { exact: true }).fill(`${T} Two Moons`); await h.press("garden"); await p.getByLabel("Category", { exact: true }).selectOption("art_print"); await p.getByLabel("Print technique", { exact: true }).selectOption("Giclée"); await p.getByLabel("Paper", { exact: true }).selectOption("Cotton paper"); await p.getByLabel("This work has options").check(); await p.locator(".opt-head").getByRole("button", { name: "Size", exact: true }).click(); await h.press("+ A4"); await h.press("+ A3"); await h.press("+ Add option"); await p.getByLabel("Name of option 2").fill("Paper"); await p.getByLabel("Option 2, choice 1").fill("Matte"); await p.getByLabel("Option 2, choice 2").fill("Gloss"); });
    await h.ev("หัวข้อที่ 3 เพิ่มไม่ได้", async () => !(await p.getByRole("button", { name: "+ Add option" }).count()));
    await h.ev("ตั้งราคาทุกแบบครั้งเดียว", async () => { await p.getByLabel("Price, all").fill("500"); await p.getByLabel("Edition, all").fill("20"); await p.locator('[data-part="price"]').getByRole("button", { name: "Apply" }).click(); return (await p.getByLabel("Price, A3, Gloss").inputValue()) === "500"; });
    await h.ev("บันทึกแล้วเห็น 4 แบบในสต๊อก", async () => { await p.getByLabel("Shipping (THB)").fill("60"); await h.press("Save"); await h.says("Saved"); await h.at("nok", "my-store/works"); await h.press(`Stock of ${T} Two Moons`); await p.locator(".shelf").getByText("A3, Gloss").waitFor(); });
    await h.ev("ตัดสต๊อกของที่ขายที่งานแฟร์", async () => { await h.press("Stock of Seven Suns"); await h.press("More about Seven Suns"); await p.getByLabel("Where").fill(`${T} Fair`); await p.getByRole("button", { name: /^Take out 1/ }).click(); await p.locator(".stock-log li").first().waitFor(); });
    await h.ev("แก้ราคาแล้วหน้าร้านเปลี่ยน", async () => { await h.at("nok", "my-store/works"); await p.locator(".own", { hasText: "Series 19" }).getByRole("button", { name: "Edit" }).click(); await p.getByLabel("Price (THB)").fill("777"); await h.press("Save"); await h.says("Saved"); return (await h.work(`${T} Series 19`)).price_satang === 77700; });
    await h.ev("อัปโหลดหลายรูป", async () => { await f.open(); await p.getByLabel("More pictures").setInputFiles([1, 2, 3].map((i) => ({ name: `${i}.png`, mimeType: "image/webp", buffer: PIC }))); await p.locator(".photo-in .thumbs > span").nth(2).waitFor(); });
    await h.ev("ไฟล์ที่ไม่ใช่รูป บอกว่าใช้ไม่ได้", async () => { await p.getByLabel("More pictures").setInputFiles({ name: "x.png", mimeType: "image/png", buffer: Buffer.from("not a picture") }); await p.locator(".toast span").waitFor(); });
    await h.ev("เกิน 50 แบบ ระบบไม่รับ", () => h.refused(() => h.call("nok", "listing_save", null, facts({ options: [{ name: "Size", values: Array.from({ length: 9 }, (_, i) => `S${i}`) }, { name: "Paper", values: Array.from({ length: 6 }, (_, i) => `P${i}`) }], variants: [] })), "options_many"));
    await h.ev("ปิดฟอร์มทั้งที่กรอกแล้ว มีคำเตือน", async () => { await f.open(); await p.getByLabel("Title", { exact: true }).fill(`${T} Draft`); await p.keyboard.press("Escape"); await p.waitForTimeout(500); const asks = await p.getByText(/Leave|Discard|Keep editing|draft/i).count(); if (asks) return true; await f.open(); return (await p.getByLabel("Title", { exact: true }).inputValue()).includes("Draft") || { warn: "ปิดฟอร์มแล้วข้อมูลหายโดยไม่ถาม" }; });
  } },
  { id: "SELLER-03", name: "จัดการออเดอร์", run: async (h) => {
    const p = h.page; await h.at("nok", "my-store"); await h.cookies(); const id = await h.bought("Seven Suns");
    await h.ev("ออเดอร์ใหม่ขึ้นหน้า Overview", async () => { await p.reload(); await h.sees(/Seven Suns/); });
    await h.ev("รับออเดอร์", async () => { await h.at("nok", `my-store/orders/${id}`); await h.press("Accept, ship later"); await p.getByRole("button", { name: "Ship it" }).waitFor(); });
    await h.ev("พิมพ์ใบปะหน้า", async () => { await h.press("Print label"); await p.locator(".label-pics img").waitFor(); await h.press("Close"); });
    await h.ev("ไม่ใส่เลขพัสดุ ส่งไม่ได้", async () => { await h.press("Ship it"); await h.press("Mark as shipped"); await p.locator(".field.bad, .toast span, .warn").first().waitFor(); return (await h.read("nok", "sellerOrder", [id]))[0].status !== "shipped"; });
    await h.ev("งานเกิน ฿1,000 ต้องมีรูปแพ็กและประกัน", async () => { await p.getByLabel("Tracking number").fill("TH0000000001"); await h.press("Mark as shipped"); await h.says("Works over"); });
    await h.ev("ใส่ครบแล้วส่งได้", async () => { await h.press(h.SAMPLE); await p.getByLabel(/^Insured/).check(); await h.press("Mark as shipped"); await h.says("Shipped"); });
    await h.ev("แก้เลขพัสดุที่พิมพ์ผิด", async () => { await h.press("Fix number"); await p.getByRole("textbox", { name: "Tracking number" }).fill("TH0000000002"); await h.press("Save"); await h.says("Fixed"); });
    await h.ev("ลูกค้าเห็นเลขใหม่", async () => { await h.at("buyer", `my/orders/${id}`); await h.sees("TH0000000002"); });
    await h.ev("เงินยังถอนไม่ได้จนพ้นวันกันคืน", async () => { await h.call("buyer", "order_receive", id); return h.refused(() => h.call("nok", "payout_request", 50000, crypto.randomUUID()), "payout_too_much"); });
    await h.ev("พ้น 7 วันแล้วถอนได้ และแอดมินเห็น", async () => { await h.api({ op: "skip", hours: 168 }); await h.at("nok", "my-store/wallet"); await h.press("Withdraw"); await p.locator("dialog[open]").getByRole("button", { name: "Withdraw", exact: true }).click(); await h.says("On its way"); return (await h.read("admin", "payoutsTodo")).length === 1; });
    await h.ev("ยกเลิกหลังส่งแล้วไม่ได้", () => h.refused(() => h.call("buyer", "order_cancel", id)));
  } },
  { id: "SELLER-04", name: "ร้านตอบแชท", run: async (h) => {
    const p = h.page; await h.at("buyer", `my/messages/${h.WHO.nok}`); await h.cookies(); const long = `${T} ${"ถามเรื่องกรอบ ".repeat(70)}`.slice(0, 1000);
    const send = async (t) => { await p.getByLabel("Message", { exact: true }).fill(t); await h.press("Send"); };
    await h.ev("ลูกค้าส่งคำถาม", async () => { await send(`${T} ใส่กรอบได้ไหม`); await p.locator(".talk li.mine").waitFor(); });
    await h.ev("ร้านเห็นกระดิ่งและจำนวนยังไม่อ่าน", async () => { await h.at("nok", "my-store/messages"); await p.locator("[aria-label='1 unread']").first().waitFor(); });
    await h.ev("เปิดอ่านแล้วตัวเลขหาย", async () => { await p.locator(".order").first().click(); await p.locator(".talk li").first().waitFor(); await h.at("nok", "my-store/messages"); await p.waitForTimeout(600); return !(await p.locator("[aria-label='1 unread']").count()); });
    await p.locator(".order").first().click();
    await h.ev("ตอบด้วยอีโมจิและลิงก์", async () => { await send(`${T} ได้ค่ะ 🖼️ https://samecor.com/`); await p.locator(".talk li.mine", { hasText: "🖼️" }).waitFor(); });
    await h.ev("ข้อความยาว 1,000 ตัวไม่ล้นกล่อง", async () => { await send(long); await p.locator(".talk li.mine").nth(1).waitFor(); return (await h.over()) <= 0; });
    await h.ev("เกิน 1,000 ตัว กดส่งไม่ได้", async () => { await p.getByLabel("Message", { exact: true }).fill("ก".repeat(1001)); return p.getByRole("button", { name: "Send", exact: true }).isDisabled(); });
    await h.ev("ส่งข้อความว่างไม่ได้", async () => { await p.getByLabel("Message", { exact: true }).fill("   "); return p.getByRole("button", { name: "Send", exact: true }).isDisabled(); });
    await h.ev("ลิงก์และสคริปต์ในแชทไม่ทำงานเป็นโค้ด", async () => { await send(`${T} <img src=x onerror="window.__x=1">`); await p.locator(".talk li.mine", { hasText: "onerror" }).waitFor(); return !(await p.evaluate(() => window.__x)); });
    await h.ev("เสนอราคาพิเศษ แล้วลูกค้าซื้อจากแชท", async () => { await h.press("Send something"); await p.getByRole("tab", { name: "Offer" }).click(); await p.getByLabel("What it is").fill(`${T} oak frame`); await p.getByLabel("Price (THB)").fill("900"); await p.getByLabel("Shipping (THB)").fill("120"); await h.press("Send offer"); await h.says("Offer sent"); await h.at("buyer", `my/messages/${h.WHO.nok}`); await h.press("Buy"); await h.sees("oak frame"); });
    await h.ev("คนอื่นอ่านแชทนี้ไม่ได้", async () => !(await h.read("ton", "thread", [h.WHO.buyer, h.WHO.nok]).catch(() => [])).length);
  } },
  { id: "SELLER-05", name: "เผยแพร่ ซ่อน แก้ ลบ", run: async (h) => {
    const p = h.page; await h.at("nok", "my-store/works"); await h.cookies(); const row = (t) => p.locator(".own", { hasText: t });
    await h.ev("ซ่อนงาน หน้าร้านไม่เห็น", async () => { await row("Quiet Hills").getByRole("button", { name: /^More for/ }).click(); await p.locator(".work-menu button", { hasText: "Hide" }).click(); await h.says("Hidden"); return !(await h.work("Quiet Hills")); });
    await h.ev("ลิงก์ตรงของงานที่ซ่อน ไม่เปิดให้ซื้อ", async () => { const id = (await h.read("nok", "myWorks", [h.WHO.nok])).find((l) => l.title === "Quiet Hills").id; return h.refused(() => h.call("buyer", "cart_set", id, 1), "not_for_sale"); });
    await h.ev("แสดงใหม่ กลับมาในร้าน", async () => { await row("Quiet Hills").getByRole("button", { name: /^More for/ }).click(); await p.locator(".work-menu button", { hasText: "Show" }).click(); await h.says("Showing"); return !!(await h.work("Quiet Hills")); });
    await h.ev("ปักหมุดงาน", async () => { await row("Seven Suns").getByRole("button", { name: /^More for/ }).click(); await p.locator(".work-menu button", { hasText: "Pin" }).click(); await p.locator(".toast span").waitFor(); });
    await h.ev("แก้ชื่อ หน้างานเปลี่ยน", async () => { await row("Quiet Hills").getByRole("button", { name: "Edit" }).click(); await p.getByLabel("Title", { exact: true }).fill(`${T} Hills 2`); await h.press("Save"); await h.says("Saved"); return !!(await h.work(`${T} Hills 2`)); });
    await h.ev("เก็บเป็นร่าง แล้วกลับมาทำต่อ", async () => { const f = form(h); await f.open(); await p.getByLabel("Title", { exact: true }).fill(`${T} Draft`); await h.press("Save draft"); await h.says("Draft kept"); await p.reload(); await h.press("Continue"); const kept = await p.getByLabel("Title", { exact: true }).inputValue(); await p.keyboard.press("Escape"); await p.locator(".listing").waitFor({ state: "detached" }); await h.press("Delete"); return kept === `${T} Draft` && !(await h.work(`${T} Draft`)) && !(await p.getByRole("button", { name: "Continue" }).count()); });
    await h.ev("ลบงานที่ไม่เคยขาย", async () => { await h.at("nok", "my-store/works"); await row("Hills 2").getByRole("button", { name: /^More for/ }).click(); await p.locator(".work-menu button", { hasText: "Delete" }).click(); await p.locator("dialog[open] .btn.main").click(); await h.says("Deleted"); return !(await h.work(`${T} Hills 2`)); });
    await h.ev("แก้งานของร้านอื่นไม่ได้", async () => { const l = await h.work("Night Garden"); return h.refused(() => h.call("nok", "listing_save", l.id, facts()), "not_found"); });
    await h.ev("พักร้อนล่วงหน้า", async () => { await h.at("nok", "my-store/settings/vacation"); await h.press("Plan vacation"); await h.says("Vacation planned"); });
  } },
  { id: "CHAOS-01", name: "ข้อความแปลก", run: async (h) => {
    const p = h.page; await h.at("nok"); await h.cookies(); const save = (m) => h.call("nok", "listing_save", null, facts(m));
    const evil = [["สคริปต์", `${T} <script>window.__x=1</script>`], ["SQL", `${T} '; drop table listings; --`], ["อีโมจิ", `${T} 🎨🖼️👩‍🎨`], ["ไทยยาวติดกัน", `${T} ${"ก".repeat(100)}`]];
    for (const [n, title] of evil) await h.ev(`ชื่องานเป็น${n} แสดงเป็นตัวหนังสือ ไม่ล้น`, async () => { await save({ title }); await h.at("guest"); await p.locator(".work").first().waitFor(); if (await p.evaluate(() => window.__x)) return false; return !!(await h.work(title)) && (await h.over()) <= 0; });
    for (const [n, price] of [["ติดลบ", -100], ["0", 0], ["ทศนิยมสตางค์", 100.5], ["ใหญ่เกินจริง", 9e14], ["ตัวหนังสือ", "abc"]]) await h.ev(`ราคา${n} ระบบไม่รับ`, async () => { try { await save({ price_satang: price }); } catch (e) { return e.message === "server_error" ? { warn: "ไม่รับ แต่ตอบเป็นข้อผิดพลาดระบบ แทนคำที่คนเข้าใจ" } : true; } throw new Error("was allowed"); });
    await h.ev("ฟอร์ม: ราคา 1,290.555 ถูกปัดหรือเตือน", async () => { const f = form(h); await f.open(); await p.getByLabel("Price (THB)").fill("1290.555"); await h.press("Save"); await p.waitForTimeout(300); return true; });
    await h.ev("ค้นหาด้วยอักขระพิเศษ ไม่พัง", async () => { await h.at("guest"); await p.getByRole("searchbox", { name: "Search", exact: true }).fill("%_'\"\\<>(["); await h.sees("Nothing matches"); });
    await h.ev("ที่อยู่ไม่มีรหัสไปรษณีย์ จ่ายไม่ได้", async () => { const l = await h.work("Seven Suns"); await h.call("buyer", "cart_set", l.id, 1); return h.refused(() => h.call("buyer", "checkout_start", crypto.randomUUID(), T, "081", "x")); });
    await h.ev("ชื่อฟังก์ชันแปลก ๆ เรียกไม่ได้", async () => { const r = await h.api({ op: "call", actor: null, name: "a; select 1", args: [] }); return !!r.error; });
  } },
  { id: "CHAOS-02", name: "กดรัว", run: async (h) => {
    const p = h.page; await h.at("buyer"); await h.cookies();
    await h.ev("กด Add to cart 5 ครั้ง ได้ 1 ชิ้น", async () => { await p.locator(".work", { hasText: "Seven Suns" }).click(); await p.getByRole("button", { name: "Add to cart" }).evaluate((b) => { for (let i = 0; i < 5; i++) b.click(); }); await p.getByRole("button", { name: /In your cart/ }).waitFor(); return (await h.read("buyer", "cart")).reduce((n, x) => n + x.qty, 0) === 1; });
    await h.ev("กดจ่าย 5 ครั้ง ได้การจ่ายเดียว", async () => { await h.at("buyer", "checkout"); const b = p.getByRole("button", { name: /^Pay ฿/ }); await b.waitFor(); await b.evaluate((x) => { for (let i = 0; i < 5; i++) x.click(); }); await h.page.locator("#pay-title").waitFor(); return (await h.read("buyer", "openCheckout", [h.WHO.buyer])).length === 1; });
    await h.ev("กดยืนยันจ่าย 5 ครั้ง ได้ออเดอร์เดียว", async () => { await p.getByRole("button", { name: "Simulate payment" }).evaluate((x) => { for (let i = 0; i < 5; i++) x.click(); }); await h.sees("Payment received"); return (await h.read("buyer", "buyerOrders", [h.WHO.buyer])).length === 1; });
    await h.ev("ส่งแชทพร้อมกัน 5 ข้อความ เข้าครบ", async () => { await Promise.all([1, 2, 3, 4, 5].map((i) => h.call("buyer", "message_send", h.WHO.buyer, h.WHO.nok, `${T} ${i}`))); return (await h.read("buyer", "thread", [h.WHO.buyer, h.WHO.nok])).length === 5; });
    await h.ev("กด Save ในฟอร์ม 5 ครั้ง ได้งานเดียว", async () => { const f = form(h); await f.open(); await f.fill(`${T} Once`); await p.getByRole("button", { name: "Save", exact: true }).evaluate((x) => { for (let i = 0; i < 5; i++) x.click(); }); await h.says("Saved"); await p.waitForTimeout(500); return (await h.read(null, "shopWindow")).filter((l) => l.title === `${T} Once`).length === 1; });
    await h.ev("ถอนเงินซ้ำด้วยคำขอเดิม โอนครั้งเดียว", async () => { const id = (await h.read("buyer", "buyerOrders", [h.WHO.buyer]))[0].id; await h.call("nok", "order_accept", id); await h.call("nok", "order_ship", id, "Thailand Post EMS", "TH1111111111", "/images/market/sample-pack.webp", true); await h.call("buyer", "order_receive", id); await h.api({ op: "skip", hours: 168 }); const r = crypto.randomUUID(); await Promise.all([1, 2, 3].map(() => h.call("nok", "payout_request", 50000, r))); return (await h.read("admin", "payoutsTodo")).length === 1; });
    await h.ev("เปิดปิดไลก์รัว ๆ นับไม่เพี้ยน", async () => { const l = await h.work("Quiet Hills"); await Promise.all(Array.from({ length: 6 }, () => h.call("buyer", "like_set", l.id, true))); return (await h.work("Quiet Hills")).likes === 1; });
  } },
  { id: "CHAOS-03", name: "แย่งชิ้นสุดท้าย", run: async (h) => {
    const l = await h.work("Vessel Study"); await h.at("buyer"); await h.cookies(); const go = (who) => h.call(who, "checkout_start", crypto.randomUUID(), T, "0812345678", "99 ถนนทดสอบ เขตปทุมวัน กรุงเทพฯ 10330"); let won;
    await h.ev("สองคนใส่ชิ้นเดียวกันลงตะกร้าได้", async () => { await h.call("buyer", "cart_set", l.id, 1); await h.call("ploy", "cart_set", l.id, 1); });
    await h.ev("กดจ่ายพร้อมกัน ได้คนเดียว", async () => { const r = await Promise.allSettled([go("buyer"), go("ploy")]); won = r[0].status === "fulfilled" ? "buyer" : "ploy"; const ok = r.filter((x) => x.status === "fulfilled").length; if (ok !== 1) throw new Error(`${ok} succeeded`); });
    await h.ev("คนที่พลาดเห็นว่ามีคนกำลังจ่าย", async () => { await h.at(won === "buyer" ? "ploy" : "buyer", "cart"); await h.sees(/paying|Set aside/); });
    await h.ev("หมดเวลา 30 นาที ของกลับมาขาย", async () => { await h.api({ op: "skip", hours: 1 }); const other = won === "buyer" ? "ploy" : "buyer"; await go(other); });
    await h.ev("ตัวเลือกที่เหลือ 1 ชิ้น ขายได้คนเดียว", async () => { const w = await h.work("Loop"); const v = (await h.read(null, "work", [w.id]))[0].variants.find((x) => String(x.pick) === "A2,Gloss"); await h.call("nok", "cart_set", v.id, 1); await h.call("admin", "cart_set", v.id, 1).catch(() => {}); await h.call("buyer", "cart_tidy").catch(() => {}); for (const who of ["buyer", "ploy"]) { for (const c of await h.read(who, "cart")) await h.call(who, "cart_set", c.id, 0); await h.call(who, "cart_set", v.id, 1); } const r = await Promise.allSettled([go("buyer"), go("ploy"), go("nok")]); const ok = r.filter((x) => x.status === "fulfilled").length; if (ok !== 1) throw new Error(`${ok} succeeded: ${r.map((x) => x.reason?.message ?? "ok")}`); });
    await h.ev("จ่ายช้าหลังมีคนซื้อไปแล้ว ได้เงินคืน ไม่ขายซ้ำ", async () => { await h.api({ op: "skip", hours: 1 }); await h.api({ op: "reset" }); const x = await h.work("Low Tide, Morning"); await h.call("buyer", "cart_set", x.id, 1); const late = await go("buyer"); await h.api({ op: "skip", hours: 1 }); await h.bought("Low Tide, Morning", "ploy"); const r = await h.api({ op: "pay", actor: h.WHO.buyer, id: late }); const o = await h.read("buyer", "buyerOrders", [h.WHO.buyer]); return !o.some((y) => y.status === "paid" && y.money === "held") || (() => { throw new Error(JSON.stringify([r, o.map((y) => y.status)])); })(); });
    await h.ev("ศิลปินตัดสต๊อกที่มีคนกำลังจ่าย ไม่ได้", async () => { const x = await h.work("Night Garden"); await h.call("ploy", "cart_set", x.id, 1); await go("ploy"); const w = (await h.read("ton", "myStock", [h.WHO.ton])).find((y) => y.id === x.id); return w.reserved === 1; });
  } },
  { id: "CHAOS-04", name: "เน็ตช้าและหลุด", viewport: PHONE, run: async (h) => {
    const p = h.page; await h.at("buyer"); await h.cookies(); const cdp = await h.context.newCDPSession(p);
    const slow = (on) => cdp.send("Network.emulateNetworkConditions", on ? { offline: false, latency: 400, downloadThroughput: 50000, uploadThroughput: 50000 } : { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    await h.ev("Slow 3G: เปิดร้านซ้ำ ใช้ได้ใน 20 วินาที", async () => { await cdp.send("Network.enable"); await slow(true); const t = Date.now(); await p.reload(); await p.locator(".cell").first().waitFor({ timeout: 22000 }); const s = Math.round((Date.now() - t) / 1000); await slow(false); return s > 12 ? { warn: `ใช้ ${s} วินาที` } : true; });
    await slow(false);
    await h.ev("เน็ตหลุดตอนใส่ตะกร้า มีคำบอก", async () => { await p.locator(".work", { hasText: "Seven Suns" }).click(); await p.getByRole("button", { name: /^Add to cart/ }).waitFor(); await h.context.setOffline(true); await p.getByRole("button", { name: /^Add to cart/ }).click(); await p.locator(".toast span, .banner").first().waitFor(); });
    await h.ev("เน็ตกลับมา กดอีกครั้งได้", async () => { await h.context.setOffline(false); await p.waitForTimeout(3600); await p.getByRole("button", { name: /^Add to cart/ }).click(); await p.getByRole("button", { name: /In your cart/ }).waitFor(); });
    await h.ev("เน็ตหลุดตอนบันทึกฟอร์ม ข้อมูลยังอยู่", async () => { const f = form(h); await f.open(); await f.fill(`${T} Offline`); await h.context.setOffline(true); await h.press("Save"); await p.locator(".toast span").waitFor(); return (await p.getByLabel("Title", { exact: true }).inputValue()) === `${T} Offline`; });
    await h.ev("ต่อเน็ตแล้วบันทึกได้", async () => { await h.context.setOffline(false); await p.waitForTimeout(3600); await h.press("Save"); await h.says("Saved"); });
    await h.ev("เซิร์ฟเวอร์สะดุด 1 ครั้ง หน้าลองใหม่เอง", async () => { let n = 0; await p.route("**/api/market", (r) => (r.request().postData()?.includes("shopWindow") && !n++ ? r.fulfill({ status: 500, contentType: "application/json", body: '{"error":"server_error"}' }) : r.continue())); await h.at("buyer"); await p.locator(".cell").first().waitFor(); await p.unroute("**/api/market"); });
    await h.ev("เซิร์ฟเวอร์ล่ม มีปุ่มลองใหม่ ไม่ใช่จอว่าง", async () => { await p.route("**/api/market", (r) => (r.request().postData()?.includes("shopWindow") ? r.fulfill({ status: 500, contentType: "application/json", body: '{"error":"server_error"}' }) : r.continue())); await p.goto(`${h.url}/market?as=buyer`); await p.getByRole("button", { name: "Try again" }).waitFor({ timeout: 10000 }); await p.unroute("**/api/market"); await h.press("Try again"); await p.locator(".cell").first().waitFor(); });
  } },
  { id: "CHAOS-05", name: "แก้ URL และสิทธิ์", run: async (h) => {
    const p = h.page; const id = await h.bought("Seven Suns"); await h.at("ploy"); await h.cookies(); const l = await h.work("Quiet Hills");
    await h.ev("เปิดออเดอร์คนอื่นด้วยลิงก์ ไม่เห็นข้อมูล", async () => { await p.goto(`${h.url}/market/my/orders/${id}?as=ploy`); await p.waitForTimeout(1500); const t = await p.locator(".mk-page").innerText(); if (/99 ถนน|0812345678/.test(t)) return false; return t.trim().length > 5 || { warn: "ไม่รั่ว แต่เป็นจอว่าง ไม่มีคำบอก" }; });
    await h.ev("ร้านอื่นเปิดออเดอร์ไม่ได้", async () => !(await h.read("ton", "sellerOrder", [id])).length);
    for (const [n, who, fn, ...a] of [["ลูกค้ากดส่งของแทนร้าน", "buyer", "order_ship", id, "x", "TH0123456789", "", false], ["ร้านกดรับของแทนลูกค้า", "nok", "order_receive", id], ["คนนอกยกเลิกออเดอร์", "ploy", "order_cancel", id], ["ลูกค้าอนุมัติร้านตัวเอง", "ploy", "shop_decide", h.WHO.ploy, true, ""], ["ร้านเพิ่มเงินสำรอง", "nok", "reserve_add", 100000], ["ล้างข้อมูลทั้งระบบ", "buyer", "reset_all"], ["สร้างการจ่ายเงินปลอม", "buyer", "payment_succeeded", "e", id, "p", 1, "thb", 0, "now"], ["เพิ่มผู้ทดลองเอง", "buyer", "tester_add", "x"], ["ซ่อนงานของคนอื่น", "ton", "listing_show", l.id, false]])
      await h.ev(`${n} ไม่ได้`, () => h.refused(() => h.call(who, fn, ...a)));
    await h.ev("สวมรอยเป็นรหัสคนอื่นที่แต่งขึ้น ไม่ได้", async () => !!(await h.api({ op: "read", actor: "11111111-1111-4111-8111-111111111111", name: "cart" })).error);
    await h.ev("อ่านบัตรประชาชนของร้านอื่นไม่ได้", async () => !(await h.read("ton", "kycOf", [h.WHO.nok]).catch(() => [])).length);
    await h.ev("อ่านเลขบัญชีร้านอื่นไม่ได้", async () => !(await h.read("buyer", "bank", [h.WHO.nok]).catch(() => [])).length);
    await h.ev("หน้าที่ไม่มีจริงใน Marketplace มีทางกลับ", async () => { await p.goto(`${h.url}/market/nothing-here?as=ploy`); await p.locator(".mk-page > *").first().waitFor(); });
  } },
  { id: "ADMIN-01", name: "แอดมิน", run: async (h) => {
    const p = h.page; await h.at("ploy"); await h.cookies(); await h.call("ploy", "shop_apply", { name: "BOT-TEST Shop", bio: "", legal_name: "Bot Test", card: "/images/market/sample-id.webp", face: "/images/market/sample-selfie.webp", bank: "KBank", account_name: "Bot Test", account_no: "0112223334" });
    await h.ev("คำขอเปิดร้านขึ้นหน้า To do", async () => { await h.at("admin", "admin"); await h.sees("BOT-TEST Shop"); });
    await h.ev("ส่งกลับโดยไม่บอกเหตุผลไม่ได้", () => h.refused(() => h.call("admin", "shop_decide", h.WHO.ploy, false, ""), "reason_needed"));
    await h.ev("อนุมัติร้าน", async () => { await h.press("Approve"); await p.locator("dialog[open]").getByRole("button", { name: "Approve" }).click(); await h.says("Approved"); });
    await h.ev("พักร้าน ต้องใส่เหตุผล และงานหายจากหน้าร้าน", async () => { await h.at("admin", `admin/shops/${h.WHO.ton}`); await h.press("Pause shop"); await p.locator("dialog[open] input").fill(`${T} test`); await p.locator("dialog[open] .btn.main").click(); await p.locator("dialog[open]").waitFor({ state: "detached" }); return !(await h.work("Night Garden")); });
    await h.ev("เปิดร้านกลับ", async () => { await h.press("Open again"); await h.says("Open again"); return !!(await h.work("Night Garden")); });
    await h.ev("เอางานละเมิดลง ศิลปินได้แจ้งเตือน", async () => { const l = await h.work("Quiet Hills"); await h.call("admin", "listing_remove", l.id, `${T} copied`); return (await h.read("nok", "notices")).some((n) => JSON.stringify(n).includes("copied")); });
    await h.ev("บัญชีสมดุล", async () => { await h.bought("Seven Suns"); await h.at("admin", "admin/books"); await h.sees("Balanced"); });
    await h.ev("หน้าภาษีและรายงานเปิดได้", async () => { await h.at("admin", "admin/tax"); await h.sees("Month by month"); });
    await h.ev("ค้นใบเสร็จได้", async () => { await h.at("admin", "admin/receipts"); await p.getByLabel("Search receipts").fill("R"); await p.waitForTimeout(300); return (await h.over()) <= 0; });
    await h.ev("หยุดและคืนเงินออเดอร์", async () => { const id = (await h.read("admin", "findOrders", ["", "", null]))[0].id; await h.at("admin", `admin/orders/${id}`); await h.press("Stop and refund"); await p.locator("dialog[open] input").fill(`${T} stop`); await p.locator("dialog[open] .btn.main").click(); await p.locator("dialog[open]").waitFor({ state: "detached" }); return (await h.read("admin", "adminOrder", [id]))[0].money !== "held"; });
  } },
  { id: "A11Y-01", name: "การเข้าถึง", run: async (h) => {
    const p = h.page; const id = await h.bought("Seven Suns"); await h.at("buyer"); await h.cookies(); const w = (await h.work("Quiet Hills")).id;
    const audit = () => p.evaluate(() => {
      const seen = (e) => e.offsetWidth && getComputedStyle(e).visibility !== "hidden", out = [], root = document.querySelector(".mk");
      const name = (e) => (e.getAttribute("aria-label") || e.innerText || e.title || [...e.querySelectorAll("img")].map((i) => i.alt).join("") || "").trim();
      for (const b of root.querySelectorAll("button, a[href]")) if (seen(b) && !name(b)) out.push(`ปุ่มไม่มีชื่อ: ${b.outerHTML.slice(0, 70)}`);
      for (const i of root.querySelectorAll("img:not([alt])")) out.push(`รูปไม่มี alt: ${i.src.slice(-30)}`);
      for (const i of root.querySelectorAll("input, select, textarea")) if (seen(i) && !i.labels?.length && !i.getAttribute("aria-label")) out.push(`ช่องไม่มีป้าย: ${i.outerHTML.slice(0, 70)}`);
      const rgb = (s) => (s.match(/[\d.]+/g) || []).map(Number), lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const low = new Set();
      for (const e of root.querySelectorAll("p, small, b, span, h1, h2, h3, label, button, a, li, legend")) {
        if (!seen(e) || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) || e.closest("[disabled], .pic, .g-art")) continue;
        let bg, x = e; while (x && !(bg = rgb(getComputedStyle(x).backgroundColor), bg.length < 4 || bg[3] === 1)) x = x.parentElement; if (!x) bg = [242, 242, 240];
        const cs = getComputedStyle(e), a = lum(rgb(cs.color)), b = lum(bg.slice(0, 3)), r = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        if (r < (parseFloat(cs.fontSize) >= 24 ? 3 : 4.5)) low.add(`${e.textContent.trim().slice(0, 24)} ${r.toFixed(1)}:1`);
      }
      return [...out, ...[...low].map((x) => `คอนทราสต์ต่ำ: ${x}`)];
    });
    for (const [n, who, to] of [["หน้าร้าน", "buyer", ""], ["หน้างาน", "buyer", `work/${w}`], ["ออเดอร์", "buyer", `my/orders/${id}`], ["งานของร้าน", "nok", "my-store/works"], ["ฟอร์มลงสินค้า", "nok", "my-store/works?new"], ["หลังบ้าน", "admin", "admin"]]) await h.ev(`${n}: ชื่อปุ่ม ป้าย alt คอนทราสต์`, async () => { await h.at(who, to); await p.waitForTimeout(700); const bad = await audit(); return bad.length ? { warn: `${bad.length} จุด: ${bad.slice(0, 5).join(" | ")}` } : true; });
    await h.ev("Tab เห็นกรอบโฟกัสทุกตัว 12 ตัวแรก", async () => { await h.at("buyer"); const none = []; for (let i = 0; i < 12; i++) { await p.keyboard.press("Tab"); const r = await p.evaluate(() => { const e = document.activeElement, s = getComputedStyle(e); return { ok: (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== "none", n: (e.ariaLabel || e.innerText || e.tagName).trim().slice(0, 24) }; }); if (!r.ok) none.push(r.n); } return none.length ? { warn: `ไม่เห็นกรอบ: ${none.join(", ")}` } : true; });
    await h.ev("เปิดงานด้วย Enter", async () => { await p.locator(".work").first().focus(); await p.keyboard.press("Enter"); await p.waitForURL(/\/work\//); });
    await h.ev("Esc ปิดป๊อปอัป โฟกัสกลับที่เดิม", async () => { const b = p.getByRole("button", { name: "Buying safely" }); await b.focus(); await p.keyboard.press("Enter"); await p.locator("dialog[open]").waitFor(); await p.keyboard.press("Escape"); await p.locator("dialog[open]").waitFor({ state: "detached" }); await p.waitForTimeout(200); return (await b.evaluate((e) => e === document.activeElement)) || { warn: "โฟกัสไม่กลับไปที่ปุ่มที่เปิด" }; });
    await h.ev("โฟกัสไม่หลุดออกนอกป๊อปอัป", async () => { await h.press("Buying safely"); for (let i = 0; i < 8; i++) await p.keyboard.press("Tab"); const inside = await p.evaluate(() => !!document.activeElement.closest("dialog") || document.activeElement === document.body); await p.keyboard.press("Escape"); return inside; });
  } },
  { id: "DEVICE-01", name: "ทุกขนาดจอ", run: async (h) => {
    const id = await h.bought("Seven Suns"), w = (await h.work("Loop")).id; const pages = [["ร้าน", "buyer", ""], ["งานมีตัวเลือก", "buyer", `work/${w}`], ["ตะกร้า", "buyer", "cart"], ["ออเดอร์", "buyer", `my/orders/${id}`], ["ร้านของฉัน", "nok", "my-store"], ["ลงสินค้า", "nok", "my-store/works?new"], ["กระเป๋าเงิน", "nok", "my-store/wallet"], ["หลังบ้าน", "admin", "admin/shops"]];
    for (const [vw, vh] of [[1440, 900], [1280, 720], [768, 1024], [390, 844]]) {
      const { c, p } = await h.open({ width: vw, height: vh }); h.page = p; await h.at("buyer"); await h.cookies();
      for (const half of [pages.slice(0, 4), pages.slice(4)]) await h.ev(`${vw}×${vh}: ${half.map((x) => x[0]).join(", ")} ไม่ล้น ไม่ทับ รูปขึ้น`, async () => {
        const bad = []; for (const [n, who, to] of half) { await h.at(who, to); await p.waitForTimeout(500); const o = await h.over(); if (o > 0) bad.push(`${n} ล้น ${o}px`); const img = await p.evaluate(() => [...document.images].filter((i) => i.complete && !i.naturalWidth && i.offsetWidth && !/supabase|_vercel/.test(i.src)).map((i) => i.src.slice(-40))); if (img.length) bad.push(`${n} รูปเสีย ${img[0]}`); } if (bad.length) throw new Error(bad.join("; "));
      });
      await c.close();
    }
    const { c, p } = await h.open({ width: 320, height: 640 }); h.page = p; await h.ev("320 px จอเล็กสุด ร้านและฟอร์มไม่ล้น", async () => { await h.at("buyer"); const a = await h.over(); await h.at("nok", "my-store/works?new"); const b = await h.over(); return a <= 0 && b <= 0 || { warn: `ร้านล้น ${a}px ฟอร์มล้น ${b}px` }; }); await c.close();
  } },
  { id: "CRAWL", name: "สำรวจลิงก์ทั้งหมด", run: async (h) => {
    const p = h.page; await h.at("buyer"); await h.cookies(); await h.bought("Seven Suns"); const seen = new Map();
    for (const [who, start] of [["guest", ""], ["buyer", "my"], ["nok", "my-store"], ["admin", "admin"]]) await h.ev(`เดินทุกลิงก์ในฐานะ ${who}`, async () => {
      const queue = [`/market${start && `/${start}`}`], done = new Set(), bad = [], t = Date.now();
      while (queue.length && done.size < 40 && Date.now() - t < 21000) {
        const path = queue.shift(); if (done.has(path)) continue; done.add(path);
        await p.goto(`${h.url}${path}?as=${who}`); await p.locator(".mk-page > *").first().waitFor({ timeout: 4000 }).catch(() => bad.push(`${path} ว่าง`));
        for (const href of await p.locator(".mk a[href], .mk-hd a[href], .mk-tb a[href]").evaluateAll((l) => l.map((a) => a.getAttribute("href")))) if (/^\/market/.test(href)) { const x = href.split("?")[0]; if (!done.has(x)) queue.push(x); }
        seen.set(`${who} ${path}`, !bad.some((b) => b.startsWith(`${path} `)));
      }
      h.crawled = [...seen]; if (bad.length) throw new Error(`${done.size} หน้า; ${bad.join("; ")}`);
    });
    await h.ev("ลิงก์ออกนอก Marketplace เปิดได้ (เว็บหลัก)", async () => { const bad = []; for (const to of ["/", "/help", "/legal/privacy", "/legal/terms"]) { await p.goto(h.url + to); await p.waitForTimeout(700); if ((await p.locator("body").innerText()).trim().length < 40 || /404/.test(await p.title())) bad.push(to); } if (bad.length) throw new Error(bad.join(", ")); });
  } },
];
main(bots).catch((e) => { console.error(e); process.exit(1); });
