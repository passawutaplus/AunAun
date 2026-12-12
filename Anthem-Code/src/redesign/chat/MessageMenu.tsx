import { useState, type ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { CHM } from "../text/chatMore";
import ChatSheet from "./ChatSheet";
import { useBackCloses } from "../shell/panels";
import { REACTIONS, type Tally } from "./useChatExtras";
import type { ChatRoom } from "./useChatStore";
import "../styles/chat-extras.css";

/**
 * The "…" box of one message (owner 2026-11-29, LINE-style): a row of emoji on top, then what can be done with it.
 * Only the actions that fit the message are passed in.
 */
export type MessageAction = { key: string; label: string; icon: ReactNode; danger?: boolean; run: () => void };

export function MessageSheet({
  tallies,
  onReact,
  actions,
  onClose,
}: {
  tallies: Tally[];
  onReact: ((emoji: string) => void) | null;
  actions: MessageAction[];
  onClose: () => void;
}) {
  const t = useT(CHM);
  // Android Back / iOS edge swipe closes the box first (it also opens from a long-press on phones).
  useBackCloses(true, onClose);
  return (
    <ChatSheet label={{ text: t("msgOptions") }} onClose={onClose}>
      {onReact ? (
        <div role="group" aria-label={t("sendEmoji")} className="cx-emo">
          {REACTIONS.map((e) => {
            const on = tallies.some((t) => t.emoji === e && t.mine);
            return (
              <button
                key={e}
                type="button"
                aria-pressed={on}
                aria-label={on ? t("emojiRemove", { e }) : t("emojiSend", { e })}
                onClick={() => {
                  onReact(e);
                  onClose();
                }}
              >
                {e}
              </button>
            );
          })}
        </div>
      ) : null}
      <div className="cx-acts">
        {actions.map((a) => (
          <button
            key={a.key}
            type="button"
            className="cr-opt"
            data-danger={a.danger || undefined}
            onClick={() => {
              onClose();
              a.run();
            }}
          >
            <span aria-hidden="true" className="cx-ic">
              {a.icon}
            </span>
            <span>{a.label}</span>
          </button>
        ))}
      </div>
    </ChatSheet>
  );
}

/** Forward: pick the chat it goes to (rooms I can write in, newest first), with a name search. */
export function ForwardSheet({
  rooms,
  currentId,
  preview,
  onPick,
  onClose,
}: {
  rooms: ChatRoom[];
  currentId: string;
  preview: string;
  onPick: (room: ChatRoom) => void;
  onClose: () => void;
}) {
  const t = useT(CHM);
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();
  const list = rooms.filter((r) => r.id !== currentId && !r.request && (!query || r.other.name.toLowerCase().includes(query)));
  return (
    <ChatSheet label={{ id: "cx-fw-h" }} onClose={onClose}>
      <p id="cx-fw-h" className="cs-h" lang="en">
        Forward
      </p>
      <p className="cs-sub cx-prev">{preview}</p>
      <label htmlFor="cx-fw-q" className="sc-sr">
        {t("searchPeople")}
      </label>
      <input id="cx-fw-q" type="search" className="cx-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("searchPeople")} />
      <div className="cx-rooms">
        {list.map((r) => (
          <button key={r.id} type="button" className="cr-opt" onClick={() => onPick(r)}>
            <span aria-hidden="true" className="cx-face" style={r.other.avatar ? { backgroundImage: `url("${r.other.avatar}")` } : undefined} />
            <span className="cx-nm">{r.other.name}</span>
            <span lang="en" className="cx-go">
              Send
            </span>
          </button>
        ))}
        {!list.length ? <p className="cs-state">{query ? t("noChatMatch") : t("noChatToForward")}</p> : null}
      </div>
      <div className="cs-acts">
        <button type="button" className="cs-cancel" onClick={onClose}>
          {t("cancel")}
        </button>
      </div>
    </ChatSheet>
  );
}

/** Emoji under a bubble: tap one to add / take back mine. */
export function ReactionChips({ tallies, me, onToggle }: { tallies: Tally[]; me: boolean; onToggle: ((emoji: string) => void) | null }) {
  const tx = useT(CHM);
  if (!tallies.length) return null;
  return (
    <span className="cx-chips" data-me={me || undefined}>
      {tallies.map((t) => (
        <button
          key={t.emoji}
          type="button"
          className="cx-chip"
          aria-pressed={t.mine}
          aria-label={`${t.emoji} ${t.count}${t.mine ? tx("chipMine") : ""}`}
          disabled={!onToggle}
          onClick={() => onToggle?.(t.emoji)}
        >
          <span>{t.emoji}</span>
          {t.count > 1 ? <span className="cx-n">{t.count}</span> : null}
        </button>
      ))}
    </span>
  );
}
