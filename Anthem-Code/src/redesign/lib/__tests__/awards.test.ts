import { describe, expect, it } from "vitest";
import { awardLine, awardMark, awardName, cleanAwards, parseAwards } from "../awards";

describe("awards", () => {
  it("reads stored items and drops broken ones", () => {
    const list = parseAwards([
      { award: "reddot", year: 2026, category: "Brand Design", result: "Winner" },
      { award: "other", name: "Thai Design Week", year: 1800, category: "", result: "" },
      { award: "other", name: "" },
      "x",
    ]);
    expect(list).toHaveLength(2);
    expect(awardName(list[0])).toBe("Red Dot Award");
    expect(awardLine(list[0])).toBe("Winner · Brand Design · 2026");
    expect(list[1].year).toBeNull();
    expect(awardMark(list[1])).toBe("TD");
  });
  it("keeps at most 10 and clears the name of catalog awards", () => {
    const many = Array.from({ length: 12 }, () => ({ award: "if", name: "x", year: 2025, category: "", result: "" }));
    const out = cleanAwards(many);
    expect(out).toHaveLength(10);
    expect(out[0].name).toBeUndefined();
  });
  it("is empty for non-lists", () => {
    expect(parseAwards(null)).toEqual([]);
  });
});
