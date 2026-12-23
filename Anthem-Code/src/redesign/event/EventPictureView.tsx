import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { proxiedImageSrcSet, proxiedImageUrl } from "@/lib/imageProxy";
import { onEscape, useBackCloses } from "../shell/panels";
import { u } from "../text/ui";

type Props = {
  pictures: string[];
  title: string;
  start: number;
  /** Width / height of a picture when known: its room is kept before it loads. */
  size: (src: string) => [number, number] | null;
  /** Closed at this picture, so the slider of the page stands at the same one. */
  onClose: (index: number) => void;
};

/**
 * Big pictures of an event (owner 2026-12-23): one under the other over the blurred page, scrolled like a work's page,
 * opened at the picture that was tapped. Lives inside the event page (`.ev-m`), just under its bottom bar on phones and
 * tablets: save, menu and Website stay in reach. Closed by a tap beside a picture, ×, Esc or Back.
 */
export default function EventPictureView({ pictures, title, start, size, onClose }: Props) {
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(start);
  const count = pictures.length;
  const [host] = useState(() => document.querySelector(".ev-m") ?? document.body);

  const close = useCallback(() => onClose(index), [index, onClose]);
  useBackCloses(true, close);
  useEffect(() => onEscape(close), [close]);

  // Pictures loading above the opened one push it down: it is put back until the reader scrolls.
  const moved = useRef(false);
  const toStart = useCallback(() => {
    const el = track.current;
    const s = el?.children[start] as HTMLElement | undefined;
    if (el && s && !moved.current) el.scrollTop = s.offsetTop - Math.max(0, (el.clientHeight - s.offsetHeight) / 2);
  }, [start]);
  useLayoutEffect(() => {
    toStart();
    track.current?.focus({ preventScroll: true });
  }, [toStart]);

  // The page behind stays still.
  useEffect(() => {
    const root = document.documentElement;
    const prev = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = prev;
    };
  }, []);

  // A choice in the event's menu (⊞) goes somewhere on the page: the pictures make way.
  useEffect(() => {
    const pick = (e: MouseEvent) => {
      if ((e.target as Element | null)?.closest?.(".ev-tool")) close();
    };
    document.addEventListener("click", pick);
    return () => document.removeEventListener("click", pick);
  }, [close]);

  // Turning the screen keeps the picture that is being looked at.
  const now = useRef(index);
  now.current = index;
  const wide = useRef(0);
  useEffect(() => {
    const el = track.current;
    if (!el || typeof ResizeObserver !== "function") return;
    wide.current = el.clientWidth;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth === wide.current) return;
      wide.current = el.clientWidth;
      const s = el.children[now.current] as HTMLElement | undefined;
      if (s) el.scrollTop = s.offsetTop - Math.max(0, (el.clientHeight - s.offsetHeight) / 2);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /** The picture nearest the middle of the screen; at the very ends the first and the last. */
  const onScroll = () => {
    const el = track.current;
    if (!el || !el.clientWidth || el.clientWidth !== (wide.current || el.clientWidth)) return;
    if (el.scrollTop <= 2) return setIndex(0);
    if (el.scrollTop >= el.scrollHeight - el.clientHeight - 2) return setIndex(count - 1);
    const mid = el.scrollTop + el.clientHeight / 2;
    let best = 0;
    let near = Infinity;
    Array.from(el.children).forEach((s, i) => {
      const d = Math.abs((s as HTMLElement).offsetTop + (s as HTMLElement).offsetHeight / 2 - mid);
      if (d < near) {
        near = d;
        best = i;
      }
    });
    setIndex(best);
  };
  const byHand = () => {
    moved.current = true;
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
      <div ref={track} className="ev-view-track" tabIndex={-1} onScroll={onScroll} onWheel={byHand} onTouchMove={byHand} onKeyDown={byHand}>
        {pictures.map((src, i) => {
          const s = size(src);
          return (
            <div key={src} className="ev-view-s" role="group" aria-label={u("epOf", { i: i + 1, count })}>
              <img
                src={proxiedImageUrl(src, 1200)}
                srcSet={proxiedImageSrcSet(src, [828, 1080, 1200, 1920]) || undefined}
                sizes="(max-width: 600px) 100vw, 960px"
                alt={i === 0 ? title : u("epDetailAlt", { i })}
                width={s?.[0]}
                height={s?.[1]}
                loading={Math.abs(i - start) < 2 ? "eager" : "lazy"}
                decoding="async"
                draggable={false}
                onLoad={toStart}
              />
            </div>
          );
        })}
      </div>
      {count > 1 ? (
        <span className="ev-sl-pos ev-view-pos" lang="en" aria-live="polite">{`${index + 1} / ${count}`}</span>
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
