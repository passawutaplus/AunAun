import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { Market } from "../../../api/_market/market.js";
import { WHO } from "../../../api/_market/people.js";
import { QUERIES } from "../../../api/_market/queries.js";
import { seed } from "../../../api/_market/seed.js";

const dir = resolve(__dirname, "../../../market/sql");
const sql = readdirSync(dir).sort().map((f) => readFileSync(resolve(dir, f), "utf8")).join("\n");
const { buyer, nok, ton, admin, ploy } = WHO;
let m: Market;
beforeEach(async () => { const db = new PGlite(); await db.exec(sql); m = new Market(db); await seed(m, true); }, 60000);

const save = (who: string | null, name: string, side = "buyer", id: string | null = null, main = false) => m.call(who, "address_save", id, side, name, "081 234 5678", `1 ถนน${name} เชียงใหม่ 50200`, main);
const book = (who: string | null, side = "buyer", of = who) => m.q(who, QUERIES.addresses, [of, side]);
const buy = async (title: string) => {
  const [l] = await m.q("service", "select id from listings where title = $1", [title]);
  await m.call(buyer, "cart_set", l.id, 1);
  const c = await m.call(buyer, "checkout_start", crypto.randomUUID(), "Mina T", "0812345678", "99 Sukhumvit Bangkok 10110");
  await m.pay(c);
  return (await m.q("service", "select * from orders where checkout_id = $1", [c]))[0];
};

describe("address book", () => {
  it("keeps three, then asks to delete one; an address used once is never refused by it", async () => {
    await save(buyer, "Home"); await save(buyer, "Work");
    await expect(save(buyer, "Fourth")).rejects.toThrow("address_full");
    const o = await buy("Seven Suns"); // Typed for this order only, with a full book.
    expect((await m.q(buyer, QUERIES.shipTo, [o.id]))[0].address).toBe("99 Sukhumvit Bangkok 10110");
    const rows = await book(buyer);
    expect(rows.map((r) => [r.name, r.main])).toEqual([["Mina T.", true], ["Home", false], ["Work", false]]);
    await m.call(buyer, "address_remove", rows[1].id);
    await save(buyer, "Fourth");
    expect((await book(buyer)).map((r) => r.name)).toEqual(["Mina T.", "Work", "Fourth"]);
  });
  it("changes one with a full book, keeps no copy twice, and always has one main address", async () => {
    const home = await save(buyer, "Home"); await save(buyer, "Work");
    await save(buyer, "New home", "buyer", home, true);
    expect((await book(buyer)).map((r) => [r.name, r.main])).toEqual([["New home", true], ["Mina T.", false], ["Work", false]]);
    expect(await save(buyer, "New home")).toBe(home);
    await expect(save(buyer, "Work", "buyer", home)).rejects.toThrow("address_twice");
    await m.call(buyer, "address_remove", home);
    expect((await book(buyer)).filter((r) => r.main)).toHaveLength(1);
  });
  it("wants a whole Thai address, name and phone", async () => {
    const bad = (n: string, p: string, a: string) => m.call(buyer, "address_save", null, "buyer", n, p, a);
    await expect(bad("", "0812345678", "1 ถนนยาว ๆ 50200")).rejects.toThrow("address_needed");
    await expect(bad("Mina", "12345", "1 ถนนยาว ๆ 50200")).rejects.toThrow("phone_wrong");
    await expect(bad("Mina", "0812345678", "10 Downing Street London")).rejects.toThrow("address_thai");
    await expect(m.call(null, "address_save", null, "buyer", "Mina", "0812345678", "1 ถนนยาว ๆ 50200")).rejects.toThrow();
  });
  it("shows a book to its owner only, and lets nobody else change it", async () => {
    const [mine] = await book(buyer);
    for (const who of [nok, admin, ploy]) expect(await book(who, "buyer", buyer)).toEqual([]);
    await expect(book(null, "buyer", buyer)).rejects.toThrow();
    await expect(save(ton, "Mine now", "buyer", mine.id)).rejects.toThrow("not_found");
    await expect(m.call(ton, "address_remove", mine.id)).rejects.toThrow("not_found");
    await expect(m.q(buyer, "insert into addresses (user_id, side, name, phone, address, at) values ($1, 'buyer', 'xx', '1', '12345678901234', now())", [buyer])).rejects.toThrow();
    await expect(m.call(buyer, "address_sync", nok)).rejects.toThrow();
  });
  it("a shop has its own three, and the main one is where returns go", async () => {
    await expect(save(buyer, "No shop", "shop")).rejects.toThrow();
    const back = async () => (await m.q(nok, QUERIES.bank, [nok]))[0].return_address;
    expect(await back()).toContain("50200");
    await save(nok, "Studio two", "shop", null, true);
    expect(await back()).toBe("Studio two\n0812345678\n1 ถนนStudio two เชียงใหม่ 50200");
    for (const a of await book(nok, "shop")) await m.call(nok, "address_remove", a.id);
    expect(await back()).toBe("");
    expect(await book(nok, "buyer")).toEqual([]);
  });
});

describe("labels", () => {
  it("are for the shop that sold it, with the newest address, until the parcel is there", async () => {
    const o = await buy("Seven Suns");
    const label = (who: string) => m.q(who, QUERIES.labels, [[o.id]]);
    expect(await label(nok)).toMatchObject([{ no: o.no, shop: "Nok Studio", name: "Mina T", address: "99 Sukhumvit Bangkok 10110", items: [{ title: "Seven Suns", qty: 1 }], fragile: false }]);
    for (const who of [ton, buyer, admin]) expect(await label(who)).toEqual([]);
    await m.call(buyer, "order_address", o.id, "Mina at work", "0899999999", "5 ถนนใหม่ เชียงใหม่ 50200");
    expect((await label(nok))[0]).toMatchObject({ name: "Mina at work", phone: "0899999999" });
    await m.call(buyer, "order_cancel", o.id);
    expect(await label(nok)).toEqual([]);
  });
  it("none for files, and framed work is fragile", async () => {
    const f = await buy("Loop Poster File");
    expect(await m.q(ton, QUERIES.labels, [[f.id]])).toEqual([]);
    const v = await buy("Vessel Study");
    expect((await m.q(ton, QUERIES.labels, [[f.id, v.id]]))).toMatchObject([{ no: v.no, fragile: true }]);
  });
});
