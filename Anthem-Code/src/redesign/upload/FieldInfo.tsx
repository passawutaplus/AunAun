import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { enLang, tu } from "../text/upload";
import "../styles/info-sheet.css";

/**
 * (i) next to an Upload field label (owner 2026-11-29): the explanation slides up in a sheet instead of hint text
 * under the field. × / outside / Esc (Android back) close it. Styles: upload.css `.up-info*`.
 */
export function FieldInfo({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={btnRef} type="button" className="up-info" aria-label={tu("fiAbout", { title })} title={tu("fiAbout", { title })} onClick={() => setOpen(true)}>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5.5" />
          <circle cx="12" cy="7.8" r=".6" fill="currentColor" stroke="none" />
        </svg>
      </button>
      {open ? (
        <InfoSheet
          title={title}
          onClose={() => {
            setOpen(false);
            btnRef.current?.focus();
          }}
        >
          {children}
        </InfoSheet>
      ) : null}
    </>
  );
}

export function InfoSheet({ title, lead, children, onClose }: { title: string; lead?: ReactNode; children: ReactNode; onClose: () => void }) {
  const id = useId();
  const xRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    xRef.current?.focus();
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      closeRef.current();
    };
    document.addEventListener("keydown", esc, true);
    return () => document.removeEventListener("keydown", esc, true);
  }, []);

  // Inside .sc-app so the new design's styles apply; fixed to the screen, over the Upload bars.
  const host = document.querySelector(".sc-app") ?? document.body;
  return createPortal(
    <div className="up-info-wrap">
      <div className="up-info-veil" aria-hidden="true" onClick={onClose} />
      <div className="up-info-sheet" role="dialog" aria-modal="true" aria-labelledby={id}>
        <div className="up-info-hd">
          {lead}
          <h2 id={id} lang={enLang()}>
            {title}
          </h2>
          <button ref={xRef} type="button" className="up-info-x" aria-label={tu("fiClose")} title={tu("fiClose")} onClick={onClose}>
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <div className="up-info-body">{children}</div>
      </div>
    </div>,
    host,
  );
}
