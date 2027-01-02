import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useBackCloses } from "../shell/panels";
import { tw } from "../text/work";
import { holdLayout } from "./holdLayout";
import type { Pt } from "./usePictureGestures";

export type HoldAction = { key: string; label: string; on?: boolean; icon: ReactNode; run: (el: HTMLElement) => void };

/**
 * Held picture (owner 2026-12-12, like Pinterest): dark round buttons on an arc around the finger, the page dimmed.
 * Lift the finger on a button to run it, or tap one afterwards; a tap elsewhere, Esc or the phone's back closes.
 */
export default function PictureHold({ at, actions, over, onClose }: { at: Pt; actions: HoldAction[]; over: string | null; onClose: () => void }) {
  useBackCloses(true, onClose);
  // Only a tap that starts here closes it: the press that opened it may end in a click on the dimmed page.
  const pressed = useRef(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  const spots = holdLayout(at.x, at.y, actions.length, window.innerWidth, window.innerHeight);
  return createPortal(
    <div
      className="sc-app wk-hold"
      role="menu"
      aria-label={tw("wkPicActions")}
      // A click (not a press) on the dimmed page, so the tap that closes it does not land on what is under it.
      onPointerDown={() => (pressed.current = true)}
      onClick={(e) => {
        if (e.target === e.currentTarget && pressed.current) onClose();
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span aria-hidden="true" className="wk-hold-dot" style={{ left: at.x, top: at.y }} />
      {actions.map((a, k) => (
        <button
          key={a.key}
          type="button"
          role="menuitem"
          data-hold-act={a.key}
          data-over={over === a.key ? "" : undefined}
          data-on={a.on ? "" : undefined}
          aria-label={a.label}
          className="wk-hold-b"
          style={{ left: spots[k].x, top: spots[k].y, animationDelay: `${k * 30}ms` }}
          onClick={(e) => {
            const el = e.currentTarget;
            onClose();
            // Once Back has taken this menu's history entry off, so Share / Similar do not race it.
            window.setTimeout(() => a.run(el), 80);
          }}
        >
          {a.icon}
          <span className="wk-hold-lbl" data-below={spots[k].y < at.y ? undefined : ""}>
            {a.label}
          </span>
        </button>
      ))}
    </div>,
    document.body,
  );
}
