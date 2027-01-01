/**
 * LINE-style extras for the new chat (owner 2026-11-29): emoji reactions, the pinned message on top of a room,
 * "กำลังพิมพ์…" and forwarding. Uses tables that already exist (anthem.message_reactions,
 * shared.conversations.announced_*) and a realtime broadcast for typing, so nothing new in the database.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  addAnnotation,
  addQuickReply,
  cancelPlan,
  createPlan,
  deleteAnnotation,
  deleteQuickReply,
  getAnnotations,
  getAway,
  getMyLabels,
  getMyNotes,
  getPinned,
  getPlans,
  getQuickReplies,
  getReactions,
  getUpcomingEvents,
  resolveAnnotation,
  saveAway,
  setMyLabel,
  setMyNote,
  setPinned,
  setReaction,
  setRsvp,
  subscribePinned,
  typingChannel,
  type Annotation,
  type Away,
  type PinnedRow,
  type PlanRow,
  type ReactionRow,
  type RoomLabel,
  type Rsvp,
} from "@/server/queries/chatExtras";
import { clock } from "./chatFormat";
import { getLang, intlLocale, tr } from "@/lib/i18n";
import { CHX } from "../text/chatData";
import type { ChatMsg } from "./useChatStore";

export const REACTIONS = ["❤️", "😂", "😮", "😢", "🔥", "👍", "🙏"] as const;

export type Tally = { emoji: string; count: number; mine: boolean };


/* ───────────── reactions ───────────── */

