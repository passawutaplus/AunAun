/**
 * The one chat store of the new design (mock: `ChatStore`, copied in both ChatDock and Chat — here a single module).
 * The Chat page, the big chat popup and ChatDock all read rooms and messages through these hooks, so a change in one
 * shows in the others (same React Query keys + realtime).
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { tr } from "@/lib/i18n";
import { CHX } from "../text/chatData";
import { BLOCKED_USER_IDS_KEY, useBlockedUserIds } from "@/hooks/useBlockedUserIds";
import { useSendMessage } from "@/hooks/useChat";
import { useFollowedUserIds } from "@/hooks/useFollow";
import { openConnectChat } from "@/lib/chat/openConnectChat";
import { formatEventDates } from "@/lib/exhibitionEvents";
import { proxiedImageUrl } from "@/lib/imageProxy";
import {
  getChatEvents,
  getChatPeople,
  getGroupMembers,
  getHireRoomLocked,
  getLastMessages,
  getMessagesByIds,
  getMyBlockedIds,
  getMyRooms,
  getRoom,
  getRoomMessages,
  getRoomMeta,
  isGroupRow,
  isHireRoomLocked,
  otherOf,
  subscribeRoom,
  subscribeRooms,
  type ChatPersonRow,
  type LastMessageRow,
  type MessageRow,
  type RoomMeta,
  type RoomRow,
} from "@/server/queries/chatRooms";
import { getProfileWorks, getWorksByIds, type ProfileWorkRow } from "@/server/queries/profilePage";
import {
  blockPerson,
  createGroup,
  hideRoom,
  leaveGroup,
  markRoomRead,
  reportPerson,
  setRoomPref,
  unhideRoom,
  UNSEND_HOURS,
  unsendMessage,
  uploadChatImage,
  type ChatReportReason,
  type RoomPrefPatch,
} from "@/server/mutations/chatRooms";
import { EDIT_MINUTES, editMessage } from "@/server/queries/chatExtras";
import { profileHref } from "../main/useCreators";
import { collabOf, docOf, eventOf, meetOf, msgKind, pollOf, msgLabel, objectOf, offerOf, quoteText, textOf, type CollabCard, type DocCard, type MeetRef, type MsgKind, type PollRef, type ObjectCard, type OfferCard } from "./chatFormat";

import { chatKeys } from "./chatShell";

// Keys, unread count and useOpenChatWith live in chatShell (small, loaded with the site frame); re-exported here.
export { chatKeys, useOpenChatWith, useUnreadRooms } from "./chatShell";

export type ChatPerson = {
  id: string;
  /** Handle first, like the mock (tum.3d); the display name when there is no handle. */
  name: string;
  avatar: string;
  avatarBig: string;
  /** First CATEGORY of the person (mock: "3D", "Photography"). */
  field: string;
  href: string;
  /** Last time their app was open (green dot when recent); null for groups or when unknown. */
  activeAt?: string | null;
};

export type ChatRoom = {
  id: string;
  other: ChatPerson;
  lastAt: string | null;
  last: string;
  lastMine: boolean;
  unread: number;
  muted: boolean;
  /** Someone I do not follow opened this chat and I have not accepted or replied yet (mock "Requests"). */
  request: boolean;
  /** Room kind (connect, or an old hire / collab room shown as a plain chat) and its hire request. */
  kind: string | null;
  requestId: string | null;
  /** A group room: `other` then stands for the group (title, first member's picture); 1:1-only actions stay off. */
  group: { title: string; members: ChatPerson[] } | null;
};

export type ChatWork = { id: string; title: string; cover: string };
/**
 * The message a reply answers. `thumb` (owner 2027-01-01: "โชว์ thumbnail ภาพขนาดย่อใน reply"): a small picture of it,
 * `path` for a chat picture (signed on screen), `url` for a shared work's cover.
 */
export type ChatQuote = { id: string; mine: boolean; text: string; thumb?: { path?: string; url?: string } | null };

export type ChatEvent = { id: string; title: string; cover: string; when: string; startsOn?: string | null; endsOn?: string | null; place?: string | null };

