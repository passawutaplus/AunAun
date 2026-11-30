/**
 * Private media (chat pictures + files, payment slips, collab-plan files, CVs) lives in the PRIVATE bucket
 * `private-media` and is only ever shown through short-lived signed URLs
 * (Solo-Code/supabase/migrations/20261130140000_private_media_bucket.sql).
 *
 * What the database stores (messages.attachment_url, plan file lists, …) is a "media ref":
 *   private-media/chat/<room>/<uuid>.<ext>   new files (this module builds them)
 *   anthem/chat/<room>/<uuid>.<ext>          files sent before the move: a path in the PUBLIC bucket project-media
 *   https://…                                a full URL (old rows, demo data) — used as it is
 * Pure helpers only: signing lives in server/queries/privateMedia.ts.
 */

export const PRIVATE_MEDIA_BUCKET = "private-media" as const;
/** The public bucket old private files were stored in (still read for messages sent before the move). */
export const LEGACY_MEDIA_BUCKET = "project-media" as const;

export type PrivateMediaKind = "chat" | "collab-plans" | "cv";

export type MediaRef =
  | { kind: "private"; bucket: typeof PRIVATE_MEDIA_BUCKET; path: string }
  | { kind: "legacy"; bucket: typeof LEGACY_MEDIA_BUCKET; path: string }
  | { kind: "url"; url: string };

const PRIVATE_PREFIX = `${PRIVATE_MEDIA_BUCKET}/`;
const LEGACY_PREFIX = `${LEGACY_MEDIA_BUCKET}/`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function safeSegment(s: string): boolean {
  return !!s && s !== "." && s !== ".." && !s.includes("/") && !s.includes("\\");
}

/** Object path inside private-media: `<kind>/<room or user id>/<file name>` (the storage policy checks the id). */
export function privateMediaPath(kind: PrivateMediaKind, scopeId: string, fileName: string): string {
  if (!UUID.test(scopeId)) throw new Error("ที่เก็บไฟล์ไม่ถูกต้อง");
  if (!safeSegment(fileName)) throw new Error("ชื่อไฟล์ไม่ถูกต้อง");
  return `${kind}/${scopeId.toLowerCase()}/${fileName}`;
}

/** A new chat picture / file: `chat/<room>/<uuid>.<ext>`. */
export function chatMediaPath(roomId: string, ext: string, id: string = crypto.randomUUID()): string {
  const clean = ext.replace(/^\./, "").toLowerCase();
  if (!/^[a-z0-9]{1,8}$/.test(clean)) throw new Error("ชนิดไฟล์ไม่ถูกต้อง");
  return privateMediaPath("chat", roomId, `${id}.${clean}`);
}

/** What to store in the database for an object of private-media. */
export function privateMediaRef(path: string): string {
  return `${PRIVATE_PREFIX}${path.replace(/^\/+/, "")}`;
}

export function isPrivateMediaRef(ref: string | null | undefined): boolean {
  return typeof ref === "string" && ref.trim().startsWith(PRIVATE_PREFIX);
}

/** Splits a stored ref into bucket + path (or a ready URL). `null` for empty / unsafe refs. */
export function parseMediaRef(ref: string | null | undefined): MediaRef | null {
  const raw = typeof ref === "string" ? ref.trim() : "";
  if (!raw) return null;
  if (/^(https?:|blob:|data:image\/)/i.test(raw)) return { kind: "url", url: raw };
  const isPrivate = raw.startsWith(PRIVATE_PREFIX);
  const path = (isPrivate ? raw.slice(PRIVATE_PREFIX.length) : raw.startsWith(LEGACY_PREFIX) ? raw.slice(LEGACY_PREFIX.length) : raw).replace(
    /^\/+/,
    "",
  );
  if (!path || path.split("/").some((s) => !safeSegment(s))) return null;
  return isPrivate ? { kind: "private", bucket: PRIVATE_MEDIA_BUCKET, path } : { kind: "legacy", bucket: LEGACY_MEDIA_BUCKET, path };
}

/** Cache key for a ref (the same object always gets the same key). */
export function mediaRefKey(ref: MediaRef): string {
  return ref.kind === "url" ? ref.url : `${ref.bucket}/${ref.path}`;
}

/** The room a chat / collab-plan ref belongs to (`null` for other refs). Works for old and new paths. */
export function mediaRefRoom(ref: string | null | undefined): string | null {
  const parsed = parseMediaRef(ref);
  if (!parsed || parsed.kind === "url") return null;
  const parts = parsed.path.split("/");
  const room = parsed.kind === "private" ? (parts[0] === "chat" || parts[0] === "collab-plans" ? parts[1] : null) : parts[0] === "anthem" && (parts[1] === "chat" || parts[1] === "collab-plans") ? parts[2] : null;
  return room && UUID.test(room) ? room.toLowerCase() : null;
}
