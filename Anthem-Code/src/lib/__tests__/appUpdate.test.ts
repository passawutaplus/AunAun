import { afterEach, describe, expect, it, vi } from "vitest";
import { APP_UPDATE, compareVersions, isOutdated, parseVersion, requiredUpdate } from "@/lib/appUpdate";

describe("parseVersion", () => {
  it("reads the version the shells report", () => {
    expect(parseVersion("1.2.0 (5)")).toEqual([1, 2, 0]);
    expect(parseVersion("1.3.0 (7)")).toEqual([1, 3, 0]);
    expect(parseVersion("1.10")).toEqual([1, 10]);
  });
  it("is null with no number", () => {
    expect(parseVersion(null)).toBeNull();
    expect(parseVersion("")).toBeNull();
  });
});

describe("compareVersions", () => {
  it("compares part by part", () => {
    expect(compareVersions([1, 2, 0], [1, 10, 0])).toBeLessThan(0);
    expect(compareVersions([1, 2], [1, 2, 0])).toBe(0);
    expect(compareVersions([2, 0, 0], [1, 9, 9])).toBeGreaterThan(0);
  });
});

describe("isOutdated", () => {
  it("is never outdated while the check is off", () => {
    expect(isOutdated("1.0.0 (1)", null)).toBe(false);
    expect(isOutdated(null, null)).toBe(false);
  });
  it("blocks builds older than the minimum", () => {
    expect(isOutdated("1.1.0 (4)", "1.2.0")).toBe(true);
    expect(isOutdated("1.2.0 (5)", "1.2.0")).toBe(false);
    expect(isOutdated("1.3.1 (8)", "1.2.0")).toBe(false);
  });
  it("blocks a shell that reports no version", () => {
    expect(isOutdated(null, "1.2.0")).toBe(true);
  });
});

describe("requiredUpdate", () => {
  const original = { ...APP_UPDATE.ios };
  const originalAndroid = { ...APP_UPDATE.android };
  const setUA = (ua: string) => vi.spyOn(navigator, "userAgent", "get").mockReturnValue(ua);
  const setBridge = (version: string | null) => {
    (window as unknown as { SamecorShell?: unknown }).SamecorShell =
      version === null ? undefined : { getAppVersion: () => version };
  };
  afterEach(() => {
    vi.restoreAllMocks();
    setBridge(null);
    (APP_UPDATE.ios as { minimum: string | null }).minimum = original.minimum;
    (APP_UPDATE.android as { minimum: string | null }).minimum = originalAndroid.minimum;
  });

  it("never shows on the website", () => {
    setUA("Mozilla/5.0 Safari");
    (APP_UPDATE.ios as { minimum: string | null }).minimum = "9.9.9";
    expect(requiredUpdate()).toBeNull();
  });

  it("shows on an old iOS app with the App Store link", () => {
    setUA("Mozilla/5.0 Mobile SamecorApp SamecorIos");
    setBridge("1.1.0 (4)");
    (APP_UPDATE.ios as { minimum: string | null }).minimum = "1.2.0";
    expect(requiredUpdate()).toMatchObject({ platform: "ios", storeName: "the App Store", latest: APP_UPDATE.ios.latest });
  });

  it("does not show on an up-to-date iOS app", () => {
    setUA("Mozilla/5.0 Mobile SamecorApp SamecorIos");
    setBridge("1.2.0 (5)");
    (APP_UPDATE.ios as { minimum: string | null }).minimum = "1.2.0";
    expect(requiredUpdate()).toBeNull();
  });

  it("asks iOS 1.2.0 users to update to 1.4.0 (the iPad release)", () => {
    setUA("Mozilla/5.0 Mobile SamecorApp SamecorIos");
    setBridge("1.2.0 (5)");
    expect(requiredUpdate()).toMatchObject({ platform: "ios", latest: "1.4.0" });
  });

  it("lets iOS 1.4.0 through", () => {
    setUA("Mozilla/5.0 Mobile SamecorApp SamecorIos");
    setBridge("1.4.0 (1)");
    expect(requiredUpdate()).toBeNull();
  });

  it("is off for Android while its minimum is not set", () => {
    setUA("Mozilla/5.0 Android SamecorApp");
    setBridge("1.0.0 (1)");
    (APP_UPDATE.android as { minimum: string | null }).minimum = null;
    expect(requiredUpdate()).toBeNull();
  });

  it("shows on an old Android app with the Google Play link", () => {
    setUA("Mozilla/5.0 Android SamecorApp");
    setBridge("1.2.0 (6)");
    (APP_UPDATE.android as { minimum: string | null }).minimum = "1.3.0";
    expect(requiredUpdate()).toMatchObject({ platform: "android", storeName: "Google Play", latest: "1.3.0" });
  });

  it("does not show on an up-to-date Android app", () => {
    setUA("Mozilla/5.0 Android SamecorApp");
    setBridge("1.3.0 (7)");
    (APP_UPDATE.android as { minimum: string | null }).minimum = "1.3.0";
    expect(requiredUpdate()).toBeNull();
  });
});