export type ChatMsg = {
  id: string;
  me: boolean;
  at: string;
  kind: MsgKind;
  /** Bubble text (a text that links to an event: without the link line; it can be empty then). */
  text: string;
  /** Storage path of a picture. */
  path: string | null;
  work: ChatWork | null;
  /** Shared profile (kind "profile"). */
  profile: ChatPerson | null;
  /** Event card under a text that links to an event page. */
  event: ChatEvent | null;
  doc: DocCard | null;
  /** Quotation (kind "offer"). */
  offer: OfferCard | null;
  /** Collab invite (kind "collab"). */
  collab: CollabCard | null;
  object: ObjectCard | null;
  /** Picture still uploading: a preview from this device (null when the browser cannot show it, e.g. HEIC). */
  localUrl: string | null;
  /** The message this one answers: shown as a quote on top of the bubble (tap → that message). */
  replyTo: ChatQuote | null;
  /** Who sent it, in a group room (null for mine and in 1:1 rooms). */
  from: ChatPerson | null;
  /** Mine, stored and younger than 24 hours (old chat rule). */
  canUnsend: boolean;
  /** Mine, a plain text, younger than 15 minutes (owner 2026-11-29). */
  canEdit: boolean;
  editedAt: string | null;
  /** Sent by the away auto-reply. */
  auto: boolean;
  /** Group poll card (kind "poll"). */
  poll: PollRef | null;
  /** Event invite / meetup card (kind "meet"). */
  meet: MeetRef | null;
  pending: boolean;
};

/* ───────────── prefs kept on this device until the step-12 SQL is run ───────────── */

type LocalPref = { muted?: boolean; accepted_at?: string | null; seen_at?: string | null };
const localKey = (uid: string) => `sc-chat-prefs:${uid}`;
const readLocal = (uid: string): Record<string, LocalPref> => {
  try {
    return JSON.parse(localStorage.getItem(localKey(uid)) || "{}") as Record<string, LocalPref>;
  } catch {
    return {};
  }
};
const writeLocal = (uid: string, roomId: string, patch: LocalPref | null) => {
  try {
    const all = readLocal(uid);
    if (patch) all[roomId] = { ...all[roomId], ...patch };
    else delete all[roomId];
    localStorage.setItem(localKey(uid), JSON.stringify(all));
  } catch {
    /* private mode: the change lasts until reload */
  }
};

const person = (id: string, p: ChatPersonRow | undefined): ChatPerson => {
  const name = p?.username || p?.display_name?.trim() || tr(CHX.samecorUser);
  return {
    id,
    name,
    avatar: proxiedImageUrl(p?.avatar_url, 104),
    avatarBig: proxiedImageUrl(p?.avatar_url, 192),
    field: p?.sc_categories?.[0] ?? "",
    href: profileHref({ user_id: id, username: p?.username ?? null }),
    activeAt: p?.last_active_at ?? null,
  };
};

/* ───────────── rooms ───────────── */

type RoomsData = {
  rows: RoomRow[];
  meta: Record<string, RoomMeta>;
  last: Record<string, LastMessageRow>;
  people: Record<string, ChatPersonRow>;
  /** Group rooms: member ids. */
  members: Record<string, string[]>;
};

async function loadRooms(uid: string, rows: RoomRow[]): Promise<RoomsData> {
  const ids = rows.map((r) => r.id);
  const groups = rows.filter(isGroupRow);
  const members = await getGroupMembers(groups.map((g) => g.id)).catch(() => ({}) as Record<string, string[]>);
  const others = [
    ...new Set([
      ...rows.filter((r) => !isGroupRow(r)).map((r) => otherOf(r, uid)),
      ...Object.values(members).flat().filter((id) => id !== uid),
    ].filter((x): x is string => !!x)),
  ];
  const [meta, last, people] = await Promise.all([getRoomMeta(uid, ids), getLastMessages(ids), getChatPeople(others)]);
  return { rows, meta, last, people, members };
}

