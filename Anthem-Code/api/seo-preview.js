/**
 * Bot-friendly HTML shell with correct meta for public deep links.
 * Used by middleware when User-Agent looks like a crawler / social preview bot.
 *
 * GET /api/seo-preview?path=/showcase/...|/jobs/...|/@user|/u/...|/
 */
import { JOURNAL_ARTICLES, JOURNAL_CATEGORIES, getJournalArticle } from "../src/data/journal/articles.js";
import { JOURNAL_CONTENT } from "../src/data/journal/content/index.js";
import { isTestProfile } from "../src/data/testAccounts.js";

const BOT_CACHE_SECONDS = 3600; // crawlers only; titles/covers rarely change within an hour (was 300 s)

function siteBase(req) {
  const env = process.env.VITE_SITE_URL || process.env.SITE_URL || "";
  if (env) return env.replace(/\/$/, "");
  const host = req.headers["x-forwarded-host"] || req.headers.host || "samecor.com";
  const proto = req.headers["x-forwarded-proto"] || "https";
  return `${proto}://${host}`.replace(/\/$/, "");
}

function escapeHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const SUPABASE_PUBLIC_IMAGE =
  /^https:\/\/zkflkpbmbozrchqncpzi\.supabase\.co\/storage\/v1\/object\/public\/[^?#]+\.(?:jpe?g|png|webp|avif)$/i;

/**
 * Link previews (LINE, Facebook, X…) download og:image every time a page is shared. Send them a
 * 1200 px copy from Vercel Image Optimization (vercel.json "images") instead of the full Supabase
 * original, which counted against the Supabase Free plan's 5 GB egress.
 */
export function socialPreviewImage(image, pageUrl) {
  if (!image || !SUPABASE_PUBLIC_IMAGE.test(image)) return image;
  try {
    const origin = new URL(pageUrl).origin;
    return `${origin}/_vercel/image?url=${encodeURIComponent(image)}&w=1200&q=80`;
  } catch {
    return image;
  }
}

function shell({ title, description, url, image: rawImage, noindex, jsonLd, type, bodyHtml, published, modified }) {
  const image = socialPreviewImage(rawImage, url);
  const robots = noindex ? "noindex, nofollow" : "index, follow";
  const ogType = type || "website";
  const ld = jsonLd
    ? `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, "\\u003c")}</script>`
    : "";
  return `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <meta name="robots" content="${robots}" />
  <link rel="canonical" href="${escapeHtml(url)}" />
  <meta property="og:site_name" content="SAMECOR" />
  <meta property="og:title" content="${escapeHtml(title)}" />
  <meta property="og:description" content="${escapeHtml(description)}" />
  <meta property="og:url" content="${escapeHtml(url)}" />
  <meta property="og:image" content="${escapeHtml(image)}" />
  <meta property="og:image:alt" content="${escapeHtml(title)}" />
  <meta property="og:type" content="${escapeHtml(ogType)}" />
  <meta property="og:locale" content="th_TH" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(title)}" />
  <meta name="twitter:description" content="${escapeHtml(description)}" />
  <meta name="twitter:image" content="${escapeHtml(image)}" />
  <meta name="twitter:image:alt" content="${escapeHtml(title)}" />
  ${published ? `<meta property="article:published_time" content="${escapeHtml(published)}" />` : ""}
  ${modified ? `<meta property="article:modified_time" content="${escapeHtml(modified)}" />` : ""}
  ${ld}
</head>
<body>
  <main>
    ${bodyHtml || `<h1>${escapeHtml(title)}</h1>
    <p>${escapeHtml(description)}</p>
    <p><a href="${escapeHtml(url)}">เปิดใน SAMECOR</a></p>`}
  </main>
</body>
</html>`;
}

async function fetchJson(url, headers) {
  const res = await fetch(url, { headers });
  if (!res.ok) return null;
  return res.json();
}

/** Paths we intentionally serve as public shells (bots get 200). */
/**
 * New design (VITE_REDESIGN=true): URLs it cuts show its 404 to people, so bots get a 404 + noindex too.
 * Same decisions as Anthem-Code/src/redesign/routes.ts (step 14); tested against its route table.
 */
const REDESIGN_CUT_PATHS = [
  /^\/(forum|jobs|hiring|org|advertise|ads|research|upgrade|changelog|drill|founding|s|studio|community|service|object|earnings|referrals|contracts|verify|hire|hire-requests|collab-requests)(\/|$)/i,
  // Explore has tool and tag pages only.
  /^\/explore\/(?!(tool|tag)\/[^/]+\/?$)/i,
];

export function isRedesignCutPath(pathname, env = process.env) {
  return env.VITE_REDESIGN === "true" && REDESIGN_CUT_PATHS.some((re) => re.test(pathname));
}

export function isKnownPublicPath(pathname) {
  if (pathname === "/") return true;
  if (
    /^\/(jobs|advertise|research|upgrade|learn|auth|forum|help|explore|collections|inspire|series|s|error|exhibition|hiring|journal)(\/|$)/i.test(
      pathname,
    )
  ) {
    return true;
  }
  if (/^\/legal(\/|$)/i.test(pathname)) return true;
  if (/^\/(?:showcase|project)\/[0-9a-f-]{36}$/i.test(pathname)) return true;
  if (/^\/jobs\/[0-9a-f-]{36}$/i.test(pathname)) return true;
  if (/^\/@[a-z0-9_.]{2,}$/i.test(pathname)) return true;
  if (/^\/u\/[0-9a-f-]{36}$/i.test(pathname)) return true;
  if (/^\/series\/[0-9a-f-]{36}$/i.test(pathname)) return true;
  if (/^\/service\/[0-9a-f-]{36}$/i.test(pathname)) return true;
  if (/^\/object\/[0-9a-f-]{36}$/i.test(pathname)) return true;
  return false;
}

// ---------- Journal (/journal) ----------

/** เนื้อบทความเป็น HTML ล้วน ให้บอทที่ไม่รัน JavaScript อ่านเนื้อหาครบ */
function journalBodyHtml(a, base) {
  const parts = a.body.map((b) => {
    if (b.h) return `<h2>${escapeHtml(b.h)}</h2>`;
    if (b.p) return `<p>${escapeHtml(b.p)}</p>`;
    if (b.ul) return `<ul>${b.ul.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul>`;
    if (b.quote) return `<blockquote>${escapeHtml(b.quote)}</blockquote>`;
    if (b.img || b.graphic) {
      const f = b.img || b.graphic;
      const cap = [f.caption, f.credit].filter(Boolean).map(escapeHtml).join(" · ");
      return `<figure><img src="${escapeHtml(base + f.src)}" alt="${escapeHtml(f.alt)}" loading="lazy" />${cap ? `<figcaption>${cap}</figcaption>` : ""}</figure>`;
    }
    return "";
  });
  return `<article>
    <p>${escapeHtml(JOURNAL_CATEGORIES[a.category].label)}</p>
    <p>${escapeHtml(a.titleEn)}</p>
    <h1>${escapeHtml(a.title)}</h1>
    <p>${escapeHtml(a.description)}</p>
    <img src="${escapeHtml(base + a.image.src)}" alt="${escapeHtml(a.image.alt)}" />
    ${parts.join("\n    ")}
    ${journalSourcesHtml(a)}
    ${journalRelatedHtml(a, base)}
    <p><a href="${escapeHtml(base)}/exhibition/category/journal">Journal</a></p>
  </article>`;
}

/** Link every article to 4 others (same category first) so bots can walk the Journal without JavaScript. */
function journalRelatedHtml(a, base) {
  const others = [...JOURNAL_ARTICLES]
    .sort((x, y) => new Date(y.datePublished) - new Date(x.datePublished))
    .filter((x) => x.slug !== a.slug);
  const picks = [...others.filter((x) => x.category === a.category), ...others.filter((x) => x.category !== a.category)].slice(0, 4);
  if (!picks.length) return "";
  return `<section><h2>More stories / บทความอื่น</h2><ul>${picks
    .map((x) => `<li><a href="${escapeHtml(base)}/journal/${escapeHtml(x.slug)}">${escapeHtml(x.title)}</a></li>`)
    .join("")}</ul></section>`;
}

function journalSourcesHtml(a) {
  if (!a.sources?.length) return "";
  const items = a.sources
    .map(
      (s) =>
        `<li><a href="${escapeHtml(s.url)}" rel="noopener">${escapeHtml(s.title)}</a> — ${escapeHtml(s.publisher)}</li>`,
    )
    .join("");
  return `<section><h2>Sources / แหล่งอ้างอิง</h2><ol>${items}</ol></section>`;
}

/** /journal และ /journal/<slug> ไม่ต้องใช้ฐานข้อมูล */
function resolveJournal(pathname, base, defaultMeta) {
  // The Journal list lives in Exhibition mode as a category; /journal itself redirects there.
  const m = /^\/exhibition\/category\/journal\/?$/i.test(pathname)
    ? [pathname, undefined]
    : pathname.match(/^\/journal(?:\/([^/]+))?\/?$/i);
  if (!m) return null;
  const org = { "@type": "Organization", name: "SAMECOR", url: `${base}/` };
  if (!m[1]) {
    const url = `${base}/exhibition/category/journal`;
    const title = "Journal — เรื่องราวด้านดีไซน์ ผู้คน และศิลปะ | SAMECOR";
    const description =
      "บทความจากทีม SAMECOR เกี่ยวกับดีไซน์ ครีเอเตอร์ และศิลปะ เขียนให้คนทำงานสร้างสรรค์อ่านแล้วเอาไปใช้ต่อได้ทันที";
    const sorted = [...JOURNAL_ARTICLES].sort((a, b) => new Date(b.datePublished) - new Date(a.datePublished));
    return {
      ...defaultMeta,
      title,
      description,
      url,
      image: sorted[0] ? `${base}${sorted[0].image.src}` : defaultMeta.image,
      bodyHtml: `<h1>Journal</h1><p>${escapeHtml(description)}</p><ul>${sorted
        .map(
          (a) =>
            `<li><a href="${escapeHtml(base)}/journal/${escapeHtml(a.slug)}">${escapeHtml(a.title)}</a> — ${escapeHtml(a.description)}</li>`,
        )
        .join("")}</ul>`,
      jsonLd: {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: title,
        description,
        url,
        inLanguage: "th",
        isPartOf: { "@type": "WebSite", name: "SAMECOR", url: `${base}/` },
        mainEntity: {
          "@type": "ItemList",
          itemListElement: sorted.map((a, i) => ({
            "@type": "ListItem",
            position: i + 1,
            url: `${base}/journal/${a.slug}`,
            name: a.title,
          })),
        },
      },
    };
  }
  let slug = m[1];
  try {
    slug = decodeURIComponent(slug);
  } catch {
    /* keep raw */
  }
  const meta = getJournalArticle(slug);
  const a = meta && { body: [], sources: [], ...meta, ...JOURNAL_CONTENT[slug] };
  if (!a) {
    return { ...defaultMeta, noindex: true, title: "ไม่พบบทความ | SAMECOR", status: 404, jsonLd: null };
  }
  const url = `${base}/journal/${a.slug}`;
  const image = `${base}${a.image.src}`;
  return {
    ...defaultMeta,
    title: `${a.title} | SAMECOR`,
    description: a.description,
    url,
    image,
    type: "article",
    published: a.datePublished,
    modified: a.dateModified,
    bodyHtml: journalBodyHtml(a, base),
    jsonLd: {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "Article",
          headline: a.title,
          alternativeHeadline: a.titleEn,
          description: a.description,
          image: [image],
          datePublished: a.datePublished,
          dateModified: a.dateModified,
          inLanguage: "th",
          articleSection: JOURNAL_CATEGORIES[a.category].label,
          keywords: a.tags.join(", "),
          citation: (a.sources || []).map((s) => ({
            "@type": "CreativeWork",
            name: s.title,
            url: s.url,
            publisher: { "@type": "Organization", name: s.publisher },
          })),
          mainEntityOfPage: { "@type": "WebPage", "@id": url },
          author: org,
          publisher: { ...org, logo: { "@type": "ImageObject", url: `${base}/icons/icon-512.png` } },
        },
        {
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "SAMECOR", item: `${base}/` },
            { "@type": "ListItem", position: 2, name: "Journal", item: `${base}/exhibition/category/journal` },
            { "@type": "ListItem", position: 3, name: a.title, item: url },
          ],
        },
      ],
    },
  };
}

