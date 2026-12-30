/** Small rules of the pages, without a database. */
import { describe, expect, it } from "vitest";
import { sizeRows } from "../details";
import { ALL, find } from "../find";
import { cellErrors, freshCell, MOST_SHIP } from "../options";
import { sets } from "../parcel";
import { wrongBank } from "../ui";

describe("pages", () => {
  it("puts the options of one work together", () => {
    const g = sets([{ id: "1", work: "w", title: "Tee · Black, S" }, { id: "2", work: "x", title: "Suns" }, { id: "3", work: "w", title: "Tee · Black, L" }]);
    expect(g.map((s) => s.items.length)).toEqual([2, 1]);
    expect(g[0].title).toBe("Tee");
    expect(g[0].items[1].pickName).toBe("Black, L");
  });
  it("reads a size chart, or none of it", () => {
    expect(sizeRows("S 48×66, M 51x69")).toEqual([["S", "48", "66"], ["M", "51", "69"]]);
    expect(sizeRows("ask me")).toEqual([]);
  });
  it("leaves the price of a new option empty when the work already had some", () => {
    const f = { price: "500", of: "20", stock: "5", ship: "50", more: "10", weight: "200" };
    expect(freshCell(f)).toMatchObject({ price: "500", stock: "5" });
    expect(freshCell(f, true)).toMatchObject({ price: "", of: "", stock: "", ship: "50" });
    expect(cellErrors({ ...freshCell(f), ship: String(MOST_SHIP + 1) }, {} as never, true).ship).toBeTruthy();
  });
  it("checks a bank account before it is sent", () => {
    expect(wrongBank({ holder: "Mina", account: "123-4-56789-0" })).toEqual({ holder: false, account: false });
    expect(wrongBank({ holder: "", account: "12" }).account).toBeTruthy();
  });
  it("finds a work by what people call it", () => {
    const l = { id: "1", shop_id: "s", shop: "Thread", profile: "", title: "Suns", medium: "", story: "", kind: "print", category: "clothing", specs: {}, price_satang: 59000, edition_total: null, sold: 0 };
    expect(find([l], { ...ALL, words: "tshirt" }).shown).toHaveLength(1);
    expect(find([l], { ...ALL, words: "เสื้อยืด" }).shown).toHaveLength(1);
  });
});
