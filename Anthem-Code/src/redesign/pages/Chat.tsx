import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type ChangeEvent, type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { proxiedImageUrl } from "@/lib/imageProxy";
import { useSignedStorageUrl } from "@/hooks/useSignedStorageUrl";
import { SC_LINKS } from "../routes";
import LoadError from "../shell/LoadError";
import { onEscape } from "../shell/panels";
import { baht, clock, dayWord, listTime, newDay } from "../chat/chatFormat";
import ChatTools, { type ChatTool } from "../chat/ChatTools";
import { CollabBar, CollabInviteCard, PlanCard } from "../chat/CollabCards";
import DocCardView, { OfferCardView } from "../chat/DocCard";
import GroupSheet from "../chat/GroupSheet";
import { InviteSheet, JoinSheet, NotifySwitch, PinBar, PollCard, PollSheet, useGroupPins, useNotifyMode, usePolls } from "../chat/GroupExtras";
import { POLL_PREFIX } from "../chat/chatFormat";
import ReportPicker from "../chat/ReportPicker";
import QuoteThumb from "../chat/QuoteThumb";
import {
  chatMsgQuote,
  chatMsgThumb,
  useChatActions,
  useChatRoom,
  useChatRooms,
  usePersonWorks,
  useRoomLock,
  useRoomMessages,
  type ChatMsg,
  type ChatPerson,
  type ChatQuote,
  type ChatRoom,
  type ChatWork,
} from "../chat/useChatStore";
import UnsendConfirm from "../chat/UnsendConfirm";
import { LinkGate, linkifyText, openLinkDirect, type ChatLink } from "../chat/chatLinks";
import RoomRow from "../chat/RoomRow";
import { DeleteRoomConfirm, RoomSheet } from "../chat/RoomMenu";
import {
  isOnline,
  noReplyDays,
  pinnedFirst,
  snippetAround,
  useChatPins,
  useHideRoom,
  useListTyping,
  useMessageSearch,
} from "../chat/useChatList";
import { ForwardSheet, MessageSheet, ReactionChips, type MessageAction } from "../chat/MessageMenu";
import { isTouchFirst, useLongPress } from "../chat/useLongPress";
import {
  awayOn,
  canForward,
  forwardText,
  useAnnotations,
  useAway,
  usePinned,
  usePlans,
  useQuickReplies,
  useReactions,
  useRoomNotes,
  useTyping,
  whenWords,
} from "../chat/useChatExtras";
import {
  AnnotateSheet,
  ChatSettingsSheet,
  ComposerMoreMenu,
  MORE_ITEMS,
  EventExtras,
  EventPickSheet,
  NoteBox,
  MeetCard,
  MeetupSheet,
  QuickMenu,
  type MoreTool,
} from "../chat/ChatMore";
import { MEET_PREFIX } from "../chat/chatFormat";
import { tr, useT } from "@/lib/i18n";
import { CHAT } from "../text/chat";
import { CHL } from "../text/chatList";
import "../styles/fonts.css";
import "../styles/tokens.css";
import "../styles/reset.css";
import "../styles/panels.css";
import "../styles/chat.css";

type Props = {
  /** Big chat popup over any page (opened from ChatDock / the header chat button): no URL change, × closes. */
  embedded?: boolean;
  onClose?: () => void;
  initialRoomId?: string | null;
  /** "ทักจากงาน": the work a greeting came from (big popup from ChatDock; on its own page: `location.state.greetWork`). */
  greetWork?: ChatWork | null;
};

const CREATORS = `${SC_LINKS.home}?tab=creators`;
const bg = (url: string | null | undefined): CSSProperties | undefined => (url ? { backgroundImage: `url(${JSON.stringify(url)})` } : undefined);

/** "@name" of a group member in bold (longest names first, so "@ton" does not cut "@tonkla"). */
function withMentions(text: string, names: string[], link: (part: string) => ReactNode = (p) => p) {
  if (!names.length || !text.includes("@")) return link(text);
  const esc = [...names].sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const re = new RegExp(`(@(?:${esc.join("|")}))(?=$|[\\s.,!?])`, "g");
  return text.split(re).map((part, i) => (i % 2 ? <b key={i} className="ch-at">{part}</b> : <Fragment key={i}>{link(part)}</Fragment>));
}

function Avatar({ room, size, hidden, who }: { room: ChatRoom; size: number; hidden?: boolean; who?: ChatPerson | null }) {
  const p = who ?? room.other;
  const src = size > 60 ? p.avatarBig : p.avatar;
  return (
    <span
      aria-hidden="true"
      className="ch-av"
      style={{ width: size, height: size, visibility: hidden ? "hidden" : undefined, ...bg(src) }}
    >
      {src ? null : p.name.slice(0, 1).toUpperCase()}
    </span>
  );
}

function Picture({ path }: { path: string }) {
  const url = useSignedStorageUrl(path);
  const t = useT(CHAT);
  return url ? (
    <a href={url} target="_blank" rel="noreferrer" className="ch-img" aria-label={t("sentPicture")} style={bg(url)} />
  ) : (
    <span role="img" aria-label={t("sentPicture")} className="ch-img" />
  );
}

/** A picture on its way up: the preview from this device (if any) under a spinner, until the stored one replaces it. */
const Uploading = ({ url }: { url: string | null }) => (
  <span role="img" aria-label={tr(CHAT.sendingPicture)} className="ch-img ch-up" style={bg(url)}>
    <span aria-hidden="true" className="ch-spin" />
  </span>
);

function MediaThumb({ path }: { path: string }) {
  const url = useSignedStorageUrl(path);
  const t = useT(CHAT);
  return <span role="img" aria-label={t("chatPicture")} className="ch-th" style={bg(url)} />;
}

const Chevron = ({ open }: { open: boolean }) => (
  <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#8A8A87" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="ch-chev" data-open={open || undefined}>
    <path d="M6 9.5l6 6 6-6" />
  </svg>
);

/**
 * Chat (mock: pages/Chat.dc.html): list · room · chat info. On its own page (`/chat`, `/chat/:id`) and as the
 * big popup of ChatDock (`embedded`). Phones: list ↔ room, each full screen (mock data-chv list / conv).
 */
