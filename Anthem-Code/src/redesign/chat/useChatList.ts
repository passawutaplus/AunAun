/**
 * Chat list extras (owner 2026-12-16): pin to top, delete (hide) with Undo, online dots, "typing" on a row,
 * search inside messages, and the "no reply for N days" tag. No new tables: pins use `conversation_pins`, delete is
 * the same hide as Ignore (`conversation_hides`; the room comes back when the other person writes again).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getMyRoomPins, searchMyMessages } from "@/server/queries/chatRooms";
import { typingWatchAlive, unwatchTyping, watchTyping, type TypingWatch } from "@/server/queries/chatExtras";
import { hideRoom, setRoomPin, unhideRoom } from "@/server/mutations/chatRooms";
import { msgKind, textOf } from "./chatFormat";
import { chatKeys } from "./chatShell";
import type { ChatRoom } from "./useChatStore";

export { isOnline, noReplyDays, pinnedFirst, snippetAround } from "./chatListUtils";

const pinsKey = (uid?: string) => ["sc-chat-pins", uid] as const;

/** My pinned rooms; `setPin` shows at once and goes back if the server says no. */
export function useChatPins(uid: string | undefined) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: pinsKey(uid),
    enabled: !!uid,
    staleTime: 60_000,
    queryFn: () => getMyRoomPins(uid!),
  });
  const setPin = useCallback(
    async (roomId: string, on: boolean) => {
      if (!uid) return;
      const key = pinsKey(uid);
      const before = qc.getQueryData<Record<string, string>>(key);
      qc.setQueryData<Record<string, string>>(key, (old) => {
        const next = { ...(old ?? {}) };
        if (on) next[roomId] = new Date().toISOString();
        else delete next[roomId];
        return next;
      });
      try {
        await setRoomPin(uid, roomId, on);
      } catch (e) {
        qc.setQueryData(key, before);
        throw e;
      }
    },
    [uid, qc],
  );
  return { pins: q.data ?? EMPTY_PINS, setPin };
}
const EMPTY_PINS: Record<string, string> = {};

/**
 * Delete a chat from my list: it leaves the list at once, the pin goes with it (as in the old chat), and Undo puts
 * both back. The other person still has the chat; a new message from them brings it back (server trigger).
 */
export function useHideRoom(uid: string | undefined) {
  const qc = useQueryClient();
  const drop = useCallback(
    (roomId: string) =>
      qc.setQueryData<{ rows: { id: string }[] }>(chatKeys.rooms(uid), (d) => (d ? { ...d, rows: d.rows.filter((r) => r.id !== roomId) } : d)),
    [qc, uid],
  );
  const refresh = useCallback(() => {
    void qc.invalidateQueries({ queryKey: chatKeys.rooms(uid) });
    void qc.invalidateQueries({ queryKey: chatKeys.unread(uid) });
  }, [qc, uid]);

  const hide = useCallback(
    async (roomId: string, pinned: boolean) => {
      if (!uid) return;
      drop(roomId);
      try {
        await hideRoom(uid, roomId);
      } catch (e) {
        refresh();
        throw e;
      }
      if (pinned) {
        await setRoomPin(uid, roomId, false).catch(() => undefined);
        qc.setQueryData<Record<string, string>>(pinsKey(uid), (old) => {
          const next = { ...(old ?? {}) };
          delete next[roomId];
          return next;
        });
      }
      refresh();
    },
    [uid, qc, drop, refresh],
  );

  const undo = useCallback(
    async (roomId: string, pinned: boolean) => {
      if (!uid) return;
      await unhideRoom(uid, roomId);
      if (pinned) {
        await setRoomPin(uid, roomId, true).catch(() => undefined);
        void qc.invalidateQueries({ queryKey: pinsKey(uid) });
      }
      refresh();
    },
    [uid, qc, refresh],
  );

  return { hide, undo };
}

/** How many rooms the list listens to for "typing" (the newest chats; each is one small realtime channel). */
const TYPING_ROOMS = 15;
/** How often the list checks its typing channels are still there (the open chat may have closed a shared one). */
const TYPING_RESYNC_MS = 15_000;

/**
 * Rooms where the other person is typing right now. Same channel as the open chat (`useTyping`): the list never
 * closes a channel it did not open, joins one that is already there, and every few seconds re-joins any that the open
 * chat closed when it left.
 */
