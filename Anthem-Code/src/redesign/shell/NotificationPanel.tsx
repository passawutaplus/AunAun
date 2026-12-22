import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Link } from "react-router-dom";
import type { NotificationRow } from "../lib/notificationRows";
import { SC_LINKS } from "../routes";
import { onEscape, useBackCloses } from "./panels";
import SwipeRow, { bringBack, sendAway } from "./SwipeRow";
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
  onDismiss: (id: string) => Promise<void>;
  onClearAll: () => Promise<void>;
  onClose: (restoreFocus?: boolean) => void;
};

const pic = (url: string) =>
  url ? { backgroundImage: `url(${JSON.stringify(url)})` } : undefined;

/** Rows that get their own moment when everything is cleared; the rest leave with the last of these. */
const STAGGER_ROWS = 10;
const STAGGER_MS = 35;

/**
 * Small panel under the bell (mock: ChatDock.dc.html); a click outside, × or Esc closes it. Owner 2026-12-22: drag a
 * row left or right to remove it, and "Notification settings" / "Clear all" float over a fading blur at the bottom.
 */
export default function NotificationPanel({
  rows,
  loading,
  top,
  right,
  leaving,
  onOpenRow,
  onReadAll,
  onDismiss,
  onClearAll,
  onClose,
}: Props) {
  const t = useT(SHELL);
  const boxRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [clearing, setClearing] = useState(false);
  const [failed, setFailed] = useState(false);
  const hasUnread = rows.some((r) => r.unread);

  useEffect(() => {
    boxRef.current?.querySelector<HTMLElement>(".nt-row, .nt-x")?.focus();
  }, []);

  const dismissRow = (id: string) => {
    setFailed(false);
    return onDismiss(id).catch((e: unknown) => {
      setFailed(true);
      throw e;
    });
  };

  const focusNext = (el: HTMLElement) => {
    const next =
      el.nextElementSibling?.querySelector<HTMLElement>(".nt-row") ??
      el.previousElementSibling?.querySelector<HTMLElement>(".nt-row");
    (next ?? boxRef.current?.querySelector<HTMLElement>(".nt-x"))?.focus();
  };

  const clearAll = async () => {
    if (clearing) return;
    setClearing(true);
    setFailed(false);
    const els = [
      ...(listRef.current?.querySelectorAll<HTMLElement>(".nt-sw") ?? []),
    ];
    // Start with the first row on screen, so a scrolled list does not wait for rows nobody sees.
    const top = listRef.current?.getBoundingClientRect().top ?? 0;
    const first = Math.max(
      0,
      els.findIndex((el) => el.getBoundingClientRect().bottom > top),
    );
    boxRef.current?.querySelector<HTMLElement>(".nt-x")?.focus();
    await Promise.all(
      els.map((el, i) =>
        sendAway(
          el,
          1,
          Math.min(Math.max(0, i - first), STAGGER_ROWS) * STAGGER_MS,
        ),
      ),
    );
    try {
      await onClearAll();
    } catch {
      els.forEach(bringBack);
      setFailed(true);
    }
    setClearing(false);
  };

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
          <button
            type="button"
            className="nt-x"
            aria-label={t("closeNotifications")}
            title={t("close")}
            onClick={() => onClose()}
          >
            <svg
              aria-hidden="true"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <div
          ref={listRef}
          className="nt-list"
          data-clearing={clearing ? "" : undefined}
        >
          {rows.map((r) => (
            <SwipeRow
              key={r.id}
              onAway={() => dismissRow(r.id)}
              onKeyAway={focusNext}
            >
              <Link
                to={r.href}
                className="nt-row"
                draggable={false}
                aria-keyshortcuts="Delete"
                aria-label={`${r.who} ${r.what}${r.unread ? ` ${t("unread")}` : ""}`}
                onClick={(e) => onOpenRow(r, e)}
              >
                <span
                  aria-hidden="true"
                  className="nt-pic"
                  data-round={r.round ? "" : undefined}
                  style={pic(r.picture)}
                />
                <span className="nt-tx">
                  <span
                    className="nt-who"
                    data-unread={r.unread ? "" : undefined}
                  >
                    {r.who}
                  </span>
                  <span className="nt-what">{r.what}</span>
                </span>
                <span className="nt-side">
                  <span className="nt-time">{r.time}</span>
                  <span
                    aria-hidden="true"
                    className="nt-dot"
                    data-unread={r.unread ? "" : undefined}
                  />
                </span>
              </Link>
            </SwipeRow>
          ))}
          {/* The mock has no empty state (question for Beam): one short line. */}
          {!loading && !rows.length ? (
            <p className="nt-none">{t("noNotifications")}</p>
          ) : null}
          <Link
            to={SC_LINKS.notifications}
            className="nt-more"
            onClick={() => onClose(false)}
          >
            {t("seeAll")}
          </Link>
        </div>
        <div className="nt-ft">
          {failed ? (
            <p role="alert" className="nt-bad">
              {t("clearFailed")}
            </p>
          ) : null}
          <Link
            to={`${SC_LINKS.settings}?tab=notifications`}
            className="nt-pill"
            onClick={() => onClose(false)}
          >
            {t("notifySettings")}
          </Link>
          {rows.length ? (
            <button
              type="button"
              className="nt-pill"
              disabled={clearing}
              onClick={() => void clearAll()}
            >
              {t("clearAll")}
            </button>
          ) : null}
        </div>
      </div>
    </>
  );
}
