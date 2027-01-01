import { tu } from "../text/upload";

export const WATERMARK_SWITCH_ID = "up-wm-sw";
const KEY = "samecor.upload.watermark";

/** The artist's choice is remembered on this device; off until they turn it on. */
export function readWatermarkPref(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function saveWatermarkPref(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? "1" : "0");
  } catch {
    /* private mode: the choice lasts for this visit only */
  }
}

/** "Watermark" switch under the First Step block (reuses its row + switch look). */
export function WatermarkField({ on, onToggle }: { on: boolean; onToggle: (next: boolean) => void }) {
  return (
    <div className={on ? "up-fsb up-fsb-on" : "up-fsb"}>
      <div className="up-fsb-row">
        <div className="up-fsb-tx">
          <span className="up-fsb-t">
            <label htmlFor={WATERMARK_SWITCH_ID} lang="en">
              {tu("wmTitle")}
            </label>
          </span>
          <span id="up-wm-sub" className="up-fsb-s">
            {tu("wmSub")}
          </span>
        </div>
        <span className="up-fsb-sw">
          <input id={WATERMARK_SWITCH_ID} type="checkbox" role="switch" checked={on} aria-describedby="up-wm-sub" onChange={(e) => onToggle(e.target.checked)} />
          <span aria-hidden="true" />
        </span>
      </div>
    </div>
  );
}