// ---------- Text pages (/learn, /help, /legal/…) ----------

/** Own title + description, so these pages do not look like copies of the home page. Same words as the pages. */
const TEXT_PAGES = {
  "/learn": {
    title: "รู้จัก SAMECOR พื้นที่โชว์ผลงานของครีเอเตอร์ไทย",
    description:
      "SAMECOR คือพื้นที่โชว์ผลงานของครีเอเตอร์ไทย ลงงาน สร้างโปรไฟล์ ติดตามคนทำงานสร้างสรรค์ และค้นหานิทรรศการกับเวิร์กช็อปได้ในที่เดียว",
  },
  "/help": { title: "Help Center", description: "คำถามที่พบบ่อยและวิธีใช้ SAMECOR ตั้งแต่ลงงาน จัดโปรไฟล์ ไปจนถึงอีเว้นท์" },
  "/legal/terms": { title: "ข้อกำหนดการใช้งาน" },
  "/legal/privacy": { title: "นโยบายความเป็นส่วนตัว" },
  "/legal/cookies": { title: "นโยบายคุกกี้" },
  "/legal/rights": { title: "สิทธิของเจ้าของข้อมูล (PDPA)" },
  "/legal/ip": { title: "ลิขสิทธิ์และการใช้งานผลงาน" },
  "/legal/community": { title: "กฎชุมชนและการดูแลความปลอดภัย" },
  "/legal/copyright-report": { title: "แจ้งละเมิดลิขสิทธิ์" },
  "/legal/payment-refund": { title: "นโยบายการชำระเงินและการคืนเงิน" },
  "/legal/service-agreement": { title: "ข้อตกลงการให้บริการ/การจ้างงาน" },
};

