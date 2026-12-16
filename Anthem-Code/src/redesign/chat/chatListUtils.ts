/** Pure helpers of the chat list extras (owner 2026-12-16); hooks are in useChatList.ts. */
import type { ChatRoom } from "./useChatStore";

const DAY = 86_400_000;
/** Same window as the admin "online now" count: the app bumps `last_active_at` every 2 minutes while open. */
export const ONLINE_MS = 5 * 60_000;
/** "No reply" tag: they wrote last at least this many days ago … */
export const NO_REPLY_MIN_DAYS = 2;
/** … and not longer ago than this (an old chat that ended with their "thanks" is not waiting on me). */
export const NO_REPLY_MAX_DAYS = 14;

export const isOnline = (activeAt: string | null | undefined, now: number) => {
  const t = activeAt ? Date.parse(activeAt) : NaN;
  return Number.isFinite(t) && now - t < ONLINE_MS;
};

/** Days since the other person's last message when I have not answered (0 = no tag). 1:1 chats only. */
export function noReplyDays(r: Pick<ChatRoom, "group" | "request" | "lastMine" | "last" | "lastAt">, now: number): number {
  if (r.group || r.request || r.lastMine || !r.last || !r.lastAt) return 0;
  const t = Date.parse(r.lastAt);
  if (!Number.isFinite(t)) return 0;
  const days = Math.floor((now - t) / DAY);
  return days >= NO_REPLY_MIN_DAYS && days <= NO_REPLY_MAX_DAYS ? days : 0;
}

/** Pinned rooms first (in the list's own order, newest message first), then the rest. */
export function pinnedFirst<T extends { id: string }>(rooms: T[], pins: Record<string, string>): T[] {
  const top: T[] = [];
  const rest: T[] = [];
  for (const r of rooms) (pins[r.id] ? top : rest).push(r);
  return top.length ? [...top, ...rest] : rooms;
}

/** A line of text cut around the first match, with the match split out for <mark>. */
export function snippetAround(text: string, term: string, room = 28): [string, string, string] {
  const flat = text.replace(/\s+/g, " ");
  const i = term ? flat.toLowerCase().indexOf(term.toLowerCase()) : -1;
  if (i < 0) return [flat, "", ""];
  const from = Math.max(0, i - room);
  const head = (from > 0 ? "…" : "") + flat.slice(from, i);
  return [head, flat.slice(i, i + term.length), flat.slice(i + term.length)];
}