export function useReactions(roomId: string | null, msgIds: string[], uid: string | undefined) {
  const qc = useQueryClient();
  const ids = useMemo(() => msgIds.filter((id) => !id.startsWith("tmp")), [msgIds]);
  const key = ["sc-chat-react", roomId, ids.length, ids[ids.length - 1] ?? ""] as const;
  const q = useQuery({
    queryKey: key,
    enabled: !!roomId && !!uid && ids.length > 0,
    staleTime: 20_000,
    refetchInterval: 30_000,
    queryFn: () => getReactions(ids),
  });

  const byMsg = useMemo(() => {
    const map: Record<string, Tally[]> = {};
    for (const r of q.data ?? []) {
      const list = (map[r.message_id] ??= []);
      let t = list.find((x) => x.emoji === r.emoji);
      if (!t) list.push((t = { emoji: r.emoji, count: 0, mine: false }));
      t.count++;
      if (r.user_id === uid) t.mine = true;
    }
    return map;
  }, [q.data, uid]);

  const toggle = useCallback(
    async (messageId: string, emoji: string) => {
      if (!uid || messageId.startsWith("tmp")) return;
      const mine = (byMsg[messageId] ?? []).some((t) => t.emoji === emoji && t.mine);
      // Shows at once; the read after it brings the real count.
      qc.setQueryData<ReactionRow[]>(key, (rows = []) =>
        mine
          ? rows.filter((r) => !(r.message_id === messageId && r.emoji === emoji && r.user_id === uid))
          : [...rows, { message_id: messageId, emoji, user_id: uid }],
      );
      const ok = await setReaction(messageId, uid, emoji, !mine);
      if (!ok) {
        void q.refetch();
        throw new Error(tr(CHX.reactFailed));
      }
      void q.refetch();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [uid, byMsg, qc, key.join("|")],
  );

  return { byMsg, toggle };
}

/* ───────────── pinned message ───────────── */

export type Pinned = PinnedRow;

export function usePinned(roomId: string | null) {
  const qc = useQueryClient();
  const key = ["sc-chat-pin", roomId] as const;
  const q = useQuery({
    queryKey: key,
    enabled: !!roomId,
    staleTime: 30_000,
    queryFn: () => getPinned(roomId!),
  });

  useEffect(() => {
    if (!roomId) return;
    return subscribePinned(roomId, () => void qc.invalidateQueries({ queryKey: key }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, qc]);

  const set = useCallback(
    async (next: Pinned) => {
      if (!roomId) return;
      qc.setQueryData<Pinned>(key, next);
      if (!(await setPinned(roomId, next))) {
        void q.refetch();
        throw new Error(tr(next ? CHX.pinFailed : CHX.unpinFailed));
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [roomId, qc],
  );

  return { pinned: q.data ?? null, pin: (m: ChatMsg, text: string) => set({ messageId: m.id, text: text.slice(0, 280) }), unpin: () => set(null) };
}

/* ───────────── typing ───────────── */

/** "กำลังพิมพ์…": a broadcast on the room's channel while I type (at most every 2.5 s), shown for 5 s. */
export function useTyping(roomId: string | null, uid: string | undefined) {
  const [theirs, setTheirs] = useState(false);
  const chRef = useRef<ReturnType<typeof typingChannel> | null>(null);
  const lastRef = useRef(0);
  const offRef = useRef<number>();

  useEffect(() => {
    setTheirs(false);
    if (!roomId || !uid) return;
    const ch = typingChannel(roomId, (p) => {
      if (!p.uid || p.uid === uid) return;
      window.clearTimeout(offRef.current);
      if (p.stop) {
        setTheirs(false);
        return;
      }
      setTheirs(true);
      offRef.current = window.setTimeout(() => setTheirs(false), 5000);
    });
    chRef.current = ch;
    return () => {
      window.clearTimeout(offRef.current);
      chRef.current = null;
      ch.close();
    };
  }, [roomId, uid]);

  const ping = useCallback(() => {
    const now = Date.now();
    if (!chRef.current || now - lastRef.current < 2500) return;
    lastRef.current = now;
    chRef.current.send({ uid });
  }, [uid]);

  const stop = useCallback(() => {
    if (!chRef.current || !lastRef.current) return;
    lastRef.current = 0;
    chRef.current.send({ uid, stop: true });
  }, [uid]);

  return { theirs, ping, stop };
}

/* ───────────── forward / copy ───────────── */

/** Text that goes on when a message is forwarded or copied (null: nothing to forward, e.g. a picture or a card). */
export function forwardText(m: ChatMsg): string | null {
  if (m.kind === "gone" || m.pending) return null;
  if (m.poll) return null;
  if (m.event) return [m.text, `https://samecor.com/exhibition/${m.event.id}`].filter(Boolean).join("\n");
  if (m.kind === "text" || (m.text && !m.doc && !m.offer && !m.collab && !m.object)) return m.text || null;
  return null;
}

export const canForward = (m: ChatMsg) => !!m.work || !!forwardText(m);

/* ───────────── quick replies + away (my chat settings) ───────────── */

export function useQuickReplies(uid: string | undefined, enabled = true) {
  const qc = useQueryClient();
  const key = ["sc-chat-quick", uid] as const;
  const q = useQuery({ queryKey: key, enabled: enabled && !!uid, staleTime: 5 * 60_000, queryFn: () => getQuickReplies(uid!) });
  const refresh = () => void qc.invalidateQueries({ queryKey: key });
  return {
    list: q.data ?? [],
    loading: q.isLoading,
    add: async (title: string, body: string) => {
      await addQuickReply(uid!, title, body, (q.data?.length ?? 0) + 1);
      refresh();
    },
    remove: async (id: string) => {
      await deleteQuickReply(id);
      refresh();
    },
  };
}

export function useAway(uid: string | undefined, enabled = true) {
  const qc = useQueryClient();
  const key = ["sc-chat-away", uid] as const;
  const q = useQuery({ queryKey: key, enabled: enabled && !!uid, staleTime: 5 * 60_000, queryFn: () => getAway(uid!) });
  return {
    away: q.data ?? null,
    save: async (a: Away) => {
      await saveAway(uid!, a);
      qc.setQueryData(key, a);
    },
  };
}

/** Away is on now (switched on and not past its end). */
export const awayOn = (a: Away | null) => !!a?.enabled && !!a.message.trim() && (!a.until || new Date(a.until) > new Date());

/* ───────────── labels (only I see them) ───────────── */

export function useRoomLabels(uid: string | undefined) {
  const qc = useQueryClient();
  const key = ["sc-chat-labels", uid] as const;
  const q = useQuery({ queryKey: key, enabled: !!uid, staleTime: 60_000, queryFn: () => getMyLabels(uid!) });
  return {
    labels: q.data ?? {},
    set: async (roomId: string, label: RoomLabel | null) => {
      qc.setQueryData<Record<string, RoomLabel>>(key, (m = {}) => {
        const next = { ...m };
        if (label) next[roomId] = label;
        else delete next[roomId];
        return next;
      });
      try {
        await setMyLabel(uid!, roomId, label);
      } catch (e) {
        void q.refetch();
        throw e;
      }
    },
  };
}

/* ───────────── private note per chat (only I see it) ───────────── */

/** `notes` is null while loading or when the database has no note column yet (the note box stays hidden). */
export function useRoomNotes(uid: string | undefined) {
  const qc = useQueryClient();
  const key = ["sc-chat-notes", uid] as const;
  const q = useQuery({ queryKey: key, enabled: !!uid, staleTime: 60_000, queryFn: () => getMyNotes(uid!) });
  return {
    notes: q.data ?? null,
    set: async (roomId: string, note: string) => {
      await setMyNote(uid!, roomId, note);
      qc.setQueryData<Record<string, string> | null>(key, (m) => {
        if (!m) return m;
        const next = { ...m };
        if (note.trim()) next[roomId] = note;
        else delete next[roomId];
        return next;
      });
    },
  };
}

/* ───────────── comments on pictures ───────────── */

export function useAnnotations(roomId: string | null, uid: string | undefined) {
  const qc = useQueryClient();
  const key = ["sc-chat-annot", roomId] as const;
  const q = useQuery({ queryKey: key, enabled: !!roomId && !!uid, staleTime: 15_000, refetchInterval: 30_000, queryFn: () => getAnnotations(roomId!) });
  const byMsg = useMemo(() => {
    const m: Record<string, Annotation[]> = {};
    for (const a of q.data ?? []) (m[a.message_id] ??= []).push(a);
    return m;
  }, [q.data]);
  const refresh = () => void qc.invalidateQueries({ queryKey: key });
  return {
    byMsg,
    add: async (messageId: string, x: number, y: number, body: string) => {
      await addAnnotation(roomId!, messageId, uid!, x, y, body);
      refresh();
    },
    resolve: async (id: string, done: boolean) => {
      await resolveAnnotation(id, done);
      refresh();
    },
    remove: async (id: string) => {
      await deleteAnnotation(id);
      refresh();
    },
  };
}

/* ───────────── event invites and meetups ───────────── */

export type { PlanRow, Rsvp };

export function usePlans(roomId: string | null, uid: string | undefined) {
  const qc = useQueryClient();
  const key = ["sc-chat-plans", roomId] as const;
  const q = useQuery({ queryKey: key, enabled: !!roomId && !!uid, staleTime: 15_000, refetchInterval: 30_000, queryFn: () => getPlans(roomId!) });
  const byId = useMemo(() => new Map((q.data ?? []).map((p) => [p.id, p])), [q.data]);
  const refresh = () => void qc.invalidateQueries({ queryKey: key });
  return {
    list: q.data ?? [],
    byId,
    loading: q.isLoading,
    create: async (p: Omit<Parameters<typeof createPlan>[0], "roomId" | "uid">) => {
      const id = await createPlan({ ...p, roomId: roomId!, uid: uid! });
      refresh();
      return id;
    },
    rsvp: async (planId: string, status: Rsvp) => {
      qc.setQueryData<PlanRow[]>(key, (rows = []) =>
        rows.map((r) => (r.id === planId ? { ...r, rsvps: [...r.rsvps.filter((x) => x.user_id !== uid), { user_id: uid!, status }] } : r)),
      );
      try {
        await setRsvp(planId, uid!, status);
      } finally {
        refresh();
      }
    },
    cancel: async (planId: string) => {
      await cancelPlan(planId);
      refresh();
    },
  };
}

export function useUpcomingEvents(q: string, enabled: boolean) {
  const term = q.trim();
  return useQuery({ queryKey: ["sc-chat-upcoming", term], enabled, staleTime: 5 * 60_000, queryFn: () => getUpcomingEvents(term) });
}

/* ───────────── calendar ───────────── */

const icsDate = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

export type CalItem = { title: string; start: Date; end?: Date; allDay?: boolean; place?: string | null; note?: string | null; url?: string };

const ymd = (d: Date) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;

export function googleCalUrl(c: CalItem): string {
  const end = c.end ?? new Date(c.start.getTime() + (c.allDay ? 86_400_000 : 3_600_000));
  const dates = c.allDay ? `${ymd(c.start)}/${ymd(end)}` : `${icsDate(c.start)}/${icsDate(end)}`;
  const p = new URLSearchParams({ action: "TEMPLATE", text: c.title, dates });
  if (c.place) p.set("location", c.place);
  const details = [c.note, c.url].filter(Boolean).join("\n");
  if (details) p.set("details", details);
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}

/** A small .ics file (iPhone / Outlook calendars). */
export function downloadIcs(c: CalItem): void {
  const end = c.end ?? new Date(c.start.getTime() + (c.allDay ? 86_400_000 : 3_600_000));
  const esc = (s: string) => s.replace(/([,;\\])/g, "\\$1").replace(/\n/g, "\\n");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//SAMECOR//Chat//TH",
    "BEGIN:VEVENT",
    `UID:${Date.now()}-${Math.random().toString(36).slice(2)}@samecor.com`,
    `DTSTAMP:${icsDate(new Date())}`,
    c.allDay ? `DTSTART;VALUE=DATE:${ymd(c.start)}` : `DTSTART:${icsDate(c.start)}`,
    c.allDay ? `DTEND;VALUE=DATE:${ymd(end)}` : `DTEND:${icsDate(end)}`,
    `SUMMARY:${esc(c.title)}`,
    c.place ? `LOCATION:${esc(c.place)}` : "",
    c.note || c.url ? `DESCRIPTION:${esc([c.note, c.url].filter(Boolean).join("\n"))}` : "",
    "END:VEVENT",
    "END:VCALENDAR",
  ].filter(Boolean);
  const blob = new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "samecor-event.ics";
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/** "อีก 3 วัน" / "พรุ่งนี้" / "วันนี้" / "กำลังจัด" / "จบแล้ว" for a date range (YYYY-MM-DD, Bangkok days). */
export function eventStatus(startsOn: string | null | undefined, endsOn: string | null | undefined, now = new Date()): string {
  if (!startsOn) return "";
  const day = (s: string) => new Date(`${s}T00:00:00+07:00`).getTime();
  const today = day(new Date(now.getTime() + 7 * 3_600_000).toISOString().slice(0, 10));
  const a = day(startsOn);
  const b = day(endsOn || startsOn);
  if (b < today) return tr(CHX.ended);
  if (a <= today) return tr(a === b ? CHX.today : CHX.ongoing);
  const n = Math.round((a - today) / 86_400_000);
  return n === 1 ? tr(CHX.tomorrow) : tr(CHX.inDays, { n });
}

const TH_DAYS = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];
const TH_MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
/** "ส. 6 ธ.ค. · 14:00 น." / "Sat 6 Dec · 14:00" / "12月6日 周六 · 14:00" */
export const whenWords = (iso: string, withTime = true) => {
  const d = new Date(iso);
  const lang = getLang();
  if (lang === "th") return `${TH_DAYS[d.getDay()]} ${d.getDate()} ${TH_MONTHS[d.getMonth()]}${withTime ? ` · ${clock(iso)} น.` : ""}`;
  const day = new Intl.DateTimeFormat(intlLocale(lang), { weekday: "short", day: "numeric", month: lang === "zh" ? "long" : "short" }).format(d);
  return `${day.replace(",", "")}${withTime ? ` · ${clock(iso)}` : ""}`;
};

