import type { Tier } from "@/core/subscription/useSubscription";
import { uploadProjectImage } from "@/lib/uploadImage";
import { uploadProjectVideoWithPoster } from "@/lib/uploadVideo";
import { isVideoFile } from "@/lib/videoAccept";
import type { MomentMedia } from "@/server/queries/eventMoments";
import { MOMENT_MAX_VIDEO_SEC, type PickKind } from "./momentLimits";
import { u } from "../text/ui";

export type PickedMedia = { id: string; file: File; kind: PickKind; preview: string; w: number | null; h: number | null; sec: number | null };

export const pickKind = (f: File): PickKind => (isVideoFile(f) ? "video" : "image");

/** Reads the picture size / the clip length on the phone, before anything is uploaded. */
export function readPicked(file: File): Promise<PickedMedia> {
  const kind = pickKind(file);
  const preview = URL.createObjectURL(file);
  const base = { id: crypto.randomUUID(), file, kind, preview };
  return new Promise((resolve, reject) => {
    if (kind === "image") {
      const img = new Image();
      img.onload = () => resolve({ ...base, w: img.naturalWidth || null, h: img.naturalHeight || null, sec: null });
      // HEIC and a few others do not decode here; the upload step converts them, so the size is just unknown.
      img.onerror = () => resolve({ ...base, w: null, h: null, sec: null });
      img.src = preview;
      return;
    }
    const v = document.createElement("video");
    v.preload = "metadata";
    v.muted = true;
    const timer = window.setTimeout(() => resolve({ ...base, w: null, h: null, sec: null }), 6000);
    v.onloadedmetadata = () => {
      window.clearTimeout(timer);
      const sec = Number.isFinite(v.duration) ? v.duration : null;
      if (sec != null && sec > MOMENT_MAX_VIDEO_SEC + 0.5) {
        URL.revokeObjectURL(preview);
        reject(new Error(u("mmTooLong", { n: MOMENT_MAX_VIDEO_SEC })));
        return;
      }
      resolve({ ...base, w: v.videoWidth || null, h: v.videoHeight || null, sec });
    };
    v.onerror = () => {
      window.clearTimeout(timer);
      resolve({ ...base, w: null, h: null, sec: null });
    };
    v.src = preview;
  });
}

/** Compresses (images ≤1 MB / 1920 px, videos ≤50 MB) and uploads to the shared media bucket. */
export async function uploadPicked(items: PickedMedia[], userId: string, eventId: string, tier: Tier, onStep: (done: number, total: number, pct?: number) => void): Promise<MomentMedia[]> {
  const folder = `event-moments/${eventId}`;
  const out: MomentMedia[] = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    onStep(i, items.length);
    if (it.kind === "video") {
      const { url, posterUrl } = await uploadProjectVideoWithPoster(it.file, userId, folder, tier, { onPercent: (pct) => onStep(i, items.length, pct) });
      out.push({ kind: "video", url, poster: posterUrl, w: it.w, h: it.h });
    } else {
      const url = await uploadProjectImage(it.file, userId, folder, tier, { fastQuotaCheck: true });
      out.push({ kind: "image", url, w: it.w, h: it.h });
    }
  }
  onStep(items.length, items.length);
  return out;
}
