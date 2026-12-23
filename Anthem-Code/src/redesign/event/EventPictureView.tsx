import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { proxiedImageSrcSet, proxiedImageUrl } from "@/lib/imageProxy";
import { onEscape, useBackCloses } from "../shell/panels";
import { u } from "../text/ui";

type Props = {
  pictures: string[];
  title: string;
  start: number;
  /** Closed at this picture, so the slider of the page stands at the same one. */
  onClose: (index: number) => void;
};

/**
 * Big picture of an event (owner 2026-12-23): in the middle of the screen over the blurred page, swipe for the next.
 * Lives inside the event page (`.ev-m`), just under its bottom bar on phones: save, menu and Website stay in reach.
 * Closed by a tap beside the picture, ×, Esc or Back.
 */
export default function EventPictureView({ pictures, title, start, onClose }: Props) {
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(start);
  const count = pictures.length;
  const [host] = useState(() => document.querySelector(".ev-m") ?? document.body);

  const close = useCallback(() => onClose(index), [index, onClose]);
  useBackCloses(true, close);
  useEffect(() => onEscape(close), [close]);

  useLayoutEffect(() => {
    const el = track.current;
    if (el) el.scrollLeft = start * el.clientWidth;
    el?.focus({ preventScroll: true });
  }, [start]);

  // The page behind stays still.
  useEffect(() => {
    const root = document.documentElement;
    const prev = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = prev;
    };
  }, []);

  // A choice in the event's menu (⊞) goes somewhere on the page: the picture makes way.
  useEffect(() => {
    const pick = (e: MouseEvent) => {
      if ((e.target as Element | null)?.closest?.(".ev-tool")) close();
    };
    document.addEventListener("click", pick);
    return () => document.removeEventListener("click", pick);
  }, [close]);

  // Turning the screen keeps the picture in place.
  const now = useRef(index);
  now.current = index;
  useEffect(() => {
    const el = track.current;
    if (!el || typeof ResizeObserver !== "function") return;
    const ro = new ResizeObserver(() => el.scrollTo({ left: now.current * el.clientWidth }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const go = (d: 1 | -1) => {
    const el = track.current;
    const to = index + d;
    if (!el || to < 0 || to >= count) return;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ left: to * el.clientWidth, behavior: still ? "auto" : "smooth" });
  };

  return createPortal(
    <div
      className="ev-view"
      role="dialog"
      aria-label={u("epPics")}
      onClick={(e) => {
        if (!(e.target as Element).closest("img, button")) close();
      }}
    >
      <div
        ref={track}
        className="ev-view-track"
        tabIndex={-1}
        onScroll={(e) => {
          const el = e.currentTarget;
          if (el.clientWidth) setIndex(Math.min(count - 1, Math.max(0, Math.round(el.scrollLeft / el.clientWidth))));
        }}
        onKeyDown={(e) => {
          if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
          e.preventDefault();
          go(e.key === "ArrowLeft" ? -1 : 1);
        }}
      >
        {pictures.map((src, i) => (
          <div key={src} className="ev-view-s" role="group" aria-label={u("epOf", { i: i + 1, count })}>
            <img
              src={proxiedImageUrl(src, 1200)}
              srcSet={proxiedImageSrcSet(src, [828, 1080, 1200, 1920]) || undefined}
              sizes="100vw"
              alt={i === 0 ? title : u("epDetailAlt", { i })}
              loading={Math.abs(i - index) < 2 ? "eager" : "lazy"}
              decoding="async"
              draggable={false}
            />
          </div>
        ))}
      </div>
      {/* computers have no swipe */}
      {count > 1 ? (
        <>
          <button type="button" className="ev-view-go ev-view-prev" aria-label={u("epPrev")} disabled={index === 0} onClick={() => go(-1)}>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14.5 6l-6 6 6 6" />
            </svg>
          </button>
          <button type="button" className="ev-view-go ev-view-next" aria-label={u("epNext")} disabled={index === count - 1} onClick={() => go(1)}>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9.5 6l6 6-6 6" />
            </svg>
          </button>
        </>
      ) : null}
      {count > 1 ? (
        <span className="ev-view-pos" lang="en" aria-live="polite">{`${index + 1} / ${count}`}</span>
      ) : null}
      <button type="button" className="ev-view-x" aria-label={u("epClose")} title={u("epClose")} onClick={close}>
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
    </div>,
    host,
  );
}
