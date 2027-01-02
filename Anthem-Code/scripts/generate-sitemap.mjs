#!/usr/bin/env node
/**
 * Generate public/sitemap.xml (+ type sitemaps + sitemap-index.xml).
 * Set VITE_SITE_URL or SITE_URL (default https://samecor.com)
 *
 * Optional live enrichment (recommended for production):
 *   VITE_SUPABASE_URL + VITE_SUPABASE_PUBLISHABLE_KEY
 *
 * Full-product extras (/community, studios):
 *   VITE_APLUS1_FULL_PRODUCT=true
 */
import { readFileSync, writeFileSync, existsSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { JOURNAL_ARTICLES } from "../src/data/journal/articles.js";
import { buildSitemapBundles, buildSitemapUrls, eventPath, isEndedEvent, isTestHandle, isTestId } from "./sitemap-lib.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const base = (process.env.VITE_SITE_URL || process.env.SITE_URL || "https://samecor.com").replace(
  /\/$/,
  "",
);
const fullProduct =
  (process.env.VITE_APLUS1_FULL_PRODUCT || "").toLowerCase() === "true";
const hiringBoard =
  (process.env.VITE_APLUS1_HIRING_BOARD_ENABLED || "").toLowerCase() === "true";
// New design: leave out the URLs it cuts or moves (REDESIGN_DROPPED_PATHS). Vercel runs this before
// every build (vercel.json buildCommand), so turning VITE_REDESIGN on for Production and redeploying
// writes the new sitemap; locally: VITE_REDESIGN=true npm run sitemap:gen
const redesign = (process.env.VITE_REDESIGN || "").toLowerCase() === "true";

function loadDotEnv() {
  const envPath = join(root, ".env");
  if (!existsSync(envPath)) return;
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m) continue;
    const key = m[1];
    let val = m[2].trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = val;
  }
}

/**
 * Published events (main + venue rows). The slug column may not exist yet
 * (migration 20261113100000 not applied) — PostgREST then answers 400, so retry without it.
 */
async function fetchEvents(rest, anthemHeaders) {
  const q = (cols) =>
    `${rest}/events?select=${cols}&status=eq.published&order=updated_at.desc&limit=500`;
  try {
    let res = await fetch(q("id,slug,cover_url,title,updated_at,starts_on,ends_on"), { headers: anthemHeaders });
    if (!res.ok) res = await fetch(q("id,cover_url,title,updated_at,starts_on,ends_on"), { headers: anthemHeaders });
    if (!res.ok) {
      console.warn(`events fetch ${res.status} — skipping event URLs`);
      return [];
    }
    const rows = await res.json();
    return Array.isArray(rows) ? rows.filter((e) => e && e.id && !isEndedEvent(e)) : [];
  } catch (err) {
    console.warn(`events fetch failed — skipping event URLs (${err.message})`);
    return [];
  }
}

