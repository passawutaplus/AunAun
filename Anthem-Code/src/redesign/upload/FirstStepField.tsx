import { useEffect, useRef } from "react";
import posterUrl from "../assets/first-step-poster.jpg";
import { tu } from "../text/upload";
import { firstStepDaysLeft, type FirstStepPhase } from "./firstStep";

/** The switch's id: the Publish? reminder's "เปลี่ยน" brings focus back here. */
export const FIRST_STEP_SWITCH_ID = "up-fs-sw";

const MARK = (size: number, stroke: number) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="#EE3D29" strokeWidth={stroke} strokeLinecap="round">
    <path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9" />
  </svg>
);

type FieldProps = {
  phase: Exclude<FirstStepPhase, "hidden">;
  /** The work carries #Firststep now. */
  on: boolean;
  /** After closing: the work was already in when it was opened (the switch shows on, locked). */
  lockedIn: boolean;
  onToggle: (next: boolean) => void;
  onInfo: () => void;
};

/**
 * "ส่งเข้าร่วม First Step" under TAGS (mock first-step-upload, owner 2026-12-21). No text under the switch while
 * it is on (owner). After 25 Feb the switch is disabled; posting still works as usual.
 */
export function FirstStepField({ phase, on, lockedIn, onToggle, onInfo }: FieldProps) {
  const closed = phase === "closed";
  const checked = closed ? lockedIn : on;
  const days = firstStepDaysLeft();
  const cls = ["up-fsb", checked && !closed ? "up-fsb-on" : "", closed ? "up-fsb-closed" : ""].filter(Boolean).join(" ");
  return (
    <div className={cls}>
      <div className="up-fsb-row">
        <span aria-hidden="true" className="up-fsb-mark">
          {MARK(20, 2.6)}
        </span>
        <div className="up-fsb-tx">
          <span className="up-fsb-t">
            <label htmlFor={FIRST_STEP_SWITCH_ID}>
              {tu("fsJoin")}{" "}
              <i lang="en">First Step</i>
            </label>
            <button type="button" className="up-fsb-info" aria-label={tu("fsInfo")} aria-haspopup="dialog" onClick={onInfo}>
              <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 11v6" strokeLinecap="round" />
                <circle cx="12" cy="7.6" r=".6" fill="currentColor" />
              </svg>
            </button>
          </span>
          <span id="up-fs-sub" className="up-fsb-s">
            {closed ? (
              tu(lockedIn ? "fsClosedIn" : "fsClosedOut")
            ) : (
              <>
                {tu("fsOpenSub")}
                <b>{days <= 1 ? tu("fsLastDay") : tu("fsDaysLeft", { n: days })}</b>
              </>
            )}
          </span>
        </div>
        <span className="up-fsb-sw">
          <input
            id={FIRST_STEP_SWITCH_ID}
            type="checkbox"
            role="switch"
            checked={checked}
            disabled={closed}
            aria-describedby="up-fs-sub"
            onChange={(e) => onToggle(e.target.checked)}
          />
          <span aria-hidden="true" />
        </span>
      </div>
      {closed ? <p className="up-fsb-more">{tu(lockedIn ? "fsClosedInMore" : "fsClosedOutMore")}</p> : null}
    </div>
  );
}

/** The Publish? reminder line (mock cfRem). */
export function FirstStepReminder({ onChange }: { onChange: () => void }) {
  return (
    <div className="up-fs-rem">
      <span aria-hidden="true" className="up-fsb-mark up-fsb-mark-s">
        {MARK(16, 2.8)}
      </span>
      <span className="up-fs-rem-tx">
        {tu("fsRemind")}
        <small>{tu("fsRemindSub")}</small>
      </span>
      <button type="button" className="up-fs-lnk" onClick={onChange}>
        {tu("fsChange")}
      </button>
    </div>
  );
}

/** The badge on "ลงงานเรียบร้อยแล้ว" when the work went in. */
export function FirstStepBadge() {
  return (
    <span className="up-fs-badge">
      <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
        <path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9" />
      </svg>
      {tu("fsBadge")}
    </span>
  );
}

type InfoProps = {
  /** Show "ส่งผลงานนี้เข้าร่วม" (entries open and this work isn't in yet). */
  canJoin: boolean;
  onJoin: () => void;
  onClose: () => void;
};

/** The "i": poster and short details (mock infoVeil). */
export function FirstStepInfo({ canJoin, onJoin, onClose }: InfoProps) {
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
    <div className="up-veil up-veil-cf">
      <div aria-hidden="true" className="up-veil-hit" onClick={onClose} />
      <div className="up-box up-fs-poster" role="dialog" aria-modal="true" aria-labelledby="up-fs-h">
        <img src={posterUrl} alt={tu("fsPosterAlt")} width={1200} height={400} />
        <button ref={closeBtn} type="button" className="up-round40 up-box-x up-fs-x" aria-label={tu("fsClose")} onClick={onClose}>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#282929" strokeWidth="1.5" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <div className="up-fs-pin">
          <h2 id="up-fs-h" lang="en">
            Creative <i>First Step.</i> Open Call 2027
          </h2>
          <p>{tu("fsAbout")}</p>
          <div className="up-fs-dates">
            <div>
              {tu("fsOpenLbl")}
              <b>{tu("fsOpenDates")}</b>
            </div>
            <div>
              {tu("fsResultLbl")}
              <b>{tu("fsResultDate")}</b>
            </div>
          </div>
          <span className="up-fs-cap">{tu("fsAwardsCap")}</span>
          <div className="up-fs-aw sc-keep-colour">
            <div>
              <b lang="en">SAMECOR Pick</b>
              {tu("fsPickSc")}
            </div>
            <div>
              <b lang="en">Popular Vote</b>
              {tu("fsPickVote")}
            </div>
            <div className="up-fs-aw-r">
              <b lang="en">Sponsor Pick</b>
              {tu("fsPickSponsor")}
            </div>
          </div>
          <span className="up-fs-cap">{tu("fsHowCap")}</span>
          <ol className="up-fs-steps">
            {(["fsStep1", "fsStep2", "fsStep3"] as const).map((k, i) => (
              <li key={k}>
                <span aria-hidden="true">{i + 1}</span>
                {tu(k)}
              </li>
            ))}
          </ol>
          {canJoin ? (
            <div className="up-fs-row">
              <button type="button" className="up-btn-ink" onClick={onJoin}>
                {tu("fsJoinThis")}
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
