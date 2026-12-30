import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { Market } from "../../../api/_market/market.js";
import { WHO } from "../../../api/_market/people.js";
import { seed } from "../../../api/_market/seed.js";
import { lineFor, onMarketEvent, parseSlip, type SlipRead } from "../../../../Solo-Code/supabase/functions/_shared/market-line";

const sql = ["001_market", "002_autopilot", "003_shops_shipping", "004_chat_links", "005_care", "006_social", "007_translate", "008_part_refund", "009_pay", "010_stock", "011_specs", "012_addresses", "013_reviews", "014_after_bots", "015_options"].map((f) => readFileSync(resolve(__dirname, `../../../market/sql/${f}.sql`), "utf8")).join("\n");
const { buyer, nok, ploy, admin } = WHO;
let m: Market;
const ask = (q: string, p: string[] = []) => m.q("service", q, p);
beforeEach(async () => {
  const db = new PGlite();
  await db.exec(sql);
  m = new Market(db);
  await seed(m, true);
}, 60000);

const PIC = "/images/market/sample-pack.webp";
const FORM = { name: "Ploy", bio: "", legal_name: "Ploy", card: PIC, face: PIC, bank: "KBank", account_name: "Ploy", account_no: "0123451234" };
const waiting = (channel = "line") => m.q("service", "select kind, data from outbox where channel = $1 and sent_at is null order by id", [channel]);
const docs = (who: string) => m.q(who, "select * from documents order by no");
async function withdraw() {
  const [l] = await m.q("service", "select id from listings where title = 'Seven Suns'");
  await m.call(buyer, "cart_set", l.id, 1);
  const c = await m.call(buyer, "checkout_start", crypto.randomUUID(), "Mina T", "0812345678", "99 Sukhumvit Bangkok 10110");
  await m.pay(c);
  const [o] = await m.q("service", "select * from orders where checkout_id = $1", [c]);
  await m.call(nok, "order_ship", o.id, "Flash", "TH12345", "pack.jpg", true);
  await m.call(buyer, "order_receive", o.id);
  await m.skip(24 * 8);
  const id = await m.call(nok, "payout_request", 124100, crypto.randomUUID());
  return { o, id };
}
const slip = (over: Partial<SlipRead> = {}): SlipRead => ({ amount: 124100, ref: "016362123456AOR", name: "นาย Nok S.", account: "xxx-x-x4821-x", at: "", ...over });
let msg = 0;
const image = (s: SlipRead | null) => onMarketEvent(ask, { type: "message", message: { type: "image", id: `m${++msg}` } }, async () => s);
const press = (data: string) => onMarketEvent(ask, { type: "postback", postback: { data } }, async () => null);
const words = (x: unknown) => JSON.stringify(x);

