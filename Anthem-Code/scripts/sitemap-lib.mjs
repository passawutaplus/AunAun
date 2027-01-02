/** Pure helpers for sitemap generation — shared by CLI and unit tests. */
import { JOURNAL_ARTICLES } from "../src/data/journal/articles.js";
import { isTestHandle } from "../src/data/testAccounts.js";

export { isTestHandle };

/**
 * Demo / test data must never reach Google: seed UUIDs (00000000-0000-0000-…) here,
 * test accounts in src/data/testAccounts.js.
 */
export function isTestId(id) {
  return typeof id === "string" && /^00000000-0000-0000-/.test(id);
}

/**
 * Whether an event is over in Thailand: its last day is before today. Its page stays online, only the
 * sitemap drops it. No dates: kept. The sitemap is rebuilt on every deploy.
 */
export function isEndedEvent(e, now = new Date()) {
  const last = String(e?.ends_on || e?.starts_on || "").slice(0, 10);
  if (!last) return false;
  return last < new Date(now.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
}

/**
 * Public static routes that are indexable under launch-minimal.
 * Do not list launch-hidden paths (/advertise, /community, /s/*, …).
 */
export const FORUM_CATEGORY_SLUGS = ["announcements", "help", "bug", "idea", "feedback"];

export const STATIC_PATHS = [
  { loc: "/", priority: "1.0", changefreq: "daily", group: "static" },
  { loc: "/forum", priority: "0.85", changefreq: "daily", group: "static" },
  ...FORUM_CATEGORY_SLUGS.map((slug) => ({
    loc: `/forum/c/${slug}`,
    priority: "0.7",
    changefreq: "daily",
    group: "static",
  })),
  { loc: "/legal/privacy", priority: "0.3", changefreq: "monthly", group: "static" },
  { loc: "/legal/terms", priority: "0.3", changefreq: "monthly", group: "static" },
  { loc: "/legal/payment-refund", priority: "0.35", changefreq: "monthly", group: "static" },
  { loc: "/legal/service-agreement", priority: "0.35", changefreq: "monthly", group: "static" },
  { loc: "/legal/cookies", priority: "0.2", changefreq: "monthly", group: "static" },
  { loc: "/legal/rights", priority: "0.2", changefreq: "monthly", group: "static" },
  { loc: "/legal/ip", priority: "0.3", changefreq: "monthly", group: "static" },
  { loc: "/legal/community", priority: "0.4", changefreq: "monthly", group: "static" },
  { loc: "/legal/copyright-report", priority: "0.2", changefreq: "monthly", group: "static" },
];

/** Event categories (DB id → URL segment: "_" becomes "-"). */
export const EVENT_CATEGORIES = ["open_call", "exhibition", "workshop", "talk_forum", "art_fair", "meetup"];

/** Journal's article list is a category page in Exhibition mode. */
export const JOURNAL_LIST_PATH = "/exhibition/category/journal";

export function eventCategorySlug(cat) {
  return String(cat).replace(/_/g, "-");
}

/** Public path of one event: slug when set (URL-encoded, may be Thai), else the uuid. */
export function eventPath(e) {
  const key = e?.slug ? encodeURIComponent(String(e.slug)) : e?.id;
  return `/exhibition/${key}`;
}

/** Seed studio slugs — only included when full-product sitemap mode is on. */
export const STUDIO_SLUGS = [
  "doi-studio",
  "lotus-lab",
  "mango-pixel",
  "inkwell-co",
  "frame-field",
  "sundaze-crafts",
  "soundwave-bkk",
  "pixel-garden",
  "yim-studio",
  "talay-creative",
];

/**
 * New design (VITE_REDESIGN=true): URLs it cuts (404) or moves elsewhere (redirect) stay out of the sitemap.
 * Same decisions as Anthem-Code/src/redesign/routes.ts (step 14). The Journal list keeps its old URL.
 */
export const REDESIGN_DROPPED_PATHS = [
  /^\/forum(\/|$)/,
  /^\/exhibition\/?$/,
  /^\/exhibition\/category\/(?!journal\/?$)/,
  /^\/(service|object|hiring|jobs|s|advertise|community|research)(\/|$)/,
];

/** New design: public pages it adds (Help Center, Get in Touch). */
export const REDESIGN_STATIC_PATHS = [
  { loc: "/help", priority: "0.5", changefreq: "monthly", group: "static" },
  { loc: "/learn", priority: "0.5", changefreq: "monthly", group: "static" },
];

/** Routes that must never appear in the public sitemap. */
export const EXCLUDED_PATHS = [
  "/admin",
  "/auth",
  "/chat",
  "/settings",
  "/notifications",
  "/portfolio/manage",
  "/portfolio/saved",
  "/dashboard",
  "/earnings",
  "/verify",
  "/referrals",
  "/contracts",
  "/inspire",
  "/collections",
  "/api",
  "/reset-password",
  "/forum/admin",
  "/forum/new",
  "/forum/search",
  "/forum/me",
];

/** Catalog project IDs present in seed (0x00–0x45). */
export const CATALOG_PROJECT_COUNT = 70;
/** Catalog profile IDs present in seed (a000–a01f). */
export const CATALOG_PROFILE_COUNT = 32;

export function catalogUid(i) {
  const hex = i.toString(16).padStart(2, "0");
  return `00000000-0000-0000-0000-00000000a0${hex}`;
}

export function catalogProjectId(i) {
  const hex = i.toString(16).padStart(2, "0");
  return `00000000-0000-0000-0002-0000000000${hex}`;
}

/**
 * @param {{
 *   fullProduct?: boolean,
 *   hiringBoard?: boolean,
 *   redesign?: boolean,
 *   projectIds?: string[],
 *   profileUserIds?: string[],
 *   vanityHandles?: string[],
 *   seriesIds?: string[],
 *   jobIds?: string[],
 *   serviceIds?: string[],
 *   objectIds?: string[],
 *   explorePaths?: string[],
 *   events?: { id: string, slug?: string | null, updated_at?: string | null, starts_on?: string | null, ends_on?: string | null }[],
 *   images?: { loc: string, imageLoc: string, title?: string }[],
 * }} [opts]
 */
export function buildSitemapUrls(opts = {}) {
  const fullProduct = opts.fullProduct === true;
  const hiringBoard = opts.hiringBoard === true;
  const redesign = opts.redesign === true;
  // Seed catalog is only a local/demo fallback; production passes useSeedCatalog:false.
  const useSeed = opts.useSeedCatalog !== false;
  const projectIds =
    opts.projectIds?.length > 0
      ? opts.projectIds.filter((id) => !isTestId(id))
      : useSeed
        ? Array.from({ length: CATALOG_PROJECT_COUNT }, (_, i) => catalogProjectId(i))
        : [];
  const profileUserIds =
    opts.profileUserIds?.length > 0
      ? opts.profileUserIds.filter((id) => !isTestId(id))
      : useSeed
        ? Array.from({ length: CATALOG_PROFILE_COUNT }, (_, i) => catalogUid(i))
        : [];
  const vanityHandles = (opts.vanityHandles || []).filter((h) => h && !isTestHandle(h));
  const seriesIds = opts.seriesIds || [];
  const collectionIds = opts.collectionIds || [];
  const serviceIds = opts.serviceIds || [];
  const objectIds = opts.objectIds || [];
  const jobIds = hiringBoard ? opts.jobIds || [] : [];
  const explorePaths = opts.explorePaths || [];
  const events = (opts.events || []).filter((e) => e && (e.slug || e.id) && !isEndedEvent(e));

  const staticPaths = STATIC_PATHS.map((p) => ({ ...p }));
  if (hiringBoard) {
    staticPaths.splice(1, 0, { loc: "/hiring", priority: "0.9", changefreq: "daily", group: "static" });
  }
  if (fullProduct) {
    staticPaths.splice(
      hiringBoard ? 2 : 1,
      0,
      { loc: "/advertise", priority: "0.7", changefreq: "weekly", group: "static" },
      { loc: "/community", priority: "0.8", changefreq: "daily", group: "static" },
      { loc: "/research", priority: "0.5", changefreq: "weekly", group: "static" },
    );
  }
  if (redesign) staticPaths.push(...REDESIGN_STATIC_PATHS.map((p) => ({ ...p })));

  const urls = [
    ...staticPaths,
    { loc: JOURNAL_LIST_PATH, priority: "0.8", changefreq: "weekly", group: "journal" },
    ...JOURNAL_ARTICLES.map((a) => ({
      loc: `/journal/${a.slug}`,
      priority: "0.8",
      changefreq: "monthly",
      group: "journal",
      lastmod: toLastmod(a.dateModified),
    })),
    ...projectIds.map((id) => ({
      loc: `/showcase/${id}`,
      priority: "0.8",
      changefreq: "weekly",
      group: "projects",
    })),
    ...profileUserIds.map((id) => ({
      loc: `/u/${id}`,
      priority: "0.7",
      changefreq: "weekly",
      group: "profiles",
    })),
    ...vanityHandles.map((handle) => ({
      loc: `/@${String(handle).replace(/^@/, "")}`,
      priority: "0.75",
      changefreq: "weekly",
      group: "profiles",
    })),
    ...seriesIds.map((id) => ({
      loc: `/series/${id}`,
      priority: "0.65",
      changefreq: "weekly",
      group: "series",
    })),
    ...collectionIds.map((id) => ({
      loc: `/collections/${id}`,
      priority: "0.6",
      changefreq: "weekly",
      group: "collections",
    })),
    ...serviceIds.map((id) => ({
      loc: `/service/${id}`,
      priority: "0.7",
      changefreq: "weekly",
      group: "packages",
    })),
    ...objectIds.map((id) => ({
      loc: `/object/${id}`,
      priority: "0.7",
      changefreq: "weekly",
      group: "objects",
    })),
    ...explorePaths.map((loc) => ({
      loc,
      priority: "0.6",
      changefreq: "weekly",
      group: "explore",
    })),
    { loc: "/exhibition", priority: "0.8", changefreq: "daily", group: "events" },
    ...EVENT_CATEGORIES.map((cat) => ({
      loc: `/exhibition/category/${eventCategorySlug(cat)}`,
      priority: "0.6",
      changefreq: "daily",
      group: "events",
    })),
    ...events.map((e) => ({
      loc: eventPath(e),
      priority: "0.7",
      changefreq: "weekly",
      group: "events",
      ...(e.updated_at ? { lastmod: toLastmod(e.updated_at) } : {}),
    })),
    ...jobIds.map((id) => ({
      loc: `/hiring/${id}`,
      priority: "0.7",
      changefreq: "daily",
      group: "jobs",
    })),
  ];

  if (fullProduct) {
    urls.push(
      ...STUDIO_SLUGS.map((slug) => ({
        loc: `/s/${slug}`,
        priority: "0.6",
        changefreq: "weekly",
        group: "studios",
      })),
    );
  }

  // "/collections" is excluded as a list page; individual public collections are listed on purpose.
  return urls.filter(
    (u) =>
      (u.group === "collections" ||
        !EXCLUDED_PATHS.some((ex) => u.loc === ex || u.loc.startsWith(`${ex}/`))) &&
      !(redesign && REDESIGN_DROPPED_PATHS.some((re) => re.test(u.loc))),
  );
}

function urlsetXml(normalizedBase, urls, { images = [] } = {}) {
  const imageByLoc = new Map(images.map((img) => [img.loc, img]));
  return `<?xml version="1.0" encoding="UTF-8"?>
<!-- Generated by scripts/generate-sitemap.mjs — run: npm run sitemap:gen -->
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${urls
  .map((u) => {
    const img = imageByLoc.get(u.loc);
    const imageBlock = img
      ? `
    <image:image>
      <image:loc>${escapeXml(img.imageLoc)}</image:loc>
      ${img.title ? `<image:title>${escapeXml(img.title)}</image:title>` : ""}
    </image:image>`
      : "";
    const lastmod = u.lastmod ? `
    <lastmod>${escapeXml(u.lastmod)}</lastmod>` : "";
    return `  <url>
    <loc>${escapeXml(normalizedBase + u.loc)}</loc>${lastmod}
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>${imageBlock}
  </url>`;
  })
  .join("\n")}
</urlset>
`;
}

/** W3C datetime for <lastmod>; null when unparsable. */
function toLastmod(v) {
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function escapeXml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function buildSitemapXml(base, opts = {}) {
  const normalizedBase = base.replace(/\/$/, "");
  const urls = buildSitemapUrls(opts);
  return urlsetXml(normalizedBase, urls, { images: opts.images || [] });
}

/** Split urls into type-specific sitemaps + index. */
export function buildSitemapBundles(base, opts = {}) {
  const normalizedBase = base.replace(/\/$/, "");
  const urls = buildSitemapUrls(opts);
  const groups = {
    static: urls.filter((u) => u.group === "static"),
    projects: urls.filter((u) => u.group === "projects"),
    profiles: urls.filter((u) => u.group === "profiles"),
    series: urls.filter((u) => u.group === "series"),
    collections: urls.filter((u) => u.group === "collections"),
    packages: urls.filter((u) => u.group === "packages"),
    objects: urls.filter((u) => u.group === "objects"),
    explore: urls.filter((u) => u.group === "explore"),
    jobs: urls.filter((u) => u.group === "jobs"),
    events: urls.filter((u) => u.group === "events"),
    journal: urls.filter((u) => u.group === "journal"),
    studios: urls.filter((u) => u.group === "studios"),
  };

  const files = {};
  const indexEntries = [];

  for (const [name, list] of Object.entries(groups)) {
    if (list.length === 0) continue;
    const filename = `sitemap-${name}.xml`;
    files[filename] = urlsetXml(normalizedBase, list, {
      images: (opts.images || []).filter((img) => list.some((u) => u.loc === img.loc)),
    });
    indexEntries.push(filename);
  }

  // Combined sitemap for backward compatibility
  files["sitemap.xml"] = urlsetXml(normalizedBase, urls, { images: opts.images || [] });

  files["sitemap-index.xml"] = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Generated by scripts/generate-sitemap.mjs -->
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${indexEntries
  .map(
    (f) => `  <sitemap>
    <loc>${normalizedBase}/${f}</loc>
  </sitemap>`,
  )
  .join("\n")}
</sitemapindex>
`;

  return { files, urlCount: urls.length, indexEntries };
}
