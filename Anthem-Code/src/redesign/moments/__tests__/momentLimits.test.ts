import { describe, expect, it } from "vitest";
import { againPercent, clampLine, lineLength, MOMENT_LINE_MAX, whyCannotAdd } from "../momentLimits";

describe("whyCannotAdd", () => {
  it("allows up to 6 files", () => {
    expect(whyCannotAdd(["image", "image"], "image")).toBeNull();
    expect(whyCannotAdd(Array(6).fill("image"), "image")).toMatch(/6/);
  });
  it("allows one video only", () => {
    expect(whyCannotAdd(["image"], "video")).toBeNull();
    expect(whyCannotAdd(["video"], "video")).toMatch(/1/);
  });
});

describe("clampLine", () => {
  it("cuts to 60 characters without breaking Thai or emoji", () => {
    const out = clampLine("ก".repeat(80));
    expect(lineLength(out)).toBe(MOMENT_LINE_MAX);
    expect(Array.from(clampLine("😀".repeat(70))).length).toBe(MOMENT_LINE_MAX);
  });
  it("collapses new lines and leading spaces", () => {
    expect(clampLine("  a\n\nb")).toBe("a b");
  });
});

describe("againPercent", () => {
  it("is null with no answers and rounds otherwise", () => {
    expect(againPercent(0, 0)).toBeNull();
    expect(againPercent(35, 38)).toBe(92);
  });
});
