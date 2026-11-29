/**
 * LINE-style extras for the new chat (owner 2026-11-29): emoji reactions, the pinned message on top of a room,
 * "กำลังพิมพ์…" and forwarding. Uses tables that already exist (anthem.message_reactions,
 * shared.conversations.announced_*) and a realtime broadcast for typing, so nothing new in the database.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getPinned, getReactions, setPinned, setReaction, subscribePinned, typingChannel, type PinnedRow, type ReactionRow } from "@/server/queries/chatExtras";
import type { ChatMsg } from "./useChatStore";

export const REACTIONS = ["❤️", "😂", "😮", "😢", "🔥", "👍"] as const;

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
        throw new Error("ส่งอีโมจิไม่สำเร็จ ลองอีกครั้ง");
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
        throw new Error(next ? "ปักหมุดไม่สำเร็จ ลองอีกครั้ง" : "เลิกปักหมุดไม่สำเร็จ ลองอีกครั้ง");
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
  if (m.event) return [m.text, `https://samecor.com/exhibition/${m.event.id}`].filter(Boolean).join("\n");
  if (m.kind === "text" || (m.text && !m.doc && !m.offer && !m.collab && !m.object)) return m.text || null;
  return null;
}

export const canForward = (m: ChatMsg) => !!m.work || !!forwardText(m);