export function useListTyping(roomIds: string[], openId: string | null, uid: string | undefined): ReadonlySet<string> {
  const [typing, setTyping] = useState<ReadonlySet<string>>(() => new Set());
  // The open room always stays in the set, so the list never closes the channel the open chat is using.
  const ids = useMemo(() => {
    const top = roomIds.slice(0, TYPING_ROOMS);
    return openId && !top.includes(openId) ? [...top, openId] : top;
  }, [roomIds, openId]);
  const idsKey = ids.join(",");
  const wantRef = useRef<Set<string>>(new Set());
  const mine = useRef(new Map<string, TypingWatch>());
  const offTimers = useRef<Record<string, number>>({});

  const set = useCallback((id: string, on: boolean) => {
    setTyping((old) => {
      if (old.has(id) === on) return old;
      const next = new Set(old);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  const sync = useCallback(() => {
    if (!uid) return;
    const want = wantRef.current;
    for (const id of want) {
      const had = mine.current.get(id);
      if (had && typingWatchAlive(had)) continue;
      const w = watchTyping(id, (p) => {
        if (!wantRef.current.has(id) || !p.uid || p.uid === uid) return;
        window.clearTimeout(offTimers.current[id]);
        if (p.stop) return set(id, false);
        set(id, true);
        offTimers.current[id] = window.setTimeout(() => set(id, false), 5000);
      });
      if (w) mine.current.set(id, w);
      else mine.current.delete(id); // an old channel is still closing: next round
    }
    for (const [id, w] of mine.current) {
      if (want.has(id)) continue;
      unwatchTyping(w);
      mine.current.delete(id);
      window.clearTimeout(offTimers.current[id]);
      set(id, false);
    }
  }, [uid, set]);

  useEffect(() => {
    wantRef.current = new Set(uid ? ids : []);
    sync();
  }, [idsKey, uid, sync]); // eslint-disable-line react-hooks/exhaustive-deps

  // Opening or leaving a chat may close a shared channel: look again once the old one has gone.
  useEffect(() => {
    const id = window.setTimeout(sync, 1500);
    return () => window.clearTimeout(id);
  }, [openId, sync]);

  useEffect(() => {
    if (!uid) return;
    const every = window.setInterval(sync, TYPING_RESYNC_MS);
    const timers = offTimers.current;
    const held = mine.current;
    return () => {
      window.clearInterval(every);
      wantRef.current = new Set();
      for (const w of held.values()) unwatchTyping(w);
      held.clear();
      for (const k of Object.keys(timers)) window.clearTimeout(timers[k]);
    };
  }, [uid, sync]);

  return typing;
}

export type MessageHitView = { id: string; room: ChatRoom; text: string; at: string; mine: boolean };

/** Search inside message text (2+ letters, after a short pause), only in the given rooms. Texts only. */
export function useMessageSearch(rooms: ChatRoom[], q: string, uid: string | undefined) {
  const term = q.trim();
  const [deb, setDeb] = useState(term);
  useEffect(() => {
    const id = window.setTimeout(() => setDeb(term), 300);
    return () => window.clearTimeout(id);
  }, [term]);
  const byId = useMemo(() => new Map(rooms.map((r) => [r.id, r] as const)), [rooms]);
  const ids = useMemo(() => rooms.map((r) => r.id), [rooms]);
  const on = !!uid && deb.length >= 2 && ids.length > 0;
  const query = useQuery({
    queryKey: ["sc-chat-search", uid, deb, ids.length],
    enabled: on,
    staleTime: 30_000,
    queryFn: () => searchMyMessages(ids, deb),
  });
  const hits = useMemo((): MessageHitView[] => {
    if (!on || !query.data) return [];
    const now = new Date();
    const out: MessageHitView[] = [];
    for (const m of query.data) {
      const room = byId.get(m.conversation_id);
      if (!room || msgKind(m, now) !== "text") continue;
      const text = textOf(m);
      if (!text.toLowerCase().includes(deb.toLowerCase())) continue;
      out.push({ id: m.id, room, text, at: m.created_at, mine: m.sender_id === uid });
    }
    return out;
  }, [on, query.data, byId, deb, uid]);
  return { hits, term: deb, loading: term.length >= 2 && (term !== deb || (on && query.isLoading)), active: term.length >= 2 };
}
