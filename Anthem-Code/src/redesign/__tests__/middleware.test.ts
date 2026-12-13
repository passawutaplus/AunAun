import { afterEach, describe, expect, it, vi } from "vitest";
import { mergeRedirectTarget } from "@/lib/mergeRedirectTarget";
import middleware, { redesignRedirectFor, wantsMetaShell } from "../../../middleware.js";
import { redesignRouteFor } from "../routes";

const on = { VITE_REDESIGN: "true" };
const BOT = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";
const PERSON = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148";

/** Old public URLs the edge moves with a 308 under the new design. */
const MOVED = [
  "/exhibition",
  "/exhibition/",
  "/exhibition/category/workshop",
  "/exhibition/category/open-call",
  "/exhibition/category/talk_forum",
  "/exhibition/category/nothing-like-this",
  "/u/7d1a2c34-0000-4000-8000-000000000000/followers",
  "/learn/faq",
  "/learn/who",
  "/feedback",
  "/reports",
  "/me/reports",
  "/research/feedback",
];

/** Pages (or old pages kept) that must reach the app as they are; login-only moves stay client-side. */
const NOT_MOVED = [
  "/",
  "/showcase/7d1a2c34-0000-4000-8000-000000000000",
  "/exhibition/7d1a2c34-0000-4000-8000-000000000000",
  "/exhibition/7d1a2c34-0000-4000-8000-000000000000/locations",
  "/exhibition/category/journal",
  "/@john.doe",
  "/u/7d1a2c34-0000-4000-8000-000000000000",
  "/learn",
  "/help",
  "/me/feedback",
  "/search",
  "/dashboard/hire",
  "/series",
  "/inspire",
  "/journal",
];

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("middleware: old URLs the new design moved", () => {
  it("sends crawlers where the app's RouteGate sends people, query kept", () => {
    for (const path of MOVED) {
      const route = redesignRouteFor(path);
      expect(route.kind, path).toBe("redirect");
      const to = (route as { to: string }).to;
      expect(redesignRedirectFor(path, "", on), path).toBe(to);
      expect(redesignRedirectFor(path, "?type=exhibition&ref=line", on), path).toBe(
        mergeRedirectTarget(to, "?type=exhibition&ref=line"),
      );
    }
  });

  it("leaves pages, kept old pages and login-only moves alone", () => {
    for (const path of NOT_MOVED) expect(redesignRedirectFor(path, "", on), path).toBeNull();
  });

  it("does nothing while the new design is off (old site keeps its pages)", () => {
    for (const path of MOVED) expect(redesignRedirectFor(path, "", {}), path).toBeNull();
  });

  it("answers a moved URL with a 308 for everyone", async () => {
    vi.stubEnv("VITE_REDESIGN", "true");
    const res = await middleware(
      new Request("https://samecor.com/exhibition/category/talk-forum?ref=line", { headers: { "user-agent": PERSON } }),
    );
    expect(res?.status).toBe(308);
    expect(res?.headers.get("location")).toBe("https://samecor.com/?tab=event&type=talk_forum&ref=line");
  });
});

describe("middleware: meta shell for bots", () => {
  it("treats a handle with a dot as a page, real files as files", () => {
    expect(wantsMetaShell("/@john.doe")).toBe(true);
    expect(wantsMetaShell("/@john.doe/")).toBe(true);
    expect(wantsMetaShell("/@a.b.c")).toBe(true);
    expect(wantsMetaShell("/@john")).toBe(true);
    expect(wantsMetaShell("/showcase/7d1a2c34-0000-4000-8000-000000000000")).toBe(true);
    expect(wantsMetaShell("/")).toBe(true);
    for (const file of ["/logo.png", "/brand/loader-mono-light.svg", "/assets/main-abc.js", "/robots.txt", "/sitemap.xml", "/api/seo-preview", "/.well-known/assetlinks.json", "/go", "/go/"]) {
      expect(wantsMetaShell(file), file).toBe(false);
    }
  });

  it("gives a bot asking for /@john.doe the profile shell from api/seo-preview", async () => {
    const fetchMock = vi.fn(async () => new Response("<html></html>", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await middleware(new Request("https://samecor.com/@john.doe", { headers: { "user-agent": BOT } }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const url = new URL(String((fetchMock.mock.calls[0] as unknown[])[0]));
    expect(url.pathname).toBe("/api/seo-preview");
    expect(url.searchParams.get("path")).toBe("/@john.doe");
  });

  it("lets people through to the app", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await middleware(new Request("https://samecor.com/@john.doe", { headers: { "user-agent": PERSON } }))).toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
