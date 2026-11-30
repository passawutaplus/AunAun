/**
 * One image for a push notification that recommends several works — Android shows a single
 * big picture, so 2–3 project covers are composed side by side here (2:1, same as the
 * notification's big-picture area).
 *
 * GET /api/push-collage?ids=<uuid>,<uuid>[,<uuid>]            2:1 picture (up to 3 works, iPhone / web / older Android)
 * GET /api/push-collage?ids=<uuid>,...&layout=strip            Pinterest-style strip: up to 5 square, rounded
 *                                                              thumbnails side by side (Android app 1.3.0+ draws it)
 *
 * Only Published projects are read, with the publishable key (RLS applies as for any visitor).
 * The result is CDN-cached for a week: the same ids always produce the same image.
 *
 * SEC-14: cover URLs come from the database, but a project owner can store any https URL there and
 * this endpoint is unauthenticated (Android fetches it to show the picture). So covers are only loaded
 * from known image hosts (the project's Supabase Storage, Unsplash, plus PUSH_COLLAGE_COVER_HOSTS),
 * never from IP literals, and redirects are refused — the server never follows a link to a private host.
 */
import sharp from "sharp";
import { coverHostAllowlist, isAllowedCoverUrl } from "./_cover-hosts.js";

const WIDTH = 1024;
const HEIGHT = 512;
const GAP = 6;
const BACKGROUND = { r: 29, g: 30, b: 33, alpha: 1 };
// Strip layout: square tiles with rounded corners on a transparent background.
const STRIP_TILE = 256;
const STRIP_GAP = 10;
const STRIP_RADIUS = 28;
const STRIP_MAX = 5;
const MAX_SOURCE_BYTES = 12 * 1024 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function fetchCovers(baseUrl, key, ids, allowedHosts) {
  const params = new URLSearchParams({
    select: "id,cover_url",
    status: "eq.Published",
    id: `in.(${ids.join(",")})`,
  });
  const res = await fetch(`${baseUrl}/rest/v1/projects?${params}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Accept-Profile": "anthem" },
  });
  if (!res.ok) return [];
  const rows = await res.json();
  const byId = new Map(rows.map((r) => [r.id, r.cover_url]));
  // Keep the caller's order (the first id is the top pick).
  return ids.map((id) => byId.get(id)).filter((url) => isAllowedCoverUrl(url, allowedHosts));
}

async function loadImage(url) {
  // No redirects: a 3xx from an allowed host could otherwise send us anywhere, including private ranges.
  const res = await fetch(url, { signal: AbortSignal.timeout(8000), redirect: "error" });
  if (!res.ok) throw new Error(`cover ${res.status}`);
  const length = Number(res.headers.get("content-length") || 0);
  if (length > MAX_SOURCE_BYTES) throw new Error("cover too large");
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_SOURCE_BYTES) throw new Error("cover too large");
  return buf;
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "method_not_allowed" });
  }

  const ids = String(req.query?.ids || "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => UUID.test(s))
    .slice(0, req.query?.layout === "strip" ? STRIP_MAX : 3);
  if (ids.length < 1) return res.status(400).json({ error: "ids_required" });

  const baseUrl = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || "").replace(/\/$/, "");
  const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || "";
  if (!baseUrl || !key) return res.status(503).json({ error: "not_configured" });

  try {
    const urls = await fetchCovers(baseUrl, key, ids, coverHostAllowlist(baseUrl));
    if (!urls.length) return res.status(404).json({ error: "not_found" });

    const sources = await Promise.all(urls.map((u) => loadImage(u).catch(() => null)));
    const images = sources.filter(Boolean);
    if (!images.length) return res.status(404).json({ error: "not_found" });

    if (req.query?.layout === "strip") {
      const mask = Buffer.from(
        `<svg width="${STRIP_TILE}" height="${STRIP_TILE}"><rect width="${STRIP_TILE}" height="${STRIP_TILE}" rx="${STRIP_RADIUS}" ry="${STRIP_RADIUS}"/></svg>`,
      );
      const squares = await Promise.all(
        images.map((buf) =>
          sharp(buf, { failOn: "none" })
            .rotate()
            .resize(STRIP_TILE, STRIP_TILE, { fit: "cover", position: "attention" })
            .ensureAlpha()
            .composite([{ input: mask, blend: "dest-in" }])
            .png()
            .toBuffer(),
        ),
      );
      const stripW = squares.length * STRIP_TILE + (squares.length - 1) * STRIP_GAP;
      const strip = await sharp({
        create: { width: stripW, height: STRIP_TILE, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
      })
        .composite(squares.map((input, i) => ({ input, left: i * (STRIP_TILE + STRIP_GAP), top: 0 })))
        .webp({ quality: 82 })
        .toBuffer();
      res.setHeader("Content-Type", "image/webp");
      res.setHeader("Cache-Control", "public, max-age=86400, s-maxage=604800, immutable");
      return res.status(200).send(strip);
    }

    const count = images.length;
    const tileW = Math.floor((WIDTH - GAP * (count - 1)) / count);
    const tiles = await Promise.all(
      images.map((buf) =>
        sharp(buf, { failOn: "none" })
          .rotate()
          .resize(tileW, HEIGHT, { fit: "cover", position: "attention" })
          .toBuffer(),
      ),
    );

    const out = await sharp({ create: { width: WIDTH, height: HEIGHT, channels: 4, background: BACKGROUND } })
      .composite(tiles.map((input, i) => ({ input, left: i * (tileW + GAP), top: 0 })))
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer();

    res.setHeader("Content-Type", "image/jpeg");
    res.setHeader("Cache-Control", "public, max-age=86400, s-maxage=604800, immutable");
    return res.status(200).send(out);
  } catch {
    return res.status(502).json({ error: "collage_failed" });
  }
}
