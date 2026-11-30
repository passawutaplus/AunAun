/**
 * URLs for stored media refs (lib/privateMediaRef.ts):
 *   private-media/…  → a signed URL (1 hour), cached for this page session and signed again shortly before it
 *                      runs out; refs asked for in the same tick are signed in one request.
 *   old paths        → the public URL of project-media (files sent before the move stay readable there).
 *   full URLs        → as they are.
 */
import { supabase } from "@/integrations/supabase/client";
import { LEGACY_MEDIA_BUCKET, PRIVATE_MEDIA_BUCKET, mediaRefKey, parseMediaRef } from "@/lib/privateMediaRef";

export const SIGNED_MEDIA_TTL_SEC = 60 * 60;
/** Sign again when less than this is left, so a URL handed out still works for a while. */
export const SIGNED_MEDIA_REFRESH_MS = 5 * 60_000;

type Entry = { url: string; expiresAt: number };
const cache = new Map<string, Entry>();
const waiting = new Map<string, { path: string; resolve: (url: string | null) => void }[]>();
let flushQueued = false;

let watchingAuth = false;
/** Signed URLs belong to the signed-in person: drop them on sign-out. Subscribed on the first signing, not at
 * import (the client is created lazily; touching it at import breaks builds/tests without Supabase env). */
function watchSignOut(): void {
  if (watchingAuth) return;
  watchingAuth = true;
  supabase.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_OUT") cache.clear();
  });
}

function fresh(key: string, now = Date.now()): Entry | null {
  const hit = cache.get(key);
  if (hit && hit.expiresAt - now > SIGNED_MEDIA_REFRESH_MS) return hit;
  if (hit) cache.delete(key);
  return null;
}

function legacyPublicUrl(path: string): string | null {
  try {
    return supabase.storage.from(LEGACY_MEDIA_BUCKET).getPublicUrl(path).data.publicUrl;
  } catch {
    return null; // no Supabase env (tests / broken build): show the grey box instead of crashing the chat
  }
}

/** The URL right now without a request (`null` = a private file that still has to be signed). */
export function cachedMediaUrl(ref: string | null | undefined): string | null {
  const parsed = parseMediaRef(ref);
  if (!parsed) return null;
  if (parsed.kind === "url") return parsed.url;
  if (parsed.kind === "legacy") return legacyPublicUrl(parsed.path);
  return fresh(mediaRefKey(parsed))?.url ?? null;
}

/** When the cached URL of a private ref should be signed again (ms epoch), `null` when nothing is cached. */
export function mediaUrlRefreshAt(ref: string | null | undefined): number | null {
  const parsed = parseMediaRef(ref);
  if (!parsed || parsed.kind !== "private") return null;
  const hit = cache.get(mediaRefKey(parsed));
  return hit ? hit.expiresAt - SIGNED_MEDIA_REFRESH_MS : null;
}

/** Drop a cached URL (the picture failed to load: sign it again next time). */
export function forgetMediaUrl(ref: string | null | undefined): void {
  const parsed = parseMediaRef(ref);
  if (parsed?.kind === "private") cache.delete(mediaRefKey(parsed));
}

async function flush(): Promise<void> {
  flushQueued = false;
  const batch = [...waiting.entries()];
  waiting.clear();
  if (!batch.length) return;
  const paths = batch.map(([, list]) => list[0].path);
  const issuedAt = Date.now();
  let signed: Map<string, string | null>;
  try {
    watchSignOut();
    const { data, error } = await supabase.storage.from(PRIVATE_MEDIA_BUCKET).createSignedUrls(paths, SIGNED_MEDIA_TTL_SEC);
    if (error) throw error;
    signed = new Map((data ?? []).map((row) => [row.path ?? "", row.error ? null : (row.signedUrl ?? null)]));
  } catch {
    signed = new Map();
  }
  for (const [key, list] of batch) {
    const url = signed.get(list[0].path) ?? null;
    if (url) cache.set(key, { url, expiresAt: issuedAt + SIGNED_MEDIA_TTL_SEC * 1000 });
    for (const w of list) w.resolve(url);
  }
}

/** A URL for one stored ref (`null` when it cannot be shown: no access, file gone, bad ref). */
export function mediaUrl(ref: string | null | undefined): Promise<string | null> {
  const parsed = parseMediaRef(ref);
  if (!parsed) return Promise.resolve(null);
  if (parsed.kind !== "private") return Promise.resolve(cachedMediaUrl(ref));
  const key = mediaRefKey(parsed);
  const hit = fresh(key);
  if (hit) return Promise.resolve(hit.url);
  return new Promise((resolve) => {
    const list = waiting.get(key);
    if (list) list.push({ path: parsed.path, resolve });
    else waiting.set(key, [{ path: parsed.path, resolve }]);
    if (!flushQueued) {
      flushQueued = true;
      queueMicrotask(() => void flush());
    }
  });
}

/** URLs for many refs at once (PDF export, galleries). Same order as `refs`. */
export function mediaUrls(refs: readonly (string | null | undefined)[]): Promise<(string | null)[]> {
  return Promise.all(refs.map((r) => mediaUrl(r)));
}

/** Tests only. */
export function __resetMediaUrlCache(): void {
  watchingAuth = false;
  cache.clear();
  waiting.clear();
  flushQueued = false;
}