export function resolveTextPage(pathname, base, defaultMeta) {
  const path = pathname.toLowerCase().replace(/\/$/, "");
  const page = Object.hasOwn(TEXT_PAGES, path) ? TEXT_PAGES[path] : null;
  if (!page) return null;
  return {
    ...defaultMeta,
    title: `${page.title} | SAMECOR`,
    description: page.description || `${page.title} ของ SAMECOR`,
    url: `${base}${path}`,
  };
}

// ---------- Events (/exhibition) ----------

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const EVENT_COLS =
  "id,title,category,starts_on,ends_on,time_note,location_name,location_note,address,area,lat,lng,description,organizer_name,website_url,ticket_url,registration_url,fee_type,fee_note,cover_url,gallery_urls,parent_id";

/** URL segment → DB category, with SEO title/description (Thai + English). */
const EVENT_CATEGORY_PAGES = {
  exhibition: {
    id: "exhibition",
    title: "Exhibition — นิทรรศการศิลปะและดีไซน์",
    description:
      "รวมนิทรรศการศิลปะ ภาพถ่าย และดีไซน์ที่กำลังจัดและกำลังจะมา ทั้งในกรุงเทพฯ และทั่วไทย — วันเวลา สถานที่ และค่าเข้าชมครบในที่เดียว",
  },
  workshop: {
    id: "workshop",
    title: "Workshop — เวิร์กช็อปศิลปะ ดีไซน์ และงานคราฟต์",
    description:
      "เวิร์กช็อปสำหรับครีเอเตอร์ ตั้งแต่วาดภาพ ภาพพิมพ์ เซรามิก ไปจนถึงดีไซน์และงานคราฟต์ — ดูรอบ ค่าเรียน และลิงก์สมัครได้ทันที",
  },
  "art-fair": {
    id: "art_fair",
    title: "Art Fair — อาร์ตแฟร์และตลาดงานศิลปะ",
    description:
      "อาร์ตแฟร์ ตลาดงานศิลปะ และบุ๊กแฟร์สายสร้างสรรค์ในไทย — พบศิลปิน แกลเลอรี และผลงานที่ซื้อกลับบ้านได้",
  },
  "talk-forum": {
    id: "talk_forum",
    title: "Talk — ทอล์กและเสวนาสายสร้างสรรค์",
    description:
      "ทอล์ก เสวนา และฟอรัมด้านศิลปะ ดีไซน์ และอุตสาหกรรมสร้างสรรค์ — ฟังมุมมองจากคนทำงานจริง พร้อมรายละเอียดการลงทะเบียน",
  },
  "open-call": {
    id: "open_call",
    title: "Open Call — งานเปิดรับผลงานศิลปะและดีไซน์",
    description:
      "รวม Open Call ประกวด ทุน และโครงการเปิดรับผลงานศิลปะและดีไซน์ — เช็กเงื่อนไข เดดไลน์ และลิงก์ส่งผลงาน",
  },
  meetup: {
    id: "meetup",
    title: "Meetup — นัดพบของคนทำงานสร้างสรรค์",
    description:
      "มีตอัปและนัดพบของครีเอเตอร์ในไทย — วาดรูปด้วยกัน พูดคุย แลกเปลี่ยน และทำความรู้จักกัน เช็กวันเวลาและสถานที่ได้ที่ SAMECOR",
  },
};

function absUrl(raw, base) {
  if (!raw || typeof raw !== "string") return null;
  return raw.startsWith("http") ? raw : `${base}${raw.startsWith("/") ? "" : "/"}${raw}`;
}

function eventPathOf(e) {
  return `/exhibition/${e.slug ? encodeURIComponent(e.slug) : e.id}`;
}

