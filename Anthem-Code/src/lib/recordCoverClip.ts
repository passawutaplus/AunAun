/** Formats tried in order: only MP4 (H.264), which every browser that shows the cards can play. */
const TYPES = ["video/mp4;codecs=avc1.42E01F", "video/mp4;codecs=avc1", "video/mp4"];
const FPS = 30;
const BITS_PER_SECOND = 1_500_000;
const LOAD_TIMEOUT_MS = 20_000;
/** Time the recording may take beyond the clip itself (slow decoding, a hidden tab). */
const EXTRA_MS = 60_000;

/** Long side at most `max`, both sides even (H.264 needs it). Never enlarges (past the even pixel). */
export function clipSize(w: number, h: number, max: number): [number, number] {
  const k = Math.min(1, max / Math.max(w, h));
  const even = (n: number) => Math.max(2, Math.round((n * k) / 2) * 2);
  return [even(w), even(h)];
}

/**
 * A small silent copy of a video made with the browser's own player: it plays on a canvas that is recorded, so it
 * takes as long as the clip. Used when ffmpeg cannot read a file the browser can (lib/videoCoverClip).
 */
export async function recordCoverClip(
  source: Blob,
  opts: { longSide: number; seconds: number; types?: string[] },
  signal?: AbortSignal,
): Promise<File> {
  const type = typeof MediaRecorder === "undefined" ? undefined : (opts.types ?? TYPES).find((t) => MediaRecorder.isTypeSupported(t));
  if (!type) throw new Error("no MP4 recorder in this browser");

  const src = URL.createObjectURL(source);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  // In the page (but not visible): some browsers do not play a video that is outside the document.
  video.style.cssText = "position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:0.01;pointer-events:none";
  video.setAttribute("aria-hidden", "true");
  document.body.appendChild(video);

  let recorder: MediaRecorder | null = null;
  let stream: MediaStream | null = null;
  const cleanups: Array<() => void> = [];
  try {
    return await new Promise<File>((resolve, reject) => {
      const fail = (message: string) => reject(new Error(message));
      const loadTimer = window.setTimeout(() => fail("the video did not load"), LOAD_TIMEOUT_MS);
      cleanups.push(() => window.clearTimeout(loadTimer));

      const onAbort = () => reject(new DOMException("Upload cancelled", "AbortError"));
      if (signal?.aborted) return onAbort();
      signal?.addEventListener("abort", onAbort, { once: true });
      cleanups.push(() => signal?.removeEventListener("abort", onAbort));

      video.onerror = () => fail("the browser cannot read the video");
      video.onloadeddata = () => {
        window.clearTimeout(loadTimer);
        video.onloadeddata = null;
        if (!video.videoWidth || !video.videoHeight) return fail("the video has no picture");
        const canvas = document.createElement("canvas");
        [canvas.width, canvas.height] = clipSize(video.videoWidth, video.videoHeight, opts.longSide);
        const ctx = canvas.getContext("2d");
        if (!ctx) return fail("no canvas");
        const draw = () => ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        draw();

        stream = canvas.captureStream(FPS);
        const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: BITS_PER_SECOND });
        recorder = rec;
        const chunks: Blob[] = [];
        rec.ondataavailable = (e) => {
          if (e.data.size) chunks.push(e.data);
        };
        rec.onerror = () => fail("the recorder stopped with an error");
        rec.onstop = () => {
          const mime = type.split(";")[0];
          const file = new File(chunks, `cover-clip.${mime.split("/")[1]}`, { type: mime });
          if (file.size) resolve(file);
          else fail("the recording is empty");
        };

        const stop = () => {
          if (rec.state !== "inactive") rec.stop();
        };
        const draws = window.setInterval(() => {
          if (rec.state !== "recording") return;
          draw();
          if (video.currentTime >= opts.seconds) stop();
        }, 1000 / FPS);
        cleanups.push(() => window.clearInterval(draws));
        const limit = window.setTimeout(() => fail("the recording took too long"), opts.seconds * 1000 + EXTRA_MS);
        cleanups.push(() => window.clearTimeout(limit));

        // A hidden tab draws about once a second: wait for the person to come back instead of a jerky clip.
        const onVisible = () => {
          if (document.hidden) {
            video.pause();
            if (rec.state === "recording") rec.pause();
          } else {
            if (rec.state === "paused") rec.resume();
            void video.play().catch(() => fail("the browser did not play the video"));
          }
        };
        document.addEventListener("visibilitychange", onVisible);
        cleanups.push(() => document.removeEventListener("visibilitychange", onVisible));

        video.onended = stop;
        rec.start();
        onVisible();
      };
      video.src = src;
    });
  } finally {
    cleanups.forEach((f) => f());
    video.onerror = null;
    video.onended = null;
    const rec = recorder as MediaRecorder | null;
    if (rec && rec.state !== "inactive") {
      rec.ondataavailable = null;
      rec.onstop = null;
      rec.stop();
    }
    (stream as MediaStream | null)?.getTracks().forEach((t) => t.stop());
    video.pause();
    video.removeAttribute("src");
    video.load();
    video.remove();
    URL.revokeObjectURL(src);
  }
}