describe("bank slips in LINE", () => {
  it("closes the withdrawal the slip belongs to, once", async () => {
    const { id } = await withdraw();
    expect((await waiting()).map((x) => x.kind)).toEqual(["payout"]);
    expect(words(await lineFor(ask, "payout", { id }))).toContain("฿1,241");
    expect(words(await image(slip()))).toContain("ปิดรายการแล้ว");
    expect((await m.q("service", "select status, reference from payouts where id = $1", [id]))[0]).toEqual({ status: "paid", reference: "016362123456AOR" });
    expect((await docs(nok)).map((d) => d.kind)).toEqual(["fee", "payout"]);
    expect(words(await docs(nok))).toContain("commission on ฿1,290.00");
    expect(await image(slip())).toEqual([]); // no open jobs left: pictures are just pictures
    expect(await lineFor(ask, "payout", { id })).toBeNull();
  });

  it("asks when it isn't sure and never takes a wrong amount", async () => {
    const { id } = await withdraw();
    expect(words(await image(slip({ amount: 124000 })))).toContain("ไม่มีรายการยอดนี้");
    const asked = words(await image(slip({ name: "Somchai", account: "xxx-x-x9999-x" })));
    expect(asked).toContain("ช่วยยืนยัน");
    expect((await m.q("service", "select status from payouts"))[0].status).toBe("requested");
    expect(await image(null)).toEqual([]);
    const data = asked.match(/mkt\|slip\|[^"]+/)![0];
    expect(words(await press(data.replace(/payout:.*/, `payout:${crypto.randomUUID()}`)))).toContain("จัดการไปแล้ว");
    expect(words(await press(data))).toContain("ปิดรายการแล้ว");
    expect(words(await press(data))).toContain("ใช้ไปแล้ว");
    expect((await m.q("service", "select status from payouts where id = $1", [id]))[0].status).toBe("paid");
    expect(await m.q("service", "select * from books_check()")).toEqual([]);
  });

  it("does not accept one slip for two withdrawals, or a payout the bank can't cover", async () => {
    await withdraw();
    await m.q("service", "insert into slips (message_id, ref, amount_satang, read, target) values ('old', '016362123456AOR', 124100, '{}', 'payout:x')");
    expect(words(await image(slip()))).toContain("ใช้ปิดรายการไปแล้ว");
    await m.call("service", "post", "x", null, null, JSON.stringify([["bank", -1100000], ["owner_reserve", 1100000]]));
    expect(words(await image(slip({ ref: "016362999999AOR" })))).toContain("ไม่พอ");
  });

  it("reads the model's answer strictly", () => {
    expect(parseSlip('```json\n{"is_slip":true,"amount":1241.5,"ref":"A1","receiver_name":"Nok","receiver_account":null,"datetime":"2026-12-28T10:00:00+07:00"}\n```')).toEqual(
      { amount: 124150, ref: "A1", name: "Nok", account: "", at: "2026-12-28T03:00:00.000Z" });
    for (const bad of ["no", "{}", '{"is_slip":false,"amount":5}', '{"is_slip":true,"amount":null}', '{"is_slip":true,"amount":-5}']) expect(parseSlip(bad)).toBeNull();
  });
});

describe("managing from LINE", () => {
  it("approves a shop and decides a problem, with a second tap for what can't be undone", async () => {
    await m.call(ploy, "shop_apply", FORM);
    expect(words(await lineFor(ask, "shop", { id: ploy }))).toContain("อนุมัติ");
    await press(`mkt|shop|${ploy}|yes`);
    expect((await m.q("service", "select status from shops where id = $1", [ploy]))[0].status).toBe("approved");
    expect(words(await press(`mkt|shop|${ploy}|yes`))).toContain("จัดการไปแล้ว");

    const [l] = await m.q("service", "select id from listings where title = 'Quiet Hills'");
    await m.call(buyer, "cart_set", l.id, 1);
    const c = await m.call(buyer, "checkout_start", crypto.randomUUID(), "Mina T", "0812345678", "99 Sukhumvit Bangkok 10110");
    await m.pay(c);
    const [o] = await m.q("service", "select * from orders where checkout_id = $1", [c]);
    await m.call(nok, "order_ship", o.id, "Flash", "TH12345", "", false);
    await m.call(buyer, "dispute_open", o.id, "damaged", "มุมยับมาก", [PIC]);
    expect(words(await lineFor(ask, "dispute", { id: o.id }))).toContain("มุมยับมาก");
    expect(words(await press(`mkt|dispute|${o.id}|refund_kept`))).toContain("ยืนยัน");
    expect((await m.q("service", "select status from orders where id = $1", [o.id]))[0].status).toBe("disputed");
    await press(`mkt|dispute|${o.id}|refund_kept|sure`);
    expect(words(await image(slip({ amount: 75000, name: "น.ส. Mina" })))).toContain("คืนเงินลูกค้าแล้ว");
    const kinds = (await docs(buyer)).map((d) => [d.kind, d.no.slice(0, 2)]);
    expect(kinds).toEqual([["receipt", "RC"], ["refund", "RF"]]);
    expect((await docs(buyer))[1].data.cancels).toBe((await docs(buyer))[0].no);
  });

  it("ignores ordinary chat and strange buttons", async () => {
    const t = (text: string) => onMarketEvent(ask, { type: "message", message: { type: "text", id: "x", text } }, async () => null);
    for (const x of ["สวัสดี", "/ping", "ส่งรายงานให้หน่อยพรุ่งนี้"]) expect(await t(x)).toEqual([]);
    for (const x of ["mkt|shop|1' or 1=1|yes", "mkt|nope", "other|todo", `mkt|dispute|${ploy}|free_money|sure`]) expect(await press(x)).toEqual([]);
    expect(words(await t("งานค้าง"))).toContain("ไม่มีงานค้าง");
    expect(words(await t("ภาษี"))).toContain("เกณฑ์จด VAT");
    expect(words(await t("รายงาน"))).toContain("ยอดขาย");
  });
});

describe("reminders and reports", () => {
  /** Turn the preview's clock to a Bangkok time. */
  const at = (iso: string) => m.q("service", "update settings set clock_offset = $1::timestamptz - now()", [iso]);
  const keys = async () => (await m.q("service", "select key from outbox where channel = 'line' and kind in ('todo','report','tax') order by id")).map((r) => r.key);

  it("reminds every day until the transfer is done, once a day, not before nine", async () => {
    await at("2027-01-20T10:00:00+07:00");
    await withdraw();
    await at("2027-02-09T08:50:00+07:00"); await m.call("service", "remind"); expect(await keys()).toEqual([]);
    const p90 = "pnd90:2027";
    for (const d of ["09", "09", "10"]) { await at(`2027-02-${d}T09:10:00+07:00`); await m.call("service", "remind"); }
    expect(await keys()).toEqual(["todo:2027-02-09", p90, "todo:2027-02-10"]);
    expect(words(await lineFor(ask, "todo", {}))).toContain("เกินกำหนด");
    await image(slip());
    await at("2027-02-11T09:10:00+07:00"); await m.call("service", "remind");
    expect((await keys()).length).toBe(3);
  });

  it("reports each Monday and each first of the month, and warns before VAT and tax dates", async () => {
    await at("2027-06-01T10:00:00+07:00"); // a Tuesday
    await m.call("service", "remind");
    await at("2027-05-31T10:00:00+07:00"); await m.call("service", "remind"); // a Monday after two empty weeks: silence
    await at("2027-06-02T10:00:00+07:00");
    await m.pay(await (async () => { const [l] = await m.q("service", "select id from listings where title = 'Seven Suns'"); await m.call(buyer, "cart_set", l.id, 2); return m.call(buyer, "checkout_start", crypto.randomUUID(), "Mina T", "0812345678", "99 Sukhumvit Bangkok 10110"); })());
    await at("2027-06-07T10:00:00+07:00"); await m.call("service", "remind");
    await at("2027-09-21T10:00:00+07:00"); await m.call("service", "remind"); await m.call("service", "remind");
    expect(await keys()).toEqual(["month:2027-06-01", "week:2027-06-07", "pnd94:2027:last"]);
    await m.call("service", "post", "x", null, null, JSON.stringify([["commission", -150000000], ["owner_reserve", 150000000]]));
    await m.call("service", "remind"); await m.call("service", "remind");
    expect((await keys()).pop()).toBe("vat:near:2027");
    for (const r of await m.q("service", "select kind, data from outbox where kind in ('report','tax')")) expect(words(await lineFor(ask, r.kind, r.data))).toContain("SAMECOR Shop");
  });

  it("sends each thing once, within the day's limit, and gives a failed one back", async () => {
    await withdraw();
    const take = async (max = 5) => (await m.q("service", "select * from outbox_take('line', $1)", [max])).map((r) => r.id);
    const ids = await take();
    expect(ids.length).toBe(1);
    expect(await take()).toEqual([]);
    await m.q("service", "select outbox_done($1::text::bigint[], 'LINE 500')", [`{${ids}}`]);
    await m.q("service", "update outbox set taken_at = now() - interval '6 minutes'");
    expect(await take()).toEqual(ids);
    await m.q("service", "select outbox_done($1::text::bigint[], '')", [`{${ids}}`]);
    await m.q("service", "update platform set line_per_day = 1");
    await m.call("service", "queue", "k", "line", "text", "{}");
    expect(await take()).toEqual([]);
  });
});

describe("receipts and tax page", () => {
  it("gives each artist one statement a month that adds up to the wallet", async () => {
    await withdraw();
    const [{ d }] = await m.q("service", "select (date_trunc('month', bkk(clock())::timestamp) + interval '1 month 8 hours')::text d");
    await m.q("service", "update settings set clock_offset = ($1::timestamp at time zone 'Asia/Bangkok') - now()", [d]);
    for (let i = 0; i < 2; i++) await m.call("service", "remind");
    const all = await m.q("service", "select * from documents where kind = 'statement'");
    expect(all.length).toBe(1);
    expect(all[0].user_id).toBe(nok);
    const lines = Object.fromEntries(all[0].data.lines);
    // Sold and withdrawn in the same month, or one month earlier when the test runs near a month's end: the sum is the same.
    expect(all[0].data.lines.reduce((n: number, l: [string, number]) => n + l[1], 0)).toBe(all[0].total_satang);
    expect(all[0].total_satang).toBe(0 - (await m.call<number>("service", "balance", "seller_available", nok)));
    expect(lines).toMatchObject({ "Works sold": 129000, Shipping: 8000, "SAMECOR commission": -12900, Withdrawals: -124100 });
  });

  it("numbers without gaps and shows each person only their own", async () => {
    await withdraw();
    const mine = await docs(buyer);
    expect(mine.map((d) => [d.kind, d.total_satang, d.data.lines])).toEqual([["receipt", 137000, [["Seven Suns", 129000, "Works"], ["Shipping", 8000, "Shipping"]]]]);
    expect(mine[0].no).toMatch(/^RC-\d{4}-00001$/);
    expect((await docs(nok)).map((d) => [d.kind, d.total_satang])).toEqual([["fee", 12900]]);
    expect((await docs(admin)).length).toBe(2);
    expect((await waiting("mail")).filter((x) => x.kind === "document").length).toBe(2);
    await expect(m.q(null, "select * from documents")).rejects.toThrow("permission denied");
    for (const t of ["outbox", "slips", "doc_counters"]) await expect(m.q(admin, `select * from ${t}`), t).rejects.toThrow("permission denied");
    await expect(m.q(admin, "select bot_url from platform")).rejects.toThrow("permission denied");
    for (const f of ["as_admin()", "todo()", "slip_in('x','{}')", `slip_use('${ploy}','payout:${ploy}')`, "outbox_take('line',1)", "remind()", "report('2026-01-01','2026-02-01')"])
      await expect(m.q(admin, `select ${f}`), f).rejects.toThrow("permission denied");
  });

  it("adds up the year for us only, and prints our own details on later receipts", async () => {
    await withdraw();
    await expect(m.call(nok, "tax_year", 2026)).rejects.toThrow("admin_only");
    await expect(m.call(nok, "platform_save", { legal_name: "X shop" })).rejects.toThrow("admin_only");
    await expect(m.call(admin, "platform_save", { legal_name: "SAMECOR", tax_id: "12" })).rejects.toThrow("tax_id_13");
    await m.call(admin, "platform_save", { legal_name: "Samecor Test", tax_id: "1234567890123", address: "Bangkok", form: "person" });
    const [{ y }] = await m.q("service", "select extract(year from bkk(clock()))::int y");
    const both = [await m.call(admin, "tax_year", y - 1), await m.call(admin, "tax_year", y)];
    expect(both[1].months.length).toBe(12);
    expect(both[0].total.commission + both[1].total.commission).toBe(12900);
    expect(both[0].total.sales + both[1].total.sales).toBe(137000);
    await image(slip());
    expect((await docs(nok)).find((d) => d.kind === "payout").data.from).toEqual({ name: "Samecor Test", tax_id: "1234567890123", address: "Bangkok" });
    expect((await docs(buyer))[0].data.from.name).toBe("SAMECOR");
  });
});
