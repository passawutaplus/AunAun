import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { Market } from "../../../api/_market/market.js";
import { WHO } from "../../../api/_market/people.js";
import { QUERIES } from "../../../api/_market/queries.js";
import { seed } from "../../../api/_market/seed.js";
import { boxOf, cornersOf, fromPaper, patchy, piecesOf } from "../cutout";
import { asListed, countOf, onSheet, placeOf } from "../place";

const dir = resolve(__dirname, "../../../market/sql"), files = readdirSync(dir).sort();
const read = (names: string[]) => names.map((f) => readFileSync(resolve(dir, f), "utf8")).join("\n");
const pic = "data:image/webp;base64,UklGRg==";

describe("the artist's pictures for it", () => {
  let m: Market, id: string;
  const made = () => m.q(null, QUERIES.viewsOf, [id]), extra = async () => (await m.q(null, QUERIES.extraOf, [id]))[0];
  const save = (p: object, who = WHO.nok) => m.call(who, "listing_extra", id, { colours: [], rooms: [], ...p });
  beforeAll(async () => {
    const db = new PGlite(); await db.exec(read(files.filter((f) => f < "021"))); m = new Market(db); await seed(m, true);
    id = (await m.q("service", "select id from listings where title = 'Seven Suns' and variant_of is null"))[0].id;
    await save({});
    // The site is there before this SQL is: it says "on", with no pictures.
    expect(await extra()).toMatchObject({ place_off: false });
    await db.exec(read(["021_in_place.sql"]));
  }, 60000);
  it("keeps up to three in order, and an older page leaves them alone", async () => {
    await save({ views: [pic, `${pic}A`], place_off: true });
    expect((await made())[0].views).toEqual([pic, `${pic}A`]);
    await save({ ask: "Name?" });
    expect((await made())[0].views).toHaveLength(2);
    expect(await extra()).toMatchObject({ place_off: true, ask: "Name?" });
    await save({ views: [], place_off: false });
    expect(await made()).toEqual([]);
  });
  it("takes pictures only, no more than three, and only from its artist", async () => {
    await expect(save({ views: [pic, pic, pic, pic] })).rejects.toThrow("bad_value");
    await expect(save({ views: ["javascript:alert(1)"] })).rejects.toThrow("bad_value");
    await expect(save({ views: [pic] }, WHO.ton)).rejects.toThrow("not_found");
  });
});

it("every kind of work has its place, and one without a size has none", () => {
  const at = (category: string, specs: object = {}) => placeOf({ category, specs: { w: 10, h: 10, ...specs } });
  expect([at("painting"), at("art_toy"), at("sculpture", { h: 120 }), at("sticker"), at("accessory", { what: "Keyring" }), at("accessory", { what: "Earrings" }), at("accessory", { what: "Bag" }), at("clothing"), at("object", { what: "Mirror" })])
    .toEqual(["wall", "table", "floor", "thing", "bag", "stand", "rail", "rail", "wall"]);
  expect(placeOf({ category: "art_toy", specs: { w: 10 } })).toBe("");
});

