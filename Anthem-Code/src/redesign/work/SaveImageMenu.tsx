import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { prepareArtwork, saveArtwork } from "@/lib/artworkSave";
import { copyText } from "@/lib/copyText";
import { useSaveImage } from "@/lib/saveImageStore";
import { tw } from "../text/work";
import "../styles/tokens.css";
import "../styles/save-image.css";

const ic = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

/**
 * Right-click (computer) or long press (phone) on a work's picture: "Save image", which gives a copy with the
 * artist's mark. At the pointer on a computer, a box in the middle of the screen for a finger. Also the small note of how the
 * save went. One for the whole site (App.tsx).
 */
export default function SaveImageMenu() {
  const { menu, note, close, say } = useSaveImage();
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState({ left: 0, top: 0 });

  useEffect(() => {
    if (menu) prepareArtwork(menu.src).catch(() => undefined);
  }, [menu]);

  useLayoutEffect(() => {
    const el = box.current;
    if (!menu || !el) return;
    setAt({
      left: Math.max(8, Math.min(menu.x, window.innerWidth - el.offsetWidth - 8)),
      top: Math.max(8, Math.min(menu.y, window.innerHeight - el.offsetHeight - 8)),
    });
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    const before = document.activeElement as HTMLElement | null;
    box.current?.querySelector("button")?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation(); // the work or the big picture behind stays open
        close();
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const all = [...(box.current?.querySelectorAll("button") ?? [])];
        const i = all.indexOf(document.activeElement as HTMLButtonElement);
        e.preventDefault();
        e.stopPropagation();
        all[(i + (e.key === "ArrowDown" ? 1 : -1) + all.length) % all.length]?.focus();
      }
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("popstate", close);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("popstate", close);
      window.removeEventListener("resize", close);
      before?.focus?.({ preventScroll: true });
    };
  }, [menu, close]);

  useEffect(() => {
    if (!note || note === "busy") return;
    const t = window.setTimeout(() => say(null), 2400);
    return () => window.clearTimeout(t);
  }, [note, say]);

  const act = (run: () => void) => () => {
    close();
    run();
  };

  return createPortal(
    <>
      {menu ? (
        <div
          className="sc-app si-veil"
          data-touch={menu.touch ? "" : undefined}
          onClick={(e) => e.target === e.currentTarget && close()}
          onContextMenu={(e) => {
            e.preventDefault();
            if (e.target === e.currentTarget) close();
          }}
        >
          <div ref={box} role="menu" aria-label={tw("wkPicActions")} className="si-box" style={menu.touch ? undefined : at}>
            <button type="button" role="menuitem" className="si-it" onClick={act(() => void saveArtwork(menu.src))}>
              <svg {...ic}>
                <path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 20h14" />
              </svg>
              <span>
                <span lang="en">Save image</span>
                <small>{tw("siHint")}</small>
              </span>
            </button>
            {menu.href ? (
              <>
                <button type="button" role="menuitem" className="si-it" onClick={act(() => void window.open(menu.href!, "_blank", "noopener"))}>
                  <svg {...ic}>
                    <path d="M14 4h6v6M20 4l-9 9M18 14v5.5H4.5V6H10" />
                  </svg>
                  <span lang="en">Open in new tab</span>
                </button>
                <button type="button" role="menuitem" className="si-it" onClick={act(() => void copyText(menu.href!).catch(() => undefined))}>
                  <svg {...ic}>
                    <path d="M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.7-5.7L12 7M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.7 5.7L12 17" />
                  </svg>
                  <span lang="en">Copy link</span>
                </button>
              </>
            ) : null}
            {menu.touch ? (
              <button type="button" role="menuitem" className="si-it si-no" onClick={close}>
                <span lang="en">Cancel</span>
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
      <div className="sc-app si-note" role="status" aria-live="polite" data-on={note && !menu ? "" : undefined}>
        {note && !menu ? tw(note === "busy" ? "siBusy" : note === "saved" ? "siSaved" : "siFailed") : null}
      </div>
    </>,
    document.body,
  );
}
