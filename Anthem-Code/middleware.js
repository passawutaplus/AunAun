/**
 * Edge middleware.
 * 1. New design (VITE_REDESIGN=true): old public URLs that moved get a real 308 here, so crawlers see the move
 *    (the app's RouteGate only redirects after the page has loaded). Gated on the flag, unlike vercel.json
 *    redirects, so the old site keeps its pages while the flag is off.
 * 2. Known crawlers / social bots get server-rendered meta HTML (api/seo-preview); people get the Vite SPA.
 *    Uses rewrite (not redirect) so indexed URLs stay clean.
 * 3. Partner smart links (/go/<slug>, smart-links.js) answer first with a 302 to the right store or the website;
 *    the click is counted after the answer has gone (waitUntil), so it never slows the hop.
 */
import { clientIp, deviceOf, destinationFor, isInAppBrowser, logSmartLinkClick, smartLinkFor, visitorKey } from "./smart-links.js";

export const config = {
  matcher: [
    "/",
    "/showcase/:path*",
    "/project/:path*",
    "/jobs/:path*",
    "/u/:path*",
    "/explore/:path*",
    "/s/:path*",
    "/series/:path*",
    "/legal/:path*",
    "/((?!assets|api|icons|images|sw\\.js|manifest\\.webmanifest|robots\\.txt|sitemap|llms\\.txt).*)",
  ],
};

// AI search / answer bots (OAI-SearchBot, ChatGPT-User, Claude-User, Claude-SearchBot) don't run
// JavaScript either — without this they'd see an empty SPA shell instead of the work.
// Match link-preview crawlers only, never in-app browsers: real people opening a link inside LINE,
// Instagram, KakaoTalk, WeChat or Pinterest send those app names too. LINE and Instagram previews
// fetch as facebookexternalhit.
const BOT_UA =
  /googlebot|google-inspectiontool|bingbot|yandex|baiduspider|twitterbot|facebookexternalhit|meta-externalfetcher|linkedinbot|slackbot|discordbot|whatsapp|telegrambot|applebot|duckduckbot|semrushbot|ahrefsbot|bytespider|gptbot|oai-searchbot|chatgpt-user|claudebot|claude-user|claude-searchbot|perplexity|pinterestbot|redditbot|kakaotalk-scrap|embedly|iframely|mastodon|skypeuripreview|line-poker/i;

/** Event types of the home Event tab (`?type=`): same list as src/redesign/routes.ts EVENT_TYPE_IDS. */
const EVENT_TYPE_IDS = ["open_call", "exhibition", "workshop", "talk_forum", "art_fair", "meetup"];

/**
 * Old public URLs the new design moved for good: same targets as REDIRECTS in src/redesign/routes.ts
 * (tested against it). Pages behind a login (/dashboard/…, /series, /inspire) and the /search app shortcut
 * stay client-side only: crawlers never see them, and a cut studio tab may come back.
 */
const REDESIGN_REDIRECTS = [
  [/^\/exhibition\/?$/, () => "/?tab=event"],
  // /exhibition/category/journal stays an old page (Journal).
  [
    /^\/exhibition\/category\/(?!journal\/?$)([^/]+)\/?$/,
    (m) => {
      const type = m[1].toLowerCase().replace(/-/g, "_");
      return EVENT_TYPE_IDS.includes(type) ? `/?tab=event&type=${type}` : "/?tab=event";
    },
  ],
  [/^\/u\/([^/]+)\/followers\/?$/, (m) => `/u/${m[1]}`],
  [/^\/learn\/faq\/?$/, () => "/help"],
  [/^\/learn\/[^/]+\/?$/, () => "/learn"],
  [/^\/(me\/reports|reports|feedback|research\/feedback)\/?$/, () => "/me/feedback"],
];

/** Query of the old URL kept on the new one; the target's own params win (as src/lib/mergeRedirectTarget.ts). */
function withQuery(target, search) {
  const q = target.indexOf("?");
  const params = new URLSearchParams(q >= 0 ? target.slice(q + 1) : "");
  new URLSearchParams(search).forEach((value, key) => {
    if (!params.has(key)) params.set(key, value);
  });
  const qs = params.toString();
  const path = q >= 0 ? target.slice(0, q) : target;
  return qs ? `${path}?${qs}` : path;
}

const envOf = () => (typeof process !== "undefined" && process.env) || {};

/** New URL (path + query) of a moved old URL under the new design, or null. */
export function redesignRedirectFor(pathname, search = "", env = envOf()) {
  if (env.VITE_REDESIGN !== "true") return null;
  for (const [re, to] of REDESIGN_REDIRECTS) {
    const m = pathname.match(re);
    if (m) return withQuery(to(m), search);
  }
  return null;
}

/** Whether a bot asking for this path gets the meta shell: app pages yes, files and APIs no. */
export function wantsMetaShell(pathname) {
  if (
    pathname.startsWith("/assets/") ||
    pathname.startsWith("/api/") ||
    pathname.startsWith("/.well-known/") ||
    pathname === "/robots.txt" ||
    pathname.startsWith("/sitemap") ||
    // /go (NFC card / QR landing) and /survey are static pages with their own meta (go.html, survey.html): bots read them as is.
    /^\/(go|survey|survey\/results)\/?$/.test(pathname)
  ) {
    return false;
  }
  // A dot near the end means a file (/logo.png), except in a profile handle: /@john.doe is a page.
  if (/^\/@[^/]+\/?$/.test(pathname)) return true;
  return !/\.[a-z0-9]+$/i.test(pathname);
}

export default async function middleware(request, context) {
  const url = new URL(request.url);
  const link = smartLinkFor(url.pathname);
  if (link) {
    const ua = request.headers.get("user-agent") || "";
    const device = deviceOf(ua);
    const inApp = isInAppBrowser(ua);
    if (device !== "bot") {
      const env = envOf();
      const counting = visitorKey(link, clientIp(request.headers), ua, env)
        .then((visitor) => logSmartLinkClick(link, device, env, fetch, visitor, new Date(), inApp))
        .catch(() => undefined);
      if (context && typeof context.waitUntil === "function") context.waitUntil(counting);
    }
    return new Response(null, {
      status: 302,
      // Never cached: the same link answers iPhone, Android and computers differently, and each tap counts.
      headers: {
        Location: destinationFor(link, device === "bot" ? "web" : device, undefined, inApp),
        "Cache-Control": "no-store",
      },
    });
  }

  const moved = redesignRedirectFor(url.pathname, url.search);
  if (moved) {
    return new Response(null, {
      status: 308,
      // Browsers re-check after a day, so turning the flag off again is not stuck in their cache.
      headers: { Location: new URL(moved, url).toString(), "Cache-Control": "public, max-age=86400" },
    });
  }

  const ua = request.headers.get("user-agent") || "";
  if (!BOT_UA.test(ua)) return;
  if (!wantsMetaShell(url.pathname)) return;

  const preview = new URL("/api/seo-preview", request.url);
  preview.searchParams.set("path", url.pathname);
  return fetch(preview, {
    headers: {
      Accept: "text/html",
      "x-seo-preview": "1",
    },
  });
}