function toRooms(d: RoomsData, uid: string, follows: ReadonlySet<string> | undefined): ChatRoom[] {
  const local = readLocal(uid);
  const now = new Date();
  return d.rows.map((r) => {
    const isGroup = isGroupRow(r);
    const otherId = isGroup ? `group:${r.id}` : otherOf(r, uid)!;
    const memberIds = (d.members[r.id] ?? []).filter((id) => id !== uid);
    const members = memberIds.map((id) => person(id, d.people[id]));
    const m: RoomMeta = { ...(d.meta[r.id] ?? { muted: false, acceptedAt: null, seenAt: null, iSent: false, unread: 0 }) };
    const lp = local[r.id];
    if (lp?.muted !== undefined) m.muted = lp.muted;
    if (lp?.accepted_at) m.acceptedAt = lp.accepted_at;
    if (lp?.seen_at && (!m.seenAt || lp.seen_at > m.seenAt)) m.seenAt = lp.seen_at;
    const last = d.last[r.id];
    const lastAt = last?.created_at ?? r.last_message_at;
    const request = !isGroup && r.kind === "connect" && r.created_by !== uid && !follows?.has(otherId) && !m.iSent && !m.acceptedAt;
    const seenAll = !!m.seenAt && !!lastAt && m.seenAt >= lastAt;
    return {
      id: r.id,
      other: isGroup
        ? {
            id: otherId,
            name: r.title?.trim() || tr(CHX.group),
            avatar: members[0]?.avatar ?? "",
            avatarBig: members[0]?.avatarBig ?? "",
            field: `${members.length + 1} members`,
            href: "",
          }
        : person(otherId, d.people[otherId]),
      group: isGroup ? { title: r.title?.trim() || tr(CHX.group), members } : null,
      lastAt,
      last: last ? msgLabel(last, now) : "",
      lastMine: !!last && last.sender_id === uid,
      unread: seenAll ? 0 : m.unread,
      muted: m.muted,
      request,
      kind: r.kind,
      requestId: r.request_id ?? null,
    };
  });
}

/** Re-renders when mute / accept / seen kept on this device change (step-12 SQL not run yet). */
function useLocalPrefsTick() {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const on = () => setTick((n) => n + 1);
    window.addEventListener("sc-chat-prefs", on);
    return () => window.removeEventListener("sc-chat-prefs", on);
  }, []);
  return tick;
}

export function useChatRooms(enabled = true) {
  const { user } = useAuth();
  const uid = user?.id;
  const qc = useQueryClient();
  const { data: follows } = useFollowedUserIds(enabled ? uid : undefined);

  const query = useQuery({
    queryKey: chatKeys.rooms(uid),
    enabled: enabled && !!uid,
    staleTime: 15_000,
    // Online dots follow `last_active_at`, so the open list reads again every minute.
    refetchInterval: 60_000,
    queryFn: async () => loadRooms(uid!, await getMyRooms(uid!)),
  });

  useEffect(() => {
    if (!enabled || !uid) return;
    // Each mounted list has its own channel, so ChatDock and the big chat on screen together never share one.
    return subscribeRooms(uid, () => {
      void qc.invalidateQueries({ queryKey: chatKeys.rooms(uid) });
      void qc.invalidateQueries({ queryKey: chatKeys.unread(uid) });
    });
  }, [enabled, uid, qc]);

  const localTick = useLocalPrefsTick();
  const rooms = useMemo((): ChatRoom[] => {
    void localTick;
    return query.data && uid ? toRooms(query.data, uid, follows) : [];
  }, [query.data, uid, follows, localTick]);

  return { rooms, loading: query.isLoading, error: query.error, refetch: query.refetch };
}

/**
 * The open room: from the list, or read by itself when it is not in the newest 100 (old ChatInboxPage did the
 * same, e.g. `/chat/:id` from a notification). `missing` = it really is not there (or not mine, or a group room).
 */
