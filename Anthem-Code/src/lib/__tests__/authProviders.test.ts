import { afterEach, describe, expect, it, vi } from "vitest";
import {
  allSignInProviders,
  enabledExtraProviders,
  externalBrowserUrl,
  isSocialInAppBrowser,
  openGoogleOutsideInAppBrowser,
  signInProviders,
  signInUnavailableNote,
} from "../authProviders";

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

  it("the Google button stays tappable (no 'unavailable' note) inside Facebook and in Safari", () => {
    vi.stubGlobal("navigator", { userAgent: FB_IPHONE, platform: "iPhone", maxTouchPoints: 5 });
    expect(signInUnavailableNote(google, false)).toBeNull();
    vi.stubGlobal("navigator", { userAgent: SAFARI, platform: "iPhone", maxTouchPoints: 5 });
    expect(signInUnavailableNote(google, false)).toBeNull();
  });

  it("opens the same page outside the app: LINE param, Chrome intent on Android, Safari on iOS 17+", () => {
    const href = "https://samecor.com/admin?x=1";
    const line = new URL(externalBrowserUrl(href, "Mozilla/5.0 (Linux; Android 14; wv) Chrome/131 Mobile Safari/537.36 Line/14.20.1")!);
    expect(line.pathname).toBe("/admin");
    expect(line.searchParams.get("x")).toBe("1");
    expect(line.searchParams.get("openExternalBrowser")).toBe("1");
    expect(externalBrowserUrl(href, "Mozilla/5.0 (Linux; Android 14; wv) Chrome/131 [FB_IAB/FB4A;FBAV/490.0;]")).toBe(
      "intent://samecor.com/admin?x=1#Intent;scheme=https;package=com.android.chrome;end",
    );
    expect(externalBrowserUrl(href, FB_IPHONE)).toBe("x-safari-https://samecor.com/admin?x=1");
    expect(externalBrowserUrl(href, FB_IPHONE.replace("18_1", "16_6"))).toBeNull();
    expect(externalBrowserUrl("http://localhost:5173/admin", FB_IPHONE)).toBeNull();
  });

  it("sends the tap out and says what to do if the app keeps the page in", () => {
    vi.stubGlobal("window", { location: { href: "https://samecor.com/auth?redirect=%2Fadmin" } });
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (Linux; Android 14; wv) Chrome/131 [FB_IAB/FB4A;FBAV/490.0;]" });
    const go = vi.fn();
    expect(openGoogleOutsideInAppBrowser(go)).toContain("Chrome หรือ Safari");
    expect(go).toHaveBeenCalledWith("intent://samecor.com/auth?redirect=%2Fadmin#Intent;scheme=https;package=com.android.chrome;end");
    vi.stubGlobal("navigator", { userAgent: FB_IPHONE.replace("18_1", "16_6") });
    const stay = vi.fn();
    expect(openGoogleOutsideInAppBrowser(stay)).toContain("เมนูของแอป");
    expect(stay).not.toHaveBeenCalled();
  });
});

describe("every switched-on button is live on every device (owner 2026-12-19)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("Apple's web sign-in is not limited to Apple devices", () => {
    vi.stubEnv("VITE_AUTH_EXTRA_PROVIDERS", "apple,line");
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (Linux; Android 14) Chrome/131 Mobile Safari/537.36", platform: "Linux", maxTouchPoints: 5 });
    for (const p of allSignInProviders(false)) expect(signInUnavailableNote(p, false)).toBeNull();
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131 Safari/537.36", platform: "Win32", maxTouchPoints: 0 });
    for (const p of allSignInProviders(false)) expect(signInUnavailableNote(p, false)).toBeNull();
  });
});
