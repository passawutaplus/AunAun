/**
 * Group chat extras (owner 2026-12-06): polls, several pinned messages, invite links, "only when mentioned".
 * Data: server/queries/groupChat.ts. Until its SQL runs every hook says `ready: false` and the screens hide the tool.
 * Looks: the meet card / ChatSheet family (styles/chat-extras.css .gx-*).
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  addPin,
  closePoll,
  createPoll,
  getNotifyMode,
  getOrCreateInvite,
  getPins,
  getPolls,
  joinByInvite,
  MAX_PINS,
  NOT_READY,
  previewInvite,
  removePin,
  revokeInvites,
  setNotifyMode,
  subscribePins,
  subscribePolls,
  votePoll,
  type NotifyMode,
  type PinRow,
  type PollRow,
  type PollVote,
} from "@/server/queries/groupChat";
import { useT } from "@/lib/i18n";
import { CHM } from "../text/chatMore";
import ChatSheet from "./ChatSheet";
import "../styles/chat-extras.css";

const notReady = (e: unknown) => e instanceof Error && e.message === NOT_READY;
const errText = (e: unknown, fallback: string) => (e instanceof Error && e.message && e.message !== NOT_READY ? e.message : fallback);

/* ───────────── polls ───────────── */

export function usePolls(roomId: string | null, uid: string | undefined) {
  const qc = useQueryClient();
  const key = useMemo(() => ["sc-chat-polls", roomId] as const, [roomId]);
  const q = useQuery({ queryKey: key, enabled: !!roomId, staleTime: 15_000, retry: (n, e) => !notReady(e) && n < 2, queryFn: () => getPolls(roomId!) });
  useEffect(() => (roomId && q.isSuccess ? subscribePolls(roomId, () => void qc.invalidateQueries({ queryKey: key })) : undefined), [roomId, q.isSuccess, qc, key]);
  const byId = useMemo(() => new Map((q.data?.polls ?? []).map((p) => [p.id, p])), [q.data]);
  const votesOf = useCallback((id: string) => (q.data?.votes ?? []).filter((v) => v.poll_id === id), [q.data]);
  const refresh = () => void qc.invalidateQueries({ queryKey: key });
  return {
    ready: q.isSuccess,
    byId,
    votesOf,
    create: async (question: string, options: string[], multi: boolean) => {
      const id = await createPoll(roomId!, uid!, question, options, multi);
      refresh();
      return id;
    },
    vote: async (poll: PollRow, idx: number) => {
      const mine = votesOf(poll.id).filter((v) => v.user_id === uid).map((v) => v.option_idx);
      // Shows at once; the server copy replaces it.
      qc.setQueryData<{ polls: PollRow[]; votes: PollVote[] }>(key, (old) => {
        if (!old || !uid) return old;
        const had = mine.includes(idx);
        let votes = old.votes.filter((v) => !(v.poll_id === poll.id && v.user_id === uid && (!poll.multi || v.option_idx === idx)));
        if (!had || (!poll.multi && mine.length > 1)) votes = [...votes, { poll_id: poll.id, user_id: uid, option_idx: idx }];
        return { ...old, votes };
      });
      try {
        await votePoll(poll, uid!, idx, mine);
      } finally {
        refresh();
      }
    },
    close: async (id: string) => {
      await closePoll(id);
      refresh();
    },
  };
}

