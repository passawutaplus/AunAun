import { FirstStepAsterisk } from "../firststep/FirstStepInfo";
import { tu } from "../text/upload";
import { firstStepDaysLeft } from "../firststep/firstStep";

/** The switch's id: the Publish? reminder's "เปลี่ยน" brings focus back here. */
export const FIRST_STEP_SWITCH_ID = "up-fs-sw";

const MARK = (size: number, stroke: number) => <FirstStepAsterisk size={size} stroke={stroke} />;

type FieldProps = {
  phase: "open" | "closed";
  /** The work carries #Firststep now. */
  on: boolean;
  /** After closing: the work was already in when it was opened ("ผลงานนี้อยู่ใน First Step แล้ว"). */
  lockedIn: boolean;
  onToggle: (next: boolean) => void;
  onInfo: () => void;
};

/**
 * "ส่งเข้าร่วม First Step" under TAGS (mock first-step-upload, owner 2026-12-21). No text under the switch while
 * it is on (owner). From 26 to 28 Feb the block stays without the switch or any explanation (owner); posting
 * still works as usual. From 1 Mar the block is gone (phase "ended").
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
            {closed ? (
              <span>
                {tu("fsJoin")} <i lang="en">First Step</i>
              </span>
            ) : (
              <label htmlFor={FIRST_STEP_SWITCH_ID}>
                {tu("fsJoin")} <i lang="en">First Step</i>
              </label>
            )}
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
        {closed ? null : (
          <span className="up-fsb-sw">
            <input
              id={FIRST_STEP_SWITCH_ID}
              type="checkbox"
              role="switch"
              checked={on}
              aria-describedby="up-fs-sub"
              onChange={(e) => onToggle(e.target.checked)}
            />
            <span aria-hidden="true" />
          </span>
        )}
      </div>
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