function plainText(s) {
  return String(s || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*_#>`~]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function eventImages(e, base) {
  const list = [e.cover_url, ...(Array.isArray(e.gallery_urls) ? e.gallery_urls : [])]
    .map((u) => absUrl(u, base))
    .filter(Boolean);
  return [...new Set(list)];
}

/**
 * Fetch published events. The slug column may not exist yet (migration not applied):
 * PostgREST answers 400 — retry without it. A slug filter can't match then → null.
 */
async function fetchEventRows(rest, headers, cols, filter, { needsSlug = false } = {}) {
  const url = (c) => `${rest}/events?select=${c}&status=eq.published&${filter}`;
  let res = await fetch(url(`${cols},slug`), { headers });
  if (res.status === 400) {
    if (needsSlug) return null;
    res = await fetch(url(cols), { headers });
  }
  if (!res.ok) return null;
  return res.json();
}

function eventPlace(e) {
  const place = {
    "@type": "Place",
    name: e.location_name || e.title || undefined,
    address: {
      "@type": "PostalAddress",
      streetAddress: e.address || e.location_note || e.location_name || undefined,
      addressLocality: e.area || undefined,
      addressCountry: "TH",
    },
  };
  const lat = Number(e.lat);
  const lng = Number(e.lng);
  if (e.lat != null && e.lng != null && Number.isFinite(lat) && Number.isFinite(lng)) {
    place.geo = { "@type": "GeoCoordinates", latitude: lat, longitude: lng };
  }
  return place;
}

function isOnlineEvent(e) {
  return /ออนไลน์|online/i.test(String(e.location_name || ""));
}

function eventOffers(e, pageUrl) {
  if (e.fee_type === "free") {
    return {
      "@type": "Offer",
      price: 0,
      priceCurrency: "THB",
      availability: "https://schema.org/InStock",
      url: e.registration_url || e.website_url || pageUrl,
    };
  }
  if (e.fee_type === "paid") {
    const m = String(e.fee_note || "").match(/\d[\d,]*(?:\.\d+)?/);
    const price = m ? Number(m[0].replace(/,/g, "")) : NaN;
    return {
      "@type": "Offer",
      ...(Number.isFinite(price) ? { price } : {}),
      priceCurrency: "THB",
      availability: "https://schema.org/InStock",
      url: e.ticket_url || e.registration_url || e.website_url || pageUrl,
    };
  }
  return undefined;
}

/** schema.org Event per Google's event structured-data guidelines. */
function buildEventJsonLd(e, { base, url, images, parent, venues }) {
  const online = isOnlineEvent(e);
  const desc = plainText(e.description).slice(0, 300);
  const ld = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: e.title,
    description: desc || undefined,
    startDate: e.starts_on || undefined,
    endDate: e.ends_on || e.starts_on || undefined,
    // Past events stay "scheduled" — Google asks not to mark them cancelled.
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: online
      ? "https://schema.org/OnlineEventAttendanceMode"
      : "https://schema.org/OfflineEventAttendanceMode",
    location: online
      ? { "@type": "VirtualLocation", url: e.website_url || e.registration_url || url }
      : eventPlace(e),
    image: images.length ? images : undefined,
    organizer: e.organizer_name
      ? { "@type": "Organization", name: e.organizer_name, url: e.website_url || url }
      : undefined,
    offers: eventOffers(e, url),
    url,
  };
  if (parent) {
    ld.superEvent = { "@type": "Event", name: parent.title, url: `${base}${eventPathOf(parent)}` };
  }
  if (venues?.length) {
    ld.subEvent = venues.map((v) => ({
      "@type": "Event",
      name: v.location_name || v.title,
      startDate: v.starts_on || e.starts_on || undefined,
      endDate: v.ends_on || v.starts_on || e.ends_on || undefined,
      eventStatus: "https://schema.org/EventScheduled",
      location: eventPlace(v),
      url: `${base}${eventPathOf(v)}`,
    }));
  }
  return ld;
}

/** /exhibition list + /exhibition/category/<cat>; null for anything else. */
function resolveExhibitionStatic(pathname, base, defaultMeta) {
  if (/^\/exhibition\/?$/i.test(pathname)) {
    return {
      ...defaultMeta,
      title: "Exhibition & Events | SAMECOR",
      description: "นิทรรศการ เวิร์กช็อป และโอกาสสร้างสรรค์รอบตัวคุณ — คัดมาให้ครีเอเตอร์โดยทีม SAMECOR",
    };
  }
  const m = pathname.match(/^\/exhibition\/category(?:\/([^/]*))?\/?$/i);
  if (!m) return null;
  const page = EVENT_CATEGORY_PAGES[String(m[1] || "").toLowerCase()];
  if (!page) {
    return { ...defaultMeta, noindex: true, title: "ไม่พบหมวดงาน | SAMECOR", status: 404, jsonLd: null };
  }
  const url = `${base}/exhibition/category/${page.id.replace(/_/g, "-")}`;
  return {
    ...defaultMeta,
    title: `${page.title} | SAMECOR`,
    description: page.description,
    url,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: page.title,
      description: page.description,
      url,
      inLanguage: ["th", "en"],
      isPartOf: { "@type": "WebSite", name: "SAMECOR", url: `${base}/` },
      breadcrumb: {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Exhibition & Events", item: `${base}/exhibition` },
          { "@type": "ListItem", position: 2, name: page.title, item: url },
        ],
      },
    },
  };
}

