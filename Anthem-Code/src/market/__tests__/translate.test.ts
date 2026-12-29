import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { Market } from "../../../api/_market/market.js";
import { WHO } from "../../../api/_market/people.js";
import { QUERIES } from "../../../api/_market/queries.js";
import { seed } from "../../../api/_market/seed.js";
import { foreign } from "../chat";

const sql = ["001_market", "002_autopilot", "003_shops_shipping", "004_chat_links", "005_care", "006_social", "007_translate", "008_part_refund", "009_pay", "010_stock", "011_specs", "012_addresses", "013_reviews", "014_after_bots", "015_options"].map((f) => readFileSync(resolve(__dirname, `../../../market/sql/${f}.sql`), "utf8")).join("\n");
const { buyer, nok, ploy } = WHO;
let m: Market;
beforeEach(async () => {
  const db = new PGlite();
  await db.exec(sql);
  m = new Market(db);
  await seed(m, true);
  await m.call(buyer, "message_send", buyer, nok, "Can you frame it in oak?", null, "");
}, 60000);
const id = async () => Number((await m.q("service", "select max(id) id from messages"))[0].id);
const seen = (who: string | null, lang = "th") => m.q(who, QUERIES.translations, [buyer, nok, lang]);
const waiting = () => m.q("service", "select * from translate_take()");

describe("translated messages", () => {
  it("translates a message once and shows it to the two of them only", async () => {
    await m.call(nok, "translate_ask", [await id()], "th");
    await m.call(nok, "translate_ask", [await id()], "th");
    const [job, more] = await waiting();
    expect([job.body, job.lang, more]).toEqual(["Can you frame it in oak?", "th", undefined]);
    expect(await waiting()).toEqual([]);
    expect(await seen(nok)).toEqual([]);
    await m.call("service", "translate_done", job.id, "th", "ใส่กรอบไม้โอ๊กได้ไหม");
    expect((await seen(nok)).map((r) => r.body)).toEqual(["ใส่กรอบไม้โอ๊กได้ไหม"]);
    expect(await seen(nok, "en")).toEqual([]);
    expect(await seen(ploy)).toEqual([]);
    await expect(seen(null)).rejects.toThrow();
  });

  it("translates nothing for strangers, for the sender, or past the day's limit", async () => {
    const n = await id();
    await m.call(ploy, "translate_ask", [n], "th");
    await m.call(buyer, "translate_ask", [n], "th");
    expect(await waiting()).toEqual([]);
    await m.q("service", "insert into messages (buyer_id, shop_id, sender, body, at) select $1, $2, $1, 'Hello ' || g, clock() from generate_series(1, 230) g", [buyer, nok]);
    const all = (await m.q("service", "select id from messages")).map((r) => Number(r.id));
    for (let i = 0; i < 9; i++) await m.call(nok, "translate_ask", all, "th");
    expect((await m.q("service", "select count(*)::int n from translations"))[0].n).toBe(200);
    await expect(m.call(nok, "translate_take")).rejects.toThrow();
    await expect(m.call(nok, "translate_done", String(n), "th", "x")).rejects.toThrow();
  });

  it("gives up after three tries and is cleared with everything else", async () => {
    await m.call(nok, "translate_ask", [await id()], "th");
    for (let i = 0; i < 3; i++) {
      expect((await waiting()).length).toBe(1);
      await m.q("service", "update translations set taken_at = now() - interval '2 minutes'");
    }
    expect(await waiting()).toEqual([]);
    await m.call("service", "reset_all");
    expect(await m.q("service", "select * from translations")).toEqual([]);
  });

  it("knows whose language a message is in", () => {
    expect(foreign("Can you frame it?", "th")).toBe(true);
    expect(foreign("ขอ frame ไม้โอ๊กครับ", "th")).toBe(false);
    expect(foreign("ขอ frame ไม้โอ๊กครับ", "en")).toBe(true);
    expect(foreign("Sure", "en")).toBe(false);
    expect(foreign("可以加框吗", "en")).toBe(true);
    expect(foreign("450 👍 ok", "th")).toBe(false);
    expect(foreign("https://samecor.com/work", "th")).toBe(false);
  });
});
