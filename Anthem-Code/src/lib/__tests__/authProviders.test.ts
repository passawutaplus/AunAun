import { afterEach, describe, expect, it, vi } from "vitest";
import { allSignInProviders, enabledExtraProviders, signInProviders } from "../authProviders";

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
