import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type MouseEvent as ReactMouseEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { setWorkLiked } from "@/server/mutations/work";
import { loginHref } from "../lib/loginHref";
import { DOUBLE_TAP_MS, PEEK_HOLD_MS, usePeek } from "./peekStore";
import { imageLoadingProps, proxiedImageSrcSet, proxiedImageUrl, type ImagePriority } from "@/lib/imageProxy";
import { u } from "../text/ui";
import { FirstStepAsterisk } from "../firststep/FirstStepInfo";
import { tu } from "../text/upload";
import { coverClipsAllowed, watchCoverClip } from "./coverClips";

/** The clip over the cover picture: it fades in once it really plays, so the card never flashes black. */
function CoverClip({ src }: { src: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    return watchCoverClip(v);
  }, [src]);
  return (
    <video
      ref={ref}
      className="mn-clip"
      data-on={on ? "" : undefined}
      src={src}
      muted
      loop
      playsInline
      preload="none"
      disablePictureInPicture
      disableRemotePlayback
      aria-hidden="true"
      tabIndex={-1}
      onPlaying={() => setOn(true)}
    />
  );
}

export type TileWork = {
  id: string;
  title: string;
  artist: string;
  /** Second line under the title: "Category · Artist". */
  sub: string;
  cover: string;
  /** width / height of the cover, or null when the size was never recorded. */
  ratio: number | null;
  /** The cover is a video: its small silent clip, looped while the card is on screen (owner 2027-01-01). */
  clip?: string | null;
  /** The creator, so the quick view can open a chat with them. */
  ownerId?: string | null;
  /** Entered in First Step · Open Call 2027 (#Firststep; only while VITE_FIRST_STEP_ENABLED). */
  firstStep?: boolean;
  /** A First Step winner: the prize's name ("SAMECOR Pick"), shown beside the First Step badge. */
  prize?: string | null;
};

type Props = {
  work: TileWork;
  saved: boolean;
  onToggleSave: (work: TileWork, button: HTMLElement) => void;
  /** Router state of the link: opens the work over the home page, with ‹ › going through this list. */
  linkState?: unknown;
  /** Added by "load more": rises in when it scrolls into view. */
  isNew?: boolean;
  delay?: number;
  /** "high" for the first one or two tiles above the fold, "eager" for the rest of the first screen. */
  priority?: ImagePriority;
  /** `sizes` for the picture's real width in its grid; the default fits a 2-column phone / 4-column desktop grid. */
  sizes?: string;
  /** The grid this card sits in: press and hold opens the quick view, and a swipe there goes to its neighbours. */
  peekList?: readonly TileWork[];
};

/**
 * A work on the home grid. The frame always has the picture's own ratio (never cropped);
 * a cover without a recorded size is shown whole inside a square frame instead.
 */
const TILE_WIDTHS = [256, 384, 640, 828, 1080] as const;
const TILE_SIZES = "(max-width: 900px) calc(50vw - 24px), 25vw";

