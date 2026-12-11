import { useEffect, useState } from "react";
import { SPONSOR_OFFER_HEADER } from "@/lib/chat/eventLink";
import { openConnectChat } from "@/lib/chat/openConnectChat";
import { trackProductEvent } from "@/lib/productEvents";
import { u } from "../text/ui";

/** Same choices and chat wording as the old page (components/exhibition/SponsorOfferDialog). */
const SUPPORT = ["เงินทุน", "สถานที่", "สินค้า / อุปกรณ์", "สื่อ / ประชาสัมพันธ์", "อาหาร / เครื่องดื่ม", "อื่น ๆ"] as const; // i18n-ok: values of the chat message to the organiser
/** The chips show in the reader's language; the message to the organiser keeps the Thai value. */
const SUPPORT_KEY = { "เงินทุน": "spFund", "สถานที่": "spPlace", "สินค้า / อุปกรณ์": "spGoods", "สื่อ / ประชาสัมพันธ์": "spMedia", "อาหาร / เครื่องดื่ม": "spFood", "อื่น ๆ": "spOtherSup" } as const; // i18n-ok: keys are the Thai values above

type Props = {
  userId: string;
  event: { id: string; title: string; owner_id: string; organizer_name: string | null };
  onClose: () => void;
  /** Opens the new chat room (small chat window, or the chat page on phones). */
  onSent: (roomId: string) => void;
  say: (t: string) => void;
};

/**
 * Offer sheet: who you are + what you can support, sent to the organiser as a chat message with the
 * event link at the end (the chat shows it as the event's card). Uses the share panel's box (work.css .sh-*).
 */
export default function SponsorOffer({ userId, event, onClose, onSent, say }: Props) {
  const [who, setWho] = useState("");
  const [types, setTypes] = useState<string[]>([]);
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const ready = who.trim().length > 0 && (types.length > 0 || details.trim().length > 0);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [onClose, busy]);

  const send = async () => {
    if (!ready || busy) return;
    setBusy(true);
    try {
      const intro = [
        `${SPONSOR_OFFER_HEADER} "${event.title}"`,
        `ผู้สนับสนุน: ${who.trim()}`, // i18n-ok: chat message to the organiser keeps the old page's Thai wording
        types.length ? `สนับสนุนเรื่อง: ${types.join(", ")}` : "", // i18n-ok: chat message to the organiser
        details.trim(),
      ]
        .filter(Boolean)
        .join("\n");
      const roomId = await openConnectChat(userId, event.owner_id, `${intro}\n\n${window.location.origin}/exhibition/${event.id}`);
      void trackProductEvent("connect_message", { recipient_id: event.owner_id, source: "event_sponsor" }, { debounceMs: 0 });
      say(u("spSent"));
      onSent(roomId);
      onClose();
    } catch (e) {
      say(u("spFailed"));
      setBusy(false);
    }
  };

  return (
    <div className="sh-veil">
      <div aria-hidden="true" className="sh-hit" onClick={busy ? undefined : onClose} />
      <div className="sh-box ev-so" role="dialog" aria-modal="true" aria-labelledby="ev-so-h">
        <button type="button" className="sh-x" aria-label={u("spClose")} onClick={onClose} disabled={busy}>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#282929" strokeWidth="1.5" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <h2 id="ev-so-h">{u("spTitle")}</h2>
        <p className="ev-so-lead">{u("spLead", { name: event.organizer_name?.trim() || u("spOrganizer") })}</p>
        <label className="ev-so-f">
          <span>{u("spWho")}</span>
          <input autoFocus maxLength={80} value={who} onChange={(e) => setWho(e.target.value)} placeholder={u("spWhoPh")} disabled={busy} />
        </label>
        <fieldset className="ev-so-f">
          <legend>{u("spWhat")}</legend>
          <div className="ev-so-chips">
            {SUPPORT.map((k) => {
              const on = types.includes(k);
              return (
                <button key={k} type="button" aria-pressed={on} disabled={busy} onClick={() => setTypes((cur) => (on ? cur.filter((x) => x !== k) : [...cur, k]))}>
                  {u(SUPPORT_KEY[k])}
                </button>
              );
            })}
          </div>
        </fieldset>
        <label className="ev-so-f">
          <span>{u("spDetail")}</span>
          <textarea
            rows={3}
            maxLength={600}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder={u("spDetailPh")}
            disabled={busy}
          />
        </label>
        <button type="button" className="ev-so-send" aria-disabled={!ready || busy} aria-busy={busy || undefined} onClick={() => void send()}>
          {u("spSend")}
        </button>
      </div>
    </div>
  );
}