describe("cutting out", () => {
  const W = 120, H = 160, paper = (fill: [number, number, number, number]) => { const d = new Uint8ClampedArray(W * H * 4); for (let i = 0; i < W * H; i++) d.set(fill, i * 4); return d; };
  const draw = (d: Uint8ClampedArray, x: number, y: number, w: number, h: number) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) d.set([200, 40, 40, 255], (j * W + i) * 4); };
  it("finds the box around the work", () => {
    const d = paper([0, 0, 0, 0]);
    expect(boxOf(d, W, H)).toBeNull();
    draw(d, 20, 30, 40, 50);
    expect(boxOf(d, W, H)).toMatchObject({ x: 20, y: 30, w: 40, h: 50, fill: 1 });
  });
  it("finds the corners of a turned print, and none on a round or open shape", () => {
    const shape = (on: (x: number, y: number) => boolean) => { const d = paper([0, 0, 0, 0]); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (on(x, y)) draw(d, x, y, 1, 1); return d; };
    const a = (8 * Math.PI) / 180, turned = shape((x, y) => { const X = x - 60, Y = y - 80; return Math.abs(X * Math.cos(a) + Y * Math.sin(a)) < 30 && Math.abs(Y * Math.cos(a) - X * Math.sin(a)) < 45; });
    const c = cornersOf(turned, W, H)!;
    expect(Math.hypot(c[1][0] - c[0][0], c[1][1] - c[0][1]) / 60).toBeCloseTo(1, 1);
    expect(Math.hypot(c[3][0] - c[0][0], c[3][1] - c[0][1]) / 90).toBeCloseTo(1, 1);
    expect(cornersOf(shape((x, y) => Math.hypot(x - 60, y - 80) < 40), W, H)).toBeNull();
  });
  it("takes a sheet of stickers apart, and leaves a picture printed to the edge whole", () => {
    const d = paper([250, 250, 248, 255]);
    draw(d, 15, 20, 30, 30); draw(d, 70, 20, 30, 30); draw(d, 15, 90, 30, 40);
    expect(piecesOf(d, W, H).map((p) => p.box.slice(0, 2).map((n) => Math.round(n / 10)))).toEqual([[1, 2], [7, 2], [1, 9]]);
    // The artist says two: the nearest two are one.
    expect(piecesOf(d, W, H, 2)).toHaveLength(2);
    // Close together: one blob at first, two once the artist says two.
    const near = paper([250, 250, 248, 255]); draw(near, 15, 40, 30, 30); draw(near, 47, 40, 30, 30);
    expect(piecesOf(near, W, H)).toHaveLength(1);
    expect(piecesOf(near, W, H, 2)).toHaveLength(2);
    const full = paper([250, 250, 248, 255]); draw(full, 0, 0, W, 60);
    expect(piecesOf(full, W, H)).toEqual([]);
  });
  it("on one plain colour keeps all that isn't that colour, also what it encloses", () => {
    const d = paper([255, 255, 255, 255]);
    draw(d, 30, 40, 50, 60); for (let y = 60; y < 80; y++) for (let x = 45; x < 65; x++) d.set([255, 255, 255, 255], (y * W + x) * 4);
    const mask = fromPaper(d, W, H)!;
    expect([mask[0], mask[40 * W + 30], mask[70 * W + 55]]).toEqual([0, 255, 255]);
    expect(patchy(d, W, H)).toBe(false);
    const busy = paper([0, 0, 0, 255]); for (let i = 0; i < W * H; i++) busy.set([(i * 97) % 255, (i * 31) % 255, (i * 57) % 255, 255], i * 4);
    expect(fromPaper(busy, W, H)).toBeNull();
    expect(patchy(busy, W, H)).toBe(true);
  });
});

describe("the size it is shown at", () => {
  it("never stretches a picture", () => {
    expect(asListed(0.75, 30, 40)).toEqual({ w: 30, h: 40 });
    expect(asListed(4 / 3, 30, 40)).toEqual({ w: 40, h: 30 });
    const a = asListed(0.8, 29.7, 42);
    expect(a.w / a.h).toBeCloseTo(0.8); expect(a.w * a.h).toBeCloseTo(29.7 * 42); expect(a.rough).toBeUndefined();
    expect(asListed(1, 20, 40)).toMatchObject({ w: 40, h: 40, rough: true });
  });
  it("measures stickers by their sheet, also with room around it", () => {
    const at = (x: number, y: number) => ({ src: "", w: 10, h: 10, part: 0.2, at: [x, y] as [number, number] });
    expect(onSheet([at(0.1, 0.1), at(0.7, 1)], 14.8 / 21, 14.8, 21)[0].w).toBeCloseTo(2.96);
    // A square photo with the sheet in the middle: the two together still fit the sheet.
    expect(onSheet([at(0.3, 0.3), at(0.5, 0.5)], 1, 20, 40)[0].w).toBeCloseTo(10);
  });
  it("knows how many come in a set", () => {
    expect([{ title: "Set of 4 Plates" }, { title: "เข็มกลัด ชุด 3" }, { title: "สติกเกอร์แมว 9 ดวง" }, { title: "Low Tide 1/1" }, { title: "Cats", specs: { pieces: "12" } }].map(countOf)).toEqual([4, 3, 9, 0, 12]);
  });
});
