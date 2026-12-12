/* SAMECOR service worker.
   Caching (repeat visits download almost nothing):
   - HTML navigations: network-first (navigation preload) so every deploy shows up at once; offline page as fallback.
   - /assets/* (Vite, content-hashed, immutable): cache-first, kept across deploys (unchanged chunks are reused),
     capped at MAX_ASSETS (oldest dropped). A fresh index.html only ever asks for its own hashes, so a stale entry
     is never served in place of new code; an old tab that lazy-loads a chunk deleted on the server still gets it.
   - Fonts: versioned / gstatic URLs cache-first; unversioned same-origin fonts + Google Fonts CSS stale-while-revalidate.
   - /_vercel/image (our optimizer, 1-year cache): cache-first, capped at MAX_IMAGES.
   - Never cached: non-GET, Range requests, Supabase (API/auth/storage — cross-origin, passed through untouched),
     /api/*, other /_vercel/* (analytics), sw.js itself, and any response that is not a plain 200 (opaque, 206, errors,
     Cache-Control: no-store).
   Bump CACHE_VERSION for shell changes; bump a *-vN cache name only if that cache's format/strategy changes —
   activate deletes every cache not listed in KEEP_CACHES. */
const CACHE_VERSION = "aplus1-shell-v5";
/** Images shared from the Android share sheet, waiting for /portfolio/new to pick them up. */
const SHARE_CACHE = "samecor-share-target";
const ASSET_CACHE = "samecor-assets-v1";
const FONT_CACHE = "samecor-fonts-v1";
const IMAGE_CACHE = "samecor-images-v1";
const STATIC_CACHE = "samecor-static-v1";
const KEEP_CACHES = [CACHE_VERSION, SHARE_CACHE, ASSET_CACHE, FONT_CACHE, IMAGE_CACHE, STATIC_CACHE];
const CACHE_LIMITS = { [ASSET_CACHE]: 250, [FONT_CACHE]: 40, [IMAGE_CACHE]: 300, [STATIC_CACHE]: 120 };
const OFFLINE_URL = "/offline.html";
const PRECACHE = [OFFLINE_URL, "/manifest.webmanifest", "/icons/icon-192.png"];

// <route> — pure URL classification; unit-tested in src/lib/__tests__/swRoute.test.ts (keep it self-contained).
/**
 * @param {{ method: string, url: string, mode?: string, destination?: string, range?: boolean }} req
 * @param {string} swOrigin
 * @returns {"share"|"network"|"navigate"|"asset"|"font"|"font-swr"|"image"|"static"}
 */
function routeFor(req, swOrigin) {
  const url = new URL(req.url);
  if (req.method === "POST" && url.origin === swOrigin && url.pathname === "/share-target") return "share";
  if (req.method !== "GET" || req.range) return "network";
  if (url.protocol !== "https:" && url.origin !== swOrigin) return "network";
  if (url.hostname === "fonts.gstatic.com") return "font";
  if (url.hostname === "fonts.googleapis.com") return "font-swr";
  // Supabase (API, auth, storage, realtime), analytics, maps, Stripe…: always straight to the network.
  if (url.origin !== swOrigin) return "network";
  const path = url.pathname;
  // Hashed build output first: chunk names such as /assets/supabase-XXXX.js are app code, not Supabase traffic.
  if (path.startsWith("/assets/") && req.mode !== "navigate") return "asset";
  if (path.startsWith("/api/") || path.includes("supabase") || path === "/sw.js") {
    return "network";
  }
  if (path === "/_vercel/image") return "image";
  // Vercel Web Analytics / Speed Insights scripts and beacons.
  if (path.startsWith("/_vercel/")) return "network";
  if (req.mode === "navigate") return "navigate";
  if (/\.(woff2?|ttf|otf)$/i.test(path)) return url.search ? "font" : "font-swr";
  if (["style", "script", "image"].includes(req.destination || "")) return "static";
  return "network";
}
// </route>

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_VERSION).then((cache) => cache.addAll(PRECACHE)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    Promise.all([
      caches
        .keys()
        .then((keys) => Promise.all(keys.filter((key) => !KEEP_CACHES.includes(key)).map((key) => caches.delete(key)))),
      self.registration.navigationPreload ? self.registration.navigationPreload.enable().catch(() => undefined) : null,
    ]),
  );
  self.clients.claim();
});

async function receiveShare(request) {
  const form = await request.formData();
  const files = form.getAll("media").filter((item) => item && typeof item === "object" && "type" in item);
  await caches.delete(SHARE_CACHE);
  const cache = await caches.open(SHARE_CACHE);
  await Promise.all(
    files.map((file, index) =>
      cache.put(
        `/shared-media/${index}`,
        new Response(file, {
          headers: { "content-type": file.type, "x-file-name": encodeURIComponent(file.name || `shared-${index}`) },
        }),
      ),
    ),
  );
  return Response.redirect(files.length ? "/portfolio/new?shared=1" : "/portfolio/new", 303);
}

