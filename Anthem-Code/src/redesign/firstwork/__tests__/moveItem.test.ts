import { describe, expect, it } from "vitest";
import { moveItem, slotAt } from "../moveItem";

describe("order of the pictures in a first work", () => {
  it("moves one picture and keeps the others in order", () => {
    expect(moveItem(["a", "b", "c", "d"], 2, 0)).toEqual(["c", "a", "b", "d"]);
    expect(moveItem(["a", "b", "c", "d"], 0, 3)).toEqual(["b", "c", "d", "a"]);
    expect(moveItem(["a", "b"], 1, 1)).toEqual(["a", "b"]);
    expect(moveItem([], 0, 0)).toEqual([]);
  });
  it("finds the nearest slot, also on the next row", () => {
    const slots = [0, 1, 2, 3].map((i) => ({ left: (i % 2) * 68, top: Math.floor(i / 2) * 68, width: 60, height: 60 }));
    expect(slotAt(slots, 5, 5)).toBe(0);
    expect(slotAt(slots, 100, 30)).toBe(1);
    expect(slotAt(slots, 20, 110)).toBe(2);
    expect(slotAt(slots, 900, 900)).toBe(3);
  });
});
