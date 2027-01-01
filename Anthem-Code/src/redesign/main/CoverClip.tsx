import { useEffect, useRef, useState } from "react";
import { coverClipsAllowed, watchCoverClip } from "./coverClips";
import "../styles/cover-clip.css";

/**
 * A video cover's small silent clip over the card's picture (owner 2027-01-01: every work card, like Pinterest).
 * It plays only while the card is on screen, and fades in once it really plays, so the card never flashes black.
 * The card must be `position: relative`; nothing shows on light data or reduced motion.
 */
export default function CoverClip({ src }: { src?: string | null }) {
  const [allowed] = useState(coverClipsAllowed);
  if (!src || !allowed) return null;
  return <Clip src={src} />;
}

function Clip({ src }: { src: string }) {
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
