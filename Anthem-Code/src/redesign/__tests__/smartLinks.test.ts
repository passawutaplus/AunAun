import { afterEach, describe, expect, it, vi } from "vitest";
import middleware from "../../../middleware.js";
import {
  bangkokDay,
  clientIp,
  deviceOf,
  destinationFor,
  isInAppBrowser,
  LINKS,
  logSmartLinkClick,
  smartLinkFor,
  visitorKey,
} from "../../../smart-links.js";
import { shouldTag, sourceFromSearch } from "@/lib/signupSource";

const IPHONE_FB =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/490.0]";
const ANDROID_FB =
  "Mozilla/5.0 (Linux; Android 14; SM-S918B Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/490.0;]";
const IPHONE_SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const IPHONE_IG =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0.0";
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

describe("isInAppBrowser", () => {
  it("spots Facebook, Instagram and LINE browsers, not Safari or Chrome", () => {
    expect(isInAppBrowser(IPHONE_FB)).toBe(true);
    expect(isInAppBrowser(IPHONE_IG)).toBe(true);
    expect(isInAppBrowser(ANDROID_FB)).toBe(true);
    expect(isInAppBrowser("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Mobile/15E148 Line/14.20.0")).toBe(true);
    expect(isInAppBrowser(IPHONE_SAFARI)).toBe(false);
    expect(isInAppBrowser(PC)).toBe(false);
    expect(isInAppBrowser("")).toBe(false);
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

  it("iPhone inside a social app's browser: the /go landing with the partner's tags", () => {
    const u = new URL(destinationFor(link, "ios", "", true));
    expect(u.origin + u.pathname).toBe("https://samecor.com/go");
    expect(u.searchParams.get("src")).toBe("link");
    expect(u.searchParams.get("utm_source")).toBe("kammakorngraphic");
    expect(u.searchParams.get("utm_campaign")).toBe("launch2027");
    // Android and computers are not changed by inApp.
    expect(new URL(destinationFor(link, "android", "", true)).hostname).toBe("play.google.com");
    expect(new URL(destinationFor(link, "web", "", true)).pathname).toBe("/");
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

    for (const [ua, where] of [
      [IPHONE_FB, "samecor.com/go"],
      [IPHONE_SAFARI, "apps.apple.com/th/app/samecor/id6836398087"],
      [ANDROID_FB, "play.google.com/store/apps/details"],
      [PC, "samecor.com/"],
    ] as const) {
      const res = (await middleware(new Request("https://samecor.com/go/kk", { headers: { "user-agent": ua } }), ctx))!;
      expect(res.status).toBe(302);
      const to = new URL(res.headers.get("location")!);
      expect(to.hostname + to.pathname).toBe(where);
      expect(res.headers.get("cache-control")).toBe("no-store");
    }
    await Promise.all(waits);
    expect(fetchMock).toHaveBeenCalledTimes(4);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(fetchMock.mock.calls[0][0]).toBe("https://db.example.co/rest/v1/rpc/log_product_event");
    expect(body._event_name).toBe("cta_ecosystem");
    expect(body._path).toBe("/go/kk");
    expect(body._props).toMatchObject({ landing: "smart_link", slug: "kk", device: "ios", inapp: true });
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)._props.inapp).toBeUndefined();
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

describe("smart link registry (pattern for every partner page)", () => {
  it("every entry has a usable slug and plain tags", () => {
    const entries = Object.entries(LINKS) as [
      string,
      { source: string; medium: string; campaign: string; page?: string },
    ][];
    for (const [slug, link] of entries) {
      expect(slug).toMatch(/^[a-z0-9_-]{1,32}$/);
      expect(["badges", "works"]).not.toContain(slug);
      for (const tag of [link.source, link.medium, link.campaign]) expect(tag).toMatch(/^[a-z0-9._-]{1,40}$/);
      expect(smartLinkFor(`/go/${slug}`)?.source).toBe(link.source);
      expect(link.page?.trim()).toBeTruthy();
    }
  });
});

describe("unique people per day without cookies", () => {
  const env = { CRON_SECRET: "test-secret" };
  const link = { slug: "kk", source: "kammakorngraphic", medium: "social", campaign: "launch2027" };
  const noon = new Date("2026-12-17T05:00:00Z");

  it("uses the Bangkok date", () => {
    expect(bangkokDay(new Date("2026-12-17T17:30:00Z"))).toBe("2026-12-18");
    expect(bangkokDay(new Date("2026-12-17T16:59:00Z"))).toBe("2026-12-17");
  });

  it("same person, same day gives the same key; a new day, phone or link gives another", async () => {
    const a = await visitorKey(link, "1.2.3.4", "UA", env, noon);
    expect(a).toMatch(/^[0-9a-f]{16}$/);
    expect(await visitorKey(link, "1.2.3.4", "UA", env, new Date("2026-12-17T09:00:00Z"))).toBe(a);
    expect(await visitorKey(link, "1.2.3.4", "UA", env, new Date("2026-12-18T05:00:00Z"))).not.toBe(a);
    expect(await visitorKey(link, "1.2.3.5", "UA", env, noon)).not.toBe(a);
    expect(await visitorKey({ ...link, slug: "gc" }, "1.2.3.4", "UA", env, noon)).not.toBe(a);
    expect(a).not.toContain("1.2.3.4");
  });

  it("no secret or no IP means no key", async () => {
    expect(await visitorKey(link, "1.2.3.4", "UA", {}, noon)).toBeNull();
    expect(await visitorKey(link, "", "UA", env, noon)).toBeNull();
  });

  it("reads the first hop of x-forwarded-for", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "9.9.9.9, 10.0.0.1" }))).toBe("9.9.9.9");
    expect(clientIp(new Headers({ "x-real-ip": "8.8.8.8" }))).toBe("8.8.8.8");
  });

  it("sends day and visitor with the click", async () => {
    const calls: { body: string }[] = [];
    const fake = (async (_u: string, init: { body: string }) => {
      calls.push(init);
      return new Response(null, { status: 204 });
    }) as unknown as typeof fetch;
    await logSmartLinkClick(link, "ios", { VITE_SUPABASE_URL: "https://x.supabase.co", VITE_SUPABASE_PUBLISHABLE_KEY: "k" }, fake, "abcd", noon);
    const props = JSON.parse(calls[0].body)._props;
    expect(props).toMatchObject({ day: "2026-12-17", visitor: "abcd", slug: "kk", device: "ios" });
  });
});