export function useChatRoom(roomId: string | null, list: Pick<ReturnType<typeof useChatRooms>, "rooms" | "loading">) {
  const { user } = useAuth();
  const uid = user?.id;
  const inList = roomId ? list.rooms.find((r) => r.id === roomId) ?? null : null;
  const need = !!uid && !!roomId && !inList && !list.loading;
  const { data: follows } = useFollowedUserIds(need ? uid : undefined);
  const query = useQuery({
    queryKey: chatKeys.room(uid, roomId),
    enabled: need,
    staleTime: 15_000,
    queryFn: async () => {
      const row = await getRoom(roomId!, uid!);
      return row ? loadRooms(uid!, [row]) : null;
    },
  });
  const localTick = useLocalPrefsTick();
  const direct = useMemo(() => {
    void localTick;
    return query.data && uid ? toRooms(query.data, uid, follows)[0] ?? null : null;
  }, [query.data, uid, follows, localTick]);
  const room = inList ?? (need ? direct : null);
  return {
    room,
    loading: !!roomId && !room && (list.loading || (need && query.isLoading)),
    missing: need && query.isSuccess && !query.data,
    error: need && !query.data ? query.error : null,
    refetch: query.refetch,
  };
}

const LOCK_BLOCKED_BY_ME = () => tr(CHX.lockBlockedByMe);
const LOCK_BLOCKED = () => tr(CHX.lockBlocked);
const LOCK_HIRE = () => tr(CHX.lockHire);

/** Why I cannot write in this room (a block either way, or an old hire room that was locked), or null. */
export function useRoomLock(room: Pick<ChatRoom, "other" | "kind" | "requestId"> | null): string | null {
  const { user } = useAuth();
  const uid = user?.id;
  const either = useBlockedUserIds();
  const mine = useQuery({
    queryKey: [...chatKeys.lock, "mine", uid],
    enabled: !!uid && !!room,
    staleTime: 60_000,
    queryFn: () => getMyBlockedIds(uid!),
  });
  const requestId = room?.kind === "hire" ? room.requestId : null;
  const hire = useQuery({
    queryKey: [...chatKeys.lock, "hire", requestId],
    enabled: !!requestId,
    staleTime: 60_000,
    queryFn: () => getHireRoomLocked(requestId!),
  });
  if (!room) return null;
  if (mine.data?.has(room.other.id)) return LOCK_BLOCKED_BY_ME();
  if (either.has(room.other.id)) return LOCK_BLOCKED();
  return hire.data ? LOCK_HIRE() : null;
}

/* ───────────── messages ───────────── */

type PendingRow = MessageRow & { pending?: boolean; local_url?: string | null };

const eventWhen = (e: { starts_on: string | null; ends_on: string | null; location_name: string | null } | undefined) =>
  e?.starts_on ? `${formatEventDates(e.starts_on, e.ends_on)}${e.location_name ? ` · ${e.location_name}` : ""}` : "";

