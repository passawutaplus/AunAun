import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Market } from "../../../api/_market/market.js";
import { WHO } from "../../../api/_market/people.js";
import { QUERIES } from "../../../api/_market/queries.js";
import { seed } from "../../../api/_market/seed.js";

const sql = ["001_market", "002_autopilot", "003_shops_shipping", "004_chat_links", "005_care", "006_social", "007_translate", "008_part_refund", "009_pay", "010_stock", "011_specs", "012_addresses", "013_reviews", "014_after_bots", "015_options"].map((f) => readFileSync(resolve(__dirname, `../../../market/sql/${f}.sql`), "utf8")).join("\n");
const { buyer, nok, ton, admin } = WHO;
const PIC = "/images/market/sample-damage.webp";
const THREE = [PIC, PIC, PIC];
let m: Market;
beforeEach(async () => {
  const db = new PGlite();
  await db.exec(sql);
  m = new Market(db);
  await seed(m, true);
}, 60000);
afterEach(async () => { expect(await m.q("service", "select * from books_check()")).toEqual([]); });

const one = async (q: string, ...a: unknown[]) => (await m.q("service", q, a))[0];
const order = (id: string) => one("select * from orders where id = $1", id);
const dispute = (id: string) => one("select * from disputes where order_id = $1", id);
const kinds = async (who: string) => (await m.q(who, QUERIES.notices)).map((n) => n.kind as string).reverse();
/** Bought, sent and delivered. */
async function got(title: string, qty = 1) {
  const l = await one("select * from listings where title = $1", title);
  await m.call(buyer, "cart_set", l.id, qty);
  const c = await m.call(buyer, "checkout_start", crypto.randomUUID(), "Mina T", "+44 7911 123456", "99 Sukhumvit Bangkok 10110");
  await m.pay(c);
  const o = await one("select * from orders where checkout_id = $1", c);
  await m.call(o.shop_id, "order_ship", o.id, "Flash Express", "TH0123456789", PIC, true);
  await m.call(admin, "order_delivered", o.id);
  return { ...o, item: (await one("select id from order_items where order_id = $1", o.id)).id };
}
const ask = (o: { id: string; item: string }, level: number | null, qty = 1, who = buyer, nos?: number[]) =>
  m.call(who, "part_ask", o.id, level, JSON.stringify([{ id: o.item, qty, nos }]), "มุมขวาบนยับ", level ? THREE : [PIC]);

