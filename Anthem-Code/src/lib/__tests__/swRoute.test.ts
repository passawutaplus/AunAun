import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

type Req = { method: string; url: string; mode?: string; destination?: string; range?: boolean };
type RouteFor = (req: Req, swOrigin: string) => string;

// public/sw.js is a plain script (not a module); pull the pure routeFor() out of it between its markers.
const source = readFileSync(resolve(__dirname, "../../../public/sw.js"), "utf8");
const block = source.slice(source.indexOf("// <route>"), source.indexOf("// </route>"));
const routeFor = new Function(`${block}; return routeFor;`)() as RouteFor;

const O = "https://samecor.com";
const get = (url: string, extra: Partial<Req> = {}) => routeFor({ method: "GET", url, ...extra }, O);

describe("service worker routeFor", () => {
  it("network-first for HTML navigations", () => {
    expect(get(`${O}/`, { mode: "navigate", destination: "document" })).toBe("navigate");
    expect(get(`${O}/explore?tab=1`, { mode: "navigate" })).toBe("navigate");
  });

  it("cache-first for hashed build assets", () => {
    expect(get(`${O}/assets/index-AbC123.js`, { destination: "script" })).toBe("asset");
    expect(get(`${O}/assets/main-CqnsHJoe.css`, { destination: "style" })).toBe("asset");
    expect(get(`${O}/assets/x-1a2b.woff2`, { destination: "font" })).toBe("asset");
    expect(get(`${O}/assets/supabase-BbTkDYUN.js`, { destination: "script" })).toBe("asset");
  });

  it("fonts: versioned + gstatic cache-first, unversioned + Google CSS revalidated", () => {
    expect(get(`${O}/fonts/sc/elms-sans-var.woff2?v=2`, { destination: "font" })).toBe("font");
    expect(get(`${O}/fonts/Poppins-SemiBold.ttf`, { destination: "font" })).toBe("font-swr");
    expect(get("https://fonts.gstatic.com/s/inter/v1/a.woff2", { destination: "font" })).toBe("font");
    expect(get("https://fonts.googleapis.com/css2?family=Inter", { destination: "style" })).toBe("font-swr");
  });

  it("cache-first for the Vercel image optimizer only", () => {
    expect(get(`${O}/_vercel/image?url=https%3A%2F%2Fx.supabase.co%2Fa.jpg&w=640&q=75`, { destination: "image" })).toBe(
      "image",
    );
    expect(get(`${O}/_vercel/insights/script.js`, { destination: "script" })).toBe("network");
    expect(get(`${O}/_vercel/speed-insights/vitals`)).toBe("network");
  });

  it("never caches Supabase, APIs, non-GET, Range or the worker itself", () => {
    const sb = "https://zkflkpbmbozrchqncpzi.supabase.co";
    expect(get(`${sb}/rest/v1/projects?select=*`)).toBe("network");
    expect(get(`${sb}/auth/v1/token`)).toBe("network");
    expect(get(`${sb}/storage/v1/object/public/a.jpg`, { destination: "image" })).toBe("network");
    expect(get(`${O}/api/og?x=1`)).toBe("network");
    expect(get(`${O}/sw.js`, { destination: "serviceworker" })).toBe("network");
    expect(get(`${O}/assets/clip.mp4`, { range: true })).toBe("network");
    expect(routeFor({ method: "POST", url: `${O}/assets/a.js` }, O)).toBe("network");
    expect(routeFor({ method: "POST", url: `${O}/share-target` }, O)).toBe("share");
    expect(get("https://images.unsplash.com/photo-1", { destination: "image" })).toBe("network");
  });

  it("revalidates other same-origin static files, ignores the rest", () => {
    expect(get(`${O}/icons/icon-192.png`, { destination: "image" })).toBe("static");
    expect(get(`${O}/manifest.webmanifest`, { destination: "manifest" })).toBe("network");
  });
});