export function useRoomMessages(roomId: string | null, group = false) {
  const { user } = useAuth();
  const uid = user?.id;
  const qc = useQueryClient();
  const key = chatKeys.msgs(uid, roomId);
  const query = useQuery({
    queryKey: key,
    enabled: !!uid && !!roomId,
    staleTime: 0,
    queryFn: () => getRoomMessages(roomId!) as Promise<PendingRow[]>,
  });

  useEffect(() => {
    if (!uid || !roomId) return;
    return subscribeRoom(roomId, () => void qc.invalidateQueries({ queryKey: chatKeys.msgs(uid, roomId) }));
  }, [uid, roomId, qc]);

  const workIds = useMemo(
    () => [...new Set((query.data ?? []).filter((m) => m.message_type === "project" && m.project_id).map((m) => m.project_id!))].sort(),
    [query.data],
  );
  const { data: works } = useQuery({
    queryKey: ["sc-chat-works", workIds],
    enabled: workIds.length > 0,
    staleTime: 5 * 60_000,
    queryFn: () => getWorksByIds(workIds),
  });

  // Shared profiles and linked events: one read each for the whole room.
  const profileIds = useMemo(
    () => [...new Set((query.data ?? []).filter((m) => m.message_type === "profile" && !m.deleted_at).map((m) => m.profile_user_id || m.sender_id))].sort(),
    [query.data],
  );
  const { data: profiles } = useQuery({
    queryKey: ["sc-chat-profiles", profileIds],
    enabled: profileIds.length > 0,
    staleTime: 5 * 60_000,
    queryFn: () => getChatPeople(profileIds),
  });
  const eventIds = useMemo(
    () => [...new Set((query.data ?? []).map((m) => (m.deleted_at ? null : eventOf(m)?.toLowerCase())).filter((x): x is string => !!x))].sort(),
    [query.data],
  );
  const { data: events } = useQuery({
    queryKey: ["sc-chat-events", eventIds],
    enabled: eventIds.length > 0,
    staleTime: 5 * 60_000,
    queryFn: () => getChatEvents(eventIds),
  });

  // Quotes of replies: from the loaded messages, older ones read once.
  const quoteIds = useMemo(() => {
    const have = new Set((query.data ?? []).map((m) => m.id));
    return [...new Set((query.data ?? []).map((m) => m.reply_to_id).filter((x): x is string => !!x && !have.has(x)))].sort();
  }, [query.data]);
  const { data: olderQuoted } = useQuery({
    queryKey: ["sc-chat-quoted", roomId, quoteIds],
    enabled: quoteIds.length > 0,
    staleTime: 5 * 60_000,
    queryFn: () => getMessagesByIds(quoteIds),
  });

  // Group rooms: who wrote each message (one read for the whole room).
  const senderIds = useMemo(
    () => (group ? [...new Set((query.data ?? []).map((m) => m.sender_id).filter((id) => id && id !== uid))].sort() : []),
    [group, query.data, uid],
  );
  const { data: senders } = useQuery({
    queryKey: ["sc-chat-senders", senderIds],
    enabled: senderIds.length > 0,
    staleTime: 5 * 60_000,
    queryFn: () => getChatPeople(senderIds),
  });

  const items = useMemo((): ChatMsg[] => {
    const now = new Date();
    const byId = new Map((works ?? []).map((w) => [w.id, w]));
    const quoted = new Map<string, MessageRow>([...(olderQuoted ?? []), ...(query.data ?? [])].map((m) => [m.id, m]));
    const out: ChatMsg[] = [];
    for (const m of query.data ?? []) {
      const kind = msgKind(m, now);
      if (!kind) continue;
      const w = kind === "work" ? byId.get(m.project_id!) : undefined;
      const profileId = kind === "profile" ? m.profile_user_id || m.sender_id : null;
      const eventId = kind === "text" ? eventOf(m)?.toLowerCase() ?? null : null;
      const ev = eventId ? events?.[eventId] : undefined;
      out.push({
        id: m.id,
        me: m.sender_id === uid,
        at: m.created_at,
        kind,
        text: kind === "work" ? w?.title?.trim() || m.content?.trim() || tr(CHX.work) : kind === "text" ? textOf(m) : msgLabel(m, now),
        path: kind === "img" ? m.attachment_url : null,
        work: kind === "work" ? { id: m.project_id!, title: w?.title?.trim() || m.content?.trim() || tr(CHX.work), cover: workCover(w) } : null,
        profile: profileId ? { ...person(profileId, profiles?.[profileId]), ...(profiles ? null : { name: tr(CHX.profile) }) } : null,
        event: eventId
          ? {
              id: eventId,
              title: ev?.title?.trim() || tr(CHX.event),
              cover: proxiedImageUrl(ev?.cover_url, 240),
              when: eventWhen(ev),
              startsOn: ev?.starts_on ?? null,
              endsOn: ev?.ends_on ?? null,
              place: ev?.location_name ?? null,
            }
          : null,
        doc: kind === "doc" ? docOf(m.content) : null,
        offer: kind === "offer" ? offerOf(m.content) : null,
        collab: kind === "collab" ? collabOf(m.content) : null,
        object: kind === "object" ? objectOf(m.content) : null,
        localUrl: m.local_url ?? null,
        replyTo: (() => {
          const q = m.reply_to_id && kind !== "gone" ? quoted.get(m.reply_to_id) : undefined;
          if (!q) return null;
          const qKind = msgKind(q, now);
          const qWork = qKind === "work" && q.project_id ? byId.get(q.project_id) : undefined;
          const thumb =
            qKind === "img" && q.attachment_url ? { path: q.attachment_url } : qWork && (qWork.cover_url || qWork.gallery_urls?.[0]) ? { url: workCover(qWork, 120) } : null;
          return { id: q.id, mine: q.sender_id === uid, text: quoteText(q, now), thumb };
        })(),
        canUnsend:
          m.sender_id === uid && !m.pending && kind !== "gone" && now.getTime() - new Date(m.created_at).getTime() < UNSEND_HOURS * 3_600_000,
        canEdit:
          m.sender_id === uid &&
          !m.pending &&
          kind === "text" &&
          !m.auto_reply &&
          !eventOf(m) &&
          (m.message_type || "text") === "text" &&
          now.getTime() - new Date(m.created_at).getTime() < EDIT_MINUTES * 60_000,
        editedAt: m.edited_at ?? null,
        from: group && m.sender_id !== uid ? person(m.sender_id, senders?.[m.sender_id]) : null,
        auto: !!m.auto_reply,
        meet: kind === "meet" ? meetOf(m.content) : null,
        poll: kind === "poll" ? pollOf(m.content) : null,
        pending: !!m.pending,
      });
    }
    return out;
  }, [query.data, works, profiles, events, olderQuoted, uid, group, senders]);

  return { items, loading: query.isLoading, error: query.error, refetch: query.refetch };
}