describe("damaged, and the buyer keeps it", () => {
  it("gives back the share of the work's price, our 10% of it too, and pays the artist the rest", async () => {
    const o = await got("Seven Suns"); // 1,290 + 80
    await ask(o, 30);
    expect(await dispute(o.id)).toMatchObject({ part_state: "asked", part_satang: 38700, part_auto: true });
    await m.call(nok, "part_answer", o.id, "accept");
    expect(await order(o.id)).toMatchObject({ status: "completed", total_satang: 98300, back_satang: 38700, commission_satang: 9030, net_satang: 89270 });
    expect((await one("select status from certificates")).status).toBe("valid");
    expect(await kinds(buyer)).toEqual(expect.arrayContaining(["part.sent", "dispute.result", "refund.started"]));
    const note = (await m.q(buyer, QUERIES.notices)).find((n) => n.kind === "refund.started")!;
    expect(note.title).toContain("฿387.00");
    await m.call(buyer, "refund_to", o.id, "KBank", "Mina T", "1234567890");
    await m.skip(200);
    expect((await one("select available from (select -balance('seller_available', $1) available) x", nok)).available).toBe(89270);
    await m.call(admin, "refund_sent", (await one("select id from refunds")).id, "REF1234");
    expect((await one("select total_satang from documents where kind = 'refund'")).total_satang).toBe(38700);
  });

  it("lets the artist change the level once: more is paid at once, less needs the buyer", async () => {
    const a = await got("Seven Suns");
    await ask(a, 10);
    await expect(m.call(nok, "part_answer", a.id, "change", 20, "เล็กน้อยเท่านั้น")).rejects.toThrow("missing_fields");
    await expect(m.call(nok, "part_answer", a.id, "change", 30, "")).rejects.toThrow("reason_needed");
    await m.call(nok, "part_answer", a.id, "change", 30, "เห็นรอยชัด ขอคืนให้มากขึ้น");
    expect((await order(a.id)).back_satang).toBe(38700);

    const b = await got("Seven Suns");
    await ask(b, 50);
    await m.call(nok, "part_answer", b.id, "change", 10, "รอยอยู่นอกภาพ");
    expect(await dispute(b.id)).toMatchObject({ part_state: "offered", part_satang: 12900 });
    await expect(m.call(nok, "part_answer", b.id, "change", 30, "เปลี่ยนใจอีกที")).rejects.toThrow("wrong_status");
    await expect(m.call(nok, "part_reply", b.id, "accept")).rejects.toThrow();
    await m.call(buyer, "part_reply", b.id, "accept");
    expect(await order(b.id)).toMatchObject({ status: "completed", back_satang: 12900 });
  });

  it("always leaves the buyer a full refund for the work, and our team", async () => {
    const a = await got("Seven Suns");
    await ask(a, 30);
    await m.call(nok, "part_answer", a.id, "change", 10, "รอยอยู่นอกภาพ");
    await m.call(buyer, "part_reply", a.id, "return");
    if (!(await dispute(a.id)).return_state) await m.call(nok, "return_ask", a.id, "12 ถนนเจริญกรุง กรุงเทพ 10500");
    await m.call(buyer, "return_send", a.id, "Flash Express", "TH5555555555");
    await m.call(nok, "return_confirm", a.id, false);
    expect(await order(a.id)).toMatchObject({ status: "refunded", total_satang: 137000, back_satang: 0 });

    const b = await got("Seven Suns");
    await ask(b, 30);
    await m.call(nok, "part_answer", b.id, "change", 10, "รอยอยู่นอกภาพ");
    await m.call(buyer, "part_reply", b.id, "team");
    await expect(m.call(buyer, "part_settle", b.id, 30, "ให้เอง")).rejects.toThrow();
    await m.call(admin, "part_settle", b.id, 30, "รอยอยู่บนภาพ");
    expect((await order(b.id)).back_satang).toBe(38700);
  });

  it("refunds by itself when the artist says nothing, but only small first claims", async () => {
    const a = await got("Seven Suns");
    await ask(a, 30);
    await m.skip(25); await m.skip(24);
    expect(await kinds(nok)).toEqual(expect.arrayContaining(["part.wait", "part.last"]));
    expect(await kinds(nok)).not.toContain("dispute.wait");
    await m.skip(24);
    expect(await order(a.id)).toMatchObject({ status: "completed", back_satang: 38700 });
    const b = await got("Seven Suns"); // the second claim within 90 days
    await ask(b, 10);
    expect((await dispute(b.id)).part_auto).toBe(false);
    await m.skip(73);
    expect(await dispute(b.id)).toMatchObject({ part_state: "team", outcome: "" });
    expect(await order(b.id)).toMatchObject({ status: "disputed", money: "held" });
  });

  it("takes the lower offer when the buyer says nothing", async () => {
    const o = await got("Seven Suns");
    await ask(o, 50);
    await m.call(nok, "part_answer", o.id, "change", 30, "เห็นเมื่อดูใกล้เท่านั้น");
    await m.skip(49);
    expect(await kinds(buyer)).toContain("part.offer_wait");
    await m.skip(24);
    expect((await order(o.id)).back_satang).toBe(38700);
  });

  it("goes to our team when the artist says it isn't so, and a work never sent back does too", async () => {
    const a = await got("Seven Suns");
    await ask(a, 30);
    await m.call(nok, "part_answer", a.id, "deny", null, "รูปนี้ไม่ใช่งานที่ส่ง", [PIC]);
    expect(await dispute(a.id)).toMatchObject({ part_state: "team", shop_reply: "รูปนี้ไม่ใช่งานที่ส่ง" });
    await m.call(admin, "dispute_resolve", a.id, "release", "รูปไม่ตรงกับงาน");
    expect(await order(a.id)).toMatchObject({ status: "completed", back_satang: 0, net_satang: 124100 });
    const b = await got("Seven Suns");
    await ask(b, 30);
    await m.call(nok, "return_ask", b.id, "12 ถนนเจริญกรุง กรุงเทพ 10500");
    await m.skip(241);
    expect(await dispute(b.id)).toMatchObject({ part_state: "team", return_state: "" });
  });

  it("asks for three photos, a level we know, and a piece from this order", async () => {
    const o = await got("Seven Suns");
    const x = await got("Quiet Hills");
    const go = (level: number, item: string, photos = THREE, qty = 1) => m.call(buyer, "part_ask", o.id, level, JSON.stringify([{ id: item, qty }]), "มุมขวาบนยับ", photos);
    await expect(go(30, o.item, [PIC])).rejects.toThrow("photos_three");
    await expect(go(40, o.item)).rejects.toThrow("missing_fields");
    await expect(go(30, x.item)).rejects.toThrow("pieces_needed");
    await expect(go(30, o.item, THREE, 2)).rejects.toThrow("pieces_needed");
    await expect(ask(o, 30, 1, ton)).rejects.toThrow();
    await ask(o, 30);
    await expect(ask(o, 30)).rejects.toThrow("too_late_to_report");
    await expect(m.call(buyer, "part_pay", o.id, "x")).rejects.toThrow("permission denied");
    await expect(m.call(ton, "part_answer", o.id, "accept")).rejects.toThrow();
  });
});

