import type { Tier } from "@/core/subscription/useSubscription";
import { uploadAnthemMedia, uploadPrivateOriginal } from "@/lib/sharedMediaUpload";
import { watermarkImage } from "@/lib/artworkWatermark";
import { assertRealImage } from "@/lib/imageSignature";
import { normalizeImageForUpload } from "@/lib/normalizeImageUpload";
import { UPLOAD_STAGE, type UploadStageReporter } from "@/lib/uploadProgress";

export const IMAGE_UPLOAD_MAX_INPUT_MB = 30;
const MAX_INPUT_MB = IMAGE_UPLOAD_MAX_INPUT_MB;
/** Cropped community exports are already ≤1920px — skip second pass under this size. */
const SKIP_RECOMPRESS_MAX_BYTES = 1.5 * 1024 * 1024;

export function assertImageWithinUploadLimit(file: File): void {
  if (file.size > MAX_INPUT_MB * 1024 * 1024) {
    throw new Error(`ไฟล์ใหญ่เกิน ${MAX_INPUT_MB}MB`);
  }
}

export type UploadProjectImageOptions = {
  /** File already cropped/resized — skip browser-image-compression when small enough. */
  skipCompression?: boolean;
  /** Do not block on a cold storage scan (quota refresh runs in background). */
  fastQuotaCheck?: boolean;
  /** Report compression/upload stage + percent for progress UI. */
  reporter?: UploadStageReporter;
  /**
   * A work's picture (owner 2027-01-01, 1A): up to 2560 px on the long side with light compression, and the
   * file kept exactly as uploaded when it is already a JPG/PNG/WebP that small. Other uploads keep 1920 px / 1 MB.
   */
  workQuality?: boolean;
  /** Cancel in-flight upload (checked between stages / retries). */
  signal?: AbortSignal;
  /**
   * Layer 3 (owner 2027-01-01): put the artist's mark on the public picture at full quality and keep the clean
   * file privately (`private-media/originals/<user>/…`). The public file is what visitors can reach.
   */
  watermark?: { artistName: string };
};

function canSkipCompression(file: File): boolean {
  return file.size <= SKIP_RECOMPRESS_MAX_BYTES && file.type.startsWith("image/");
}

/** Longest side a work's picture is stored at (owner 2027-01-01, 1A). */
export const WORK_IMAGE_MAX_SIDE = 2560;
/** A work's picture at or under this size (and WORK_IMAGE_MAX_SIDE) is stored untouched. */
const WORK_KEEP_ORIGINAL_MAX_BYTES = 6 * 1024 * 1024;
const WORK_KEEP_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

async function imageLongSide(file: File): Promise<number | null> {
  try {
    if (typeof createImageBitmap === "function") {
      const bmp = await createImageBitmap(file);
      const side = Math.max(bmp.width, bmp.height);
      bmp.close?.();
      return side;
    }
  } catch {
    /* fall through to <img> */
  }
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(Math.max(img.naturalWidth, img.naturalHeight) || null);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

async function compressForUpload(
  file: File,
  skipCompression: boolean | undefined,
  reporter: UploadStageReporter | undefined,
  workQuality = false,
): Promise<File> {
  if (skipCompression && canSkipCompression(file)) return file;

  if (workQuality && WORK_KEEP_TYPES.has(file.type) && file.size <= WORK_KEEP_ORIGINAL_MAX_BYTES) {
    const side = await imageLongSide(file);
    if (side && side <= WORK_IMAGE_MAX_SIDE) return file;
  }

  reporter?.onStage?.(UPLOAD_STAGE.compressingImage);
  // Loaded on first upload only: keeps ~21 kB gzip out of the first page load.
  const { default: imageCompression } = await import("browser-image-compression");
  return imageCompression(file, {
    // Safari cannot write WebP and falls back to PNG, which has no quality setting: a 1 MB target there only
    // shrinks the picture over and over, so a work's picture gets more room.
    maxSizeMB: workQuality ? WORK_KEEP_ORIGINAL_MAX_BYTES / (1024 * 1024) : 1.0,
    maxWidthOrHeight: workQuality ? WORK_IMAGE_MAX_SIDE : 1920,
    useWebWorker: true,
    fileType: "image/webp",
    initialQuality: workQuality ? 0.92 : 0.85,
    onProgress: reporter?.onPercent,
  });
}

/**
 * Upload an image to the SHARED storage backend (So1o Freelancer Management
 * project's `project-media` bucket). Returns the public URL.
 */
export async function uploadProjectImage(
  file: File,
  userId: string,
  folder: string,
  tier: Tier = "free",
  options?: UploadProjectImageOptions,
): Promise<string> {
  assertImageWithinUploadLimit(file);

  // iPhone HEIC/HEIF → JPEG so desktop browsers can decode & compress it.
  const normalized = await normalizeImageForUpload(file, options?.reporter);
  if (!normalized.type.startsWith("image/")) throw new Error("ไฟล์ไม่ใช่รูปภาพ");

  await assertRealImage(normalized);

  const compressed = await compressForUpload(normalized, options?.skipCompression, options?.reporter, options?.workQuality);

  // A work's picture can now be stored untouched, so a JPEG keeps its own type.
  const isPng = compressed.type === "image/png";
  const isJpeg = compressed.type === "image/jpeg";
  const ext = isPng ? "png" : isJpeg ? "jpg" : "webp";
  const contentType = isPng ? "image/png" : isJpeg ? "image/jpeg" : "image/webp";
  let publicFile: File = compressed;
  if (options?.watermark) {
    // The clean copy goes first: if it cannot be kept, nothing public is created and the artist can retry.
    await uploadPrivateOriginal(compressed, userId, ext, contentType);
    publicFile = await watermarkImage(compressed, options.watermark.artistName);
  }
  return uploadAnthemMedia({
    file: publicFile,
    ext,
    contentType: publicFile.type || contentType,
    userId,
    folder,
    tier,
    stage: UPLOAD_STAGE.uploadingImage,
    reporter: options?.reporter,
    signal: options?.signal,
    fastQuotaCheck: options?.fastQuotaCheck,
  });
}
