import { afterEach, describe, expect, it, vi } from "vitest";
import middleware from "../../../middleware.js";
import { deviceOf, destinationFor, LINKS, smartLinkFor } from "../../../smart-links.js";
import { shouldTag, sourceFromSearch } from "@/lib/signupSource";

const IPHONE_FB =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/490.0]";
const ANDROID_FB =
  "Mozilla/5.0 (Linux; Android 14; SM-S918B Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/490.0;]";
const PC = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const FB_PREVIEW = "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("smartLinkFor", () => {
  it("matches known slugs only", () => {
    expect(smartLinkFor("/go/kk")?.source).toBe("kammakorngraphic");
    expect(smartLinkFor("/go/KK/")?.slug).toBe("kk");
    expect(smartLinkFor("/go")).toBeNull();
    expect(smartLinkFor("/go/badges")).toBeNull();
    expect(smartLinkFor("/go/nope")).toBeNull();
    expect(smartLinkFor("/go/kk/extra")).toBeNull();
    expect(smartLinkFor("/go/constructor")).toBeNull();
  });

  it("never takes the names of the /go page's own asset folders", () => {
    expect(Object.keys(LINKS)).not.toContain("badges");
    expect(Object.keys(LINKS)).not.toContain("works");
  });
});

describe("deviceOf", () => {
  it("tells phones, computers and preview bots apart, in Facebook's in-app browser too", () => {
    expect(deviceOf(IPHONE_FB)).toBe("ios");
    expect(deviceOf(ANDROID_FB)).toBe("android");
    expect(deviceOf(PC)).toBe("web");
    expect(deviceOf(FB_PREVIEW)).toBe("bot");
    expect(deviceOf("")).toBe("web");
  });
});

describe("destinationFor", () => {
  const link = smartLinkFor("/go/kk")!;

  it("App Store with Apple's campaign token, provider token when set", () => {
    const u = new URL(destinationFor(link, "ios", ""));
    expect(u.origin + u.pathname).toBe("https://apps.apple.com/th/app/samecor/id6836398087");
    expect(u.searchParams.get("ct")).toBe("kammakorngraphic");
    expect(u.searchParams.has("pt")).toBe(false);
    expect(new URL(destinationFor(link, "ios", "123456")).searchParams.get("pt")).toBe("123456");
  });

  it("Play Store with utm tags and the install referrer", () => {
    const u = new URL(destinationFor(link, "android"));
    expect(u.searchParams.get("id")).toBe("com.samecor.app");
    expect(u.searchParams.get("utm_source")).toBe("kammakorngraphic");
    expect(u.searchParams.get("utm_campaign")).toBe("launch2027");
    expect(new URLSearchParams(u.searchParams.get("referrer")!).get("utm_source")).toBe("kammakorngraphic");
  });

  it("website with utm tags", () => {
    const u = new URL(destinationFor(link, "web"));
    expect(u.origin).toBe("https://samecor.com");
    expect(u.searchParams.get("utm_source")).toBe("kammakorngraphic");
    expect(u.searchParams.get("utm_medium")).toBe("social");
  });
});

describe("middleware: /go/<slug>", () => {
  it("sends each device straight on with a 302 and counts the tap after answering", async () => {
    vi.stubEnv("VITE_SUPABASE_URL", "https://db.example.co");
    vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "pk");
    const fetchMock = vi.fn().mockResolvedValue(new Response("null"));
    vi.stubGlobal("fetch", fetchMock);
    const waits: Promise<unknown>[] = [];
    const ctx = { waitUntil: (p: Promise<unknown>) => waits.push(p) };

    for (const [ua, host] of [
      [IPHONE_FB, "apps.apple.com"],
      [ANDROID_FB, "play.google.com"],
      [PC, "samecor.com"],
    ] as const) {
      const res = (await middleware(new Request("https://samecor.com/go/kk", { headers: { "user-agent": ua } }), ctx))!;
      expect(res.status).toBe(302);
      expect(new URL(res.headers.get("location")!).hostname).toBe(host);
      expect(res.headers.get("cache-control")).toBe("no-store");
    }
    await Promise.all(waits);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(fetchMock.mock.calls[0][0]).toBe("https://db.example.co/rest/v1/rpc/log_product_event");
    expect(body._event_name).toBe("cta_ecosystem");
    expect(body._path).toBe("/go/kk");
    expect(body._props).toMatchObject({ landing: "smart_link", slug: "kk", device: "ios" });
  });

  it("gives link-preview bots the website and does not count them", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const res = (await middleware(new Request("https://samecor.com/go/kk", { headers: { "user-agent": FB_PREVIEW } })))!;
    expect(res.status).toBe(302);
    expect(new URL(res.headers.get("location")!).hostname).toBe("samecor.com");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("leaves /go and unknown slugs to the normal routes", async () => {
    vi.stubGlobal("fetch", vi.fn());
    expect(await middleware(new Request("https://samecor.com/go?src=card", { headers: { "user-agent": PC } }))).toBeUndefined();
    expect(await middleware(new Request("https://samecor.com/go/zz", { headers: { "user-agent": PC } }))).toBeUndefined();
  });
});

describe("signup source", () => {
  const now = new Date("2026-12-20T10:00:00Z");

  it("keeps only clean campaign tags", () => {
    expect(sourceFromSearch("?utm_source=KammakornGraphic&utm_medium=social&utm_campaign=launch2027", now)).toEqual({
      source: "kammakorngraphic",
      medium: "social",
      campaign: "launch2027",
      landed_at: now.toISOString(),
    });
    expect(sourceFromSearch("?src=card", now)).toBeNull();
    expect(sourceFromSearch("?utm_source=<script>", now)).toBeNull();
  });

  it("tags only accounts made after the tagged visit, once", () => {
    const stored = sourceFromSearch("?utm_source=kammakorngraphic", now);
    expect(shouldTag({ created_at: "2026-12-20T10:05:00Z", user_metadata: {} }, stored)).toBe(true);
    expect(shouldTag({ created_at: "2026-11-01T00:00:00Z", user_metadata: {} }, stored)).toBe(false);
    expect(shouldTag({ created_at: "2026-12-20T10:05:00Z", user_metadata: { signup_source: {} } }, stored)).toBe(false);
    expect(shouldTag({ created_at: "2026-12-20T10:05:00Z", user_metadata: {} }, null)).toBe(false);
  });
});
