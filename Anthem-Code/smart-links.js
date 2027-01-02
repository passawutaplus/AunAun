/**
 * Smart links: one short link per partner (samecor.com/go/<slug>) that sends each visitor straight on,
 * with no page in between: iPhone/iPad to the App Store, Android to Google Play, everything else to the
 * website. Every hop carries the partner's campaign tags so App Store Connect, Play Console and our own
 * page views can count who came from where. Used by the edge middleware (middleware.js).
 *
 * Add a partner page (the pattern for every promotion):
 *   1. Pick a short slug for the link people tap: samecor.com/go/<slug> (letters, digits, - or _, up to 32).
 *      It must not be "badges" or "works" (folders under public/go/). Tests check this.
 *   2. Add one line to LINKS: source = who sent them (lower case, stays the same for that page forever),
 *      medium = what kind of place (social, newsletter, event, ...), campaign = which push (launch2027, ...),
 *      page = the page's name as people know it (shown on the daily "Stat จากเพจ" LINE card).
 *   3. A second post on the same page for another push: give it its own slug with the same source and a new
 *      campaign, so each post is counted apart and the page's total is still one source.
 * Taps, unique people per day and sign-ups are then counted per slug and per source with no other change.
 */

/** slug -> who it is for. `source` is the tag every store and the website sees. */
export const LINKS = {
  // Facebook page กรรมกรกราฟิก, first launch post (owner, 2026-12-17).
  kk: { source: "kammakorngraphic", medium: "social", campaign: "launch2027", page: "กรรมกรกราฟิก" },
  // Facebook page ChangPhlat, launch post (owner, 2026-12-17).
  cp: { source: "changphlat", medium: "social", campaign: "launch2027", page: "ChangPhlat" },
  // Banner in the email signature of info@samecor.com (owner, 2026-12-17). Image: public/email/signature-banner.jpg.
  mail: { source: "email-signature", medium: "email", campaign: "signature", page: "ลายเซ็นอีเมล" },
  // Facebook page Buttersugar (facebook.com/Buttersugar104), launch post (owner, 2026-12-24).
  bs: { source: "buttersugar", medium: "social", campaign: "launch2027", page: "Buttersugar" },
  // Freelancer "su" posting the 30 s launch video in Facebook groups (owner, 2027-01-02).
  su: { source: "su", medium: "social", campaign: "launch-video", page: "su (ฟรีแลนซ์)" },
  // TikTok comments and bio, short enough to type by hand (owner, 2027-01-02).
  tt: { source: "tiktok", medium: "social", campaign: "launch-video", page: "TikTok" },
  // Next page, for example:
  //   gc: { source: "groundcontrol", medium: "social", campaign: "launch2027", page: "GroundControl" },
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

/**
 * In-app browsers of social apps (Facebook, Messenger, Instagram, LINE, TikTok, KakaoTalk). On iPhone these
 * often won't hand a server redirect to the App Store over without a tap, so the visitor sees a blank page or
 * the link reloads (2026-12-19: one iPhone visitor on /go/kk loaded it 10 times in a minute).
 */
const IN_APP_UA = /FBAN|FBAV|FB_IAB|FBIOS|Instagram|\bLine\/|musical_ly|BytedanceWebview|KAKAOTALK/i;

/** True inside a social app's own browser (see IN_APP_UA). */
export function isInAppBrowser(ua = "") {
  return IN_APP_UA.test(ua);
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

/**
 * Where this visitor goes, with the partner's tags. An iPhone inside a social app's browser (inApp) gets the
 * /go landing instead, whose App Store button opens the store on the visitor's own tap.
 */
export function destinationFor(link, device, providerToken = APPLE_PROVIDER_TOKEN, inApp = false) {
  if (device === "ios" && inApp) {
    const u = new URL("/go", WEBSITE);
    u.searchParams.set("src", "link");
    for (const [k, v] of Object.entries(utm(link))) u.searchParams.set(k, v);
    return u.toString();
  }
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

/** Today's date in Bangkok (YYYY-MM-DD): the day a visitor key belongs to. */
export function bangkokDay(now = new Date()) {
  return new Date(now.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/**
 * One person per day, without cookies (owner chose 2026-12-17): a keyed hash of link + Bangkok day + IP +
 * user agent, cut to 16 hex characters. The key is a server secret, so the hash cannot be turned back into
 * an IP, and the day inside it means the same person gets a new key tomorrow. Nothing is stored on the phone
 * and the IP itself is never saved. Returns null when no secret is set (previews), so nothing is counted wrong.
 */
export async function visitorKey(link, ip, ua, env, now = new Date()) {
  const secret = env.SMART_LINK_SALT || env.CRON_SECRET || env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (!secret || !ip) return null;
  try {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const sig = await crypto.subtle.sign("HMAC", key, enc.encode(`${link.slug}|${bangkokDay(now)}|${ip}|${ua}`));
    return Array.from(new Uint8Array(sig).slice(0, 8), (b) => b.toString(16).padStart(2, "0")).join("");
  } catch {
    return null;
  }
}

/** The caller's IP as Vercel's edge reports it (first hop of x-forwarded-for). */
export function clientIp(headers) {
  const fwd = headers.get("x-forwarded-for") || "";
  return (fwd.split(",")[0] || headers.get("x-real-ip") || "").trim();
}

/**
 * Anonymous click count in product_events (event cta_ecosystem, props.landing = "smart_link"): no cookie,
 * no IP saved, a fresh random session id per click. props.visitor (when set) is the per-day visitor key, so
 * unique people per day = count(distinct props.visitor) by props.day. Never throws.
 */
export async function logSmartLinkClick(link, device, env, fetchImpl = fetch, visitor = null, now = new Date(), inApp = false) {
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
        _props: {
          landing: "smart_link",
          slug: link.slug,
          source: link.source,
          campaign: link.campaign,
          ...(link.page ? { page: link.page } : {}),
          device,
          day: bangkokDay(now),
          ...(visitor ? { visitor } : {}),
          ...(inApp ? { inapp: true } : {}),
        },
        _app: "aplus1",
      }),
    });
  } catch {
    /* counting must never block or break the redirect */
  }
}
