/**
 * GET /api/maps-place?u=<Google Maps short link>
 * Event form (owner 2026-12-11): a pasted maps.app.goo.gl link becomes the place's name. A short link only
 * says where it goes by redirecting, so this follows the redirects (Google hosts only, at most 5) and returns
 * the final Google Maps URL; the browser reads the place name from it (src/redesign/lib/mapsPlace.ts).
 */
import { json } from "./_helpers.js";

const SHORT_HOSTS = new Set(["maps.app.goo.gl", "goo.gl"]);
const isGoogleHost = (h) => SHORT_HOSTS.has(h) || h === "google.com" || h.endsWith(".google.com") || /^(www\.|maps\.)?google\.[a-z.]{2,6}$/.test(h);

export default async function handler(req, res) {
  const raw = new URL(req.url || "/", "http://localhost").searchParams.get("u") || "";
  let url;
  try {
    url = new URL(raw);
  } catch {
    return json(res, 400, { error: "bad_url" });
  }
  if (url.protocol !== "https:" || !SHORT_HOSTS.has(url.hostname) || (url.hostname === "goo.gl" && !url.pathname.startsWith("/maps"))) {
    return json(res, 400, { error: "not_a_maps_short_link" });
  }
  for (let hop = 0; hop < 5; hop++) {
    let r;
    try {
      r = await fetch(url, { redirect: "manual", headers: { "user-agent": "Mozilla/5.0 (compatible; samecor-maps-place)" } });
    } catch {
      return json(res, 502, { error: "fetch_failed" });
    }
    const loc = r.headers.get("location");
    if (r.status < 300 || r.status >= 400 || !loc) break;
    const next = new URL(loc, url);
    if (next.protocol !== "https:" || !isGoogleHost(next.hostname)) return json(res, 400, { error: "left_google" });
    url = next;
  }
  if (SHORT_HOSTS.has(url.hostname)) return json(res, 404, { error: "not_resolved" });
  return json(res, 200, { url: url.toString() }, { cache: "public, max-age=86400" });
}
