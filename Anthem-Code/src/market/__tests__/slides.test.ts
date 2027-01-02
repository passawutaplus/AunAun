import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { Market } from "../../../api/_market/market.js";
import { WHO } from "../../../api/_market/people.js";
import { QUERIES } from "../../../api/_market/queries.js";
import { seed } from "../../../api/_market/seed.js";
import { ALL, find, suggest } from "../find";
import type { Row } from "../market";

const dir = resolve(__dirname, "../../../market/sql");
const sql = readdirSync(dir).sort().map((f) => readFileSync(resolve(dir, f), "utf8")).join("\n");
const { buyer, nok, admin } = WHO;
const PIC = "/images/market/loop.webp";
let m: Market, works: Row[];
beforeAll(async () => { const db = new PGlite(); await db.exec(sql); m = new Market(db); await seed(m, true); works = await m.q(null, QUERIES.shopWindow); }, 60000);
const names = async (who: string | null) => (await m.q(who, QUERIES.slides)).map((s) => s.title);

describe("slides", () => {
  it("only our team changes them", async () => {
    const [first] = await m.q(null, QUERIES.slides);
    for (const who of [null, buyer, nok]) {
      await expect(m.call(who, "slide_save", null, "Mine", "", PIC, "")).rejects.toThrow();
      await expect(m.call(who, "slide_show", first.id, false)).rejects.toThrow();
      await expect(m.call(who, "slide_up", first.id)).rejects.toThrow();
      await expect(m.call(who, "slide_remove", first.id)).rejects.toThrow();
      await expect(m.q(who, "update slides set title = 'x'")).rejects.toThrow();
    }
  });
  it("takes our pictures and our own links only", async () => {
    for (const link of ["https://evil.example", "javascript:alert(1)", "//evil.example", "/admin", "/market?cat=x&as=admin"]) await expect(m.call(admin, "slide_save", null, "Bad", "", PIC, link)).rejects.toThrow("slide_wrong");
    await expect(m.call(admin, "slide_save", null, "Bad", "", "https://evil.example/a.png", "")).rejects.toThrow("slide_wrong");
    await expect(m.call(admin, "slide_save", null, " ", "", PIC, "")).rejects.toThrow("missing_fields");
  });
  it("adds, moves, hides from buyers, deletes, stops at eight, and survives a reset", async () => {
    const id = await m.call(admin, "slide_save", null, "Brand", "line", PIC, "/market?cat=art_print");
    await m.call(admin, "slide_up", id);
    expect((await names(null)).slice(-2)).toEqual(["Brand", "Prints for your wall"]);
    await m.call(admin, "slide_show", id, false);
    expect(await names(buyer)).not.toContain("Brand");
    expect(await names(admin)).toContain("Brand");
    for (let i = 0; i < 4; i++) await m.call(admin, "slide_save", null, `S${i}`, "", PIC, "");
    await expect(m.call(admin, "slide_save", null, "Ninth", "", PIC, "")).rejects.toThrow("slides_full");
    await m.call(admin, "slide_remove", id);
    await m.call("service", "reset_all");
    expect(await names(null)).toHaveLength(7);
  });
});

describe("search", () => {
  const got = (words: string) => { const r = find(works, { ...ALL, words }); return [r.close, r.shown.map((l) => l.title)]; };
  it("finds the exact words, Thai too", () => {
    expect(got("seven")).toEqual([false, ["Seven Suns"]]);
    expect(find(works, { ...ALL, words: "ภาพพิมพ์" }).shown.length).toBeGreaterThan(2);
  });
  it("offers the closest for a typing mistake, and nothing for nonsense", () => {
    expect(got("vesel")).toEqual([true, ["Vessel Study"]]);
    expect(got("svn sun")[1]).toContain("Seven Suns");
    for (const q of ["zzzz", "%_'\"\\<>(["]) expect(got(q)).toEqual([false, []]);
  });
  it("suggests the name that starts with it first", () => {
    expect(suggest(works, "lo").map((l) => l.title)[0]).toMatch(/^Lo/);
    expect(suggest(works, "ton press").every((l) => l.shop === "Ton Press")).toBe(true);
    expect(suggest(works, "q")[0].title).toBe("Quiet Hills");
  });
});