it("a new file is an answer, also under the same name, and the buyer says whether it works", async () => {
  const l = await one("select * from listings where kind = 'digital' and status = 'active' limit 1");
  await m.call(buyer, "cart_set", l.id, 1);
  const c = await m.call(buyer, "checkout_start", crypto.randomUUID(), "", "", "");
  await m.pay(c);
  const o = await one("select * from orders where checkout_id = $1", c);
  await m.call(buyer, "dispute_open", o.id, "file_problem", "เปิดไฟล์ไม่ได้เลย", []);
  await expect(m.call(buyer, "file_send", o.id, l.id, "new.zip")).rejects.toThrow();
  await m.call(l.shop_id, "file_send", o.id, l.id, l.file_name);
  expect((await dispute(o.id)).file_at).toBeTruthy();
  expect((await dispute(o.id)).shop_reply).not.toBe("");
  await m.call(buyer, "file_broken", o.id, "ยังเปิดไม่ได้");
  expect((await dispute(o.id)).file_at).toBeNull();
  await m.call(l.shop_id, "file_send", o.id, l.id, "better.zip");
  expect((await kinds(buyer)).filter((k) => k === "file.new")).toHaveLength(2);
  await m.call(buyer, "dispute_drop", o.id);
  expect((await order(o.id)).status).toBe("completed");
});

