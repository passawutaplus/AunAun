import { useRef, useState } from "react";
import { ts } from "../text/workSafety";
import { useCookiePending } from "../firstwork/useCalm";
import { markWorkSafetySeen, useFirstLook } from "./firstLook";
import { ShieldIcon } from "./icons";
import SafetyPopup from "./SafetyPopup";
import "../styles/work-safety.css";

/**
 * The shield at the right end of New Work's Basic / Template row (owner 2027-01-02: icon only, grey, so it stays
 * quiet). Press it for the popup; a first-time poster gets the popup once without pressing, then a ring on the
 * shield shows where it lives.
 */
export function WorkSafety({ uid, name, isNew, free }: { uid: string; name: string; isNew: boolean; free: boolean }) {
  const [pressed, setPressed] = useState(false);
  const [hint, setHint] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const cookiePending = useCookiePending();
  const firstLook = useFirstLook(uid, isNew, free && !pressed && !cookiePending);

  const close = () => {
    if (firstLook.open) {
      firstLook.close();
      setHint(true);
    } else {
      // Pressed before it came by itself: that was the look.
      if (isNew) void markWorkSafetySeen(uid);
      setPressed(false);
    }
    btn.current?.focus({ preventScroll: true });
  };

  return (
    <span className={hint ? "ws-spot ws-hint" : "ws-spot"} onAnimationEnd={() => setHint(false)}>
      <button ref={btn} type="button" className="ws-btn" aria-haspopup="dialog" aria-label={ts("about")} title={ts("about")} onClick={() => setPressed(true)}>
        <ShieldIcon />
      </button>
      {pressed || firstLook.open ? <SafetyPopup name={name} first={firstLook.open} onClose={close} /> : null}
    </span>
  );
}
