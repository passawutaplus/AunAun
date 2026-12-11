import { describe, expect, it } from "vitest";
import { UPRIGHT, colorCodes, orientationTransform, rotateNext, toImagePoint, toneSearchHref, turned, viewFilter } from "../lightboxMath";

describe("viewFilter", () => {
  it("is empty for the plain picture", () => {
    expect(viewFilter("normal", 6, false)).toBeUndefined();
  });
  it("adds black & white to any look", () => {
    expect(viewFilter("blur", 8, true)).toBe("grayscale(1) blur(8px)");
    expect(viewFilter("invert", 6, false)).toBe("invert(1)");
  });
  it("points the SVG looks at the lightbox's own filters", () => {
    expect(viewFilter("pixelate", 6, false)).toBe("url(#wk-lb-pixelate)");
    expect(viewFilter("deutan", 6, true)).toBe("grayscale(1) url(#wk-lb-deutan)");
  });
});

describe("orientation", () => {
  it("turns a quarter at a time and comes back upright", () => {
    let o = UPRIGHT;
    for (let k = 0; k < 4; k++) o = rotateNext(o);
    expect(o).toEqual(UPRIGHT);
    expect(turned(rotateNext(UPRIGHT))).toBe(true);
    expect(turned(rotateNext(rotateNext(UPRIGHT)))).toBe(false);
  });
  it("has no transform upright", () => {
    expect(orientationTransform(UPRIGHT)).toBeUndefined();
    expect(orientationTransform({ mirror: true, rotate: 90 })).toBe("rotate(90deg) scale(-1, 1)");
  });
});

describe("toImagePoint", () => {
  // A 200×100 picture at (0,0) on screen.
  const rect = { left: 0, top: 0, width: 200, height: 100 };
  it("maps a point on the upright picture", () => {
    expect(toImagePoint(rect, 200, 100, 50, 25, UPRIGHT)).toEqual({ x: 50, y: 25, w: 200, h: 100 });
  });
  it("is null outside the picture", () => {
    expect(toImagePoint(rect, 200, 100, 250, 25, UPRIGHT)).toBeNull();
  });
  it("undoes the mirror", () => {
    expect(toImagePoint(rect, 200, 100, 50, 25, { mirror: true, rotate: 0 })?.x).toBe(150);
  });
  it("undoes a quarter turn", () => {
    // Turned 90° clockwise the 200×100 picture shows as 100×200, centred at the same point (100, 50).
    const r = { left: 50, top: -50, width: 100, height: 200 };
    // The screen's top-right corner of the turned picture is the picture's top-left corner.
    const p = toImagePoint(r, 200, 100, 149.9, -49.9, { mirror: false, rotate: 90 });
    expect(p?.x).toBeCloseTo(0.1, 5);
    expect(p?.y).toBeCloseTo(0.1, 5);
  });
  it("undoes the zoom", () => {
    // Zoomed 2× around its centre: the screen box doubles, the picture point stays the same.
    const z = { left: -100, top: -50, width: 400, height: 200 };
    expect(toImagePoint(z, 200, 100, 0, 0, UPRIGHT, 2)).toEqual({ x: 50, y: 25, w: 200, h: 100 });
  });
});

describe("colorCodes", () => {
  it("gives HEX, RGB, CMYK and a Figma token", () => {
    expect(colorCodes("#ee3d29")).toEqual([
      ["HEX", "#EE3D29"],
      ["RGB", "rgb(238, 61, 41)"],
      ["CMYK", "C0 M74 Y83 K7"],
      ["Figma", '{"$type":"color","$value":"#EE3D29"}'],
    ]);
    expect(colorCodes("#000000")[2][1]).toBe("C0 M0 Y0 K100");
  });
  it("links Showcase to the tone", () => {
    expect(toneSearchHref("#2E4A6B")).toBe("/?color=2e4a6b");
  });
});