export default function WorkTile({ work, saved, onToggleSave, linkState, isNew, delay, priority = "lazy", sizes = TILE_SIZES, peekList }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!isNew || !el) return;
    if (!("IntersectionObserver" in window)) {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver((entries, ob) => {
      if (entries.some((e) => e.isIntersecting)) {
        setInView(true);
        ob.disconnect();
      }
    });
    io.observe(el);
    return () => io.disconnect();
  }, [isNew]);

  // Phones (touch only): press and hold = quick view; two quick taps = like (heart burst), like Instagram.
  const navigate = useNavigate();
  const { user } = useAuth();
  const hold = useRef<{ timer: number; x: number; y: number } | null>(null);
  const held = useRef(false);
  const lastTap = useRef(0);
  const [burst, setBurst] = useState(0);
  useEffect(() => () => window.clearTimeout(hold.current?.timer), []);
  const cancelHold = () => {
    window.clearTimeout(hold.current?.timer);
    hold.current = null;
  };
  const touchProps = peekList
    ? {
        onPointerDown: (e: ReactPointerEvent) => {
          if (e.pointerType !== "touch") return;
          held.current = false;
          const timer = window.setTimeout(() => {
            hold.current = null;
            held.current = true;
            lastTap.current = 0;
            navigator.vibrate?.(8);
            usePeek.getState().open(peekList, work.id);
          }, PEEK_HOLD_MS);
          hold.current = { timer, x: e.clientX, y: e.clientY };
        },
        onPointerMove: (e: ReactPointerEvent) => {
          const h = hold.current;
          if (h && Math.hypot(e.clientX - h.x, e.clientY - h.y) > 10) cancelHold();
        },
        onPointerUp: cancelHold,
        onPointerCancel: cancelHold,
        // Android: press and hold on a link starts a drag (URL bubble + grey picture ghost) before the quick view
        onDragStart: (e: ReactMouseEvent) => e.preventDefault(),
        onContextMenu: (e: ReactMouseEvent) => {
          if (held.current || hold.current) e.preventDefault(); // no phone image menu over the quick view
        },
      }
    : {};
  const onOpen = (e: ReactMouseEvent) => {
    if (held.current) {
      held.current = false;
      e.preventDefault();
      return;
    }
    if (!peekList || (e.nativeEvent as PointerEvent).pointerType !== "touch") return;
    const now = Date.now();
    e.preventDefault();
    if (now - lastTap.current < DOUBLE_TAP_MS) {
      lastTap.current = 0;
      if (!user) {
        navigate(loginHref());
        return;
      }
      setBurst((n) => n + 1);
      void setWorkLiked(user.id, work.id, true).catch(() => undefined);
      return;
    }
    lastTap.current = now;
    window.setTimeout(() => {
      if (lastTap.current === now) {
        lastTap.current = 0;
        navigate(`/showcase/${work.id}`, { state: linkState });
      }
    }, DOUBLE_TAP_MS);
  };

  const [clipsOk] = useState(coverClipsAllowed);
  const by = work.artist ? u("wtBy", { title: work.title, artist: work.artist }) : work.title;
  const label = work.firstStep ? [by, tu("fsBadge"), work.prize].filter(Boolean).join(" · ") : by;

  return (
    <div
      ref={ref}
      className="mn-tile"
      data-new={isNew ? "" : undefined}
      data-in={isNew && inView ? "" : undefined}
      style={{ aspectRatio: String(work.ratio ?? 1), transitionDelay: isNew && delay ? `${delay.toFixed(2)}s` : undefined }}
      {...touchProps}
    >
      <img
        data-sc-work=""
        src={proxiedImageUrl(work.cover, 640)}
        srcSet={proxiedImageSrcSet(work.cover, TILE_WIDTHS) || undefined}
        sizes={sizes}
        alt=""
        draggable={false}
        {...imageLoadingProps(priority)}
      />
      {work.clip && clipsOk ? <CoverClip src={work.clip} /> : null}
      <span className="mn-shade" aria-hidden="true" />
      {work.firstStep ? (
        <span className="fsc-tbs" aria-hidden="true" lang="en">
          <span className="fsc-tb">
            <FirstStepAsterisk size={11} />
            First Step
          </span>
          {work.prize ? <span className="fsc-tb fsc-tb-prize">{work.prize}</span> : null}
        </span>
      ) : null}
      <Link to={`/showcase/${work.id}`} state={linkState} aria-label={u("wtOpen", { label })} className="mn-open" onClick={onOpen} draggable={false} />
      {burst ? (
        <span key={burst} className="mn-heart" aria-hidden="true">
          <svg width="64" height="64" viewBox="0 0 24 24" fill="#fff"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" /></svg>
        </span>
      ) : null}
      <span className="mn-name">
        <span className="mn-name-t">{work.title}</span>
        <span className="mn-name-s">{work.sub}</span>
      </span>
      <button
        type="button"
        className="mn-save"
        aria-label={u("wtSave", { title: work.title })}
        aria-pressed={saved}
        onClick={(e) => onToggleSave(work, e.currentTarget)}
      >
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" strokeWidth="1.5" strokeLinejoin="round">
          <path d="M6 3h12v18l-6-4.5L6 21z" />
        </svg>
      </button>
    </div>
  );
}
