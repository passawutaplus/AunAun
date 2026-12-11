import { u } from "../text/ui";

/** Limits of an event moment (kept in step with the SQL in migration 20261206100000_event_moments.sql). */
export const MOMENT_MAX_ITEMS = 6;
export const MOMENT_MAX_VIDEOS = 1;
export const MOMENT_MAX_VIDEO_SEC = 30;
export const MOMENT_LINE_MAX = 60;

export type PickKind = "image" | "video";

/** Why a new file cannot be added to the ones already picked, or null when it can. */
export function whyCannotAdd(current: PickKind[], next: PickKind): string | null {
  if (current.length >= MOMENT_MAX_ITEMS) return u("mlMax", { n: MOMENT_MAX_ITEMS });
  if (next === "video" && current.filter((k) => k === "video").length >= MOMENT_MAX_VIDEOS) return u("mlVideo1");
  return null;
}

/** Trim to the line length (counting characters, not UTF-16 units, so a Thai/emoji line is not cut mid-character). */
export function clampLine(s: string): string {
  return Array.from(s.replace(/\s+/g, " ").trimStart()).slice(0, MOMENT_LINE_MAX).join("");
}

export const lineLength = (s: string) => Array.from(s).length;

/** "92%" from yes / total answers, or null while nobody answered. */
export function againPercent(yes: number, total: number): number | null {
  return total > 0 ? Math.round((yes / total) * 100) : null;
}