export function ChatView({ embedded = false, onClose, initialRoomId = null, greetWork = null }: Props) {
  const navigate = useNavigate();
  const location = useLocation();
  const qc = useQueryClient();
  const t = useT(CHAT);
  const params = useParams<{ id?: string }>();
  const { rooms, loading, error: listError, refetch: refetchList } = useChatRooms(true);
  const actions = useChatActions();

  const [localId, setLocalId] = useState<string | null>(initialRoomId);
  const activeId = embedded ? localId : params.id ?? null;
  // A room not in the newest 100 (e.g. a notification link) is read by itself.
  const roomQ = useChatRoom(activeId, { rooms, loading });
  const cur = roomQ.room;
  const lock = useRoomLock(cur);

  // "ทักจากงาน": the card shows on top until the first message goes out with it.
  const stateWork = embedded ? null : (location.state as { greetWork?: ChatWork } | null)?.greetWork ?? null;
  const [about, setAbout] = useState<{ room: string; work: ChatWork } | null>(() => {
    const w = embedded ? greetWork : stateWork;
    return w && activeId ? { room: activeId, work: w } : null;
  });
  useEffect(() => {
    if (stateWork && params.id) setAbout({ room: params.id, work: stateWork });
  }, [location.key]); // eslint-disable-line react-hooks/exhaustive-deps

  const [filter, setFilter] = useState<"all" | "req" | "unread">("all");
  const [q, setQ] = useState("");
  const [draft, setDraft] = useState("");
  // Computers (owner 2026-11-29): a room opens with the side panel open and Works open. The panel only shows above
  // 1100px (chat.css) and tablets open it over the room (tablet.css), so those start closed.
  const [info, setInfo] = useState(() => typeof window !== "undefined" && window.matchMedia("(min-width: 1101px) and (hover: hover)").matches);
  const [find, setFind] = useState(false);
  const [fq, setFq] = useState("");
  const [share, setShare] = useState(false);
  const [sec, setSec] = useState({ works: true, media: false, priv: false });
  const [secEv, setSecEv] = useState(false);
  const [worksAll, setWorksAll] = useState(false);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [reporting, setReporting] = useState(false);
  // A tapped link that asks first (chat/chatLinks: another site, or one that looks risky).
  const [gate, setGate] = useState<Extract<ChatLink, { kind: "external" | "risky" }> | null>(null);
  const linkify = (text: string) =>
    linkifyText(text, (link) => {
      if (openLinkDirect(link, (path) => navigate(path))) return;
      if (link.kind === "external" || link.kind === "risky") setGate(link);
    });
  const [newGroup, setNewGroup] = useState(false);
  /** Text after "@" while picking a member to mention (group rooms), or null. */
  const [atQ, setAtQ] = useState<string | null>(null);
  /** A chat tool opened from outside the "+" menu (the collab bar → the plan). */
  const [tool, setTool] = useState<ChatTool | null>(null);
  /** Reply: the message the next text answers (bar above the text box). */
  const [replyTo, setReplyTo] = useState<ChatQuote | null>(null);
  /** Message whose Reply / Unsend buttons show (a tap on phones; hover / focus on PC). */
  const [sel, setSel] = useState<string | null>(null);
  const [hl, setHl] = useState<string | null>(null);
  const noticeTimer = useRef<number>();
  const logRef = useRef<HTMLDivElement>(null);
  const inRef = useRef<HTMLTextAreaElement>(null);
  // E-mail "ตอบเลย" links open /chat/:id?reply=1: put the cursor in the box once the room is on screen.
  const wantsReply = !embedded && new URLSearchParams(location.search).get("reply") === "1";
  // Clearing ?reply=1 re-runs this effect, so the focus timer must not be cleared by it.
  useEffect(() => {
    if (!wantsReply || !cur || lock) return;
    window.setTimeout(() => inRef.current?.focus(), 120);
    navigate({ pathname: location.pathname, search: "" }, { replace: true, state: location.state });
  }, [wantsReply, cur, lock, navigate, location.pathname, location.state]);

  const say = (text: string) => {
    window.clearTimeout(noticeTimer.current);
    setNotice(text);
    noticeTimer.current = window.setTimeout(() => setNotice(""), 2600);
  };
  useEffect(() => () => window.clearTimeout(noticeTimer.current), []);

  // A request opened by link (e.g. from a notification) shows under Requests.
  useEffect(() => {
    if (cur) setFilter((f) => (cur.request ? "req" : f === "req" ? "all" : f));
  }, [cur?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Opening a room reads it (a request is only "seen": the sender does not learn it was read until Accept).
  const readKey = cur ? `${cur.id}:${cur.unread}` : "";
  useEffect(() => {
    if (cur?.unread) void actions.openRoom(cur);
  }, [readKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const { items, loading: msgsLoading, error: msgsError, refetch: refetchMsgs } = useRoomMessages(cur?.id ?? null, !!cur?.group);
  const theirWorks = usePersonWorks(info && cur && !cur.group ? cur.other.id : null);
  const { user } = useAuth();
  const react = useReactions(cur?.id ?? null, items.map((m) => m.id), user?.id);
  const pin = usePinned(cur?.id ?? null);
  const groupId = cur?.group ? cur.id : null;
  const polls = usePolls(groupId, user?.id);
  const gpins = useGroupPins(groupId, user?.id);
  const notify = useNotifyMode(groupId, user?.id);
  // Several pins in a group once its SQL ran; the single pin otherwise.
  const multiPin = !!cur?.group && gpins.ready;
  const hasPin = multiPin ? gpins.list.length > 0 : !!pin.pinned;
  const [inviteOpen, setInviteOpen] = useState(false);
  const joinCode = !embedded ? new URLSearchParams(location.search).get("join") : null;
  const typing = useTyping(cur && !cur.request && !cur.group ? cur.id : null, user?.id);
  /** The message whose "…" box is open, and the one being forwarded. */
  const [menuFor, setMenuFor] = useState<ChatMsg | null>(null);
  // Touch screens and the store app (owner 2026-12-12): no buttons beside a bubble; a long-press opens its box.
  // A mouse keeps the hover buttons.
  const [touch] = useState(isTouchFirst);
  const press = useLongPress<ChatMsg>((m) => {
    if (m.pending || m.kind === "gone" || m.id.startsWith("tmp")) return;
    navigator.vibrate?.(8);
    setSel(null);
    setMenuFor(m);
  });
  const [fwd, setFwd] = useState<ChatMsg | null>(null);
  const plans = usePlans(cur?.id ?? null, user?.id);
  const notes = useAnnotations(cur?.id ?? null, user?.id);
  const roomNotes = useRoomNotes(user?.id);
  const [settings, setSettings] = useState(false);
  const quick = useQuickReplies(user?.id);
  const away = useAway(user?.id);
  /** Composer "+" menu, the quick replies over it, and the box it opened. */
  const [more, setMore] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [moreTool, setMoreTool] = useState<Exclude<MoreTool, "quick"> | null>(null);
  /** My text being edited (15 minutes). */
  const [editing, setEditing] = useState<{ id: string; text: string; before: string } | null>(null);
  /** The picture whose comments are open. */
  const [annot, setAnnot] = useState<ChatMsg | null>(null);
  // Share a work (owner 2026-11-29): my works, or switch to the other person's.
  /** "me", "them" (1:1) or a member's id (group, owner 2026-12-06). */
  const [shareWho, setShareWho] = useState<string>("me");
  const shareId = shareWho === "me" ? user?.id : shareWho === "them" ? (cur?.group ? user?.id : cur?.other.id) : shareWho;
  const shareName = shareWho === "them" ? cur?.other.name : cur?.group?.members.find((m) => m.id === shareWho)?.name;
  const myWorks = usePersonWorks(share ? shareId : null);
  const aboutWork = about && cur && about.room === cur.id && !items.some((m) => m.work?.id === about.work.id) ? about.work : null;

  // Open a room / send → the newest message (mock logEnd).
  const logKey = cur ? `${cur.id}:${items.length}` : "";
  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [logKey]);

  // Keyboard opens / closes or the box grows: keep the newest message above the input bar.
  useEffect(() => {
    const vv = window.visualViewport;
    const keep = () => {
      const el = logRef.current;
      if (el && document.activeElement === inRef.current) el.scrollTop = el.scrollHeight;
    };
    vv?.addEventListener("resize", keep);
    const ta = inRef.current;
    const onFocus = () => window.setTimeout(keep, 300);
    ta?.addEventListener("focus", onFocus);
    return () => {
      vv?.removeEventListener("resize", keep);
      ta?.removeEventListener("focus", onFocus);
    };
  }, [cur?.id]);

  // The text box grows with the lines (Shift+Enter), up to its max height in chat.css.
  useLayoutEffect(() => {
    const el = inRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
    const log = logRef.current;
    if (log && document.activeElement === el) log.scrollTop = log.scrollHeight;
  }, [draft, cur?.id]);

  useEffect(() => (embedded && onClose ? onEscape(onClose) : undefined), [embedded, onClose]);

  useEffect(() => {
    setFind(false);
    setFq("");
  }, [cur?.id]);

  const go = (id: string | null) => {
    setDraft("");
    setFind(false);
    setFq("");
    setShare(false);
    setShareWho("me");
    setAtQ(null);
    setWorksAll(false);
    setReporting(false);
    setReplyTo(null);
    setSel(null);
    setTool(null);
    setMenuFor(null);
    setFwd(null);
    setMore(false);
    setQuickOpen(false);
    setMoreTool(null);
    setEditing(null);
    setAnnot(null);
    if (embedded) setLocalId(id);
    else navigate(id ? `/chat/${id}` : SC_LINKS.chat, { replace: !!id && !!activeId });
  };

  const onReq = filter === "req";
  const onUnread = filter === "unread";
  const reqN = rooms.filter((r) => r.request).length;
  const unreadN = rooms.filter((r) => !r.request && r.unread > 0).length;
  const query = q.trim().toLowerCase();
  // Chat list extras (owner 2026-12-16): pins on top, Unread chip, search inside messages, delete with Undo.
  const pins = useChatPins(user?.id);
  const hider = useHideRoom(user?.id);
  const tl = useT(CHL);
  const list = pinnedFirst(
    rooms.filter(
      (r) =>
        (onReq ? r.request : !r.request) &&
        (!query || r.other.name.toLowerCase().includes(query)) &&
        (!onUnread || query || r.unread > 0 || r.id === activeId),
    ),
    onReq ? {} : pins.pins,
  );
  const msgSearch = useMessageSearch(rooms, q, user?.id);
  const pairIds = useMemo(() => rooms.filter((r) => !r.group && !r.request).map((r) => r.id), [rooms]);
  const typingRooms = useListTyping(pairIds, cur && !cur.group && !cur.request ? cur.id : null, user?.id);
  /** The row slid open (Pin / Delete showing), the chat whose box is open, the one asking before delete. */
  const [openRow, setOpenRow] = useState<string | null>(null);
  const [menuRoom, setMenuRoom] = useState<ChatRoom | null>(null);
  const [delRoom, setDelRoom] = useState<ChatRoom | null>(null);
  const [undoOf, setUndoOf] = useState<{ room: ChatRoom; pinned: boolean } | null>(null);
  const [srNote, setSrNote] = useState("");
  const undoTimer = useRef<number>();
  useEffect(() => () => window.clearTimeout(undoTimer.current), []);
  useEffect(() => setOpenRow(null), [filter, query]);

  const togglePin = (r: ChatRoom) => {
    const on = !pins.pins[r.id];
    // No visible notice (owner 2026-12-16): the row moving to the top with its pin says it. Screen readers
    // still hear it.
    pins.setPin(r.id, on).then(
      () => setSrNote(on ? tl("pinned") : tl("unpinned")),
      () => say(tl("failed")),
    );
  };
  const toggleMute = (r: ChatRoom) => {
    actions.setMuted(r.id, !r.muted).then(
      () => say(r.muted ? tl("unmuted") : tl("muted")),
      () => say(tl("failed")),
    );
  };
  const deleteRoom = (r: ChatRoom) => {
    const pinned = !!pins.pins[r.id];
    if (activeId === r.id) go(null);
    hider.hide(r.id, pinned).then(
      () => {
        window.clearTimeout(undoTimer.current);
        setUndoOf({ room: r, pinned });
        undoTimer.current = window.setTimeout(() => setUndoOf(null), 5000);
      },
      () => say(tl("failed")),
    );
  };
  const undoDelete = () => {
    if (!undoOf) return;
    window.clearTimeout(undoTimer.current);
    const { room: r, pinned } = undoOf;
    setUndoOf(null);
    hider.undo(r.id, pinned).catch(() => say(tl("failed")));
  };

  const run = async (fn: () => Promise<unknown>, done?: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      if (done) say(done);
    } catch (e) {
      say(e instanceof Error && e.message ? e.message : t("failedRetry"));
    } finally {
      setBusy(false);
    }
  };
  const removeCur = (fn: () => Promise<unknown>, done: string) =>
    void run(async () => {
      await fn();
      setInfo(false);
      go(null);
    }, done);

  const atList = cur?.group && atQ !== null ? cur.group.members.filter((p) => p.name.toLowerCase().includes(atQ)).slice(0, 6) : [];
  const mention = (name: string) => {
    const el = inRef.current;
    const end = el?.selectionStart ?? draft.length;
    const head = draft.slice(0, end).replace(/@([^\s@]{0,30})$/, `@${name} `);
    setDraft(head + draft.slice(end));
    setAtQ(null);
    window.setTimeout(() => {
      el?.focus();
      el?.setSelectionRange(head.length, head.length);
    }, 0);
  };

  const send = () => {
    const text = draft.trim();
    if (!cur || !text || lock) return;
    if (editing) {
      const e = editing;
      setEditing(null);
      setDraft(e.before);
      if (text === e.text) return;
      void actions.editText(cur.id, e.id, text).then(
        () => say(t("edited")),
        (err: unknown) => say(err instanceof Error ? err.message : t("editFailed")),
      );
      return;
    }
    setQuickOpen(false);
    const work = aboutWork;
    const answer = replyTo;
    setDraft("");
    setReplyTo(null);
    typing.stop();
    void actions.sendText(cur.id, text, { about: work, replyTo: answer?.id }).then(
      () => {
        if (work) setAbout(null);
      },
      (e: unknown) => {
        setDraft((d) => d || text);
        setReplyTo((r) => r ?? answer);
        say(e instanceof Error ? e.message : t("sendFailed"));
      },
    );
  };
  const startReply = (m: ChatMsg) => {
    setReplyTo({ id: m.id, mine: m.me, text: chatMsgQuote(m), thumb: chatMsgThumb(m) });
    setSel(null);
    inRef.current?.focus();
  };
  // Unsend asks first (owner 2026-11-29).
  const [askUnsend, setAskUnsend] = useState<ChatMsg | null>(null);
  const unsend = (m: ChatMsg) => {
    if (!cur) return;
    setSel(null);
    if (replyTo?.id === m.id) setReplyTo(null);
    void actions.unsend(cur.id, m).catch((e: unknown) => say(e instanceof Error ? e.message : t("unsendFailed")));
  };
  /** Tap a quote → the message it answers (when it is among the loaded ones), lit for a moment. */
  const jump = (id: string) => {
    const el = logRef.current?.querySelector<HTMLElement>(`[data-mid="${id}"]`);
    if (!el) {
      say(t("tooOld"));
      return;
    }
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    setHl(id);
    window.setTimeout(() => setHl((v) => (v === id ? null : v)), 1500);
  };
  /** A tap on a message row (not on a link / button / a box drawn over the chat) shows its buttons. */
  const pickRow = (e: MouseEvent<HTMLDivElement>, m: ChatMsg) => {
    const t = e.target as HTMLElement;
    if (touch || !e.currentTarget.contains(t) || t.closest("a, button, input, textarea, label")) return;
    setSel((v) => (v === m.id ? null : m.id));
  };
  const sendReport = (reason: Parameters<typeof actions.report>[1]) => {
    if (!cur) return;
    removeCur(async () => {
      await actions.report(cur, reason);
      setReporting(false);
    }, t("reported"));
  };
  const sendWork = (w: ChatWork) => {
    if (!cur) return;
    setShare(false);
    void actions.sendWork(cur.id, w).catch((e: unknown) => say(e instanceof Error ? e.message : t("sendFailed")));
  };
  const pickImg = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f || !cur || lock) return;
    void actions.sendImage(cur.id, f).catch((err: unknown) => say(err instanceof Error ? err.message : t("sendPictureFailed")));
  };
  // Enter sends, Shift+Enter is a new line (not while a Thai / IME word is being composed).
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (atList.length && (e.key === "Enter" || e.key === "Tab") && !e.nativeEvent.isComposing) {
      e.preventDefault();
      mention(atList[0].name);
      return;
    }
    if (atQ !== null && e.key === "Escape") {
      e.stopPropagation();
      setAtQ(null);
      return;
    }
    // Phones/tablets (touch keyboard): Enter = new line, the arrow button sends.
    // Computers: Enter sends, Shift+Enter = new line.
    const touchKeyboard = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
    if (e.key === "Enter" && !e.shiftKey && !touchKeyboard && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    }
    // Esc while replying / editing drops that first (the big popup stays open).
    if (e.key === "Escape" && (replyTo || editing || quickOpen) && !e.nativeEvent.isComposing) {
      e.stopPropagation();
      if (quickOpen) setQuickOpen(false);
      else if (editing) {
        setDraft(editing.before);
        setEditing(null);
      } else setReplyTo(null);
    }
  };
  // Search in this chat (owner 2026-12-12): a header button opens the bar; × / Esc / another room closes it and
  // takes the dimming off. The bar used to open from the side panel with no way to close it but that panel.
  const closeFind = () => {
    setFind(false);
    setFq("");
    setHl(null);
  };
  const toggleFind = () => {
    if (find) {
      closeFind();
      return;
    }
    if (window.matchMedia("(max-width: 1100px), (hover: none)").matches) setInfo(false);
    setFq("");
    setFind(true);
    window.setTimeout(() => document.getElementById("ch-f")?.focus(), 30);
  };
  const closeX = (e: MouseEvent) => {
    if (embedded && onClose) {
      e.preventDefault();
      onClose();
    }
  };
  const toProfile = () => {
    if (embedded) onClose?.();
  };

  const fqn = fq.trim().toLowerCase();
  let hits = 0;
  const msgs = items.map((m, k) => {
    const prev = items[k - 1];
    const day = newDay(prev?.at, m.at);
    const first = !prev || prev.me !== m.me || prev.from?.id !== m.from?.id || day;
    const hit = !fqn || m.text.toLowerCase().includes(fqn);
    if (fqn && hit) hits++;
    return { m, day, first, hit, gap: first && k > 0 && !day };
  });
  const pics = items.filter((m) => m.kind === "img" && m.path);
  const mentionNames = cur?.group ? cur.group.members.map((p) => p.name) : [];
  // Group board (owner 2026-12-06): every work shared in the room, newest first, once each.
  const sharedWorks = cur?.group
    ? [...new Map(items.filter((m) => m.kind === "work" && m.work).reverse().map((m) => [m.work!.id, m.work!] as const)).values()]
    : [];
  const works = theirWorks.data ?? [];
  const showInfo = info && !!cur;
  const now = new Date();
  const nowMs = now.getTime();
  // Phones: a room opened by link shows its column while it loads (or says it is not there).
  const chv = (embedded ? "e" : "") + (cur || activeId ? "conv" : "list");

  const roomList = (
    <aside className="ch-list" aria-label={t("chatList")}>
      <div className="ch-lh">
        <h1 lang="en">Chat</h1>
        <button
          type="button"
          className="ch-rb cx-gear"
          aria-label={t("newGroup")}
          title={t("newGroup")}
          aria-haspopup="dialog"
          onClick={() => setNewGroup(true)}
        >
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
            {/* Three people and a + (owner 2026-12-11) */}
            <circle cx="9" cy="8" r="2.6" />
            <circle cx="4.6" cy="10" r="1.9" />
            <circle cx="13.4" cy="10" r="1.9" />
            <path d="M4.5 19.5a4.5 4.5 0 0 1 9 0M1.5 17a3.2 3.2 0 0 1 3-3.2M16.5 17a3.2 3.2 0 0 0-3-3.2M19.5 4.5v5M17 7h5" />
          </svg>
        </button>
        <button
          type="button"
          className="ch-rb cx-gear"
          aria-label={t("chatSettingsLabel")}
          title={t("chatSettings")}
          aria-haspopup="dialog"
          data-on={awayOn(away.away) || undefined}
          onClick={() => setSettings(true)}
        >
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
            <circle cx="16" cy="7" r="2" />
            <circle cx="10" cy="17" r="2" />
          </svg>
        </button>
      </div>
      {awayOn(away.away) ? (
        <button type="button" className="cx-away" onClick={() => setSettings(true)}>
          <span lang="en">Away</span> {t("awayOn")}{away.away?.until ? t("awayUntil", { when: whenWords(away.away.until) }) : ""}
        </button>
      ) : null}
      <div className="ch-q">
        <label htmlFor="ch-q" className="sc-sr">{tl("searchAll")}</label>
        <div>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#8A8A87" strokeWidth="1.6" strokeLinecap="round">
            <circle cx="11" cy="11" r="6.5" />
            <path d="M16 16l4 4" />
          </svg>
          <input id="ch-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tl("searchAll")} />
        </div>
      </div>
      <div role="group" aria-label={t("filterChats")} lang="en" className="ch-filters">
        {(
          [
            ["all", "Messages", 0],
            ["unread", "Unread", unreadN],
            ["req", `Requests${reqN ? ` ${reqN}` : ""}`, 0],
          ] as const
        ).map(([k, label, n]) => (
          <button
            key={k}
            type="button"
            className="ch-chip"
            aria-pressed={filter === k}
            onClick={() => {
              setFilter(k);
              if (cur && (k === "req") !== cur.request) go(null);
            }}
          >
            {label}
            {n ? <i className="cl-cn">{n}</i> : null}
          </button>
        ))}
      </div>
      {onReq && reqN > 0 ? <p className="ch-hint">{t("requestsHint")}</p> : null}
      {notice && !cur ? (
        <p role="status" className="ch-notice">
          {notice}
        </p>
      ) : null}
      <div className="ch-rows">
        {query && (list.length || msgSearch.active) ? <p className="cl-sec">{tl("people")}</p> : null}
        {msgSearch.active && !list.length ? <p className="cl-none">{tl("noName")}</p> : null}
        {list.map((r) => {
          const pairOnly = !r.group && !r.request;
          return (
            <RoomRow
              key={r.id}
              room={r}
              now={now}
              active={r.id === activeId}
              pinned={!onReq && !!pins.pins[r.id]}
              online={pairOnly && isOnline(r.other.activeAt, nowMs)}
              typing={pairOnly && typingRooms.has(r.id)}
              noReply={noReplyDays(r, nowMs)}
              tags={
                <>
                  {r.kind === "collab" ? (
                    <span lang="en" className="ct-tag">
                      Collab
                    </span>
                  ) : null}
                </>
              }
              open={openRow === r.id}
              onOpenChange={(o) => setOpenRow(o ? r.id : null)}
              onSelect={() => {
                setOpenRow(null);
                go(r.id);
              }}
              onMenu={() => {
                setOpenRow(null);
                setMenuRoom(r);
              }}
              onPin={() => togglePin(r)}
              onDelete={() => setDelRoom(r)}
            />
          );
        })}
        {msgSearch.active ? (
          <>
            <p className="cl-sec" aria-live="polite">
              {msgSearch.loading ? tl("searching") : tl("hitsN", { n: msgSearch.hits.length })}
            </p>
            {!msgSearch.loading && !msgSearch.hits.length ? <p className="cl-none">{tl("noHits")}</p> : null}
            {msgSearch.hits.map((h) => {
              const [before, match, after] = snippetAround(h.text, msgSearch.term);
              return (
                <RoomRow
                  key={h.id}
                  room={h.room}
                  now={now}
                  active={false}
                  pinned={false}
                  online={false}
                  typing={false}
                  noReply={0}
                  snippet={{ before, match, after, at: h.at, mine: h.mine }}
                  open={false}
                  onOpenChange={() => undefined}
                  onSelect={() => go(h.room.id)}
                  onMenu={() => setMenuRoom(h.room)}
                  onPin={() => togglePin(h.room)}
                  onDelete={() => setDelRoom(h.room)}
                />
              );
            })}
          </>
        ) : null}
        {listError && !rooms.length ? <LoadError label={t("listLoadError")} onRetry={() => void refetchList()} /> : null}
        {!loading && !listError && !list.length && !msgSearch.active ? (
          <div className="ch-empty">
            <p>{query ? t("noMatch") : onReq ? t("noRequests") : onUnread && rooms.length ? tl("allRead") : t("noChats")}</p>
            {!query && !onReq && !(onUnread && rooms.length) ? (
              <Link to={CREATORS} onClick={toProfile}>
                {t("browseCreators")}
              </Link>
            ) : null}
          </div>
        ) : null}
        <p role="status" className="sc-sr">
          {srNote}
        </p>
        {undoOf ? (
          <div role="status" className="cl-toast">
            <span>{tl("deleted")}</span>
            <button type="button" onClick={undoDelete}>
              {tl("undo")}
            </button>
          </div>
        ) : null}
      </div>
      {menuRoom ? (
        <RoomSheet
          room={menuRoom}
          pinned={!!pins.pins[menuRoom.id]}
          onPin={() => togglePin(menuRoom)}
          onMute={() => toggleMute(menuRoom)}
          onDelete={() => setDelRoom(menuRoom)}
          onClose={() => setMenuRoom(null)}
        />
      ) : null}
      {delRoom ? <DeleteRoomConfirm room={delRoom} onYes={() => deleteRoom(delRoom)} onClose={() => setDelRoom(null)} /> : null}
    </aside>
  );

  const bubble = (m: ChatMsg) => {
    if (m.kind === "img" && m.pending) return <Uploading url={m.localUrl} />;
    if (m.kind === "img" && m.path) {
      const n = notes.byMsg[m.id]?.filter((a) => !a.resolved_at).length ?? 0;
      const all = notes.byMsg[m.id]?.length ?? 0;
      return (
        <span className="cx-picw">
          <Picture path={m.path} />
          {all ? (
            <button type="button" className="cx-picn" aria-label={t("pictureNotes", { n: all })} onClick={() => setAnnot(m)}>
              <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 5h14v10H9l-4 4z" />
              </svg>
              {n || all}
            </button>
          ) : null}
        </span>
      );
    }
    if (m.kind === "profile" && m.profile)
      return (
        <Link to={m.profile.href} className="ch-card-l ch-prof" onClick={toProfile}>
          <span aria-hidden="true" className="ch-av" style={{ width: 44, height: 44, ...bg(m.profile.avatar) }}>
            {m.profile.avatar ? null : m.profile.name.slice(0, 1).toUpperCase()}
          </span>
          <span className="ch-wt">
            <span lang="en">Profile</span>
            <span>{m.profile.name}</span>
            {m.profile.field ? <span className="ch-cs">{m.profile.field}</span> : null}
          </span>
        </Link>
      );
    if (m.kind === "doc" && m.doc) return <DocCardView doc={m.doc} />;
    if (m.kind === "offer" && m.offer) return <OfferCardView offer={m.offer} />;
    if (m.kind === "collab" && m.collab && cur) return <CollabInviteCard card={m.collab} room={cur} mine={m.me} say={say} onClose={toProfile} />;
    if (m.kind === "plan" && cur) return <PlanCard room={cur} say={say} />;
    if (m.kind === "poll" && m.poll)
      return (
        <PollCard
          poll={polls.byId.get(m.poll.id)}
          votes={polls.votesOf(m.poll.id)}
          uid={user?.id}
          fallback={m.poll.q}
          canVote={canWrite}
          onVote={(i) => {
            const p = polls.byId.get(m.poll!.id);
            if (p) void polls.vote(p, i).catch((e: unknown) => say(e instanceof Error ? e.message : t("voteFailed")));
          }}
          onClose={() => void polls.close(m.poll!.id).then(() => say(t("pollClosed")), (e: unknown) => say(e instanceof Error ? e.message : t("failed")))}
        />
      );
    if (m.kind === "meet" && m.meet && cur)
      return (
        <MeetCard
          plan={plans.byId.get(m.meet.id)}
          fallbackTitle={m.meet.title}
          kind={m.meet.kind}
          uid={user?.id}
          otherName={cur.other.name}
          people={cur.group?.members}
          canAnswer={canWrite}
          onRsvp={(st) => void plans.rsvp(m.meet!.id, st).catch((e: unknown) => say(e instanceof Error ? e.message : t("rsvpFailed")))}
          onCancel={() => void plans.cancel(m.meet!.id).then(() => say(t("meetCancelled")), (e: unknown) => say(e instanceof Error ? e.message : t("failed")))}
        />
      );
    if (m.kind === "gone")
      return (
        <span className="ch-bub ch-unsent" data-me={m.me || undefined}>
          {m.text}
        </span>
      );
    if (m.kind === "object" && m.object) {
      const o = m.object;
      const inner = (
        <>
          {o.cover ? <span aria-hidden="true" className="ch-wth" style={bg(o.cover)} /> : null}
          <span className="ch-wt">
            <span>{t("product")}</span>
            <span>{o.title}</span>
            {o.price || o.note ? <span className="ch-cs">{[o.price ? baht(o.price) : "", o.note].filter(Boolean).join(" · ")}</span> : null}
          </span>
        </>
      );
      return o.id ? (
        <Link to={`/object/${o.id}`} className="ch-work" onClick={toProfile}>
          {inner}
        </Link>
      ) : (
        <span className="ch-work">{inner}</span>
      );
    }
    if (m.kind === "exp" || (m.kind === "img" && !m.path))
      return (
        <span className="ch-exp">
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#C8C8C5" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="8.5" />
            <path d="M12 7.5V12l3 2" />
          </svg>
          {t("pictureExpired")}
        </span>
      );
    if (m.kind === "work" && m.work)
      return (
        <Link to={`/showcase/${m.work.id}`} className="ch-work" onClick={toProfile}>
          <span aria-hidden="true" className="ch-wth" style={bg(m.work.cover)} />
          <span className="ch-wt">
            <span lang="en">Work</span>
            <span>{m.work.title}</span>
          </span>
        </Link>
      );
    const ev = m.event;
    const q = m.replyTo;
    const text =
      m.text || q ? (
        <span className="ch-bub" data-me={m.me || undefined}>
          {q ? (
            <button type="button" className="ch-quote" data-thumb={q.thumb ? "" : undefined} aria-label={t("goToQuoted", { text: q.text })} onClick={() => jump(q.id)}>
              <QuoteThumb thumb={q.thumb} />
              <span className="ch-quote-t">
                <span>{q.mine ? t("you") : cur?.other.name}</span>
                <span>{q.text}</span>
              </span>
            </button>
          ) : null}
          {m.auto ? (
            <span className="cx-auto" lang="en">
              Auto-reply
            </span>
          ) : null}
          {cur?.group ? withMentions(m.text, mentionNames, linkify) : linkify(m.text)}
        </span>
      ) : null;
    if (!ev) return text;
    return (
      <span className="ch-stack" data-me={m.me || undefined}>
        {text}
        <Link to={`/exhibition/${ev.id}`} className="ch-card-l ch-ev" onClick={toProfile}>
          <span aria-hidden="true" className="ch-ev-th" style={bg(ev.cover)}>
            {ev.cover ? null : (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#8A8A87" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                <rect x="4" y="5.5" width="16" height="14" rx="2.5" />
                <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
              </svg>
            )}
          </span>
          <span className="ch-wt">
            <span lang="en">Event</span>
            <span>{ev.title}</span>
            {ev.when ? <span className="ch-cs">{ev.when}</span> : null}
          </span>
        </Link>
        <EventExtras event={ev} />
      </span>
    );
  };

  // Reply (when I can write here) · Unsend (mine, 24 hours). On the outer side of the bubble.
  const canWrite = !!cur && !cur.request && !lock;
  const msgActs = (m: ChatMsg) =>
    m.pending || m.kind === "gone" ? null : touch ? (
      // Long-press opens the box; screen readers get a hidden button for it.
      m.id.startsWith("tmp") ? null : (
        <button type="button" className="sc-sr" aria-haspopup="dialog" onClick={() => setMenuFor(m)}>
          {t("moreOptions")}
        </button>
      )
    ) : (
      <span className="ch-macts" data-me={m.me || undefined}>
        {canWrite ? (
          <button type="button" className="ch-mact" aria-label={t("replyThis")} title={t("reply")} onClick={() => startReply(m)}>
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9.5 7L4.5 12l5 5" />
              <path d="M4.5 12H14a5.5 5.5 0 0 1 5.5 5.5V19" />
            </svg>
          </button>
        ) : null}
        {m.id.startsWith("tmp") ? null : (
          <button type="button" className="ch-mact" aria-label={t("moreOptions")} title={t("more")} aria-haspopup="dialog" onClick={() => setMenuFor(m)}>
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <circle cx="5.5" cy="12" r="1.4" />
              <circle cx="12" cy="12" r="1.4" />
              <circle cx="18.5" cy="12" r="1.4" />
            </svg>
          </button>
        )}
        {m.canUnsend ? (
          <button type="button" className="ch-mact" aria-label={t("unsendThis")} title={t("unsend")} onClick={() => setAskUnsend(m)}>
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" />
            </svg>
          </button>
        ) : null}
      </span>
    );

  const ic = (d: string) => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
  /** What the "…" box of a message offers (only what fits it). */
  const menuActions = (m: ChatMsg): MessageAction[] => {
    const out: MessageAction[] = [];
    const text = forwardText(m);
    const quote = chatMsgQuote(m);
    if (canWrite) out.push({ key: "reply", label: t("reply"), icon: ic("M9.5 7L4.5 12l5 5M4.5 12H14a5.5 5.5 0 0 1 5.5 5.5V19"), run: () => startReply(m) });
    if (text)
      out.push({
        key: "copy",
        label: t("copy"),
        icon: ic("M9 9h10v10H9zM5 15V5h10"),
        run: () =>
          void navigator.clipboard?.writeText(text).then(
            () => say(t("copied")),
            () => say(t("copyFailed")),
          ),
      });
    if (canWrite && quote && multiPin) {
      const pinned = gpins.isPinned(m.id);
      if (pinned || !gpins.full)
        out.push({
          key: "pin",
          label: pinned ? t("unpin") : t("pin"),
          icon: ic("M9 4h6l-1 6 3 3H7l3-3-1-6zM12 13v7"),
          run: () =>
            void (pinned ? gpins.unpin(m.id) : gpins.pin(m.id, quote)).then(
              () => say(pinned ? t("unpinned") : t("pinnedGroup")),
              (e: unknown) => say(e instanceof Error ? e.message : t("failed")),
            ),
        });
    } else if (canWrite && quote) {
      const pinned = pin.pinned?.messageId === m.id;
      out.push({
        key: "pin",
        label: pinned ? t("unpin") : t("pinTop"),
        icon: ic("M9 4h6l-1 6 3 3H7l3-3-1-6zM12 13v7"),
        run: () =>
          void (pinned ? pin.unpin() : pin.pin(m, quote)).then(
            () => say(pinned ? t("unpinned") : t("pinnedPair")),
            (e: unknown) => say(e instanceof Error ? e.message : t("failed")),
          ),
      });
    }
    // "Edit message" removed from the menu (owner 2026-12-12: not used).
    if (m.kind === "img" && m.path)
      out.push({
        key: "annot",
        label: (notes.byMsg[m.id]?.length ?? 0) ? t("pictureCommentsN", { n: notes.byMsg[m.id].length }) : t("pictureComments"),
        icon: ic("M5 5h14v10H9l-4 4zM12 8.5v3M10.5 10h3"),
        run: () => setAnnot(m),
      });
    if (canForward(m)) out.push({ key: "fwd", label: t("forward"), icon: ic("M14.5 7l5 5-5 5M19.5 12H10a5.5 5.5 0 0 0-5.5 5.5V19"), run: () => setFwd(m) });
    if (text && !m.me)
      out.push({
        key: "tr",
        label: t("translate"),
        icon: ic("M4 6h9M8.5 4v2M6 6c.5 3 2.5 5.5 5 7M11 6c-.5 3-2.5 5.5-5 7M13 20l3.5-8 3.5 8M14.2 17.5h4.6"),
        run: () => window.open(`https://translate.google.com/?sl=auto&tl=${/[\u0E00-\u0E7F]/.test(text) ? "en" : "th"}&text=${encodeURIComponent(text.slice(0, 900))}`, "_blank", "noopener,noreferrer"),
      });
    if (m.canUnsend) out.push({ key: "unsend", label: t("unsend"), danger: true, icon: ic("M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"), run: () => setAskUnsend(m) });
    return out;
  };

  const sendPlan = (p: Parameters<typeof plans.create>[0]) => {
    if (!cur) return;
    const roomId = cur.id;
    void run(async () => {
      const id = await plans.create(p);
      await actions.sendCard(roomId, MEET_PREFIX + JSON.stringify({ id, kind: p.kind, title: p.title }));
      setMoreTool(null);
    }, p.kind === "meetup" ? t("meetupSent") : t("eventSent"));
  };
  const roomPlans = plans.list.filter((p) => !p.cancelled_at);

  const whoInner = cur ? (
    <>
          <Avatar room={cur} size={48} />
          <span className="ch-whot">
            <span className="ch-whon">{cur.other.name}</span>
            {typing.theirs ? (
              <span className="ch-whos cx-typing" role="status">
                {t("typing")}
                <span aria-hidden="true" className="cx-dots">
                  <i />
                  <i />
                  <i />
                </span>
              </span>
            ) : (
              <span className="ch-whos">{cur.group ? cur.other.field : (cur.other.field ? `${cur.other.field} · ` : "") + t("viewProfile")}</span>
            )}
          </span>
    </>
  ) : null;

  const room = cur ? (
    <>
      <div className="ch-rh">
        <button type="button" className="ch-rb ch-back" aria-label={t("backToList")} onClick={() => go(null)}>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 12H5M11 6l-6 6 6 6" />
          </svg>
        </button>
        {cur.group ? (
          <div className="ch-who">{whoInner}</div>
        ) : (
          <Link to={cur.other.href} className="ch-who" onClick={toProfile}>
            {whoInner}
          </Link>
        )}
        <button
          type="button"
          className="ch-rb ch-srch"
          aria-label={t("searchMessages")}
          title={t("searchMessages")}
          aria-pressed={find}
          data-on={find || undefined}
          onClick={toggleFind}
        >
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
            <circle cx="11" cy="11" r="6.5" />
            <path d="M16 16l4 4" />
          </svg>
        </button>
        {/* Owner 2026-11-29: the tools moved up from the composer, before "…". */}
        <ChatTools
          top
          room={cur}
          say={say}
          onOpenRoom={(id) => go(id)}
          open={tool}
          onOpenChange={setTool}
          extra={MORE_ITEMS.filter(([k]) => k !== "poll").map(([k, , , d]) => ({
            key: k,
            label: t(MORE_LABEL[k]),
            d,
            onPick: () => {
              setShare(false);
              setMore(false);
              if (k === "quick") setQuickOpen(true);
              else setMoreTool(k);
            },
          }))}
        />
        <button type="button" className="ch-rb ch-more" aria-label={t("chatInfo")} aria-expanded={info} data-on={info || undefined} onClick={() => setInfo((v) => !v)}>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
            <circle cx="5.5" cy="12" r="1.4" />
            <circle cx="12" cy="12" r="1.4" />
            <circle cx="18.5" cy="12" r="1.4" />
          </svg>
        </button>
      </div>
      {find ? (
        <div className="ch-find">
          <label htmlFor="ch-f" className="sc-sr">{t("searchThisChat")}</label>
          <input
            id="ch-f"
            type="search"
            value={fq}
            onChange={(e) => setFq(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Escape" || e.nativeEvent.isComposing) return;
              // Only the bar closes (not the big chat popup around it).
              e.preventDefault();
              e.stopPropagation();
              closeFind();
            }}
            placeholder={t("searchThisChat")}
          />
          <span role="status">{fqn ? (hits ? t("hitsN", { n: hits }) : t("notFound")) : ""}</span>
          <button type="button" className="ch-rb ch-find-x" aria-label={t("closeSearch")} title={t("closeSearch")} onClick={closeFind}>
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
      ) : null}
      {cur.kind === "collab" && !find ? <CollabBar room={cur} onPlan={() => setTool("plan")} /> : null}
      {multiPin && !find ? (
        <PinBar
          list={gpins.list}
          stack={cur.kind === "collab"}
          onJump={jump}
          onUnpin={(id) => void gpins.unpin(id).then(() => say(t("unpinned")), (e: unknown) => say(e instanceof Error ? e.message : t("failed")))}
        />
      ) : null}
      {!multiPin && pin.pinned && !find ? (
        <div className="cx-pin" data-stack={cur.kind === "collab" || undefined}>
          <button
            type="button"
            className="cx-pin-t"
            aria-label={t("pinnedMessage", { text: pin.pinned.text })}
            onClick={() => pin.pinned?.messageId && jump(pin.pinned.messageId)}
          >
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#282929" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 4h6l-1 6 3 3H7l3-3-1-6zM12 13v7" />
            </svg>
            <span lang="en" className="cx-pin-k">
              Pinned
            </span>
            <span>{pin.pinned.text}</span>
          </button>
          <button
            type="button"
            className="cx-pin-x"
            aria-label={t("unpin")}
            title={t("unpin")}
            onClick={() => void pin.unpin().then(() => say(t("unpinned")), (e: unknown) => say(e instanceof Error ? e.message : t("failed")))}
          >
            <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
      ) : null}
      <div
        role="log"
        aria-live="polite"
        className="ch-log"
        ref={logRef}
        data-touch={touch || undefined}
        onScroll={touch ? press.cancel : undefined}
        data-collab={cur.kind === "collab" && !find ? "" : undefined}
        data-pin={hasPin && !find ? "" : undefined}
      >
        {aboutWork ? (
          <Link to={`/showcase/${aboutWork.id}`} className="ch-about" onClick={toProfile}>
            <span aria-hidden="true" className="ch-about-th" style={bg(aboutWork.cover)} />
            <span className="ch-wt">
              <span>{t("fromWork")}</span>
              <span>{aboutWork.title}</span>
            </span>
          </Link>
        ) : null}
        {msgsError && !items.length ? <LoadError label={t("msgsLoadError")} onRetry={() => void refetchMsgs()} /> : null}
        {!msgsLoading && !msgsError && !items.length ? <p className="ch-start">{t("startHint")}</p> : null}
        {msgs.map(({ m, day, first, hit, gap }) => (
          <div key={m.id} className="ch-m" data-mid={m.id}>
            {day ? <span className="ch-day">{dayWord(m.at, now)}</span> : null}
            {cur.group && !m.me && first ? <span className="ch-sn">{m.from?.name ?? "…"}</span> : null}
            <div
              className="ch-mr"
              data-me={m.me || undefined}
              data-gap={gap || undefined}
              data-miss={hit ? undefined : ""}
              data-sel={sel === m.id || undefined}
              data-hl={hl === m.id || undefined}
              {...(touch ? press.bind(m) : null)}
              onClick={(e) => pickRow(e, m)}
              onDoubleClick={(e) => {
                // Double-tap a bubble → ❤️ (IG style).
                if ((e.target as HTMLElement).closest("a, button, input, textarea") || m.pending || m.kind === "gone" || !canWrite) return;
                void react.toggle(m.id, "❤️").catch((err: unknown) => say(err instanceof Error ? err.message : t("failed")));
              }}
            >
              {m.me ? null : <Avatar room={cur} size={32} hidden={!first} who={m.from} />}
              {m.me ? (
                <span className="ch-t">
                  {m.pending ? (
                    <svg className="ch-clock" role="img" aria-label={t("sending")} width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#A3A3A0" strokeWidth="1.8" strokeLinecap="round">
                      <circle cx="12" cy="12" r="8.5" />
                      <path className="hand" d="M12 12V7" />
                      <path d="M12 12h3.5" />
                    </svg>
                  ) : (
                    <>
                      {m.editedAt ? <span className="cx-edited">{t("edited")}</span> : null}
                      {clock(m.at)}
                    </>
                  )}
                </span>
              ) : null}
              {bubble(m)}
              {m.me ? null : (
                <span className="ch-t">
                  {m.editedAt ? <span className="cx-edited">{t("edited")}</span> : null}
                  {clock(m.at)}
                </span>
              )}
              {msgActs(m)}
            </div>
            <ReactionChips
              tallies={react.byMsg[m.id] ?? []}
              me={m.me}
              onToggle={canWrite ? (e) => void react.toggle(m.id, e).catch((err: unknown) => say(err instanceof Error ? err.message : t("failed"))) : null}
            />
          </div>
        ))}
      </div>
      {notice ? (
        <p role="status" className="ct-room-note">
          {notice}
        </p>
      ) : null}
      {cur.request && !lock ? (
        <div className="ch-req">
          <p>
            <span>{cur.other.name}</span> {t("wantsToSayHi")}
          </p>
          <div lang="en">
            <button type="button" className="ch-rq-rep" disabled={busy} aria-haspopup="dialog" onClick={() => setReporting(true)}>
              Report
            </button>
            <button type="button" className="ch-rq-ign" disabled={busy} onClick={() => removeCur(() => actions.ignore(cur.id), "")}>
              Ignore
            </button>
            <button
              type="button"
              className="ch-rq-ok"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await actions.accept(cur.id);
                  setFilter("all");
                })
              }
            >
              Accept
            </button>
          </div>
        </div>
      ) : lock ? (
        <p role="status" className="ch-lock">
          {lock}
        </p>
      ) : (
        <>
        {editing ? (
          <div className="ch-replybar" role="status">
            <span aria-hidden="true" className="ch-replybar-ic">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" />
              </svg>
            </span>
            <span className="ch-replybar-t">
              <span>{t("editWindow")}</span>
              <span>{editing.text}</span>
            </span>
            <button
              type="button"
              className="ch-rb"
              aria-label={t("cancelEdit")}
              title={t("cancel")}
              onClick={() => {
                setDraft(editing.before);
                setEditing(null);
              }}
            >
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
        ) : replyTo ? (
          <div className="ch-replybar" role="status">
            <span aria-hidden="true" className="ch-replybar-ic">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 14L4 9l5-5" />
                <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
              </svg>
            </span>
            <QuoteThumb thumb={replyTo.thumb} />
            <span className="ch-replybar-t">
              <span>{replyTo.mine ? t("replyToYours") : t("replyToName", { name: cur.other.name })}</span>
              <span>{replyTo.text}</span>
            </span>
            <button type="button" className="ch-rb" aria-label={t("cancelReply")} title={t("cancel")} onClick={() => setReplyTo(null)}>
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
        ) : null}
        <div className="ch-cmp">
          <label className="ch-rb" title={t("sendPicture")}>
            <span className="sc-sr">{t("sendPicture")}</span>
            <input type="file" accept="image/*" onChange={pickImg} className="sc-sr" />
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round">
              <rect x="3.5" y="5" width="17" height="14" rx="3" />
              <circle cx="9" cy="10" r="1.6" />
              <path d="M5 17l4.5-4.5 3 3 2.5-2.5 4 4" />
            </svg>
          </label>
          <button type="button" className="ch-rb" aria-label={t("shareYourWork")} title={t("shareWork")} aria-expanded={share} data-on={share || undefined} onClick={() => {
              setMore(false);
              setQuickOpen(false);
              setShare((v) => !v);
            }}>
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round">
              <rect x="3.5" y="3.5" width="7" height="9" rx="1.5" />
              <rect x="13.5" y="3.5" width="7" height="5" rx="1.5" />
              <rect x="13.5" y="11.5" width="7" height="9" rx="1.5" />
              <rect x="3.5" y="15.5" width="7" height="5" rx="1.5" />
            </svg>
          </button>
          {/* 1:1 rooms: these items live in the header's handshake menu (owner 2026-12-11); groups keep "+". */}
          {cur.group ? (
          <button
            type="button"
            className="ch-rb"
            aria-label={t("moreTools")}
            title={t("more")}
            aria-haspopup="menu"
            aria-expanded={more}
            data-on={more || undefined}
            onClick={() => {
              setShare(false);
              setQuickOpen(false);
              setMore((v) => !v);
            }}
          >
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
              <circle cx="12" cy="12" r="8.5" />
              <path d="M12 8.5v7M8.5 12h7" />
            </svg>
          </button>
          ) : null}
          <label htmlFor="ch-in" className="sc-sr">
            {t("messageTo", { name: cur.other.name })}
          </label>
          <textarea
            id="ch-in"
            ref={inRef}
            rows={1}
            value={draft}
            maxLength={4000}
            onChange={(e) => {
              setDraft(e.target.value);
              // "/" at the start opens the quick replies (Slack / WhatsApp Business style).
              if (!editing) setQuickOpen(e.target.value.startsWith("/"));
              // "@" in a group: pick a member (owner 2026-12-06).
              const at = cur.group ? /(?:^|\s)@([^\s@]{0,30})$/.exec(e.target.value.slice(0, e.target.selectionStart ?? e.target.value.length)) : null;
              setAtQ(at ? at[1].toLowerCase() : null);
              if (e.target.value.trim()) typing.ping();
              else typing.stop();
            }}
            onKeyDown={onKey}
            placeholder={t("typeMessage")}
            autoComplete="off"
            enterKeyHint="enter"
          />
          <button type="button" aria-label={t("send")} className="ch-send" data-on={draft.trim() ? "" : undefined} onClick={send}>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </button>
          {more ? (
            <ComposerMoreMenu
              poll={!!cur.group && polls.ready}
              onPick={(t) => {
                setMore(false);
                if (t === "quick") setQuickOpen(true);
                else setMoreTool(t);
              }}
            />
          ) : null}
          {quickOpen && !more ? (
            <QuickMenu
              list={quick.list}
              filter={draft.startsWith("/") ? draft.slice(1) : ""}
              onPick={(r) => {
                setQuickOpen(false);
                setDraft((d) => (d.startsWith("/") || !d.trim() ? r.body : `${d.trimEnd()} ${r.body}`));
                window.setTimeout(() => inRef.current?.focus(), 20);
              }}
              onManage={() => {
                setQuickOpen(false);
                setSettings(true);
              }}
            />
          ) : null}
          {atQ !== null && atList.length ? (
            <div role="menu" className="ch-shm ch-atm" aria-label={t("mentionMember")}>
              <p lang="en">Mention</p>
              {atList.map((p) => (
                <button key={p.id} type="button" role="menuitem" className="ch-row" onMouseDown={(e) => e.preventDefault()} onClick={() => mention(p.name)}>
                  <Avatar room={cur} size={28} who={p} />
                  <span>{p.name}</span>
                </button>
              ))}
            </div>
          ) : null}
          {share ? (
            <div role="menu" className="ch-shm" aria-label={t("pickWork")}>
              <div className="ch-shm-hd">
                <p lang="en">Share work</p>
                <div className="ch-shm-sw" role="group" aria-label={t("whoseWork")} data-many={cur.group ? "" : undefined}>
                  {/* Owner 2026-11-29: "You" and their name, cut short with "…". */}
                  <button type="button" lang="en" aria-pressed={shareWho === "me"} onClick={() => setShareWho("me")}>
                    You
                  </button>
                  {cur.group ? (
                    cur.group.members.map((m) => (
                      <button key={m.id} type="button" aria-label={t("worksOf", { name: m.name })} aria-pressed={shareWho === m.id} onClick={() => setShareWho(m.id)}>
                        {m.name.length > 10 ? `${m.name.slice(0, 9)}…` : m.name}
                      </button>
                    ))
                  ) : (
                    <button type="button" aria-label={t("worksOf", { name: cur.other.name })} aria-pressed={shareWho === "them"} onClick={() => setShareWho("them")}>
                      {cur.other.name.length > 10 ? `${cur.other.name.slice(0, 9)}…` : cur.other.name}
                    </button>
                  )}
                </div>
              </div>
              {(myWorks.data ?? []).map((w) => (
                <button key={w.id} type="button" role="menuitem" className="ch-row" onClick={() => sendWork(w)}>
                  <span aria-hidden="true" className="ch-shth" style={bg(w.cover)} />
                  <span>{w.title}</span>
                </button>
              ))}
              {myWorks.data && !myWorks.data.length ? (
                <p className="ch-none">{shareWho === "me" ? t("youNoWorks") : t("nameNoWorks", { name: shareName ?? t("them") })}</p>
              ) : null}
            </div>
          ) : null}
        </div>
        </>
      )}
    </>
  ) : activeId ? (
    <>
      <div className="ch-rh ch-rh-bare">
        <button type="button" className="ch-rb ch-back" aria-label={t("backToList")} onClick={() => go(null)}>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 12H5M11 6l-6 6 6 6" />
          </svg>
        </button>
      </div>
      {roomQ.error ? (
        <LoadError label={t("roomLoadError")} onRetry={() => void roomQ.refetch()} />
      ) : roomQ.missing ? (
        <div className="ch-pick ch-gone" role="status">
          <p>{t("roomNotFound")}</p>
          <p>{t("roomNotFoundSub")}</p>
          <button type="button" onClick={() => go(null)}>
            {t("backToList")}
          </button>
        </div>
      ) : (
        <p className="ch-pick" role="status" aria-label={t("loadingChat")}>
          <span aria-hidden="true" className="ch-spin" />
        </p>
      )}
    </>
  ) : (
    <p className="ch-pick">{t("pickChat")}</p>
  );

  const shownWorks = worksAll ? works : works.slice(0, 6);
  const infoPanel = (
    <aside className="ch-info" aria-label={t("chatInfo")} hidden={!showInfo}>
      {cur ? (
        <>
          <div className="ch-id">
            <Avatar room={cur} size={96} />
            <span className="ch-idn">{cur.other.name}</span>
            <span className="ch-idf">{cur.other.field}</span>
          </div>
          <div className="ch-acts">
            {cur.group ? null : (
            <Link to={cur.other.href} className="ch-act" onClick={toProfile}>
              <span className="ic">
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#282929" strokeWidth="1.5" strokeLinecap="round">
                  <circle cx="12" cy="9" r="3.5" />
                  <path d="M5.5 19.5a6.5 6.5 0 0 1 13 0" />
                </svg>
              </span>
              <span lang="en">Profile</span>
            </Link>
            )}
            <button type="button" className="ch-act" aria-pressed={cur.muted} onClick={() => void run(() => actions.setMuted(cur.id, !cur.muted))}>
              <span className="ic" data-on={cur.muted || undefined}>
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" />
                  <path d="M10 20.5a2 2 0 0 0 4 0" />
                </svg>
              </span>
              <span lang="en">{cur.muted ? "Unmute" : "Mute"}</span>
            </button>
            {cur.group && polls.ready ? (
              <button type="button" className="ch-act" aria-haspopup="dialog" onClick={() => setInviteOpen(true)}>
                <span className="ic">
                  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#282929" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
                  </svg>
                </span>
                <span lang="en">Invite</span>
              </button>
            ) : null}
          </div>
          {cur.group && notify.ready ? (
            <NotifySwitch
              mode={notify.mode}
              onChange={(m) => void notify.set(m).catch((e: unknown) => say(e instanceof Error ? e.message : t("failed")))}
            />
          ) : null}
          {/* Chat labels (owner 2026-12-16): hidden for now; to be designed again with the Jobs feature. Data is kept. */}
          {/* Private note (owner 2026-12-12): hidden until the database has the note column. */}
          {!cur.request && !cur.group && roomNotes.notes ? (
            <NoteBox key={cur.id} value={roomNotes.notes[cur.id] ?? ""} onSave={(n) => roomNotes.set(cur.id, n)} />
          ) : null}
          <div className="ch-secs">
            <div className="ch-sw">
              <button type="button" className="ch-sec" lang="en" aria-expanded={secEv} onClick={() => setSecEv((v) => !v)}>
                <span className="ch-sect">
                  Events{roomPlans.length ? <span className="cx-cnt">{roomPlans.length}</span> : null}
                </span>{" "}
                <Chevron open={secEv} />
              </button>
              {secEv ? (
                <div className="ch-sb cx-evlist">
                  {roomPlans.map((p) => {
                    const mine = p.rsvps.find((r) => r.user_id === user?.id)?.status;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        className="cx-evli"
                        onClick={() => {
                          // an event invite opens the event page (owner 2026-12-13: tapping did nothing); a meetup has
                          // no page, so it shows its card in the chat (the info panel covers the chat on phones)
                          if (p.event_id) {
                            navigate(`/exhibition/${p.event_id}`);
                            return;
                          }
                          const msg = items.find((m) => m.meet?.id === p.id);
                          if (!msg) {
                            say(t("tooOld"));
                            return;
                          }
                          if (window.matchMedia("(max-width: 1100px), (hover: none)").matches) setInfo(false);
                          window.setTimeout(() => jump(msg.id), 60);
                        }}
                      >
                        <span aria-hidden="true" className="cx-evli-th" data-kind={p.kind} style={p.cover_url ? { backgroundImage: `url(${JSON.stringify(proxiedImageUrl(p.cover_url, 160))})` } : undefined}>
                          {p.cover_url ? null : (
                            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                              {p.kind === "meetup" ? <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0C18.5 15.4 12 21 12 21zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" /> : <path d="M4 5.5h16v14H4zM4 10h16M8.5 3.5v4M15.5 3.5v4" />}
                            </svg>
                          )}
                        </span>
                        <span className="cx-evli-b">
                          <span lang="en" className="cx-meet-k">
                            {p.kind === "meetup" ? "Meetup" : "Event"}
                          </span>
                          <span className="cx-evli-t">{p.title}</span>
                          <span className="cx-evli-s">
                            {[p.starts_at ? whenWords(p.starts_at, p.kind === "meetup") : "", mine === "going" ? t("rsvpGoing") : mine === "maybe" ? t("rsvpMaybe") : mine === "no" ? t("rsvpNo") : ""]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        </span>
                        <svg className="cx-evli-go" aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M9 6l6 6-6 6" />
                        </svg>
                      </button>
                    );
                  })}
                  {!roomPlans.length ? <p className="ch-none">{t("noPlans")}</p> : null}
                </div>
              ) : null}
            </div>
            {cur.group ? (
              <>
              <div className="ch-sw">
                <div className="ch-sec" lang="en">
                  <span className="ch-sect">
                    Members<span className="cx-cnt">{cur.group.members.length + 1}</span>
                  </span>
                </div>
                <div className="ch-sb">
                  <span className="ch-mem">{t("you")}</span>
                  {cur.group.members.map((m) => (
                    <Link key={m.id} to={m.href} className="ch-mem" onClick={toProfile}>
                      <Avatar room={cur} size={32} who={m} />
                      <span>{m.name}</span>
                    </Link>
                  ))}
                </div>
              </div>
              <div className="ch-sw">
                <button type="button" className="ch-sec" lang="en" aria-expanded={sec.works} onClick={() => setSec((s) => ({ ...s, works: !s.works }))}>
                  <span className="ch-sect">
                    Shared works{sharedWorks.length ? <span className="cx-cnt">{sharedWorks.length}</span> : null}
                  </span>{" "}
                  <Chevron open={sec.works} />
                </button>
                {sec.works ? (
                  <div className="ch-sb">
                    {sharedWorks.length ? (
                      <div className="ch-grid">
                        {sharedWorks.map((w) => (
                          <Link key={w.id} to={`/showcase/${w.id}`} className="ch-th" aria-label={t("viewWork", { title: w.title })} title={w.title} style={bg(w.cover)} onClick={toProfile} />
                        ))}
                      </div>
                    ) : (
                      <p className="ch-none">{t("groupWorksHint")}</p>
                    )}
                  </div>
                ) : null}
              </div>
              </>
            ) : (
            <div className="ch-sw">
              <button type="button" className="ch-sec" lang="en" aria-expanded={sec.works} onClick={() => setSec((s) => ({ ...s, works: !s.works }))}>
                Works <Chevron open={sec.works} />
              </button>
              {sec.works ? (
                <div className="ch-sb">
                  {works.length ? (
                    <>
                      <div className="ch-grid">
                        {shownWorks.map((w) => (
                          // opens the work over the chat (owner 2026-12-13: a tap sent it into the chat instead)
                          <Link key={w.id} to={`/showcase/${w.id}`} state={{ backgroundLocation: location, scList: works.map((x) => x.id) }} className="ch-th" aria-label={w.title} title={w.title} style={bg(w.cover)} />
                        ))}
                      </div>
                      {works.length > 6 ? (
                        <button type="button" className="ch-more-w" aria-expanded={worksAll} onClick={() => setWorksAll((v) => !v)}>
                          {worksAll ? t("showLess") : t("seeAllN", { n: works.length })}
                        </button>
                      ) : null}
                    </>
                  ) : theirWorks.data ? (
                    <p className="ch-none">{t("theyNoWorks")}</p>
                  ) : null}
                </div>
              ) : null}
            </div>
            )}
            <div className="ch-sw">
              <button type="button" className="ch-sec" lang="en" aria-expanded={sec.media} onClick={() => setSec((s) => ({ ...s, media: !s.media }))}>
                <span className="ch-sect">
                  Media
                  <span className="ch-i" tabIndex={0} role="img" aria-label={t("mediaExpiry")} data-tip={t("mediaExpiry")}>
                    <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                      <circle cx="12" cy="12" r="8.5" />
                      <path d="M12 11v5" />
                      <path d="M12 7.8v.01" strokeWidth="2.2" />
                    </svg>
                  </span>
                </span>{" "}
                <Chevron open={sec.media} />
              </button>
              {sec.media ? (
                <div className="ch-sb">
                  {pics.length ? (
                    <div className="ch-grid">
                      {pics.map((p) => (
                        <MediaThumb key={p.id} path={p.path!} />
                      ))}
                    </div>
                  ) : (
                    <p className="ch-none">{t("noMedia")}</p>
                  )}
                </div>
              ) : null}
            </div>
            <div className="ch-sw ch-sw-last">
              <button type="button" className="ch-sec" lang="en" aria-expanded={sec.priv} onClick={() => setSec((s) => ({ ...s, priv: !s.priv }))}>
                Privacy &amp; support <Chevron open={sec.priv} />
              </button>
              {sec.priv ? (
                <div lang="en" className="ch-priv">
                  {cur.group ? (
                    <button
                      type="button"
                      className="ch-mi ch-mi-red"
                      disabled={busy}
                      onClick={() =>
                        void run(async () => {
                          const how = await actions.leaveGroup(cur.id);
                          setInfo(false);
                          go(null);
                          say(how === "left" ? t("leftGroup") : t("hidGroup"));
                        })
                      }
                    >
                      Leave group
                    </button>
                  ) : (
                    <>
                      <button type="button" className="ch-mi" disabled={busy} onClick={() => removeCur(() => actions.block(cur), t("blocked", { name: cur.other.name }))}>
                        Block
                      </button>
                      <button type="button" className="ch-mi ch-mi-red" disabled={busy} aria-haspopup="dialog" onClick={() => setReporting(true)}>
                        Report
                      </button>
                    </>
                  )}
                </div>
              ) : null}
            </div>
          </div>
        </>
      ) : null}
    </aside>
  );

  const card = (
    <div className="ch-wrap" data-info={showInfo || undefined}>
      <div className="ch-card" data-info={showInfo || undefined}>
        {roomList}
        <section className="ch-room" aria-label={t("chatRoom")}>
          {room}
        </section>
        {infoPanel}
      </div>
      <Link to={SC_LINKS.home} onClick={closeX} className="ch-rb ch-x" aria-label={t("closeChat")} title={t("close")}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </Link>
      {cur ? (
        <button
          type="button"
          className="ch-tab"
          aria-label={info ? t("hideInfo") : t("showInfo")}
          title={info ? t("hideInfo") : t("showInfo")}
          aria-expanded={info}
          data-on={info || undefined}
          onClick={() => setInfo((v) => !v)}
        >
          <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9.5 6l6 6-6 6" />
          </svg>
        </button>
      ) : null}
      {newGroup ? (
        <GroupSheet
          busy={busy}
          onClose={() => setNewGroup(false)}
          onCreate={(title, ids) =>
            void run(async () => {
              const id = await actions.createGroup(title, ids);
              setNewGroup(false);
              go(id);
            })
          }
        />
      ) : null}
      {gate ? <LinkGate link={gate} onClose={() => setGate(null)} onReport={cur ? () => setReporting(true) : undefined} /> : null}
      {reporting && cur ? <ReportPicker name={cur.other.name} busy={busy} onSend={sendReport} onClose={() => setReporting(false)} /> : null}
      {askUnsend ? <UnsendConfirm onYes={() => unsend(askUnsend)} onClose={() => setAskUnsend(null)} /> : null}
      {menuFor && cur ? (
        <MessageSheet
          tallies={react.byMsg[menuFor.id] ?? []}
          onReact={canWrite ? (e) => void react.toggle(menuFor.id, e).catch((err: unknown) => say(err instanceof Error ? err.message : t("failed"))) : null}
          actions={menuActions(menuFor)}
          onClose={() => setMenuFor(null)}
        />
      ) : null}
      {moreTool === "poll" && cur ? (
        <PollSheet
          busy={busy}
          onClose={() => setMoreTool(null)}
          onSend={(q, options, multi) => {
            const roomId = cur.id;
            void run(async () => {
              const id = await polls.create(q, options, multi);
              await actions.sendCard(roomId, POLL_PREFIX + JSON.stringify({ id, q: q.trim().slice(0, 140) }));
              setMoreTool(null);
            }, t("pollSent"));
          }}
        />
      ) : null}
      {inviteOpen && cur?.group && user ? <InviteSheet roomId={cur.id} uid={user.id} say={say} onClose={() => setInviteOpen(false)} /> : null}
      {joinCode && user ? (
        <JoinSheet
          code={joinCode}
          onClose={() => navigate(SC_LINKS.chat, { replace: true })}
          onJoined={(id) => {
            void qc.invalidateQueries({ queryKey: ["sc-chat-rooms", user.id] });
            navigate(`/chat/${id}`, { replace: true });
            say(t("joinedGroup"));
          }}
        />
      ) : null}
      {moreTool === "event" && cur ? (
        <EventPickSheet
          onClose={() => setMoreTool(null)}
          onInvite={(e) =>
            sendPlan({
              kind: "event",
              eventId: e.id,
              title: e.title,
              startsAt: e.starts_on ? `${e.starts_on}T09:00:00+07:00` : null,
              place: e.location_name,
            })
          }
        />
      ) : null}
      {moreTool === "meetup" && cur ? (
        <MeetupSheet busy={busy} onClose={() => setMoreTool(null)} onSend={(m) => sendPlan({ kind: "meetup", title: m.title, startsAt: m.startsAt, place: m.place, note: m.note })} />
      ) : null}
      {settings ? (
        <ChatSettingsSheet
          away={away.away}
          quick={quick.list}
          onSaveAway={away.save}
          onAddQuick={quick.add}
          onDeleteQuick={quick.remove}
          onClose={() => setSettings(false)}
        />
      ) : null}
      {annot && annot.path && cur ? (
        <AnnotateSheet
          path={annot.path}
          notes={notes.byMsg[annot.id] ?? []}
          uid={user?.id}
          nameOf={() => cur.other.name}
          canWrite={canWrite}
          onAdd={(x, y, body) => notes.add(annot.id, x, y, body)}
          onResolve={notes.resolve}
          onDelete={notes.remove}
          onClose={() => setAnnot(null)}
        />
      ) : null}
      {fwd && cur ? (
        <ForwardSheet
          rooms={rooms}
          currentId={cur.id}
          preview={fwd.work ? t("fwdWork", { title: fwd.work.title }) : forwardText(fwd) ?? ""}
          onPick={(to) => {
            const m = fwd;
            setFwd(null);
            const text = forwardText(m);
            const job = m.work ? actions.sendWork(to.id, m.work) : text ? actions.sendText(to.id, text) : Promise.resolve();
            void job.then(
              () => say(t("forwardedTo", { name: to.other.name })),
              (e: unknown) => say(e instanceof Error ? e.message : t("forwardFailed")),
            );
          }}
          onClose={() => setFwd(null)}
        />
      ) : null}
    </div>
  );

  if (embedded) {
    return (
      <div className="pv-veil ch-veil">
        <div aria-hidden="true" className="ch-veil-hit" onClick={onClose} />
        <main className="pv-box ch-main ch-emb" data-chv={chv} role="dialog" aria-modal="true" aria-label={t("chat")}>
          {card}
        </main>
      </div>
    );
  }
  return (
    <main className="sc-main ch-main" data-chv={chv}>
      {card}
    </main>
  );
}

/** `/chat` and `/chat/:id` (old URLs). Signed-out visitors go to log in. */
/** Short names for the composer's "+" items when they sit in the handshake menu. */
const MORE_LABEL: Record<string, keyof typeof CHAT> = { event: "moreEvent", meetup: "moreMeetup", poll: "morePoll", quick: "moreQuick" };

export default function Chat() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <main className="sc-main ch-main" />;
  if (!user) return <Navigate to={`${SC_LINKS.login}?redirect=${encodeURIComponent(location.pathname)}`} replace />;
  return <ChatView />;
}
