/**
 * Smart links: one short link per partner (samecor.com/go/<slug>) that sends each visitor straight on,
 * with no page in between: iPhone/iPad to the App Store, Android to Google Play, everything else to the
 * website. Every hop carries the partner's campaign tags so App Store Connect, Play Console and our own
 * page views can count who came from where. Used by the edge middleware (middleware.js).
 *
 * Add a partner: one line in LINKS. The slug must not be "badges" or "works" (folders under public/go/).
 */

/** slug -> who it is for. `source` is the tag every store and the website sees. */
export const LINKS = {
  // Facebook page กรรมกรกราฟิก, first launch post (owner, 2026-12-17).
  kk: { source: "kammakorngraphic", medium: "social", campaign: "launch2027" },
};

export const APP_STORE = "https://apps.apple.com/th/app/samecor/id6836398087";
export const PLAY_STORE = "https://play.google.com/store/apps/details?id=com.samecor.app";
export const WEBSITE = "https://samecor.com/";

/**
 * App Store Connect provider token (App Analytics > Campaigns). Apple counts a campaign only when the link
 * has both `pt` and `ct`; without it the link still opens the App Store, it just isn't counted there.
 * Not a secret: it is printed in every campaign link Apple generates.
 */
export const APPLE_PROVIDER_TOKEN = "";

/** Same crawler list idea as middleware.js: link-preview bots get the website and are not counted. */
const PREVIEW_BOT_UA =
  /facebookexternalhit|facebookcatalog|meta-externalfetcher|twitterbot|linkedinbot|slackbot|discordbot|whatsapp|telegrambot|line-poker|googlebot|bingbot|applebot|embedly|iframely|skypeuripreview|bot\b|crawler|spider/i;

/** The partner link this path asks for, or null. `/go/kk`, `/go/kk/` and `/go/KK` all match. */
export function smartLinkFor(pathname) {
  const m = /^\/go\/([a-z0-9_-]{1,32})\/?$/i.exec(pathname || "");
  if (!m) return null;
  const slug = m[1].toLowerCase();
  return Object.prototype.hasOwnProperty.call(LINKS, slug) ? { slug, ...LINKS[slug] } : null;
}

/** "ios" | "android" | "web" | "bot", from the user agent alone. iPads that ask for desktop sites get "web". */
export function deviceOf(ua = "") {
  if (PREVIEW_BOT_UA.test(ua)) return "bot";
  if (/android/i.test(ua)) return "android";
  if (/iphone|ipad|ipod/i.test(ua)) return "ios";
  return "web";
}

function utm(link) {
  return { utm_source: link.source, utm_medium: link.medium, utm_campaign: link.campaign };
}

/** Where this visitor goes, with the partner's tags. */
export function destinationFor(link, device, providerToken = APPLE_PROVIDER_TOKEN) {
  if (device === "ios") {
    const u = new URL(APP_STORE);
    if (providerToken) u.searchParams.set("pt", providerToken);
    u.searchParams.set("ct", link.source.slice(0, 40)); // Apple caps campaign tokens at 40 characters
    u.searchParams.set("mt", "8");
    return u.toString();
  }
  if (device === "android") {
    const u = new URL(PLAY_STORE);
    const tags = utm(link);
    // Play Console's acquisition report reads the utm_* on the listing URL; `referrer` is the Install Referrer copy.
    for (const [k, v] of Object.entries(tags)) u.searchParams.set(k, v);
    u.searchParams.set("referrer", new URLSearchParams(tags).toString());
    return u.toString();
  }
  const u = new URL(WEBSITE);
  for (const [k, v] of Object.entries(utm(link))) u.searchParams.set(k, v);
  return u.toString();
}

/**
 * Anonymous click count in product_events (event cta_ecosystem, props.landing = "smart_link"): no cookie,
 * no IP, a fresh random session id per click. Never throws.
 */
export async function logSmartLinkClick(link, device, env, fetchImpl = fetch) {
  const url = (env.VITE_SUPABASE_URL || env.SUPABASE_URL || "").replace(/\/$/, "");
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY || "";
  if (!url || !key) return;
  try {
    await fetchImpl(`${url}/rest/v1/rpc/log_product_event`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: key, Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        _event_name: "cta_ecosystem",
        _session_id: `link-${crypto.randomUUID()}`,
        _path: `/go/${link.slug}`,
        _referrer: null,
        _props: { landing: "smart_link", slug: link.slug, source: link.source, campaign: link.campaign, device },
        _app: "aplus1",
      }),
    });
  } catch {
    /* counting must never block or break the redirect */
  }
}