/** Only full, readable, successful responses go in a cache (no opaque, 206, redirects-to-error or no-store). */
function isCacheable(response) {
  if (!response || response.status !== 200 || response.type === "opaque" || response.type === "opaqueredirect") {
    return false;
  }
  return !/no-store/i.test(response.headers.get("cache-control") || "");
}

const trimming = {};
/** Keep a cache under its entry cap by dropping the oldest inserted entries. One trim per cache at a time. */
function trimCache(name) {
  const max = CACHE_LIMITS[name];
  if (!max || trimming[name]) return trimming[name] || Promise.resolve();
  trimming[name] = caches
    .open(name)
    .then(async (cache) => {
      const keys = await cache.keys();
      const extra = keys.length - max;
      if (extra > 0) await Promise.all(keys.slice(0, extra).map((key) => cache.delete(key)));
    })
    .catch(() => undefined)
    .finally(() => {
      trimming[name] = null;
    });
  return trimming[name];
}

async function fetchAndStore(request, cacheName) {
  const response = await fetch(request);
  if (isCacheable(response)) {
    const copy = response.clone();
    // Quota errors etc. must never break the page.
    await caches
      .open(cacheName)
      .then((cache) => cache.put(request, copy))
      .then(() => trimCache(cacheName))
      .catch(() => undefined);
  }
  return response;
}

function cacheFirst(event, cacheName) {
  return caches
    .open(cacheName)
    .then((cache) => cache.match(event.request))
    .catch(() => undefined)
    .then((cached) => {
      if (cached) return cached;
      const network = fetchAndStore(event.request, cacheName);
      event.waitUntil(network.catch(() => undefined));
      return network;
    });
}

function staleWhileRevalidate(event, cacheName) {
  const network = fetchAndStore(event.request, cacheName);
  event.waitUntil(network.catch(() => undefined));
  return caches
    .open(cacheName)
    .then((cache) => cache.match(event.request))
    .catch(() => undefined)
    .then((cached) => cached || network);
}

async function networkFirstPage(event) {
  try {
    const preloaded = await event.preloadResponse;
    if (preloaded) return preloaded;
    return await fetch(event.request);
  } catch {
    return (await caches.match(OFFLINE_URL)) || Response.error();
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const route = routeFor(
    {
      method: request.method,
      url: request.url,
      mode: request.mode,
      destination: request.destination,
      range: request.headers.has("range"),
    },
    self.location.origin,
  );

  switch (route) {
    case "share":
      // Android share sheet → manifest share_target posts the images here.
      event.respondWith(receiveShare(request).catch(() => Response.redirect("/portfolio/new", 303)));
      return;
    case "navigate":
      event.respondWith(networkFirstPage(event));
      return;
    case "asset":
      event.respondWith(cacheFirst(event, ASSET_CACHE));
      return;
    case "font":
      event.respondWith(cacheFirst(event, FONT_CACHE));
      return;
    case "font-swr":
      event.respondWith(staleWhileRevalidate(event, FONT_CACHE));
      return;
    case "image":
      event.respondWith(cacheFirst(event, IMAGE_CACHE));
      return;
    case "static":
      event.respondWith(staleWhileRevalidate(event, STATIC_CACHE));
      return;
    default:
      // "network": let the browser handle it (no respondWith).
      return;
  }
});

// Push from the send-push edge function (Solo-Code/supabase/functions/send-push).
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "SAMECOR", body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "SAMECOR";
  // Number on the installed app's icon (unread notifications), where the browser supports it.
  const setBadge =
    typeof data.badge_count === "number" && self.navigator && "setAppBadge" in self.navigator
      ? (data.badge_count > 0 ? self.navigator.setAppBadge(data.badge_count) : self.navigator.clearAppBadge()).catch(() => undefined)
      : Promise.resolve();
  event.waitUntil(
    setBadge.then(() => self.registration.showNotification(title, {
      body: data.body || "",
      icon: data.icon || "/icons/icon-192.png",
      badge: data.badge || "/icons/notification-badge.png",
      image: data.image,
      tag: data.tag,
      renotify: Boolean(data.tag && data.renotify),
      actions: Array.isArray(data.actions)
        ? data.actions.slice(0, 2).map((a) => ({ action: a.action, title: a.title }))
        : [],
      vibrate: [12, 60, 12],
      timestamp: Date.now(),
      data: {
        url: data.url || "/notifications",
        // Buttons with their own destination (ดูโปรไฟล์, ปิดแจ้งเตือนแนะนำ…).
        actionUrls: Object.fromEntries(
          (Array.isArray(data.actions) ? data.actions : []).filter((a) => a.url).map((a) => [a.action, a.url]),
        ),
      },
    })),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const href = (event.action && data.actionUrls && data.actionUrls[event.action]) || data.url || "/notifications";
  const target = new URL(href, self.location.origin);
  if (target.origin !== self.location.origin) return;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      const open = clientList.find((client) => new URL(client.url).origin === self.location.origin);
      if (open) {
        return open.focus().then((client) => (client && "navigate" in client ? client.navigate(target.href) : null));
      }
      return self.clients.openWindow(target.href);
    }),
  );
});
