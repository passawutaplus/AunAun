import { describe, expect, it } from "vitest";
import { printsOf } from "@/lib/picturePrint";
import { hammingHex } from "@/lib/visualSimilarity";

const W = 180;
const H = 160;
/** A picture made of soft blobs; `seed` places them. */
const scene = (seed: number) => {
  let n = seed * 7919;
  const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647;
  const blobs = Array.from({ length: 24 }, () => ({ x: rnd() * W, y: rnd() * H, r: 12 + rnd() * 25, v: rnd() < 0.5 ? -70 : 70 }));
  return (x: number, y: number) => blobs.reduce((sum, o) => sum + o.v * Math.exp(-((x - o.x) ** 2 + (y - o.y) ** 2) / (2 * o.r * o.r)), 128);
};
const draw = (f: (x: number, y: number) => number, w = W, h = H) => Float32Array.from({ length: w * h }, (_, i) => f(i % w, Math.floor(i / w)));
const nearest = (own: string, kept: string[]) => Math.min(...kept.map((k) => hammingHex(own, k)));

describe("printsOf", () => {
  const original = printsOf(draw(scene(2)), W, H);

  it("gives 12 prints of 16 hex digits", () => {
    expect(original).toHaveLength(12);
    expect(original.every((p) => /^[0-9a-f]{16}$/.test(p))).toBe(true);
  });
  it("recognises the picture smaller, brighter, mirrored and cropped", () => {
    const f = scene(2);
    expect(nearest(printsOf(draw((x, y) => f(x * 2, y * 2), W / 2, H / 2), W / 2, H / 2)[0], original)).toBeLessThanOrEqual(10);
    expect(nearest(printsOf(draw((x, y) => f(x, y) * 0.8 + 30), W, H)[0], original)).toBeLessThanOrEqual(10);
    expect(nearest(printsOf(draw((x, y) => f(W - 1 - x, y)), W, H)[0], original)).toBeLessThanOrEqual(10);
    const cw = W * 0.8;
    const ch = H * 0.8;
    expect(nearest(printsOf(draw((x, y) => f(x + W * 0.1, y + H * 0.1), cw, ch), cw, ch)[0], original)).toBeLessThanOrEqual(10);
  });
  it("leaves another picture alone", () => {
    for (const s of [3, 5, 7, 11]) expect(nearest(printsOf(draw(scene(s)), W, H)[0], original)).toBeGreaterThan(10);
  });
  it("gives nothing for a plain picture", () => expect(printsOf(draw(() => 240), W, H)).toEqual([]));
});
