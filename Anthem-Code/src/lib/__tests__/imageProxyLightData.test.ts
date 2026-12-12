import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LIGHT_DATA_MAX_WIDTH,
  buildProxyImageUrl,
  fitImageWidth,
  imageLoadingProps,
  isLightData,
  proxiedImageSrcSet,
  proxiedImageUrl,
  resetLightDataCache,
} from "../imageProxy";

const COVER =
  "https://zkflkpbmbozrchqncpzi.supabase.co/storage/v1/object/public/project-media/anthem/u/p/cover.png";

type Conn = { saveData?: boolean; effectiveType?: string; addEventListener?: (t: string, l: () => void) => void };

function mockConnection(conn: Conn | undefined) {
  Object.defineProperty(navigator, "connection", { configurable: true, get: () => conn });
}

const widthsOf = (srcSet: string) => srcSet.split(", ").map((s) => Number(s.split(" ")[1].replace("w", "")));

describe("isLightData", () => {
  beforeEach(() => resetLightDataCache());
  afterEach(() => {
    mockConnection(undefined);
    resetLightDataCache();
  });

  it("is false without the Network Information API (iOS Safari / WKWebView)", () => {
    mockConnection(undefined);
    expect(isLightData()).toBe(false);
  });

  it("is true with Save-Data on", () => {
    mockConnection({ saveData: true, effectiveType: "4g" });
    expect(isLightData()).toBe(true);
  });

  it.each(["slow-2g", "2g", "3g"])("is true on %s", (effectiveType) => {
    mockConnection({ saveData: false, effectiveType });
    expect(isLightData()).toBe(true);
  });

  it("is false on 4g", () => {
    mockConnection({ saveData: false, effectiveType: "4g" });
    expect(isLightData()).toBe(false);
  });

  it("reads the connection once, then again after a change event", () => {
    let onChange: (() => void) | undefined;
    const conn: Conn = { saveData: false, effectiveType: "4g", addEventListener: (_t, l) => (onChange = l) };
    const read = vi.fn(() => conn);
    Object.defineProperty(navigator, "connection", { configurable: true, get: read });
    expect(isLightData()).toBe(false);
    expect(isLightData()).toBe(false);
    expect(read).toHaveBeenCalledTimes(1);
    conn.effectiveType = "2g";
    expect(isLightData()).toBe(false); // cached
    onChange?.();
    expect(isLightData()).toBe(true);
  });
});

describe("light data in production builds", () => {
  beforeEach(() => {
    vi.stubEnv("PROD", true);
    resetLightDataCache();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    mockConnection(undefined);
    resetLightDataCache();
  });

  it("keeps full widths and quality on a fast connection", () => {
    mockConnection({ saveData: false, effectiveType: "4g" });
    expect(proxiedImageUrl(COVER, 1200)).toBe(buildProxyImageUrl(COVER, 1200, 75));
    expect(widthsOf(proxiedImageSrcSet(COVER, [640, 1080, 1920], 85))).toEqual([640, 1080, 1920]);
  });

  it("caps widths at 828 and quality at 70 with Save-Data", () => {
    mockConnection({ saveData: true });
    expect(proxiedImageUrl(COVER, 1200, 85)).toBe(buildProxyImageUrl(COVER, LIGHT_DATA_MAX_WIDTH, 70));
    expect(proxiedImageUrl(COVER, 256)).toBe(buildProxyImageUrl(COVER, 256, 70));
    const set = proxiedImageSrcSet(COVER, [384, 640, 1080, 1920], 85);
    expect(widthsOf(set)).toEqual([384, 640, 828]);
    expect(set).not.toContain("q=85");
    expect(set).toContain("q=70");
  });

  it("gives backgrounds a smaller width on slow connections", () => {
    vi.stubGlobal("devicePixelRatio", 2);
    mockConnection({ effectiveType: "4g" });
    expect(fitImageWidth(700, 1200)).toBe(1200);
    resetLightDataCache();
    mockConnection({ effectiveType: "3g" });
    expect(fitImageWidth(700, 1200)).toBe(640);
    vi.unstubAllGlobals();
  });
});

describe("imageLoadingProps", () => {
  it("marks above-the-fold pictures", () => {
    expect(imageLoadingProps("high")).toEqual({ loading: "eager", fetchpriority: "high" });
    expect(imageLoadingProps("eager")).toEqual({ loading: "eager", decoding: "async" });
    expect(imageLoadingProps("lazy")).toEqual({ loading: "lazy", decoding: "async" });
  });
});
