import { useEffect, useRef } from "react";
import posterUrl from "../assets/first-step-poster.jpg";
import { tu } from "../text/upload";
import "../styles/first-step.css";

/** The campaign's red asterisk. */
export function FirstStepAsterisk({ size, stroke = 3, color = "#EE3D29" }: { size: number; stroke?: number; color?: string }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round">
      <path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9" />
    </svg>
  );
}

/** The "i" glyph next to First Step everywhere. */
export function InfoGlyph({ size = 17 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v6" strokeLinecap="round" />
      <circle cx="12" cy="7.6" r=".6" fill="currentColor" />
    </svg>
  );
}

type InfoProps = {
  /** Upload page only: "ส่งผลงานนี้เข้าร่วม" (entries open and this work isn't in yet). */
  onJoin?: () => void;
  onClose: () => void;
};

/**
 * Poster and short details of SAMECOR Creative First Step · Open Call 2027 (mock first-step-upload, owner
 * 2026-12-21). Opened by the "i" on the upload page, the First Step bar on Showcase and the label on a work.
 */
export function FirstStepInfo({ onJoin, onClose }: InfoProps) {
  const closeBtn = useRef<HTMLButtonElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    closeBtn.current?.focus();
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
    };
    document.addEventListener("keydown", k);
    return () => {
      document.removeEventListener("keydown", k);
      back?.focus?.();
    };
  }, []);
  return (
    <div className="fsc-veil">
      <div aria-hidden="true" className="fsc-hit" onClick={onClose} />
      <div className="fsc-box" role="dialog" aria-modal="true" aria-labelledby="fsc-h">
        <img src={posterUrl} alt={tu("fsPosterAlt")} width={1200} height={400} />
        <button ref={closeBtn} type="button" className="fsc-x" aria-label={tu("fsClose")} onClick={onClose}>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#282929" strokeWidth="1.5" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <div className="fsc-pin">
          <h2 id="fsc-h" lang="en">
            Creative <i>First Step.</i> Open Call 2027
          </h2>
          <p>{tu("fsAbout")}</p>
          <p>{tu("fsPrompt")}</p>
          <div className="fsc-dates">
            <div>
              {tu("fsOpenLbl")}
              <b>{tu("fsOpenDates")}</b>
            </div>
            <div>
              {tu("fsResultLbl")}
              <b>{tu("fsResultDate")}</b>
            </div>
          </div>
          <span className="fsc-cap">{tu("fsAwardsCap")}</span>
          <div className="fsc-aw sc-keep-colour">
            <div>
              <b lang="en">SAMECOR Pick</b>
              {tu("fsPickSc")}
            </div>
            <div>
              <b lang="en">Popular Vote</b>
              {tu("fsPickVote")}
            </div>
            <div className="fsc-aw-r">
              <b lang="en">Sponsor Pick</b>
              {tu("fsPickSponsor")}
            </div>
          </div>
          <p className="fsc-note">{tu("fsWinnerKeep")}</p>
          <span className="fsc-cap">{tu("fsHowCap")}</span>
          <ol className="fsc-steps">
            {(["fsStep1", "fsStep2", "fsStep3"] as const).map((k, i) => (
              <li key={k}>
                <span aria-hidden="true">{i + 1}</span>
                {tu(k)}
              </li>
            ))}
          </ol>
          {onJoin ? (
            <div className="fsc-row">
              <button type="button" className="fsc-ink" onClick={onJoin}>
                {tu("fsJoinThis")}
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
