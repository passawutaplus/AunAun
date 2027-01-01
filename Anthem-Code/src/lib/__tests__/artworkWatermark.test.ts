import { describe, expect, it, vi } from "vitest";
import { drawWatermark, watermarkLabel, WATERMARK_STYLE } from "@/lib/artworkWatermark";

describe("watermarkLabel", () => {
  it("uses the artist name and the site", () => expect(watermarkLabel("  Mali   K ")).toBe("Mali K · samecor"));
  it("falls back to the site alone", () => expect(watermarkLabel("  ")).toBe("samecor"));
  it("caps a long name", () => expect(watermarkLabel("x".repeat(60))).toBe(`${"x".repeat(24)} · samecor`));
});

function fakeCtx(labelWidth: number) {
  return {
    save: vi.fn(), restore: vi.fn(), translate: vi.fn(), rotate: vi.fn(), fillText: vi.fn(), measureText: () => ({ width: labelWidth }),
    globalAlpha: 1, fillStyle: "", font: "", textBaseline: "", shadowColor: "", shadowBlur: 0,
  } as unknown as CanvasRenderingContext2D;
}

describe("drawWatermark", () => {
  it("keeps a long name from running into the next one", () => {
    const ctx = fakeCtx(600);
    drawWatermark(ctx, 1000, 800, "long");
    const [a, b] = (ctx.fillText as ReturnType<typeof vi.fn>).mock.calls;
    expect(b[1] - a[1]).toBeGreaterThan(600);
  });

  it("tiles the label faintly across the whole picture", () => {
    const ctx = fakeCtx(200);
    drawWatermark(ctx, 1000, 800, "a · samecor");
    expect((ctx.fillText as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThan(20);
    expect(ctx.globalAlpha).toBe(WATERMARK_STYLE.alpha);
    expect(ctx.font).toContain("40px");
  });
});
