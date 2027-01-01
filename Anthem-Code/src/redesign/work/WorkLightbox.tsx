import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { copyText } from "@/lib/copyText";
import { isolateColorUrl } from "@/lib/imageColorTools";
import { proxiedImageSrcSet, proxiedImageUrl } from "@/lib/imageProxy";
import { tw } from "../text/work";
import { ColorsPanel, GuidesOverlay, GuidesPanel, LightboxDefs, Loupe, LoupePanel, ToolBar, ViewPanel, type ToolPanel } from "./LightboxTools";
import {
  UPRIGHT,
  isUpright,
  orientationTransform,
  rotateNext,
  sampleImageColor,
  toImagePoint,
  turned,
  viewFilter,
  type Guide,
  type Orientation,
  type ViewMode,
} from "./lightboxMath";

type EyeDropperCtor = new () => { open: () => Promise<{ sRGBHex: string }> };
/** Phones get the tools in a bottom sheet (same breakpoint as the CSS). */
const isPhone = () => typeof window !== "undefined" && !!window.matchMedia?.("(max-width: 600px)").matches;

type Props = {
  /** The work's pictures, top to bottom. */
  pictures: readonly string[];
  start: number;
  /** The work's title, for the pictures' alt text. */
  title: string;
  /** Buttons over the picture (♡ / Similar / Share / Chat), made by the work page. */
  actions?: (url: string, index: number) => ReactNode;
  onClose: () => void;
};

type View = { s: number; x: number; y: number };
const REST: View = { s: 1, x: 0, y: 0 };
const TAP_ZOOM = 2.5;
const MAX_ZOOM = 4;
const clampScale = (s: number) => Math.min(MAX_ZOOM, Math.max(1, s));

/**
 * A picture full screen (old ImageLightbox, new look): the whole picture, never cropped.
 * Tap / click zooms in where you tapped and back; drag moves the zoomed picture; pinch or the mouse wheel zoom;
 * ‹ › and the arrow keys (or a swipe on phones) go to the next picture.
 * Tools (old lightbox tools): palette + eyedropper with HEX / RGB / CMYK, view filters (blur, pixelate, negative,
 * colour blindness, black & white), guides (thirds, golden ratio), loupe 2/4/8×, rotate, mirror.
 * Esc closes one layer at a time: a tool panel, the phone's tool sheet, the eyedropper, the zoom, then the picture.
 */