async function resolveMeta(pathname, base) {
  const defaultMeta = {
    title: "SAMECOR — You Create. We Connect.",
    description: "SAMECOR เชื่อมผลงานของคุณกับคน โปรเจกต์ และโอกาสถัดไป — You Create. We Connect.",
    url: `${base}${pathname === "/" ? "/" : pathname}`,
    image: `${base}/icons/icon-512.png`,
    noindex: false,
    // Home: who SAMECOR is, for search engines and AI answers (knowledge panel, sitelinks search).
    jsonLd:
      pathname === "/"
        ? [
            {
              "@context": "https://schema.org",
              "@type": "Organization",
              name: "SAMECOR",
              url: `${base}/`,
              logo: `${base}/icons/icon-512.png`,
              email: "support@samecor.com",
            },
            {
              "@context": "https://schema.org",
              "@type": "WebSite",
              name: "SAMECOR",
              url: `${base}/`,
              inLanguage: ["th", "en"],
              potentialAction: {
                "@type": "SearchAction",
                target: `${base}/?q={search_term_string}`,
                "query-input": "required name=search_term_string",
              },
            },
          ]
        : null,
    type: "website",
    status: 200,
  };

  if (!isKnownPublicPath(pathname) || isRedesignCutPath(pathname)) {
    return {
      ...defaultMeta,
      title: "ไม่พบหน้า | SAMECOR",
      description: "หน้าที่คุณค้นหาไม่มีบน SAMECOR",
      noindex: true,
      status: 404,
    };
  }

  // Home: give crawlers real links and text (the SPA shell is empty without JavaScript).
  if (pathname === "/") {
    let works = [];
    const sUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || "";
    const sKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || "";
    if (sUrl && sKey) {
      const rows = await fetchJson(
        `${sUrl.replace(/\/$/, "")}/rest/v1/projects?select=id,title&status=eq.Published&order=created_at.desc&limit=40`,
        { apikey: sKey, Authorization: `Bearer ${sKey}`, Accept: "application/json", "Accept-Profile": "anthem", "Content-Profile": "anthem" },
      );
      works = (Array.isArray(rows) ? rows : [])
        .filter((r) => r && r.id && !/^00000000-0000-0000-/.test(r.id) && String(r.title || "").trim().length >= 3)
        .slice(0, 12);
    }
    const list = works.length
      ? `<h2>ผลงานล่าสุด</h2><ul>${works.map((w) => `<li><a href="${escapeHtml(base)}/showcase/${escapeHtml(w.id)}">${escapeHtml(w.title)}</a></li>`).join("")}</ul>`
      : "";
    const latestJournal = [...JOURNAL_ARTICLES]
      .sort((a, b) => new Date(b.datePublished) - new Date(a.datePublished))
      .slice(0, 6)
      .map((a) => `<li><a href="${escapeHtml(base)}/journal/${escapeHtml(a.slug)}">${escapeHtml(a.title)}</a></li>`)
      .join("");
    defaultMeta.image = `${base}/brand/og-image.png`;
    defaultMeta.bodyHtml = `<h1>SAMECOR — You Create. We Connect.</h1>
    <p>${escapeHtml(defaultMeta.description)}</p>
    ${list}
    <h2>Journal บทความล่าสุด</h2><ul>${latestJournal}</ul>
    <nav aria-label="หมวดหลัก"><ul>
      <li><a href="${escapeHtml(base)}/exhibition">นิทรรศการและกิจกรรมสร้างสรรค์</a></li>
      ${isRedesignCutPath("/forum") ? "" : `<li><a href="${escapeHtml(base)}/forum">ฟอรั่มชุมชน</a></li>`}
      <li><a href="${escapeHtml(base)}/journal">Journal บทความ</a></li>
      <li><a href="${escapeHtml(base)}/learn">เรียนรู้การใช้ SAMECOR</a></li>
    </ul></nav>`;
    return defaultMeta;
  }

  // Journal pages come from the data file, no database.
  const journalMeta = resolveJournal(pathname, base, defaultMeta);
  if (journalMeta) return journalMeta;

  const textMeta = resolveTextPage(pathname, base, defaultMeta);
  if (textMeta) return textMeta;

  // Event list + category pages need no database.
  const exhibitionMeta = resolveExhibitionStatic(pathname, base, defaultMeta);
  if (exhibitionMeta) return exhibitionMeta;

  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || "";
  const anonKey =
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || "";
  if (!supabaseUrl || !anonKey) return defaultMeta;

  const headers = {
    apikey: anonKey,
    Authorization: `Bearer ${anonKey}`,
    Accept: "application/json",
  };
  const anthemHeaders = {
    ...headers,
    "Accept-Profile": "anthem",
    "Content-Profile": "anthem",
  };
  const rest = `${supabaseUrl.replace(/\/$/, "")}/rest/v1`;

  const projectMatch = pathname.match(/^\/(?:showcase|project)\/([0-9a-f-]{36})$/i);
  if (projectMatch) {
    const id = projectMatch[1];
    const rows = await fetchJson(
      `${rest}/projects?select=id,title,description,cover_url,status,owner_id,created_at,tags,tools&id=eq.${id}&status=eq.Published&limit=1`,
      anthemHeaders,
    );
    const p = rows?.[0];
    if (!p) {
      return {
        ...defaultMeta,
        noindex: true,
        title: "ไม่พบผลงาน | SAMECOR",
        status: 404,
      };
    }
    const cover = p.cover_url
      ? p.cover_url.startsWith("http")
        ? p.cover_url
        : `${base}${p.cover_url.startsWith("/") ? "" : "/"}${p.cover_url}`
      : defaultMeta.image;
    const url = `${base}/showcase/${p.id}`;
    let author = null;
    let hiddenFromSearch = false;
    if (p.owner_id) {
      const owners = await fetchJson(
        `${rest}/profiles_public?select=user_id,username,display_name,public_visibility&user_id=eq.${p.owner_id}&limit=1`,
        headers,
      );
      const o = owners?.[0];
      // Settings → Privacy "ให้ค้นเจอจาก Google" off: the owner's works are not indexed either.
      if (o?.public_visibility?.search === false) hiddenFromSearch = true;
      if (o) {
        author = {
          name: o.display_name || o.username || "ครีเอเตอร์",
          url: `${base}${o.username ? `/@${o.username}` : `/u/${o.user_id}`}`,
        };
      }
    }
    const keywords = [...(Array.isArray(p.tags) ? p.tags : []), ...(Array.isArray(p.tools) ? p.tools : [])]
      .filter((k) => typeof k === "string" && k.trim())
      .slice(0, 12);
    const desc = String(p.description || "").replace(/\s+/g, " ").trim();
    const bodyHtml = `<article>
    <h1>${escapeHtml(p.title)}</h1>
    ${author ? `<p>โดย <a href="${escapeHtml(author.url)}">${escapeHtml(author.name)}</a></p>` : ""}
    ${p.cover_url ? `<img src="${escapeHtml(cover)}" alt="${escapeHtml(p.title)}" />` : ""}
    ${desc ? `<p>${escapeHtml(desc)}</p>` : ""}
    ${keywords.length ? `<p>${keywords.map((k) => escapeHtml(`#${k}`)).join(" ")}</p>` : ""}
    <p><a href="${escapeHtml(url)}">เปิดใน SAMECOR</a></p>
    </article>`;
    return {
      title: `${p.title} | SAMECOR`,
      description: (desc || p.title || "").slice(0, 160),
      url,
      image: cover,
      noindex: hiddenFromSearch,
      type: "article",
      status: 200,
      published: p.created_at || undefined,
      bodyHtml,
      jsonLd: {
        "@context": "https://schema.org",
        "@type": "CreativeWork",
        name: p.title,
        url,
        image: cover,
        ...(desc ? { description: desc.slice(0, 300) } : {}),
        ...(p.created_at ? { datePublished: p.created_at } : {}),
        ...(keywords.length ? { keywords: keywords.join(", ") } : {}),
        ...(author ? { author: { "@type": "Person", name: author.name, url: author.url } } : {}),
        publisher: { "@type": "Organization", name: "SAMECOR", url: `${base}/` },
        mainEntityOfPage: url,
      },
    };
  }

  const eventMatch = pathname.match(/^\/exhibition\/([^/]+)\/?$/i);
  if (eventMatch) {
    let key = eventMatch[1];
    try {
      key = decodeURIComponent(key);
    } catch {
      /* keep raw */
    }
    const notFound = { ...defaultMeta, noindex: true, title: "ไม่พบงาน | SAMECOR", status: 404 };
    const byId = UUID_RE.test(key);
    const rows = await fetchEventRows(
      rest,
      anthemHeaders,
      EVENT_COLS,
      byId ? `id=eq.${key}&limit=1` : `slug=eq.${encodeURIComponent(key)}&limit=1`,
      { needsSlug: !byId },
    );
    const e = rows?.[0];
    if (!e) return notFound;

    let parent = null;
    let venues = [];
    if (e.parent_id) {
      const p = await fetchEventRows(rest, anthemHeaders, "id,title", `id=eq.${e.parent_id}&limit=1`);
      parent = p?.[0] || null;
    } else {
      venues =
        (await fetchEventRows(
          rest,
          anthemHeaders,
          "id,title,starts_on,ends_on,location_name,location_note,address,area,lat,lng",
          `parent_id=eq.${e.id}&order=starts_on.asc&limit=50`,
        )) || [];
    }

    const url = `${base}${eventPathOf(e)}`;
    const images = eventImages(e, base);
    const image = images[0] || defaultMeta.image;
    const when = e.starts_on ? (e.ends_on && e.ends_on !== e.starts_on ? `${e.starts_on} – ${e.ends_on}` : e.starts_on) : "";
    const lead = [when, e.location_name].filter(Boolean).join(" · ");
    return {
      title: `${e.title} | SAMECOR`,
      description: [lead, plainText(e.description)].filter(Boolean).join(" — ").slice(0, 160),
      url,
      image,
      // Ended events stay 200 + indexable (Google: don't mark past events cancelled).
      noindex: false,
      type: "article",
      status: 200,
      jsonLd: buildEventJsonLd(e, { base, url, images, parent, venues }),
    };
  }

  // Social previews need a full image URL; stored covers are sometimes site-relative.
  const abs = (raw) => (raw ? (raw.startsWith("http") ? raw : `${base}${raw.startsWith("/") ? "" : "/"}${raw}`) : null);

  const seriesMatch = pathname.match(/^\/series\/([0-9a-f-]{36})$/i);
  if (seriesMatch) {
    const id = seriesMatch[1];
    const rows = await fetchJson(
      `${rest}/project_series?select=id,title,summary,cover_url,cover_project_id&id=eq.${id}&is_public=eq.true&limit=1`,
      anthemHeaders,
    );
    const s = rows?.[0];
    if (!s) return { ...defaultMeta, noindex: true, title: "ไม่พบซีรีส์ | SAMECOR", status: 404 };
    let cover = s.cover_url;
    if (!cover && s.cover_project_id) {
      const p = await fetchJson(
        `${rest}/projects?select=cover_url&id=eq.${s.cover_project_id}&status=eq.Published&limit=1`,
        anthemHeaders,
      );
      cover = p?.[0]?.cover_url || null;
    }
    return {
      title: `${s.title} · ซีรีส์ | SAMECOR`,
      description: (s.summary || s.title || "").slice(0, 160),
      url: `${base}/series/${s.id}`,
      image: abs(cover) || defaultMeta.image,
      noindex: false,
      type: "article",
      status: 200,
    };
  }

  const topicMatch = pathname.match(/^\/forum\/t\/([0-9a-f-]{36})$/i);
  if (topicMatch) {
    const id = topicMatch[1];
    const rows = await fetchJson(
      `${rest}/forum_topics?select=id,title,body&id=eq.${id}&moderation_state=eq.published&limit=1`,
      anthemHeaders,
    );
    const t = rows?.[0];
    if (!t) return { ...defaultMeta, noindex: true, title: "ไม่พบกระทู้ | SAMECOR", status: 404 };
    return {
      ...defaultMeta,
      title: `${t.title} · Forum | SAMECOR`,
      description: String(t.body || t.title || "").replace(/\s+/g, " ").slice(0, 160),
      url: `${base}/forum/t/${t.id}`,
      type: "article",
    };
  }

  const jobMatch = pathname.match(/^\/jobs\/([0-9a-f-]{36})$/i);
  if (jobMatch) {
    const id = jobMatch[1];
    const rows = await fetchJson(
      `${rest}/job_posts?select=id,title,description,status,cover_image_url,created_at,deadline&id=eq.${id}&limit=1`,
      anthemHeaders,
    );
    const j = rows?.[0];
    if (!j) {
      return {
        ...defaultMeta,
        noindex: true,
        title: "ไม่พบงาน | SAMECOR",
        status: 404,
      };
    }
    const open = j.status === "open";
    return {
      title: `${j.title} | SAMECOR`,
      description: (j.description || j.title || "").slice(0, 160),
      url: `${base}/jobs/${j.id}`,
      image: abs(j.cover_image_url) || defaultMeta.image,
      noindex: !open,
      status: open ? 200 : 404,
      jsonLd: open
        ? {
            "@context": "https://schema.org",
            "@type": "JobPosting",
            title: j.title,
            datePosted: j.created_at,
            validThrough: j.deadline || undefined,
            url: `${base}/jobs/${j.id}`,
          }
        : null,
    };
  }

  const vanityMatch = pathname.match(/^\/@([a-z0-9_.]{2,})$/i);
  const uuidMatch = pathname.match(/^\/u\/([0-9a-f-]{36})$/i);
  if (vanityMatch || uuidMatch) {
    const q = vanityMatch
      ? `username=eq.${encodeURIComponent(vanityMatch[1])}`
      : `user_id=eq.${uuidMatch[1]}`;
    const rows = await fetchJson(
      `${rest}/profiles_public?select=user_id,username,display_name,bio,avatar_url,public_visibility&${q}&limit=1`,
      headers,
    );
    const profile = rows?.[0];
    if (!profile) {
      return {
        ...defaultMeta,
        noindex: true,
        title: "ไม่พบโปรไฟล์ | SAMECOR",
        status: 404,
      };
    }
    const name = profile.display_name || profile.username || "ครีเอเตอร์";
    const path = profile.username ? `/@${profile.username}` : `/u/${profile.user_id}`;
    // Only someone who turned "ให้ค้นเจอจาก Google" off (Settings → Privacy) is kept out of search; same rule as
    // the page (src/redesign/pages/Profile.tsx). A bio hidden from the profile stays out of the preview too.
    const bio = profile.public_visibility?.bio === false ? "" : (profile.bio || "").trim();
    return {
      title: `${name} | SAMECOR`,
      description: (bio || `ดูพอร์ตโฟลิโอของ ${name} บน SAMECOR`).slice(0, 160),
      url: `${base}${path}`,
      image: profile.avatar_url || defaultMeta.image,
      noindex: profile.public_visibility?.search === false || isTestProfile(profile),
      status: 200,
      jsonLd: {
        "@context": "https://schema.org",
        "@type": "Person",
        name,
        url: `${base}${path}`,
      },
    };
  }

  const collectionMatch = pathname.match(/^\/collections\/([0-9a-f-]{36})$/i);
  if (collectionMatch) {
    const id = collectionMatch[1];
    // Anonymous reads only see public collections (RLS), so private ones fall into the 404 shell below.
    const rows = await fetchJson(
      `${rest}/collections?select=id,name,description,cover_url,item_count,owner_id&id=eq.${id}&is_public=eq.true&limit=1`,
      anthemHeaders,
    );
    const c = rows?.[0];
    if (!c) {
      return {
        ...defaultMeta,
        noindex: true,
        title: "ไม่พบคอลเลกชัน | SAMECOR",
        status: 404,
      };
    }
    const [owners, firstItems] = await Promise.all([
      fetchJson(
        `${rest}/profiles_public?select=display_name,username&user_id=eq.${c.owner_id}&limit=1`,
        headers,
      ),
      c.cover_url
        ? Promise.resolve(null)
        : fetchJson(
            `${rest}/collection_items?select=project_id&collection_id=eq.${id}&order=position.asc.nullsfirst,added_at.desc&limit=1`,
            anthemHeaders,
          ),
    ]);
    const ownerName = owners?.[0]?.display_name || owners?.[0]?.username || "ครีเอเตอร์";
    let cover = c.cover_url || "";
    if (!cover && firstItems?.[0]?.project_id) {
      const projects = await fetchJson(
        `${rest}/projects?select=cover_url&id=eq.${firstItems[0].project_id}&status=eq.Published&limit=1`,
        anthemHeaders,
      );
      cover = projects?.[0]?.cover_url || "";
    }
    const image = cover
      ? cover.startsWith("http")
        ? cover
        : `${base}${cover.startsWith("/") ? "" : "/"}${cover}`
      : defaultMeta.image;
    const url = `${base}/collections/${c.id}`;
    return {
      title: `${c.name} · คอลเลกชันโดย ${ownerName} | SAMECOR`,
      description: (c.description?.trim() || `${c.item_count} ผลงานที่คัดโดย ${ownerName} บน SAMECOR`).slice(0, 160),
      url,
      image,
      // Same bar as the sitemap (3+ works): thinner collections stay out of search, links still preview.
      noindex: !(c.item_count >= 3),
      status: 200,
      jsonLd: {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: c.name,
        url,
        image,
        author: { "@type": "Person", name: ownerName },
      },
    };
  }

  const serviceMatch = pathname.match(/^\/service\/([0-9a-f-]{36})$/i);
  if (serviceMatch) {
    const id = serviceMatch[1];
    const rows = await fetchJson(
      `${rest}/creator_services?select=id,title,summary,cover_url,gallery_urls,price_min_thb,price_thb,owner_id&id=eq.${id}&status=eq.Published&limit=1`,
      anthemHeaders,
    );
    const s = rows?.[0];
    if (!s) {
      return {
        ...defaultMeta,
        noindex: true,
        title: "ไม่พบแพ็กเกจ | SAMECOR",
        status: 404,
      };
    }
    const owners = await fetchJson(
      `${rest}/profiles_public?select=display_name,username&user_id=eq.${s.owner_id}&limit=1`,
      headers,
    );
    const ownerName = owners?.[0]?.display_name || owners?.[0]?.username || "ครีเอเตอร์";
    const raw = s.cover_url || s.gallery_urls?.[0] || "";
    const image = raw
      ? raw.startsWith("http")
        ? raw
        : `${base}${raw.startsWith("/") ? "" : "/"}${raw}`
      : defaultMeta.image;
    const low = Number(s.price_min_thb) || Number(s.price_thb) || 0;
    const high = Math.max(low, Number(s.price_thb) || 0);
    const priceText = low > 0 ? ` · เริ่มต้น ฿${low.toLocaleString("th-TH")}` : "";
    const url = `${base}/service/${s.id}`;
    return {
      title: `${s.title} · แพ็กเกจโดย ${ownerName} | SAMECOR`,
      description: `${(s.summary || s.title || "").trim()}${priceText}`.slice(0, 160),
      url,
      image,
      noindex: false,
      status: 200,
      jsonLd: {
        "@context": "https://schema.org",
        "@type": "Service",
        name: s.title,
        url,
        image,
        provider: { "@type": "Person", name: ownerName },
        ...(low > 0
          ? {
              offers: {
                "@type": "AggregateOffer",
                priceCurrency: "THB",
                lowPrice: low,
                highPrice: high,
              },
            }
          : {}),
      },
    };
  }

  const objectMatch = pathname.match(/^\/object\/([0-9a-f-]{36})$/i);
  if (objectMatch) {
    const id = objectMatch[1];
    const rows = await fetchJson(
      `${rest}/creator_objects?select=id,title,summary,cover_url,gallery_urls,price_thb,owner_id,fulfillment,edition,edition_label,sold_count,finishes&id=eq.${id}&status=eq.Published&limit=1`,
      anthemHeaders,
    );
    const o = rows?.[0];
    if (!o) {
      return {
        ...defaultMeta,
        noindex: true,
        title: "ไม่พบสินค้า | SAMECOR",
        status: 404,
      };
    }
    const owners = await fetchJson(
      `${rest}/profiles_public?select=display_name,username&user_id=eq.${o.owner_id}&limit=1`,
      headers,
    );
    const ownerName = owners?.[0]?.display_name || owners?.[0]?.username || "ครีเอเตอร์";
    const raw = o.cover_url || o.gallery_urls?.[0] || "";
    const image = raw
      ? raw.startsWith("http")
        ? raw
        : `${base}${raw.startsWith("/") ? "" : "/"}${raw}`
      : defaultMeta.image;
    const options = Array.isArray(o.finishes) ? o.finishes : [];
    const prices = [Number(o.price_thb) || 0, ...options.map((f) => Number(f?.price_thb) || 0)].filter((p) => p > 0);
    const low = prices.length ? Math.min(...prices) : 0;
    const high = prices.length ? Math.max(...prices) : 0;
    // Same stock rule as the shop: option stock wins, else edition total minus paid copies.
    const optionStocks = options.filter((f) => typeof f?.stock === "number");
    let left = null;
    if (optionStocks.length) left = optionStocks.reduce((sum, f) => sum + Math.max(0, f.stock), 0);
    else if (o.edition === "unique") left = Math.max(0, 1 - (Number(o.sold_count) || 0));
    else if (o.edition === "limited") {
      const m = String(o.edition_label || "").match(/(\d+)\s*$/);
      if (m) left = Math.max(0, Number(m[1]) - (Number(o.sold_count) || 0));
    }
    const availability =
      left === 0
        ? "https://schema.org/SoldOut"
        : o.fulfillment === "preorder"
          ? "https://schema.org/PreOrder"
          : "https://schema.org/InStock";
    const priceText = low > 0 ? ` · ฿${low.toLocaleString("th-TH")}` : "";
    const url = `${base}/object/${o.id}`;
    return {
      title: `${o.title} · โดย ${ownerName} | SAMECOR`,
      description: `${(o.summary || o.title || "").trim()}${priceText}`.slice(0, 160),
      url,
      image,
      noindex: false,
      status: 200,
      type: "product",
      jsonLd: {
        "@context": "https://schema.org",
        "@type": "Product",
        name: o.title,
        url,
        image,
        description: (o.summary || "").slice(0, 300) || undefined,
        brand: { "@type": "Brand", name: ownerName },
        ...(low > 0
          ? {
              offers:
                low === high
                  ? { "@type": "Offer", priceCurrency: "THB", price: low, availability, url }
                  : { "@type": "AggregateOffer", priceCurrency: "THB", lowPrice: low, highPrice: high, availability, url },
            }
          : {}),
      },
    };
  }

  const exploreMatch = pathname.match(/^\/explore\/(tool|tag)\/([^/]+)$/i);
  if (exploreMatch) {
    const kind = exploreMatch[1].toLowerCase();
    let value = exploreMatch[2];
    try {
      value = decodeURIComponent(value);
    } catch {
      /* keep raw */
    }
    value = value.replace(/^#+/, "").trim();
    const column = kind === "tool" ? "tools" : "tags";
    // Cover of the most viewed work that uses this tool / tag, so shared links look like the page.
    const rows = await fetchJson(
      `${rest}/projects?select=cover_url&status=eq.Published&${column}=cs.{${encodeURIComponent(`"${value}"`)}}&order=views.desc&limit=1`,
      anthemHeaders,
    );
    const cover = rows?.[0]?.cover_url || "";
    const image = cover ? (cover.startsWith("http") ? cover : `${base}${cover.startsWith("/") ? "" : "/"}${cover}`) : defaultMeta.image;
    const title = kind === "tool" ? `ผลงานที่ใช้ ${value} | SAMECOR` : `ผลงานแท็ก #${value} | SAMECOR`;
    return {
      ...defaultMeta,
      title,
      description:
        kind === "tool"
          ? `ค้นพบผลงานครีเอเตอร์ที่ใช้ ${value} บน SAMECOR`
          : `ค้นพบผลงานแท็ก #${value} บน SAMECOR`,
      url: `${base}${pathname}`,
      image,
    };
  }

  if (pathname.startsWith("/explore/")) {
    return {
      ...defaultMeta,
      title: `สำรวจผลงาน | SAMECOR`,
      description: "สำรวจผลงานตามเครื่องมือและแท็กบน SAMECOR",
      url: `${base}${pathname}`,
    };
  }

  return defaultMeta;
}

export default async function handler(req, res) {
  try {
    const raw = typeof req.query.path === "string" ? req.query.path : "/";
    let pathname = "/";
    try {
      pathname = raw.startsWith("http") ? new URL(raw).pathname : raw.split("?")[0];
    } catch {
      pathname = "/";
    }
    if (!pathname.startsWith("/")) pathname = `/${pathname}`;

    const base = siteBase(req);
    const meta = await resolveMeta(pathname, base);
    const html = shell(meta);
    const status = meta.status === 404 ? 404 : 200;

    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader(
      "Cache-Control",
      status === 404
        ? "public, s-maxage=60, stale-while-revalidate=300"
        : `public, s-maxage=${BOT_CACHE_SECONDS}, stale-while-revalidate=86400`,
    );
    res.status(status).send(html);
  } catch (err) {
    console.error("seo-preview error", err);
    res.status(500).send("SEO preview error");
  }
}