/** Short words of a message on screen, for the reply bar above the text box (old chat replyPreviewText). */
/** The small picture of a message, for the reply bar while writing (same as ChatQuote.thumb). */
export function chatMsgThumb(m: ChatMsg): ChatQuote["thumb"] {
  if (m.kind === "img" && m.path) return { path: m.path };
  if (m.kind === "work" && m.work?.cover) return { url: m.work.cover };
  return null;
}

export function chatMsgQuote(m: ChatMsg): string {
  if (m.kind === "img" || m.kind === "exp") return tr(CHX.photo);
  if (m.kind === "work") return tr(CHX.workTitle, { title: m.work?.title ?? m.text }).trim();
  if (m.kind === "profile") return tr(CHX.profileName, { name: m.profile?.name ?? "" }).trim();
  if (m.kind === "doc") return `${m.doc?.kind ?? tr(CHX.doc)} ${m.doc?.number ?? ""}`.trim();
  if (m.kind === "object") return tr(CHX.productTitle, { title: m.object?.title ?? "" }).trim();
  if (m.kind === "offer") return tr(CHX.quote, { title: m.offer?.title ?? "" }).trim();
  if (m.kind === "collab") return tr(CHX.collabInviteCard);
  if (m.kind === "plan") return tr(CHX.collabPlan);
  if (m.kind === "poll") return tr(CHX.poll, { q: m.poll?.q ?? "" }).trim();
  return m.text || (m.event ? tr(CHX.eventTitle, { title: m.event.title }) : tr(CHX.message));
}

export const workCover = (w: Pick<ProfileWorkRow, "cover_url" | "gallery_urls"> | undefined, width = 520) =>
  proxiedImageUrl(w?.cover_url || w?.gallery_urls?.[0] || "", width);

/** Published works of a person: "Works" in the chat info (theirs) and "Share your work" (mine). */
export function usePersonWorks(personId: string | null | undefined) {
  return useQuery({
    queryKey: ["sc-chat-person-works", personId],
    enabled: !!personId,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<ChatWork[]> =>
      (await getProfileWorks(personId!)).map((w) => ({ id: w.id, title: w.title?.trim() || tr(CHX.work), cover: workCover(w, 240) })),
  });
}

/* ───────────── actions ───────────── */

const errText = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

