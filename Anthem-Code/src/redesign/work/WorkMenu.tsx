import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useEnsureSensitiveAction } from "@/components/legal/SensitiveActionReauthProvider";
import { REPORT } from "@/lib/i18n/report";
import { tr } from "@/lib/i18n";
import type { WorkReportReason } from "@/server/mutations/work";
import { reportErrorText, useBlockPerson, useSendReport } from "./useWork";
import { tw, type WorkKey } from "../text/work";

/**
 * The ⋯ menus of the Work page (old ProjectViewerMenu / CommentOwnerMenu / CommentViewerMenu, new look):
 * the menu itself, a yes/no box, and the report box. Esc closes the top layer only (the work stays open).
 */

export type MenuItem = { key: string; label: string; hint?: string; danger?: boolean; disabled?: boolean; onSelect: () => void };

/** Esc for one layer: handled before the page's own Esc (which would close the work), and not passed on. */
function useEscape(on: boolean, close: () => void) {
  const ref = useRef(close);
  ref.current = close;
  useEffect(() => {
    if (!on) return;
    const k = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      ref.current();
    };
    window.addEventListener("keydown", k, true);
    return () => window.removeEventListener("keydown", k, true);
  }, [on]);
}

const ic = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;
/** Icon in front of each menu item, by its key. */
const ICONS: Record<string, ReactNode> = {
  edit: (
    <svg {...ic}>
      <path d="M4 20h4L19 9l-4-4L4 16z" />
      <path d="M13.5 6.5l4 4" />
    </svg>
  ),
  delete: (
    <svg {...ic}>
      <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
    </svg>
  ),
  hide: (
    <svg {...ic}>
      <path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z" />
      <circle cx="12" cy="12" r="2.5" />
      <path d="M4 4l16 16" />
    </svg>
  ),
  block: (
    <svg {...ic}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M6 6l12 12" />
    </svg>
  ),
  report: (
    <svg {...ic}>
      <path d="M5 21V4M5 4h12l-2 4 2 4H5" />
    </svg>
  ),
};

const dots = (
  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
    <circle cx="5.5" cy="12" r="1.5" />
    <circle cx="12" cy="12" r="1.5" />
    <circle cx="18.5" cy="12" r="1.5" />
  </svg>
);

/** Phones: the rail's ⋯ list opens in the middle of the screen over a blurred page (owner 2027-01-01), not beside the button. */
const CENTRED_QUERY = "(max-width: 700px)";

/** A ⋯ button and its list. `place`: "rail" opens beside the work's side rail (above it on tablets, in the middle of the screen on phones), "below" under the button. */
export function MoreMenu({ items, label, place, buttonClass }: { items: MenuItem[]; label: string; place: "rail" | "below"; buttonClass: string }) {
  const [open, setOpen] = useState(false);
  const [centred, setCentred] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) btn.current?.focus();
  };
  useEscape(open, close);

  useEffect(() => {
    if (!open) return;
    list.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
    const away = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!wrap.current?.contains(t) && !list.current?.contains(t)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  const arrows = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const all = [...(list.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? [])];
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    all[(at + (e.key === "ArrowDown" ? 1 : -1) + all.length) % all.length]?.focus();
  };

  return (
    <div ref={wrap} className="wk-mn" data-place={place}>
      <button
        ref={btn}
        type="button"
        className={buttonClass}
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          if (!open) setCentred(place === "rail" && !!window.matchMedia?.(CENTRED_QUERY).matches);
          setOpen((o) => !o);
        }}
      >
        {dots}
      </button>
      {open && centred
        ? createPortal(
            <div className="sc-app wk-mn-pop">
              <div className="wk-mn-back" aria-hidden="true" onClick={() => close()} />
              {listEl()}
            </div>,
            document.body,
          )
        : open
          ? listEl()
          : null}
    </div>
  );

  function listEl() {
    return (
        <div ref={list} role="menu" aria-label={label} className="wk-mn-list" onKeyDown={arrows}>
          {items.map((it) => (
            <button
              key={it.key}
              type="button"
              role="menuitem"
              className="wk-mn-it"
              data-danger={it.danger ? "" : undefined}
              disabled={it.disabled}
              onClick={() => {
                close(false);
                it.onSelect();
              }}
            >
              {ICONS[it.key] ? <span className="wk-mn-ic">{ICONS[it.key]}</span> : null}
              <span className="wk-mn-tx">
                <span>{it.label}</span>
                {it.hint ? <span className="wk-mn-hint">{it.hint}</span> : null}
              </span>
            </button>
          ))}
        </div>
    );
  }
}

/** The frame of a small box over the page (same look as the share panel and My Studio's "ลบ…?"). */
function Box({ titleId, title, onClose, children }: { titleId: string; title: string; onClose: () => void; children: ReactNode }) {
  useEscape(true, onClose);
  return (
    <div className="sh-veil">
      <div aria-hidden="true" className="sh-hit" onClick={onClose} />
      <div className="sh-box wk-dlg" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <h2 id={titleId}>{title}</h2>
        {children}
      </div>
    </div>
  );
}

