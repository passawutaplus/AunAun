import { describe, expect, it } from "vitest";
import { flip, isTurn, middleCard } from "../rotateMotion";

describe("rotateMotion", () => {
  it("knows a turn from the keyboard and from a small resize", () => {
    expect(isTurn({ vw: 800, vh: 1280 }, 1280, 800)).toBe(true);
    expect(isTurn({ vw: 1280, vh: 800 }, 800, 1280)).toBe(true);
    expect(isTurn({ vw: 800, vh: 1280 }, 800, 700)).toBe(false);
    expect(isTurn({ vw: 700, vh: 720 }, 740, 720)).toBe(false);
  });
  it("starts a card where it was, at its old size", () => {
    expect(flip({ x: 10, y: 20, w: 100, h: 50 }, { x: 210, y: 120, w: 200, h: 100 })).toBe("translate(-200.0px, -100.0px) scale(0.5000)");
  });
  it("follows the card in the middle of the screen", () => {
    const m = new Map([
      ["a", { x: 0, y: 0, w: 100, h: 100 }],
      ["b", { x: 350, y: 600, w: 100, h: 100 }],
    ]);
    expect(middleCard(m, 800, 1280)).toBe("b");
    expect(middleCard(new Map(), 800, 1280)).toBeNull();
  });
});