async function fetchLiveCatalog(supabaseUrl, anonKey) {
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

  const [projectsRes, profilesRes, seriesRes, collectionsRes, jobsRes, servicesRes, objectsRes] = await Promise.all([
    fetch(
      `${rest}/projects?select=id,cover_url,title,owner_id&status=eq.Published&order=created_at.desc&limit=120`,
      { headers: anthemHeaders },
    ),
    fetch(
      `${rest}/profiles_public?select=user_id,username,bio&order=updated_at.desc&limit=80`,
      { headers },
    ),
    fetch(
      `${rest}/project_series?select=id&is_public=eq.true&order=updated_at.desc&limit=40`,
      { headers: anthemHeaders },
    ),
    // Public collections with enough works to be worth indexing (thin ones stay out).
    fetch(
      `${rest}/collections?select=id&is_public=eq.true&item_count=gte.3&order=updated_at.desc&limit=60`,
      { headers: anthemHeaders },
    ),
    hiringBoard
      ? fetch(
          `${rest}/job_posts?select=id&status=eq.open&post_type=eq.hiring&hiring_org_id=not.is.null&order=created_at.desc&limit=60`,
          { headers: anthemHeaders },
        )
      : Promise.resolve({ ok: true, json: async () => [] }),
    fetch(
      `${rest}/creator_services?select=id&status=eq.Published&order=updated_at.desc&limit=120`,
      { headers: anthemHeaders },
    ),
    fetch(
      `${rest}/creator_objects?select=id&status=eq.Published&order=updated_at.desc&limit=200`,
      { headers: anthemHeaders },
    ),
  ]);
  const events = await fetchEvents(rest, anthemHeaders);
  // People who turned "ให้ค้นเจอจาก Google" off (Settings → Privacy): their profile and works stay out.
  const hiddenRes = await fetch(`${rest}/profiles_public?select=user_id&public_visibility->>search=eq.false&limit=5000`, { headers });
  const hiddenOwners = new Set(hiddenRes.ok ? (await hiddenRes.json()).map((p) => p.user_id) : []);

  if (!projectsRes.ok) {
    throw new Error(`projects fetch ${projectsRes.status}`);
  }
  const projects = (await projectsRes.json()).filter((p) => !hiddenOwners.has(p.owner_id));
  const projectIds = projects.map((p) => p.id).filter((id) => id && !isTestId(id));
  const images = projects
    .filter((p) => p.cover_url && p.id)
    .map((p) => ({
      loc: `/showcase/${p.id}`,
      imageLoc: p.cover_url,
      title: p.title || undefined,
    }));

  let profileUserIds = [];
  let vanityHandles = [];
  if (profilesRes.ok) {
    const profiles = await profilesRes.json();
    // Skip empty/thin profiles (no username and no bio)
    const usable = profiles.filter(
      (p) =>
        p.user_id &&
        (typeof p.username === "string" ||
          (typeof p.bio === "string" && p.bio.trim().length >= 20)),
    );
    const real = usable.filter((p) => !isTestId(p.user_id) && !isTestHandle(p.username) && !hiddenOwners.has(p.user_id));
    const hasHandle = (p) => typeof p.username === "string" && /^[a-z0-9_.]{2,}$/i.test(p.username);
    // New design: /u/<id> of someone with a handle only redirects to /@handle, so only the /@handle URL is listed.
    profileUserIds = real.filter((p) => !(redesign && hasHandle(p))).map((p) => p.user_id).filter(Boolean);
    vanityHandles = real.filter(hasHandle).map((p) => p.username);
  }

  let seriesIds = [];
  if (seriesRes.ok) {
    const series = await seriesRes.json();
    seriesIds = series.map((s) => s.id).filter(Boolean);
  } else {
    console.warn(`series fetch ${seriesRes.status} — skipping series URLs`);
  }

  let jobIds = [];
  if (jobsRes.ok) {
    const jobs = await jobsRes.json();
    jobIds = jobs.map((j) => j.id).filter(Boolean);
  }

  let collectionIds = [];
  if (collectionsRes.ok) {
    const collections = await collectionsRes.json();
    collectionIds = collections.map((c) => c.id).filter(Boolean);
  } else {
    console.warn(`collections fetch ${collectionsRes.status} — skipping collection URLs`);
  }

  let serviceIds = [];
  // Packages are hidden during the free launch — list them again with the commerce phase.
  if (servicesRes.ok && process.env.VITE_SAMECOR_COMMERCE_ENABLED === "true") {
    const services = await servicesRes.json();
    serviceIds = services.map((s) => s.id).filter(Boolean);
  } else {
    console.warn(`services fetch ${servicesRes.status} — skipping package URLs`);
  }

  let objectIds = [];
  if (objectsRes.ok) {
    const objects = await objectsRes.json();
    objectIds = objects.map((o) => o.id).filter(Boolean);
  } else {
    console.warn(`objects fetch ${objectsRes.status} — skipping object URLs`);
  }

  for (const e of events) {
    if (!e.cover_url) continue;
    const imageLoc = e.cover_url.startsWith("http")
      ? e.cover_url
      : `${base}${e.cover_url.startsWith("/") ? "" : "/"}${e.cover_url}`;
    images.push({ loc: eventPath(e), imageLoc, title: e.title || undefined });
  }

  return { projectIds, profileUserIds, vanityHandles, seriesIds, collectionIds, jobIds, serviceIds, objectIds, events, images };
}

loadDotEnv();

const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || "";
const anonKey =
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  "";

let live = null;
if (supabaseUrl && anonKey) {
  try {
    live = await fetchLiveCatalog(supabaseUrl, anonKey);
    console.log(
      `Live catalog: ${live.projectIds.length} projects, ${live.profileUserIds.length} profiles, ${live.vanityHandles.length} @handles, ${live.seriesIds.length} series, ${live.collectionIds.length} collections, ${live.serviceIds.length} packages, ${live.objectIds.length} objects, ${live.jobIds.length} jobs, ${live.events.length} events`,
    );
  } catch (err) {
    console.warn(`Live catalog fetch failed — using seed catalog. (${err.message})`);
  }
} else {
  console.warn("No Supabase credentials — using seed catalog only.");
}

// Production must never list the seed catalog (fake demo UUIDs) when the live fetch fails.
const isProductionBase = /^https:\/\/(www\.)?samecor\.com$/i.test(base);
const journalImages = JOURNAL_ARTICLES.map((a) => ({
  loc: `/journal/${a.slug}`,
  imageLoc: `${base}${a.image.src}`,
  title: a.title,
}));
const opts = {
  useSeedCatalog: !isProductionBase,
  fullProduct,
  hiringBoard,
  redesign,
  ...(live || {}),
  images: [...(live?.images || []), ...journalImages],
};

const { files, urlCount, indexEntries } = buildSitemapBundles(base, opts);
const publicDir = join(root, "public");
for (const [name, content] of Object.entries(files)) {
  writeFileSync(join(publicDir, name), content, "utf8");
}
console.log(
  `Wrote ${urlCount} URLs → sitemap.xml + index (${indexEntries.join(", ")}) base=${base}`,
);