describe("pieces missing", () => {
  it("ends the certificate of the copy that is missing, and only answers by itself up to 30% of the works", async () => {
    const o = await got("Seven Suns", 4);
    await expect(ask(o, null, 1)).rejects.toThrow("which_number");
    await expect(ask(o, null, 1, buyer, [9])).rejects.toThrow("which_number");
    await expect(ask(o, null, 2, buyer, [2])).rejects.toThrow("which_number");
    await ask(o, null, 1, buyer, [2]);
    expect((await dispute(o.id)).part_auto).toBe(false); // more than 1,000 baht
    await m.call(nok, "part_answer", o.id, "accept");
    expect(await m.q("service", "select edition_no from certificates where status = 'void'")).toEqual([{ edition_no: 2 }]);
    const l = await one("select * from listings where title = 'Seven Suns'");
    const log = await m.q(nok, QUERIES.stockLog, [l.id]);
    expect(log.find((x) => x.kind === "missing")).toMatchObject({ qty: 1, numbers: [2] });
    await expect(m.call(ton, "stock_found", o.item)).rejects.toThrow();
    await m.call(nok, "stock_found", o.item);
    await expect(m.call(nok, "stock_found", o.item)).rejects.toThrow("not_found");
    expect((await one("select sold from listings where id = $1", l.id)).sold).toBe(l.sold - 1);
  });

  it("gives back the shipping that the pieces that did come would not have needed", async () => {
    // Two works of one artist: the dearest pays its full price, the other its extra price. Without the dearest, the other pays its full price.
    await m.q("service", "update listings set shipping_satang = 10000, shipping_extra_satang = 1000 where title = 'Seven Suns'");
    await m.q("service", "update listings set shipping_satang = 6500, shipping_extra_satang = 5000 where title <> 'Seven Suns' and kind <> 'digital'");
    const suns = await one("select * from listings where title = 'Seven Suns'");
    const other = await one("select * from listings where shop_id = $1 and kind = 'print' and title <> 'Seven Suns' and status = 'active' limit 1", suns.shop_id);
    for (const l of [suns, other]) await m.call(buyer, "cart_set", l.id, 1);
    const c = await m.call(buyer, "checkout_start", crypto.randomUUID(), "Mina T", "+44 7911 123456", "99 Sukhumvit Bangkok 10110");
    await m.pay(c);
    const o = await one("select * from orders where checkout_id = $1", c);
    expect(o.shipping_satang).toBe(15000);
    await m.q("service", "update listings set shipping_satang = 1, shipping_extra_satang = 1 where kind <> 'digital'"); // what the artist charges later doesn't count
    const id = async (l: string) => (await one("select id from order_items where order_id = $1 and listing_id = $2", o.id, l)).id;
    const quote = async (l: string) => (await m.q(buyer, QUERIES.partQuote, [o.id, JSON.stringify([{ id: await id(l), qty: 1 }]), null]))[0];
    expect(await quote(suns.id)).toEqual({ back: suns.price_satang + 8500, ship: 8500 });
    expect(await quote(other.id)).toEqual({ back: other.price_satang + 5000, ship: 5000 });
  });

  it("gives back their price and what they added to the shipping, and voids their certificates", async () => {
    const o = await got("Seven Suns", 3);
    const l = await one("select * from listings where title = 'Seven Suns'");
    const extra = l.shipping_extra_satang ?? l.shipping_satang;
    await ask(o, null, 1, buyer, [3]);
    await m.call(nok, "part_answer", o.id, "accept");
    expect((await order(o.id)).back_satang).toBe(129000 + extra);
    expect((await order(o.id)).back_ship_satang).toBe(extra);
    expect((await m.q("service", "select status from certificates order by edition_no")).map((c) => c.status)).toEqual(["valid", "valid", "void"]);
  });

  it("can't be all of them, and the artist may send the piece instead", async () => {
    const o = await got("Seven Suns", 2);
    await expect(ask(o, null, 2)).rejects.toThrow("all_missing");
    await ask(o, null, 1, buyer, [1]);
    await expect(m.call(nok, "part_answer", o.id, "change", 10, "ไม่ขาดนะครับ")).rejects.toThrow("missing_fields");
    await m.call(nok, "part_answer", o.id, "resend", null, "Flash Express TH7777777777");
    expect(await dispute(o.id)).toMatchObject({ part_state: "resent", part_carrier: "Flash Express", part_tracking: "TH7777777777" });
    await m.call(buyer, "part_reply", o.id, "have");
    expect(await order(o.id)).toMatchObject({ status: "completed", back_satang: 0 });
  });
});