/** Asks before something that cannot be undone (delete, block). */
export function ConfirmBox({
  title,
  body,
  yes,
  danger,
  onYes,
  onClose,
}: {
  title: string;
  body: string;
  yes: string;
  danger?: boolean;
  onYes: () => Promise<void> | void;
  onClose: () => void;
}) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  return (
    <Box titleId={id} title={title} onClose={() => !busy && onClose()}>
      <p className="wk-dlg-p">{body}</p>
      <div className="wk-dlg-row">
        <button type="button" className="wk-dlg-line" autoFocus disabled={busy} onClick={onClose}>
          {tw("wmCancel")}
        </button>
        <button
          type="button"
          className="wk-dlg-ink"
          data-danger={danger ? "" : undefined}
          aria-busy={busy || undefined}
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await onYes();
            } finally {
              setBusy(false);
            }
          }}
        >
          {yes}
        </button>
      </div>
    </Box>
  );
}

/** Reasons the review team sorts by (the old dialog's list; the RPC takes these codes). */
const REASONS: { key: WorkReportReason; label: WorkKey }[] = [
  { key: "spam", label: "wmSpam" },
  { key: "harassment", label: "wmHarassment" },
  { key: "nsfw", label: "wmNsfw" },
  { key: "copyright", label: "wmCopyright" },
  { key: "scam", label: "wmScam" },
  { key: "impersonation", label: "wmImpersonation" },
  { key: "other", label: "wmOther" },
];

/** Report a work or a comment; can block its owner in the same go. Old ReportDialog without evidence files. */
export function ReportBox({
  target,
  ownerId,
  ownerName,
  canBlock,
  copied = false,
  onDone,
  onClose,
}: {
  /** Opened by "Report a copied work": the reason is chosen and the field asks for the original. */
  copied?: boolean;
  target: { type: "project" | "comment"; id: string };
  ownerId: string | null;
  ownerName: string;
  /** Not blocked yet and not me: offer "บล็อกด้วย". */
  canBlock: boolean;
  onDone: (note: string, blocked: boolean) => void;
  onClose: () => void;
}) {
  const id = useId();
  const ensureVerified = useEnsureSensitiveAction();
  const report = useSendReport();
  const block = useBlockPerson();
  const [reason, setReason] = useState<WorkReportReason | null>(copied ? "copyright" : null);
  const [details, setDetails] = useState("");
  const [alsoBlock, setAlsoBlock] = useState(false);
  const [error, setError] = useState("");
  const busy = report.isPending || block.isPending;

  const send = async () => {
    if (!reason || busy) return;
    setError("");
    try {
      await ensureVerified(tr(REPORT.verifyAction));
    } catch {
      return;
    }
    try {
      await report.mutateAsync({ targetType: target.type, targetId: target.id, ownerId, reason, details: details.trim() });
    } catch (e) {
      setError(reportErrorText(e));
      return;
    }
    let blocked = false;
    if (alsoBlock && canBlock && ownerId) {
      blocked = await block.mutateAsync(ownerId).then(
        () => true,
        () => false,
      );
    }
    onDone(blocked ? (ownerName ? tw("wmReportBlockedName", { name: ownerName }) : tw("wmReportBlocked")) : tw("wmReported"), blocked);
  };

  return (
    <Box titleId={id} title={tw(copied ? "wkCopied" : target.type === "project" ? "wmReportWork" : "wmReportComment")} onClose={() => !busy && onClose()}>
      <p className="wk-dlg-p">{tw("wmReportNote")}</p>
      <div className="wk-dlg-reasons" role="radiogroup" aria-label={tw("wmReason")}>
        {REASONS.map((r) => (
          <button key={r.key} type="button" role="radio" aria-checked={reason === r.key} className="wk-dlg-reason" onClick={() => setReason(r.key)}>
            {tw(r.label)}
          </button>
        ))}
      </div>
      <label className="wk-dlg-field">
        <span>{tw(copied && reason === "copyright" ? "wmCopiedDetails" : "wmDetails")}</span>
        <textarea rows={3} maxLength={1000} value={details} onChange={(e) => setDetails(e.target.value)} />
      </label>
      {canBlock ? (
        <label className="wk-dlg-check">
          <input type="checkbox" checked={alsoBlock} onChange={(e) => setAlsoBlock(e.target.checked)} />
          <span>{tw("wmAlsoBlock", { name: ownerName || tw("wmThisPerson") })}</span>
        </label>
      ) : null}
      {error ? (
        <p className="wk-dlg-err" role="alert">
          {error}
        </p>
      ) : null}
      <div className="wk-dlg-row">
        <button type="button" className="wk-dlg-line" disabled={busy} onClick={onClose}>
          {tw("wmCancel")}
        </button>
        <button type="button" className="wk-dlg-ink" aria-busy={busy || undefined} disabled={!reason || busy} onClick={() => void send()}>
          {tw(alsoBlock && canBlock ? "wmSendBlock" : "wmSend")}
        </button>
      </div>
    </Box>
  );
}
