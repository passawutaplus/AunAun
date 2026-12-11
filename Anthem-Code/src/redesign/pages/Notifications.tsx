import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useNotifications, type Notification } from "@/core/notifications";
import { tr } from "@/lib/i18n";
import { isoDay } from "../main/useHomeEvents";
import { loginHref } from "../lib/loginHref";
import { isShownNotification, type NotificationRow } from "../lib/notificationRows";
import { useNotificationRows } from "../lib/useNotificationRows";
import { SC_LINKS } from "../routes";
import { SHELL } from "../text/shell";
import { tg, type PagesKey } from "../text/pages";
import "../styles/panels.css";
import "../styles/notifications.css";

type Kind = "all" | "chat" | "follow" | "comment" | "event" | "update";

const KINDS: ReadonlyArray<readonly [Kind, PagesKey]> = [
  ["all", "ntAll"],
  ["chat", "ntChat"],
  ["follow", "ntFollows"],
  ["comment", "ntComments"],
  ["event", "ntEvents"],
  ["update", "ntUpdates"],
];

function kindOf(n: Notification): Exclude<Kind, "all"> {
  if (n.kind === "chat.message") return "chat";
  if (n.kind === "social.follow" || n.kind === "explore_follow") return "follow";
  if (n.kind === "event_reminder" || n.kind.startsWith("event.") || n.kind.startsWith("moment.")) return "event";
  if (n.kind === "comment" || n.kind.startsWith("project.comment")) return "comment";
  return "update";
}

const pic = (url: string) => (url ? { backgroundImage: `url(${JSON.stringify(url)})` } : undefined);

/**
 * Notifications page in the new look (owner 2026-11-29; was the old dark page). The same rows as the bell panel,
 * with a kind filter, Today / Earlier groups, "อ่านทั้งหมด" and × to clear one.
 */
export default function Notifications() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const { items, loading, markRead, markAllRead, dismiss } = useNotifications(user?.id);
  const shown = useMemo(() => items.filter(isShownNotification), [items]);
  const rows = useNotificationRows(shown, !!user);
  const [kind, setKind] = useState<Kind>("all");

  const byId = useMemo(() => new Map(shown.map((n) => [n.id, n])), [shown]);
  const kinds = useMemo(() => new Set(shown.map(kindOf)), [shown]);
  const list = rows.filter((r) => {
    const n = byId.get(r.id);
    return !!n && (kind === "all" || kindOf(n) === kind);
  });
  const today = isoDay(new Date());
  const groups: ReadonlyArray<readonly [string, NotificationRow[]]> = [
    [tg("ntToday"), list.filter((r) => isoDay(new Date(byId.get(r.id)!.created_at)) === today)],
    [tg("ntEarlier"), list.filter((r) => isoDay(new Date(byId.get(r.id)!.created_at)) !== today)],
  ];
  const hasUnread = shown.some((n) => !n.is_read);
  const [loginBefore, loginAfter] = tg("ntLoginLine").split("{link}");

  const goBack = () => {
    if (((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0) navigate(-1);
    else navigate(SC_LINKS.home);
  };

  return (
    <main className="sc-main nf-m">
      <div className="nf-top">
        <button type="button" className="nf-back" aria-label={tr(SHELL.back)} onClick={goBack}>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#282929" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 12H5M11 6l-6 6 6 6" />
          </svg>
        </button>
        <h1>{tg("ntTitle")}</h1>
        {user && hasUnread ? (
          <button type="button" className="nf-all" onClick={() => void markAllRead().catch(() => undefined)}>
            {tr(SHELL.readAll)}
          </button>
        ) : null}
      </div>

      {!user ? (
        authLoading ? null : (
          <p className="nf-none">
            {loginBefore}
            <Link to={loginHref()}>{tg("ntLogIn")}</Link>
            {loginAfter}
          </p>
        )
      ) : (
        <>
          <div className="nf-chips" role="group" aria-label={tg("ntType")}>
            {KINDS.filter(([k]) => k === "all" || kinds.has(k)).map(([k, label]) => (
              <button key={k} type="button" className="nf-chip" aria-pressed={kind === k} onClick={() => setKind(k)}>
                {tg(label)}
              </button>
            ))}
          </div>

          {groups.map(([label, part]) =>
            part.length ? (
              <section key={label} className="nf-grp" aria-label={label}>
                <h2>{label}</h2>
                <ul className="nf-list">
                  {part.map((r) => (
                    <li key={r.id} className="nf-item">
                      <Link
                        to={r.href}
                        className="nt-row"
                        aria-label={`${r.who} ${r.what}${r.unread ? ` ${tr(SHELL.unread)}` : ""}`}
                        onClick={() => {
                          if (r.unread) void markRead(r.id).catch(() => undefined);
                        }}
                      >
                        <span aria-hidden="true" className="nt-pic" data-round={r.round ? "" : undefined} style={pic(r.picture)} />
                        <span className="nt-tx">
                          <span className="nt-who" data-unread={r.unread ? "" : undefined}>
                            {r.who}
                          </span>
                          <span className="nt-what">{r.what}</span>
                        </span>
                        <span className="nt-side">
                          <span className="nt-time">{r.time}</span>
                          <span aria-hidden="true" className="nt-dot" data-unread={r.unread ? "" : undefined} />
                        </span>
                      </Link>
                      <button type="button" className="nf-x" aria-label={tg("ntRemoveAria", { who: r.who })} title={tg("ntRemove")} onClick={() => void dismiss(r.id).catch(() => undefined)}>
                        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                          <path d="M6 6l12 12M18 6L6 18" />
                        </svg>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null,
          )}
          {!loading && !list.length ? <p className="nf-none">{tr(SHELL.noNotifications)}</p> : null}
        </>
      )}
    </main>
  );
}