export function PollSheet({ busy, onSend, onClose }: { busy: boolean; onSend: (q: string, options: string[], multi: boolean) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const t = useT(CHM);
  const [opts, setOpts] = useState(["", ""]);
  const [multi, setMulti] = useState(false);
  const filled = opts.map((o) => o.trim()).filter(Boolean);
  const ok = q.trim().length > 0 && filled.length >= 2;
  return (
    <ChatSheet label={{ id: "gx-poll-h" }} onClose={onClose}>
      <p id="gx-poll-h" className="cs-h" lang="en">
        Poll
      </p>
      <p className="cs-sub">{t("pollSub")}</p>
      <label htmlFor="gx-q" className="sc-sr">
        {t("pollQuestion")}
      </label>
      <input id="gx-q" className="gs-in" value={q} maxLength={140} placeholder={t("pollQuestion")} onChange={(e) => setQ(e.target.value)} />
      {opts.map((o, i) => (
        <div key={i} className="gx-opt">
          <label htmlFor={`gx-o${i}`} className="sc-sr">{t("pollOption", { n: i + 1 })}</label>
          <input
            id={`gx-o${i}`}
            className="gs-in"
            value={o}
            maxLength={60}
            placeholder={t("pollOption", { n: i + 1 })}
            onChange={(e) => setOpts((all) => all.map((x, k) => (k === i ? e.target.value : x)))}
          />
          {opts.length > 2 ? (
            <button type="button" className="gx-x" aria-label={t("pollOptionRemove", { n: i + 1 })} onClick={() => setOpts((all) => all.filter((_, k) => k !== i))}>
              <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          ) : null}
        </div>
      ))}
      {opts.length < 6 ? (
        <button type="button" className="gx-add" onClick={() => setOpts((all) => [...all, ""])}>
          {t("pollAddOption")}
        </button>
      ) : null}
      <label className="gx-sw">
        <input type="checkbox" checked={multi} onChange={(e) => setMulti(e.target.checked)} />
        <span>{t("pollMulti")}</span>
      </label>
      <div className="cs-acts">
        <button type="button" className="cs-cancel" onClick={onClose}>
          {t("cancel")}
        </button>
        <button type="button" className="cr-send" disabled={!ok || busy} onClick={() => onSend(q, filled, multi)}>
          {t("pollSend")}
        </button>
      </div>
    </ChatSheet>
  );
}

export function PollCard({
  poll,
  votes,
  uid,
  fallback,
  canVote,
  onVote,
  onClose,
}: {
  poll: PollRow | undefined;
  votes: PollVote[];
  uid: string | undefined;
  fallback: string;
  canVote: boolean;
  onVote: (idx: number) => void;
  onClose: () => void;
}) {
  const t = useT(CHM);
  if (!poll)
    return (
      <span className="cx-meet gx-poll">
        <span className="cx-meet-k" lang="en">
          Poll
        </span>
        <span className="cx-meet-t">{fallback}</span>
        <span className="cx-meet-s">{t("loading")}</span>
      </span>
    );
  const people = new Set(votes.map((v) => v.user_id)).size;
  const open = !poll.closed_at && canVote;
  return (
    <span className="cx-meet gx-poll" data-off={poll.closed_at ? "" : undefined}>
      <span className="cx-meet-k" lang="en">
        {poll.closed_at ? "Poll · closed" : poll.multi ? "Poll · multiple" : "Poll"}
      </span>
      <span className="cx-meet-t">{poll.question}</span>
      <span role="group" aria-label={t("pollOptions")} className="gx-list">
        {poll.options.map((o, i) => {
          const n = votes.filter((v) => v.option_idx === i).length;
          const mine = votes.some((v) => v.option_idx === i && v.user_id === uid);
          const pct = people ? Math.round((n / people) * 100) : 0;
          return (
            <button key={i} type="button" className="gx-row" aria-pressed={mine} disabled={!open} onClick={() => onVote(i)}>
              <span aria-hidden="true" className="gx-bar" style={{ width: `${pct}%` }} />
              <span aria-hidden="true" className="gx-ck" data-on={mine || undefined} data-multi={poll.multi || undefined} />
              <span className="gx-o">{o}</span>
              <span className="gx-n">{n}</span>
            </button>
          );
        })}
      </span>
      <span className="cx-meet-who">{people ? t("pollVoted", { n: people }) : t("pollNoVotes")}</span>
      {poll.created_by === uid && !poll.closed_at ? (
        <button type="button" className="cx-meet-x" onClick={onClose}>
          {t("pollClose")}
        </button>
      ) : null}
    </span>
  );
}

/* ───────────── several pins (group) ───────────── */

export function useGroupPins(roomId: string | null, uid: string | undefined) {
  const qc = useQueryClient();
  const key = useMemo(() => ["sc-chat-pins", roomId] as const, [roomId]);
  const q = useQuery({ queryKey: key, enabled: !!roomId, staleTime: 30_000, retry: (n, e) => !notReady(e) && n < 2, queryFn: () => getPins(roomId!) });
  useEffect(() => (roomId && q.isSuccess ? subscribePins(roomId, () => void qc.invalidateQueries({ queryKey: key })) : undefined), [roomId, q.isSuccess, qc, key]);
  const refresh = () => void qc.invalidateQueries({ queryKey: key });
  const list: PinRow[] = q.data ?? [];
  return {
    ready: q.isSuccess,
    list,
    isPinned: (id: string) => list.some((p) => p.message_id === id),
    full: list.length >= MAX_PINS,
    pin: async (messageId: string, text: string) => {
      await addPin(roomId!, uid!, messageId, text);
      refresh();
    },
    unpin: async (messageId: string) => {
      await removePin(roomId!, messageId);
      refresh();
    },
  };
}

/** Pinned bar of a group (the 1:1 bar's look): the newest pin, "1/3" steps through the others. */
export function PinBar({ list, stack, onJump, onUnpin }: { list: PinRow[]; stack?: boolean; onJump: (id: string) => void; onUnpin: (id: string) => void }) {
  const t = useT(CHM);
  const [i, setI] = useState(0);
  if (!list.length) return null;
  const k = i % list.length;
  const p = list[k];
  return (
    <div className="cx-pin" data-stack={stack || undefined}>
      <button type="button" className="cx-pin-t" aria-label={t("pinnedMsg", { text: p.text })} onClick={() => onJump(p.message_id)}>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#282929" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 4h6l-1 6 3 3H7l3-3-1-6zM12 13v7" />
        </svg>
        <span lang="en" className="cx-pin-k">
          Pinned
        </span>
        <span>{p.text}</span>
      </button>
      {list.length > 1 ? (
        <button type="button" className="gx-pin-n" aria-label={t("pinNext", { n: k + 1, total: list.length })} onClick={() => setI((n) => n + 1)}>
          {k + 1}/{list.length}
        </button>
      ) : null}
      <button type="button" className="cx-pin-x" aria-label={t("unpinThis")} title={t("unpin")} onClick={() => onUnpin(p.message_id)}>
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
    </div>
  );
}

/* ───────────── invite link ───────────── */

export const inviteUrl = (code: string) => `${typeof window === "undefined" ? "https://samecor.com" : window.location.origin}/chat?join=${code}`;

export function InviteSheet({ roomId, uid, onClose, say }: { roomId: string; uid: string; onClose: () => void; say: (t: string) => void }) {
  const t = useT(CHM);
  const qc = useQueryClient();
  const key = ["sc-chat-invite", roomId];
  const q = useQuery({ queryKey: key, staleTime: 60_000, retry: false, queryFn: () => getOrCreateInvite(roomId, uid) });
  const url = q.data ? inviteUrl(q.data.code) : "";
  const copy = async () => {
    try {
      await navigator.clipboard?.writeText(url);
      say(t("inviteCopied"));
    } catch {
      say(t("inviteCopyFailed"));
    }
  };
  const reset = async () => {
    try {
      await revokeInvites(roomId);
      await qc.invalidateQueries({ queryKey: key });
      say(t("inviteRenewed"));
    } catch (e) {
      say(errText(e, t("failedRetry")));
    }
  };
  return (
    <ChatSheet label={{ id: "gx-inv-h" }} onClose={onClose}>
      <p id="gx-inv-h" className="cs-h" lang="en">
        Invite link
      </p>
      <p className="cs-sub">{t("inviteSub")}</p>
      {q.isError ? (
        <p className="ch-none">{errText(q.error, t("inviteMakeFailed"))}</p>
      ) : (
        <div className="sh-link gx-link">
          <label className="sc-sr" htmlFor="gx-url">
            {t("inviteLink")}
          </label>
          <input id="gx-url" className="gs-in" readOnly value={url || t("inviteMaking")} onFocus={(e) => e.currentTarget.select()} />
        </div>
      )}
      <div className="cs-acts">
        <button type="button" className="cs-cancel" disabled={!q.data} onClick={() => void reset()}>
          {t("inviteRenew")}
        </button>
        <button type="button" className="cr-send gx-dark" disabled={!q.data} onClick={() => void copy()}>
          {t("inviteCopy")}
        </button>
      </div>
    </ChatSheet>
  );
}

/** `/chat?join=<code>`: the group's name and size, then Join. */
export function JoinSheet({ code, onJoined, onClose }: { code: string; onJoined: (roomId: string) => void; onClose: () => void }) {
  const t = useT(CHM);
  const q = useQuery({ queryKey: ["sc-chat-join", code], retry: false, queryFn: () => previewInvite(code) });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const p = q.data;
  const join = async () => {
    setBusy(true);
    setErr("");
    try {
      onJoined(await joinByInvite(code));
    } catch (e) {
      setErr(errText(e, t("joinFailed")));
    } finally {
      setBusy(false);
    }
  };
  const bad = q.isError || (q.isSuccess && (!p || !p.valid));
  return (
    <ChatSheet label={{ id: "gx-join-h" }} onClose={onClose}>
      <p id="gx-join-h" className="cs-h" lang="en">
        Join group
      </p>
      {bad ? (
        <p className="cs-sub">{t("joinBad")}</p>
      ) : p ? (
        <p className="cs-sub">
          <b>{p.title?.trim() || t("group")}</b> · {t("members", { n: p.members })}
        </p>
      ) : (
        <p className="cs-sub">{t("loading")}</p>
      )}
      {err ? <p className="ch-none">{err}</p> : null}
      <div className="cs-acts">
        <button type="button" className="cs-cancel" onClick={onClose}>
          {t("notNow")}
        </button>
        {bad ? null : (
          <button type="button" className="cr-send gx-dark" disabled={!p || busy} onClick={() => void join()}>
            {t("join")}
          </button>
        )}
      </div>
    </ChatSheet>
  );
}

/* ───────────── notify: all / mentions ───────────── */

export function useNotifyMode(roomId: string | null, uid: string | undefined) {
  const qc = useQueryClient();
  const key = ["sc-chat-notify", roomId, uid];
  const q = useQuery({ queryKey: key, enabled: !!roomId && !!uid, staleTime: 60_000, retry: (n, e) => !notReady(e) && n < 2, queryFn: () => getNotifyMode(roomId!, uid!) });
  return {
    ready: q.isSuccess,
    mode: (q.data ?? "all") as NotifyMode,
    set: async (mode: NotifyMode) => {
      qc.setQueryData(key, mode);
      try {
        await setNotifyMode(roomId!, uid!, mode);
      } catch (e) {
        void q.refetch();
        throw e;
      }
    },
  };
}

export function NotifySwitch({ mode, onChange }: { mode: NotifyMode; onChange: (m: NotifyMode) => void }) {
  const t = useT(CHM);
  return (
    <div className="gx-notify">
      <span className="gx-notify-t">
        <span lang="en">Notifications</span>
        <span>{mode === "mentions" ? t("notifyMentions") : t("notifyAll")}</span>
      </span>
      <div className="ch-shm-sw" role="group" aria-label={t("notifyGroup")} lang="en">
        <button type="button" aria-pressed={mode === "all"} onClick={() => onChange("all")}>
          All
        </button>
        <button type="button" aria-pressed={mode === "mentions"} onClick={() => onChange("mentions")}>
          @ only
        </button>
      </div>
    </div>
  );
}
