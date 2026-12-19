import { afterEach, describe, expect, it, vi } from "vitest";
import { allSignInProviders, enabledExtraProviders, isSocialInAppBrowser, signInProviders, signInUnavailableNote } from "../authProviders";

describe("hidden sign-in providers (Facebook off until the Meta app is published, owner 2026-12-11)", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("never offers Facebook, even when the env switches it on", () => {
    vi.stubEnv("VITE_AUTH_EXTRA_PROVIDERS", "apple,line,facebook");
    expect(enabledExtraProviders().map((p) => p.key)).toEqual(["apple", "line"]);
    expect(signInProviders(false).map((p) => p.key)).toEqual(["apple", "google", "line"]);
    expect(allSignInProviders(false).map((p) => p.key)).toEqual(["google", "apple", "line"]);
  });

  it("still shows the other buttons when their provider is not switched on", () => {
    vi.stubEnv("VITE_AUTH_EXTRA_PROVIDERS", "");
    const rows = allSignInProviders(false);
    expect(rows.map((p) => [p.key, p.enabled])).toEqual([
      ["google", true],
      ["apple", false],
      ["line", false],
    ]);
  });
});

describe("Google inside a social app's browser (Google refuses sign-in there, 2026-12-19)", () => {
  const FB_IPHONE =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/490.0]";
  const SAFARI =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
  const google = { key: "google" as const, id: "google" as const, name: "Google", enabled: true };
  afterEach(() => vi.unstubAllGlobals());

  it("spots Facebook, Instagram and LINE browsers only", () => {
    expect(isSocialInAppBrowser(FB_IPHONE)).toBe(true);
    expect(isSocialInAppBrowser("Mozilla/5.0 (Linux; Android 14; wv) Chrome/131.0 Mobile Safari/537.36 Instagram 350.0")).toBe(true);
    expect(isSocialInAppBrowser("Mozilla/5.0 (iPhone) Mobile/15E148 Line/14.20.0")).toBe(true);
    expect(isSocialInAppBrowser(SAFARI)).toBe(false);
    expect(isSocialInAppBrowser("")).toBe(false);
  });

  it("Google explains itself inside Facebook and works as before in Safari", () => {
    vi.stubGlobal("navigator", { userAgent: FB_IPHONE, platform: "iPhone", maxTouchPoints: 5 });
    expect(signInUnavailableNote(google, false)).toContain("เปิดในเบราว์เซอร์");
    vi.stubGlobal("navigator", { userAgent: SAFARI, platform: "iPhone", maxTouchPoints: 5 });
    expect(signInUnavailableNote(google, false)).toBeNull();
  });
});
