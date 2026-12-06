import { useEffect, useRef, type MouseEvent } from "react";
import { Link } from "react-router-dom";
import type { NotificationRow } from "../lib/notificationRows";
import { SC_LINKS } from "../routes";
import { onEscape, useBackCloses } from "./panels";
import { useT } from "@/lib/i18n";
import { SHELL } from "../text/shell";

type Props = {
  rows: NotificationRow[];
  loading: boolean;
  /** Under the bell: CSS top / right in px. */
  top: number;
  right: number;
  leaving: boolean;
  /** A chat row may `preventDefault` to open the room in ChatDock instead of following the link. */
  onOpenRow: (row: NotificationRow, e: MouseEvent<HTMLAnchorElement>) => void;
  onReadAll: () => void;
  onClose: (restoreFocus?: boolean) => void;
};

const pic = (url: string) => (url ? { backgroundImage: `url(${JSON.stringify(url)})` } : undefined);

/** Small panel under the bell (mock: ChatDock.dc.html). No blur behind it; a click outside, × or Esc closes it. */
export default function NotificationPanel({ rows, loading, top, right, leaving, onOpenRow, onReadAll, onClose }: Props) {
  const t = useT(SHELL);
  const boxRef = useRef<HTMLDivElement>(null);
  const hasUnread = rows.some((r) => r.unread);

  useEffect(() => {
    boxRef.current?.querySelector<HTMLElement>(".nt-row, .nt-x")?.focus();
  }, []);

  useEffect(() => onEscape(() => onClose()), [onClose]);
  useBackCloses(true, () => onClose());

  return (
    <>
      <div className="nt-catch" aria-hidden="true" onClick={() => onClose()} />
      <div
        ref={boxRef}
        className="nt-box pv-drop"
        role="dialog"
        aria-label={t("notifications")}
        style={{ top, right }}
        data-leaving={leaving ? "" : undefined}
      >
        <div className="nt-hd">
          <h2>{t("notifications")}</h2>
          {hasUnread ? (
            <button type="button" className="nt-all" onClick={onReadAll}>
              {t("readAll")}
            </button>
          ) : null}
          <button type="button" className="nt-x" aria-label={t("closeNotifications")} title={t("close")} onClick={() => onClose()}>
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <div className="nt-list">
          {rows.map((r) => (
            <Link
              key={r.id}
              to={r.href}
              className="nt-row"
              aria-label={`${r.who} ${r.what}${r.unread ? ` ${t("unread")}` : ""}`}
              onClick={(e) => onOpenRow(r, e)}
            >
              <span aria-hidden="true" className="nt-pic" data-round={r.round ? "" : undefined} style={pic(r.picture)} />
              <span className="nt-tx">
                <span className="nt-who" data-unread={r.unread ? "" : undefined}>{r.who}</span>
                <span className="nt-what">{r.what}</span>
              </span>
              <span className="nt-side">
                <span className="nt-time">{r.time}</span>
                <span aria-hidden="true" className="nt-dot" data-unread={r.unread ? "" : undefined} />
              </span>
            </Link>
          ))}
          {/* The mock has no empty state (question for Beam): one short line. */}
          {!loading && !rows.length ? <p className="nt-none">{t("noNotifications")}</p> : null}
        </div>
        <Link to={SC_LINKS.notifications} className="nt-more" onClick={() => onClose(false)}>
          {t("seeAll")}
        </Link>
      </div>
    </>
  );
}