it("says it in both languages, with nothing left to fill in", async () => {
  const o = await got("Seven Suns");
  await ask(o, 50);
  await m.call(nok, "part_answer", o.id, "change", 10, "รอยอยู่นอกภาพ");
  await m.call(buyer, "part_reply", o.id, "team");
  await m.call(admin, "part_settle", o.id, 30, "รอยอยู่บนภาพ");
  for (const who of [buyer, nok]) for (const n of await m.q(who, QUERIES.notices)) {
    expect(`${n.title}${n.body}${n.title_en}${n.body_en}`).not.toMatch(/[{}]/);
    expect(`${n.title_en} ${n.body_en}`).not.toMatch(/[ก-ฺเ-๙]/);
    expect(`${n.body}${n.body_en}`).not.toMatch(/(ภายใน|by) *(ถ้า|$|or)/);
  }
});

describe("ways out of a report", () => {
  it("keeps what our team decided beside what was asked", async () => {
    const o = await got("Seven Suns");
    await ask(o, 30);
    await m.call(nok, "part_answer", o.id, "deny", null, "ตอนส่งไม่มีรอย", []);
    await m.call(admin, "part_settle", o.id, 10, "รอยอยู่ที่ขอบ");
    expect(await dispute(o.id)).toMatchObject({ part_level: 30, paid_level: 10, asked_satang: 38700, part_satang: 12900 });
    expect((await one("select status from refunds")).status).toBe("pending");
  });
  it("lets the buyer close their own report, but not once the work is on its way back", async () => {
    const o = await got("Seven Suns");
    await m.call(buyer, "dispute_open", o.id, "changed_mind", "เปลี่ยนใจแล้ว", []);
    await expect(m.call(nok, "dispute_drop", o.id)).rejects.toThrow();
    await m.call(nok, "return_ask", o.id, "Nok Studio 1 Sukhumvit Bangkok 10110");
    await m.call(buyer, "return_send", o.id, "Flash Express", "TH0123456789");
    await expect(m.call(buyer, "dispute_drop", o.id)).rejects.toThrow("wrong_status");
    const p = await got("Quiet Hills");
    await ask(p, 10);
    await m.call(buyer, "dispute_drop", p.id);
    expect(await order(p.id)).toMatchObject({ status: "completed", back_satang: 0 });
  });
  it("tells the artist when the buyer sends it back, and the buyer may still take the offer", async () => {
    const o = await got("Seven Suns");
    await m.call(nok, "bank_change", "KBank", "Nok", "1234567890").catch(() => {});
    await m.q("service", "update shop_private set return_address = 'Nok Studio 1 Sukhumvit Bangkok 10110' where shop_id = $1", [nok]);
    await ask(o, 50);
    await m.call(nok, "part_answer", o.id, "change", 10, "รอยเล็กมาก");
    await m.call(buyer, "part_reply", o.id, "return");
    expect(await kinds(nok)).toContain("part.return");
    await m.call(buyer, "part_reply", o.id, "accept");
    expect(await order(o.id)).toMatchObject({ status: "completed", back_satang: 12900 });
  });
  it("lets our team ask for the work first: the money goes back when it is there", async () => {
    const o = await got("Seven Suns");
    await m.q("service", "update shop_private set return_address = 'Nok Studio 1 Sukhumvit Bangkok 10110' where shop_id = $1", [nok]);
    await m.call(buyer, "dispute_open", o.id, "not_as_described", "คนละขนาด", [PIC]);
    await expect(m.call(nok, "dispute_send_back", o.id, "ส่งคืนก่อน")).rejects.toThrow();
    await m.call(admin, "dispute_send_back", o.id, "ส่งคืนก่อน");
    await m.call(buyer, "return_send", o.id, "Flash Express", "TH0123456789");
    await m.call(nok, "return_confirm", o.id, true);
    expect(await order(o.id)).toMatchObject({ status: "refunded" });
  });
  it("never gives the number of a copy that did not come back to somebody else", async () => {
    const o = await got("Seven Suns", 2);
    await ask(o, null, 1, buyer, [2]);
    await m.call(nok, "part_answer", o.id, "accept");
    await got("Seven Suns");
    expect((await m.q("service", "select edition_no from certificates where status <> 'void' order by edition_no")).map((c) => c.edition_no)).toEqual([1, 3]);
  });
});
