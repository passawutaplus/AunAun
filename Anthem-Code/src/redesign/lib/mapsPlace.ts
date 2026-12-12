/**
 * Event form venues (owner 2026-12-11): a Google Maps link pasted into the place box becomes the place's name.
 * Long links carry the name (/maps/place/<name>/… or ?q=<name>); short maps.app.goo.gl links are opened by
 * /api/maps-place first.
 */

const SHORT = /^https:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps)\//i;

export const isMapsShortLink = (s: string) => SHORT.test(s.trim());

export const looksLikeMapsLink = (s: string) => /^https?:\/\/(?:[a-z0-9-]+\.)*(?:google\.[a-z.]+|goo\.gl)\/\S*$/i.test(s.trim()) && (isMapsShortLink(s) || /\/maps\b|[?&](q|query)=/i.test(s));

const clean = (s: string) => {
  let out = s.replace(/\+/g, " ");
  try {
    out = decodeURIComponent(out);
  } catch {
    /* keep it as it is */
  }
  out = out.replace(/\s+/g, " ").trim();
  // Coordinates only ("13.75,100.50") are not a name.
  return /^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/.test(out) ? "" : out;
};

/** The place name in a long Google Maps link, or "" when it has none. */
export function placeFromMapsUrl(link: string): string {
  let url: URL;
  try {
    url = new URL(link.trim());
  } catch {
    return "";
  }
  const m = url.pathname.match(/\/maps\/place\/([^/]+)/i) ?? url.pathname.match(/\/maps\/search\/([^/]+)/i);
  if (m) {
    const name = clean(m[1]);
    if (name) return name;
  }
  const q = url.searchParams.get("q") ?? url.searchParams.get("query") ?? "";
  return q ? clean(q) : "";
}

/** Any Google Maps link → the place name ("" when none can be found). */
export async function placeFromAnyMapsLink(link: string, signal?: AbortSignal): Promise<string> {
  if (!isMapsShortLink(link)) return placeFromMapsUrl(link);
  try {
    const r = await fetch(`/api/maps-place?u=${encodeURIComponent(link.trim())}`, { signal });
    if (!r.ok) return "";
    const { url } = (await r.json()) as { url?: string };
    return url ? placeFromMapsUrl(url) : "";
  } catch {
    return "";
  }
}
