import { useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { DEFAULT_COLLAB_MESSAGE } from "@/lib/chatContext";
import { formatCollabTypesLabel, parseCollabReferenceLinks } from "@/lib/collabBrief";
import ChatSheet from "./ChatSheet";
import { useCollabActions } from "./useCollab";
import { usePersonWorks, type ChatRoom } from "./useChatStore";
import { useT } from "@/lib/i18n";
import { CHS } from "../text/chatSheets";
import "../styles/chat-tools.css";

/** The old collab types, in the order creators picked them most. */
const TYPES = ["joint-project", "skill-swap", "content", "experiment", "studio", "chat", "other"] as const;

/**
 * ชวนคอลแลป (old CollabDialog, short): how to work together, a line to them, optionally one of my works and links.
 * Sending opens a collab room with them (old site: a collab has its own room) with the invite card in it.
 */
export default function CollabSheet({
  room,
  onClose,
  say,
  onOpened,
}: {
  room: Pick<ChatRoom, "id" | "other">;
  onClose: () => void;
  say: (t: string) => void;
  /** The new collab room (the chat goes there). */
  onOpened: (roomId: string) => void;
}) {
  const tx = useT(CHS);
  const { user } = useAuth();
  const works = usePersonWorks(user?.id);
  const collab = useCollabActions();
  const [type, setType] = useState<string>("joint-project");
  const [otherNote, setOtherNote] = useState("");
  const [message, setMessage] = useState("");
  const [workId, setWorkId] = useState<string | null>(null);
  const [links, setLinks] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const send = async () => {
    if (busy) return;
    if (type === "other" && !otherNote.trim()) {
      setErr(tx("needType"));
      return;
    }
    setBusy(true);
    setErr("");
    try {
      const w = (works.data ?? []).find((x) => x.id === workId);
      const id = await collab.invite({
        other: room.other.id,
        type,
        otherNote,
        message: message.trim() || DEFAULT_COLLAB_MESSAGE,
        work: w ? { id: w.id, title: w.title } : null,
        links: parseCollabReferenceLinks(links).slice(0, 5),
      });
      say(tx("invitedName", { name: room.other.name }));
      onOpened(id);
      onClose();
    } catch (e) {
      setErr(e instanceof Error && e.message ? e.message : tx("inviteFailed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ChatSheet label={{ id: "ct-c-h" }} onClose={onClose} wide>
      <div className="cs-doc-hd">
        <div>
          <p id="ct-c-h" className="cs-h">
            {tx("inviteTitle", { name: room.other.name })}
          </p>
          <p className="cs-sub">{tx("inviteSub")}</p>
        </div>
        <button type="button" className="cs-x" aria-label={tx("close")} title={tx("close")} onClick={onClose}>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
      <div className="ct-form">
        <fieldset className="ct-f">
          <legend>{tx("howWork")}</legend>
          <div className="ct-chips">
            {TYPES.map((t) => (
              <button key={t} type="button" className="ct-chip" aria-pressed={type === t} onClick={() => setType(t)}>
                {formatCollabTypesLabel([t])}
              </button>
            ))}
          </div>
        </fieldset>
        {type === "other" ? (
          <label className="ct-f">
            <span>{tx("whichWay")}</span>
            <input value={otherNote} maxLength={200} onChange={(e) => setOtherNote(e.target.value)} placeholder={tx("whichWayPh")} />
          </label>
        ) : null}
        <label className="ct-f">
          <span>{tx("tellShort", { name: room.other.name })}</span>
          <textarea rows={3} maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={DEFAULT_COLLAB_MESSAGE} />
        </label>
        {works.data?.length ? (
          <fieldset className="ct-f">
            <legend>{tx("yourWorkOpt")}</legend>
            <div className="ct-works">
              {works.data.slice(0, 12).map((w) => (
                <button
                  key={w.id}
                  type="button"
                  className="ct-work"
                  aria-pressed={workId === w.id}
                  aria-label={w.title}
                  title={w.title}
                  style={w.cover ? { backgroundImage: `url(${JSON.stringify(w.cover)})` } : undefined}
                  onClick={() => setWorkId((v) => (v === w.id ? null : w.id))}
                />
              ))}
            </div>
          </fieldset>
        ) : null}
        <label className="ct-f">
          <span>{tx("refLinksOpt")}</span>
          <input value={links} maxLength={600} onChange={(e) => setLinks(e.target.value)} placeholder="https://" inputMode="url" />
        </label>
      </div>
      {err ? (
        <p role="alert" className="ct-err">
          {err}
        </p>
      ) : null}
      <div className="cs-acts ct-acts">
        <button type="button" className="cs-cancel" onClick={onClose}>
          {tx("cancel")}
        </button>
        <button type="button" className="ct-go" disabled={busy} onClick={() => void send()}>
          {busy ? tx("sending") : tx("sendInvite")}
        </button>
      </div>
    </ChatSheet>
  );
}
