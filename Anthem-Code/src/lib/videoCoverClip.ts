import { fetchFile } from "@ffmpeg/util";
import type { Tier } from "@/core/subscription/useSubscription";
import { abortable, getSharedFfmpeg, resetSharedFfmpeg, withTimeout } from "@/lib/ffmpegCore";
import { uploadAnthemMedia } from "@/lib/sharedMediaUpload";
import { UPLOAD_STAGE } from "@/lib/uploadProgress";

/**
 * The home card of a work whose cover is a video (owner 2027-01-01, "เล่นวนลูปเหมือน Pinterest"): a small silent
 * copy, so a grid of cards does not download the full clips. About 640 px on the long side, first 15 seconds.
 */
export const COVER_CLIP_LONG_SIDE = 640;
const COVER_CLIP_SECONDS = 15;
/** A clip that still comes out bigger than this is not worth playing on a card: the card keeps its picture. */
const COVER_CLIP_MAX_BYTES = 4 * 1024 * 1024;
const CLIP_TIMEOUT_MS = 3 * 60_000;

/** Tried in order: a clip over COVER_CLIP_MAX_BYTES (busy, grainy art) is made again smaller. */
const CLIP_PRESETS = [
  { px: COVER_CLIP_LONG_SIDE, seconds: COVER_CLIP_SECONDS, crf: 30 },
  { px: 480, seconds: 10, crf: 34 },
] as const;

export async function makeCoverClip(source: Blob, signal?: AbortSignal): Promise<File> {
  const ff = await abortable(getSharedFfmpeg(), signal);
  const input = "cover-in.mp4";
  const output = "cover-clip.mp4";
  try {
    await ff.writeFile(input, await fetchFile(source));
    let size = 0;
    for (const { px, seconds, crf } of CLIP_PRESETS) {
      await abortable(
        withTimeout(
          ff.exec([
            "-i",
            input,
            "-t",
            String(seconds),
            "-an",
            "-vf",
            `scale='if(gte(iw,ih),min(${px},iw),-2)':'if(gte(iw,ih),-2,min(${px},ih))'`,
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
            "-crf",
            String(crf),
            "-pix_fmt",
            "yuv420p",
            "-movflags",
            "+faststart",
            "-y",
            output,
          ]),
          CLIP_TIMEOUT_MS,
          "ทำคลิปปกไม่ทันเวลา",
        ),
        signal,
        true,
      );
      const data = await ff.readFile(output);
      await ff.deleteFile(output).catch(() => undefined);
      const bytes = typeof data === "string" ? new TextEncoder().encode(data) : new Uint8Array(data);
      size = bytes.byteLength;
      if (size && size <= COVER_CLIP_MAX_BYTES) {
        await ff.deleteFile(input).catch(() => undefined);
        return new File([bytes], "cover-clip.mp4", { type: "video/mp4" });
      }
    }
    await ff.deleteFile(input).catch(() => undefined);
    throw new Error(size ? `คลิปปกใหญ่เกินไป (${Math.round(size / 1024)} KB)` : "ทำคลิปปกไม่ได้ (ไฟล์ว่าง)");
  } catch (e) {
    resetSharedFfmpeg();
    throw e;
  }
}

/** Makes the card clip of a cover video and stores it beside the work's files. Returns its public URL. */
export async function uploadCoverClip(source: Blob, userId: string, folder: string, tier: Tier, signal?: AbortSignal): Promise<string> {
  return storeCoverClip(await makeCoverClip(source, signal), userId, folder, tier, signal);
}

/** Stores a clip made by makeCoverClip beside the work's files. Returns its public URL. */
export async function storeCoverClip(clip: File, userId: string, folder: string, tier: Tier, signal?: AbortSignal): Promise<string> {
  return uploadAnthemMedia({
    file: clip,
    ext: "mp4",
    contentType: "video/mp4",
    userId,
    folder,
    tier,
    stage: UPLOAD_STAGE.uploadingVideo,
    signal,
    fastQuotaCheck: true,
  });
}