export default function WorkLightbox({ pictures, start, title, actions, onClose }: Props) {
  const [i, setI] = useState(() => Math.min(Math.max(0, start), pictures.length - 1));
  const [view, setView] = useState<View>(REST);
  const [live, setLive] = useState(false); // a finger / the mouse is moving the picture: no easing
  const [nudge, setNudge] = useState(0); // swipe feedback before letting go
  const zoomed = view.s > 1.01;
  const count = pictures.length;
  const box = useRef<HTMLDivElement>(null);
  const img = useRef<HTMLImageElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const viewRef = useRef(view);
  viewRef.current = view;
  // "Full width" (owner 2027-01-01, 5A): a tall picture on a wide screen opens whole, fitted to the height; this
  // widens it to the screen's width from its top, and the wheel or a drag then moves down it.
  // Phones (owner 2027-01-01): the picture already fits the width, so the same button fills the screen's height
  // and a drag moves along it, left and right.
  const [wide, setWide] = useState(false);
  const wideRef = useRef(wide);
  wideRef.current = wide && view.s > 1.01;
  const [canWide, setCanWide] = useState(false);
  const [fillAxis, setFillAxis] = useState<"width" | "height">("width");

  // Tools. Looks, guides and turning stay when the picture changes; colours belong to one picture.
  const [panel, setPanel] = useState<ToolPanel | null>(null);
  const [sheet, setSheet] = useState(false); // phones only
  const [mode, setMode] = useState<ViewMode>("normal");
  const [blurPx, setBlurPx] = useState(6);
  const [gray, setGray] = useState(false);
  const [guide, setGuide] = useState<Guide>("none");
  const [spiral, setSpiral] = useState(0);
  const [orient, setOrient] = useState<Orientation>(UPRIGHT);
  const [loupe, setLoupe] = useState(false);
  const [loupeZoom, setLoupeZoom] = useState(4);
  const [pick, setPick] = useState(false); // tap-the-picture eyedropper (browsers without EyeDropper)
  const [picked, setPicked] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [isolate, setIsolate] = useState<string | null>(null);
  const [isolated, setIsolated] = useState<{ src: string; url: string } | null>(null);
  const [portrait, setPortrait] = useState(false);
  const [note, setNote] = useState("");
  const noteTimer = useRef<number | undefined>(undefined);
  const say = useCallback((t: string) => {
    window.clearTimeout(noteTimer.current);
    setNote(t);
    noteTimer.current = window.setTimeout(() => setNote(""), 1800);
  }, []);
  useEffect(() => () => window.clearTimeout(noteTimer.current), []);
  const btns = useRef<Partial<Record<string, HTMLButtonElement | null>>>({});
  const toolsBtn = useRef<HTMLButtonElement>(null);
  const layers = useRef({ panel, sheet, pick });
  layers.current = { panel, sheet, pick };

  const go = useCallback(
    (d: number) => {
      setI((v) => Math.min(count - 1, Math.max(0, v + d)));
      setView(REST);
    },
    [count],
  );

  useEffect(() => {
    if (view.s <= 1.01 && wide) setWide(false);
  }, [view.s, wide]);

  const src = pictures[i];
  useEffect(() => {
    setPick(false);
    setPicked(null);
    setChosen(null);
    setIsolate(null);
  }, [src]);

  // Isolate: a processed copy of the picture (only that colour, the rest grey); dropped when either changes.
  useEffect(() => {
    if (!isolate) return setIsolated(null);
    let url: string | null = null;
    let alive = true;
    void isolateColorUrl(src, isolate).then((u) => {
      url = u;
      if (!alive) {
        if (u) URL.revokeObjectURL(u);
        return;
      }
      if (!u) {
        setIsolate(null);
        say(tw("lbIsolateFailed"));
      }
      setIsolated(u ? { src, url: u } : null);
    });
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [isolate, src, say]);

  /** Show the colours panel on one colour (after the eyedropper). */
  const showColor = (hex: string) => {
    setNote("");
    setPicked(hex);
    setChosen(hex);
    setPanel("colors");
    if (isPhone()) setSheet(true);
  };
  const eyedropper = async () => {
    setPanel(null);
    const Ctor = (window as unknown as { EyeDropper?: EyeDropperCtor }).EyeDropper;
    if (Ctor && !isPhone()) {
      try {
        const res = await new Ctor().open();
        showColor(res.sRGBHex.toLowerCase());
      } catch {
        /* cancelled */
      }
      return;
    }
    if (pick) return setPick(false);
    setPick(true);
    setLoupe(false);
    setSheet(false);
    say(tw("lbTapToPick"));
  };
  const pickAt = (x: number, y: number) => {
    const el = img.current;
    const pt = el ? toImagePoint(el.getBoundingClientRect(), el.offsetWidth, el.offsetHeight, x, y, orient, viewRef.current.s) : null;
    setPick(false);
    if (!pt) return;
    void sampleImageColor(src, pt.x / pt.w, pt.y / pt.h).then((hex) => (hex ? showColor(hex) : say(tw("lbReadFailed"))));
  };
  const toggleLoupe = () => {
    setPick(false);
    if (loupe) {
      setLoupe(false);
      if (panel === "loupe") setPanel(null);
      return;
    }
    setView(REST);
    setLoupe(true);
    setPanel("loupe");
  };
  const copy = (name: string, value: string) =>
    copyText(value).then(
      () => say(tw("lbCopied", { name })),
      () => say(tw("lbCopyFailed")),
    );

  /** Closes the top tool layer; false when none is open. */
  const closeLayer = () => {
    const l = layers.current;
    if (l.panel) {
      const back = btns.current[l.panel];
      setPanel(null);
      back?.focus();
      return true;
    }
    if (l.sheet && isPhone()) {
      setSheet(false);
      toolsBtn.current?.focus();
      return true;
    }
    if (l.pick) {
      setPick(false);
      setNote("");
      return true;
    }
    return false;
  };

  /** The picture's centre without the zoom (layout, not transform). */
  const centre = () => {
    const r = img.current?.getBoundingClientRect();
    const v = viewRef.current;
    if (!r) return { cx: 0, cy: 0, w: 0, h: 0 };
    return { cx: r.left + r.width / 2 - v.x, cy: r.top + r.height / 2 - v.y, w: r.width / v.s, h: r.height / v.s };
  };
  /** Zoom to `s` keeping the point under (px, py) where it is. */
  const zoomAt = (s: number, px: number, py: number) => {
    const v = viewRef.current;
    const { cx, cy, w, h } = centre();
    const next = clampScale(s);
    if (next <= 1.01) return setView(REST);
    const ix = (px - cx - v.x) / v.s;
    const iy = (py - cy - v.y) / v.s;
    setView(clampPan({ s: next, x: px - cx - next * ix, y: py - cy - next * iy }, w, h));
  };
  const clampPan = (v: View, w: number, h: number): View => {
    const mx = (w * (v.s - 1)) / 2;
    const my = (h * (v.s - 1)) / 2;
    return { s: v.s, x: Math.min(mx, Math.max(-mx, v.x)), y: Math.min(my, Math.max(-my, v.y)) };
  };
  /**
   * How far the picture grows to fill the screen, and along which side: the width (a tall picture on a wide
   * screen, then it moves up and down) or the height (phones, then it moves left and right). 1 = it already fills.
   */
  const fillScale = (): { s: number; axis: "width" | "height" } => {
    const sw = box.current?.clientWidth ?? 0;
    const sh = box.current?.clientHeight ?? 0;
    const { w, h } = centre();
    if (!(w > 0 && h > 0 && sw > 0 && sh > 0)) return { s: 1, axis: "width" };
    const byWidth = (sw - (isPhone() ? 0 : 48)) / w;
    const byHeight = sh / h;
    return byWidth >= byHeight ? { s: byWidth, axis: "width" } : { s: byHeight, axis: "height" };
  };
  /** Keeps the filled picture over the screen: it moves only along the side that runs past the screen. */
  const clampFill = (v: View, w: number, h: number): View => {
    const sw = box.current?.clientWidth ?? 0;
    const sh = box.current?.clientHeight ?? 0;
    const mx = Math.max(0, (w * v.s - sw) / 2);
    const my = Math.max(0, (h * v.s - sh) / 2);
    return { s: v.s, x: Math.min(mx, Math.max(-mx, v.x)), y: Math.min(my, Math.max(-my, v.y)) };
  };
  /** Full width from the top of the picture (or full height on phones); again: back to the whole picture. */
  const toggleWide = () => {
    if (wideRef.current) {
      setView(REST);
      return;
    }
    const { s: want, axis } = fillScale();
    const s = Math.min(8, want);
    if (s <= 1.05) return;
    const { w, h } = centre();
    setFillAxis(axis);
    setWide(true);
    // A tall picture starts at its top; one filled to the height starts in its middle.
    setView(clampFill({ s, x: 0, y: axis === "width" ? Number.MAX_SAFE_INTEGER : 0 }, w, h));
  };

  // Keys: handled before the page's own Esc / arrows, and not passed on (the work stays open behind).
  // Z loupe, R rotate, M mirror (the old lightbox's keys).
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const keyActs = useRef({ closeLayer, toggleLoupe });
  keyActs.current = { closeLayer, toggleLoupe };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const field = (e.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable]");
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        if (keyActs.current.closeLayer()) return;
        if (viewRef.current.s > 1.01) setView(REST);
        else closeRef.current();
      } else if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && viewRef.current.s <= 1.01 && !field) {
        e.preventDefault();
        e.stopPropagation();
        go(e.key === "ArrowRight" ? 1 : -1);
      } else if (!field && !e.metaKey && !e.ctrlKey && !e.altKey && /^[zrm]$/i.test(e.key)) {
        e.preventDefault();
        e.stopPropagation();
        const key = e.key.toLowerCase();
        if (key === "z") keyActs.current.toggleLoupe();
        else if (key === "r") setOrient(rotateNext);
        else setOrient((o) => ({ ...o, mirror: !o.mirror }));
      }
    };
    window.addEventListener("keydown", k, true);
    return () => window.removeEventListener("keydown", k, true);
  }, [go]);

  // Focus moves in, and back to the picture that opened it on close.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    closeBtn.current?.focus();
    return () => before?.focus?.();
  }, []);

  // The wheel zooms (needs a non-passive listener to keep the page from scrolling).
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (wideRef.current) {
        // Full width: the wheel scrolls down the picture, as on a page.
        const v = viewRef.current;
        const { w, h } = centre();
        setView(clampFill({ s: v.s, x: v.x - e.deltaX, y: v.y - e.deltaY }, w, h));
        return;
      }
      zoomAt(viewRef.current.s * Math.exp(-e.deltaY * 0.0025), e.clientX, e.clientY);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
    // zoomAt only reads refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pointers: one = tap / drag / swipe, two = pinch.
  const pts = useRef(new Map<number, { x: number; y: number }>());
  const g = useRef<{ x0: number; y0: number; v0: View; moved: boolean; onImg: boolean; d0: number; m0: { x: number; y: number } } | null>(null);
  const dist = () => {
    const [a, b] = [...pts.current.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const mid = () => {
    const [a, b] = [...pts.current.values()];
    return a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : { x: 0, y: 0 };
  };

  const down = (e: React.PointerEvent) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    // A second finger starts a pinch from here; it is never a tap.
    g.current = { x0: e.clientX, y0: e.clientY, v0: viewRef.current, moved: pts.current.size > 1, onImg: e.target === img.current, d0: dist(), m0: mid() };
    setLive(true);
  };
  const move = (e: React.PointerEvent) => {
    if (!pts.current.has(e.pointerId) || !g.current) return;
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const st = g.current;
    if (pts.current.size >= 2) {
      if (!st.d0) {
        st.d0 = dist();
        st.m0 = mid();
        st.v0 = viewRef.current;
      }
      const m = mid();
      const { cx, cy, w, h } = centre();
      const s = clampScale(st.v0.s * (dist() / st.d0));
      const ix = (st.m0.x - cx - st.v0.x) / st.v0.s;
      const iy = (st.m0.y - cy - st.v0.y) / st.v0.s;
      st.moved = true;
      return setView(s <= 1.01 ? REST : clampPan({ s, x: m.x - cx - s * ix, y: m.y - cy - s * iy }, w, h));
    }
    const dx = e.clientX - st.x0;
    const dy = e.clientY - st.y0;
    if (Math.abs(dx) + Math.abs(dy) > 6) st.moved = true;
    if (st.v0.s > 1.01) {
      const { w, h } = centre();
      const next = { s: st.v0.s, x: st.v0.x + dx, y: st.v0.y + dy };
      // Filled (full width / height): the drag only moves the picture, never to the next one or closed.
      setView(wideRef.current ? clampFill(next, w, h) : clampPan(next, w, h));
    } else if (count > 1 && Math.abs(dx) > Math.abs(dy)) {
      setNudge(dx);
    }
  };
  const up = (e: React.PointerEvent) => {
    if (!pts.current.has(e.pointerId)) return;
    pts.current.delete(e.pointerId);
    const st = g.current;
    if (!st) return;
    if (pts.current.size > 0) {
      // One finger of a pinch lifted: the other one carries on moving the picture from where it is.
      const [rest] = [...pts.current.values()];
      g.current = { x0: rest.x, y0: rest.y, v0: viewRef.current, moved: true, onImg: false, d0: 0, m0: rest };
      return;
    }
    g.current = null;
    setLive(false);
    setNudge(0);
    const dx = e.clientX - st.x0;
    const dy = e.clientY - st.y0;
    if (!st.moved) {
      if (st.onImg) {
        if (viewRef.current.s > 1.01) setView(REST);
        else zoomAt(TAP_ZOOM, e.clientX, e.clientY);
      } else if (viewRef.current.s <= 1.01) {
        onClose();
      }
      return;
    }
    if (st.v0.s <= 1.01 && viewRef.current.s <= 1.01 && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.2) go(dx < 0 ? 1 : -1);
  };
  const cancel = (e: React.PointerEvent) => {
    pts.current.delete(e.pointerId);
    if (pts.current.size === 0) {
      g.current = null;
      setLive(false);
      setNudge(0);
    }
  };

  const transform = zoomed ? `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.s})` : nudge ? `translate3d(${nudge * 0.4}px, 0, 0)` : undefined;
  const filter = viewFilter(mode, blurPx, gray);
  // Only this picture's processed copy (a picture change renders once before the old copy is dropped).
  const shownIsolated = isolated?.src === src ? isolated.url : null;

  /** A press outside the tools while a panel (or the phone's sheet) is open closes it and does nothing else. */
  const outside = (e: React.PointerEvent) => {
    const t = e.target as HTMLElement;
    if (t.closest(".wk-lb-tools, .wk-lb-toolsbtn")) return;
    const sheetOpen = sheet && isPhone();
    if (!panel && !sheetOpen) return;
    setPanel(null);
    if (sheetOpen) setSheet(false);
    if (!t.closest("button, a")) {
      e.stopPropagation();
      e.preventDefault();
    }
  };

  // On <body>, above everything (the work layer, the chat button): its own .sc-app root for the tokens.
  return createPortal(
    <div className="sc-app wk-lb" role="dialog" aria-modal="true" aria-label={tw("lbPicOf", { i: i + 1, count })} onPointerDownCapture={outside}>
      <LightboxDefs />
      <div
        ref={box}
        className="wk-lb-stage"
        data-zoomed={zoomed ? "" : undefined}
        data-live={live ? "" : undefined}
        data-turned={turned(orient) ? "" : undefined}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={cancel}
      >
        {/* zoom / swipe on the frame; the turn wraps the picture and its guides so both turn together */}
        <div className="wk-lb-frame" style={transform ? { transform } : undefined}>
          <div className="wk-lb-turn" style={isUpright(orient) ? undefined : { transform: orientationTransform(orient) }}>
            <img
              key={src}
              ref={img}
              className="wk-lb-img"
              src={shownIsolated ?? proxiedImageUrl(src, 1920, 85)}
              srcSet={shownIsolated ? undefined : proxiedImageSrcSet(src, [1080, 1920, 2560], 85) || undefined}
              sizes="100vw"
              alt={title ? `${title} (${i + 1}/${count})` : ""}
              draggable={false}
              style={filter ? { filter } : undefined}
              onLoad={(e) => {
                setPortrait(e.currentTarget.naturalHeight > e.currentTarget.naturalWidth);
                const f = fillScale();
                setCanWide(f.s > 1.2);
                setFillAxis(f.axis);
              }}
            />
            <GuidesOverlay guide={guide} spiralTurn={spiral} portrait={portrait} />
          </div>
        </div>
      </div>

      {actions ? actions(src, i) : null}
      {loupe && !pick ? <Loupe img={img} filter={filter} orientation={orient} zoom={loupeZoom} onZoom={setLoupeZoom} /> : null}
      {pick ? <div className="wk-lb-pick" onClick={(e) => pickAt(e.clientX, e.clientY)} /> : null}

      <button ref={closeBtn} type="button" className="wk-lb-btn wk-lb-x" aria-label={tw(zoomed ? "lbZoomBack" : "lbClose")} onClick={() => (zoomed ? setView(REST) : onClose())}>
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
      {canWide && !turned(orient) && (!zoomed || wide) ? (
        <button
          type="button"
          className="wk-lb-btn wk-lb-wide"
          aria-pressed={wide && zoomed}
          aria-label={tw(wide && zoomed ? "lbFitScreen" : fillAxis === "height" ? "lbFullHeight" : "lbFullWidth")}
          title={tw(wide && zoomed ? "lbFitScreen" : fillAxis === "height" ? "lbFullHeight" : "lbFullWidth")}
          onClick={toggleWide}
        >
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            {fillAxis === "height" ? (
              wide && zoomed ? <path d="M7 4l5 5 5-5M7 20l5-5 5 5" /> : <path d="M7 8l5-5 5 5M7 16l5 5 5-5M12 3v18" />
            ) : wide && zoomed ? (
              <path d="M4 7l5 5-5 5M20 7l-5 5 5 5" />
            ) : (
              <path d="M8 7l-5 5 5 5M16 7l5 5-5 5M3 12h18" />
            )}
          </svg>
        </button>
      ) : null}
      {count > 1 ? (
        <span className="wk-lb-n" aria-hidden="true">
          {i + 1} / {count}
        </span>
      ) : null}
      {count > 1 && !zoomed && i > 0 ? (
        <button type="button" className="wk-lb-btn wk-lb-side wk-lb-prev" aria-label={tw("lbPrev")} onClick={() => go(-1)}>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
      ) : null}
      {count > 1 && !zoomed && i < count - 1 ? (
        <button type="button" className="wk-lb-btn wk-lb-side wk-lb-next" aria-label={tw("lbNext")} onClick={() => go(1)}>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 5l7 7-7 7" />
          </svg>
        </button>
      ) : null}

      <ToolBar
        panel={panel}
        onPanel={setPanel}
        on={{
          colors: !!isolate,
          pick,
          view: mode !== "normal" || gray,
          guides: guide !== "none",
          loupe,
          rotate: orient.rotate !== 0,
          mirror: orient.mirror,
          flip: !!orient.flip,
        }}
        onPick={() => void eyedropper()}
        onLoupe={toggleLoupe}
        onRotate={() => setOrient(rotateNext)}
        onMirror={() => setOrient((o) => ({ ...o, mirror: !o.mirror }))}
        onFlip={() => setOrient((o) => ({ ...o, flip: !o.flip }))}
        btns={btns}
        sheet={sheet}
        onSheet={(open) => {
          setSheet(open);
          if (!open) setPanel(null);
        }}
        toolsBtn={toolsBtn}
      >
        {panel === "colors" ? (
          <ColorsPanel key={src} src={src} picked={picked} chosen={chosen} onChoose={setChosen} isolate={isolate} onIsolate={setIsolate} onCopy={copy} />
        ) : panel === "view" ? (
          <ViewPanel mode={mode} onMode={setMode} blurPx={blurPx} onBlur={setBlurPx} gray={gray} onGray={setGray} />
        ) : panel === "guides" ? (
          <GuidesPanel guide={guide} onGuide={setGuide} onTurn={() => setSpiral((t) => t + 1)} />
        ) : panel === "loupe" ? (
          <LoupePanel zoom={loupeZoom} onZoom={setLoupeZoom} />
        ) : null}
      </ToolBar>

      {note ? (
        <div role="status" className="wk-lb-note">
          {note}
        </div>
      ) : null}
    </div>,
    document.body,
  );
}