export function useChatActions() {
  const { user } = useAuth();
  const uid = user?.id;
  const qc = useQueryClient();
  const send = useSendMessage();

  const refresh = useCallback(() => {
    void qc.invalidateQueries({ queryKey: chatKeys.rooms(uid) });
    void qc.invalidateQueries({ queryKey: chatKeys.unread(uid) });
  }, [qc, uid]);

  /** Shows the message at once with a clock (mock ChatDock), then the stored one replaces it. */
  const post = useCallback(
    async (roomId: string, row: Partial<PendingRow> & { message_type: string }, run: () => Promise<unknown>) => {
      const key = chatKeys.msgs(uid, roomId);
      const tmp: PendingRow = {
        id: `tmp-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        conversation_id: roomId,
        sender_id: uid!,
        content: row.content ?? "",
        attachment_url: row.attachment_url ?? null,
        message_type: row.message_type,
        project_id: row.project_id ?? null,
        created_at: new Date().toISOString(),
        deleted_at: null,
        read_at: null,
        reply_to_id: row.reply_to_id ?? null,
        pending: true,
        local_url: row.local_url ?? null,
      };
      qc.setQueryData<PendingRow[]>(key, (old) => [...(old ?? []), tmp]);
      try {
        await run();
      } catch (e) {
        qc.setQueryData<PendingRow[]>(key, (old) => (old ?? []).filter((m) => m.id !== tmp.id));
        // A block or a locked hire room may have just happened: the composer re-checks and says why.
        void qc.invalidateQueries({ queryKey: chatKeys.lock });
        void qc.invalidateQueries({ queryKey: [BLOCKED_USER_IDS_KEY, uid] });
        throw new Error(errText(e, tr(CHX.sendFailed)));
      } finally {
        void qc.invalidateQueries({ queryKey: key });
        refresh();
      }
    },
    [qc, uid, refresh],
  );

  const setPref = useCallback(
    async (roomId: string, patch: RoomPrefPatch) => {
      if (!uid) return;
      // Shows at once; once the server has it and the list is re-read, the device copy goes (before the SQL it stays).
      writeLocal(uid, roomId, patch);
      window.dispatchEvent(new Event("sc-chat-prefs"));
      const stored = await setRoomPref(uid, roomId, patch).catch(() => false);
      void qc.invalidateQueries({ queryKey: chatKeys.unread(uid) });
      if (!stored) return;
      await qc.invalidateQueries({ queryKey: chatKeys.rooms(uid) });
      writeLocal(uid, roomId, null);
      window.dispatchEvent(new Event("sc-chat-prefs"));
    },
    [uid, qc],
  );

  const sendWork = (roomId: string, work: ChatWork) =>
    post(roomId, { message_type: "project", content: work.title, project_id: work.id }, () =>
      send.mutateAsync({ conversationId: roomId, content: work.title, messageType: "project", projectId: work.id }),
    );

  return {
    /**
     * `replyTo`: the message this text answers (quote). `about`: greeting from a work — its card goes right after
     * the text, so the other person sees what it is about.
     */
    sendText: async (roomId: string, text: string, opts: { about?: ChatWork | null; replyTo?: string | null } = {}) => {
      const { about, replyTo } = opts;
      await post(roomId, { message_type: "text", content: text, reply_to_id: replyTo ?? null }, () =>
        send.mutateAsync({ conversationId: roomId, content: text, ...(replyTo ? { replyToId: replyTo } : {}) }),
      );
      // Best effort, like the old greeting ("From : <work>"): the text already went out.
      if (about) await sendWork(roomId, about).catch(() => undefined);
    },
    sendWork,
    /** Edit my text (15 minutes): the room reads again so both sides see "แก้ไขแล้ว". */
    editText: async (roomId: string, messageId: string, text: string) => {
      await editMessage(messageId, text);
      void qc.invalidateQueries({ queryKey: chatKeys.msgs(uid, roomId) });
      refresh();
    },
    /** A card blob (quotation, collab): shows at once with a clock like a text. */
    sendCard: (roomId: string, content: string) =>
      post(roomId, { message_type: "text", content }, () => send.mutateAsync({ conversationId: roomId, content })),
    /** After a document tool posted its own card (invoice, receipt): read the room again. */
    refreshRoom: (roomId: string) => {
      void qc.invalidateQueries({ queryKey: chatKeys.msgs(uid, roomId) });
      refresh();
    },
    /** The picture shows at once with a clock while it uploads (HEIC has no preview in most browsers: a grey box). */
    sendImage: (roomId: string, file: File) => {
      const local = /^image\/(jpeg|png|webp|gif)$/.test(file.type) ? URL.createObjectURL(file) : null;
      return post(roomId, { message_type: "image", local_url: local }, async () => {
        const path = await uploadChatImage(roomId, file);
        await send.mutateAsync({ conversationId: roomId, content: "", attachmentUrl: path, messageType: "image" });
      }).finally(() => {
        if (local) window.setTimeout(() => URL.revokeObjectURL(local), 30_000);
      });
    },
    /** Unsend (24 hours): goes at once on screen, comes back if the server says no. */
    unsend: async (roomId: string, msg: Pick<ChatMsg, "id" | "at">) => {
      const key = chatKeys.msgs(uid, roomId);
      const before = qc.getQueryData<PendingRow[]>(key);
      qc.setQueryData<PendingRow[]>(key, (old) => (old ?? []).map((m) => (m.id === msg.id ? { ...m, deleted_at: new Date().toISOString() } : m)));
      try {
        await unsendMessage(msg.id, msg.at);
      } catch (e) {
        if (before) qc.setQueryData(key, before);
        throw new Error(errText(e, tr(CHX.unsendFailed)));
      } finally {
        void qc.invalidateQueries({ queryKey: key });
        refresh();
      }
    },
    /** Opening a room: read it; a request is only marked seen, so the sender does not learn it was read. */
    openRoom: async (room: Pick<ChatRoom, "id" | "request" | "unread">) => {
      if (room.request) {
        await setPref(room.id, { seen_at: new Date().toISOString() });
        return;
      }
      if (room.unread) {
        await markRoomRead(room.id).catch(() => undefined);
        refresh();
      }
    },
    accept: async (roomId: string) => {
      await setPref(roomId, { accepted_at: new Date().toISOString() });
      await markRoomRead(roomId).catch(() => undefined);
      refresh();
    },
    setMuted: (roomId: string, muted: boolean) => setPref(roomId, { muted }),
    ignore: async (roomId: string) => {
      await hideRoom(uid!, roomId);
      refresh();
    },
    report: async (room: Pick<ChatRoom, "id" | "other">, reason: ChatReportReason) => {
      await reportPerson(room.other.id, room.id, reason);
      await hideRoom(uid!, room.id);
      refresh();
    },
    /** New group: returns its id (the caller opens it). */
    createGroup: async (title: string, memberIds: string[]) => {
      const id = await createGroup(title, memberIds);
      await qc.invalidateQueries({ queryKey: chatKeys.rooms(uid) });
      return id;
    },
    /** Leave a group; "hidden" = the server could not remove me yet, the room is only hidden. */
    leaveGroup: async (roomId: string) => {
      const how = await leaveGroup(uid!, roomId);
      refresh();
      return how;
    },
    block: async (room: Pick<ChatRoom, "id" | "other">) => {
      await blockPerson(uid!, room.other.id);
      await hideRoom(uid!, room.id);
      void qc.invalidateQueries({ queryKey: [BLOCKED_USER_IDS_KEY, uid] });
      void qc.invalidateQueries({ queryKey: chatKeys.lock });
      refresh();
    },
  };
}

/**
 * "ทักทาย" from a work / profile / creator card: the existing 1:1 chat with that person, or a new one.
 * Called through useOpenChatWith (chatShell), which loads this module on the first greeting.
 */
export async function openChatWithUser(
  qc: QueryClient,
  user: { id: string } | null | undefined,
  otherId: string,
): Promise<string> {
  if (!user) throw new Error(tr(CHX.signInFirst));
  // An old collab / hire room with this person is reused, so greeting does not add a second row
  // (not a hire room whose request locked the chat: it refuses new messages).
  const cached = qc.getQueryData<{ rows: RoomRow[] }>(chatKeys.rooms(user.id));
  const plain = cached?.rows.find((r) => r.kind === "connect" && otherOf(r, user.id) === otherId);
  if (plain) return plain.id;
  for (const r of cached?.rows ?? []) {
    if (otherOf(r, user.id) !== otherId || (r.kind !== "collab" && r.kind !== "hire")) continue;
    if (r.kind === "hire" && (!r.request_id || (await isHireRoomLocked(r.request_id)))) continue;
    return r.id;
  }
  const id = await openConnectChat(user.id, otherId, "").catch((e: unknown) => {
    const msg = String((e as { message?: string } | null)?.message ?? e);
    if (msg.includes("GREET_FOLLOWING_ONLY") || (e as { hint?: string } | null)?.hint === "GREET_FOLLOWING_ONLY") {
      throw new Error(tr(CHX.followersOnly));
    }
    throw e;
  });
  await unhideRoom(user.id, id).catch(() => undefined);
  await qc.invalidateQueries({ queryKey: chatKeys.rooms(user.id) });
  return id;
}
