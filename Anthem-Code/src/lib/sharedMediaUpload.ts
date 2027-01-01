import {
  sharedStorage,
  SHARED_MEDIA_BUCKET,
} from "@/integrations/supabase/sharedStorageClient";
import type { Tier } from "@/core/subscription/useSubscription";
import { assertAnthemStorageAvailable, bumpAnthemStorageCache } from "@/lib/anthemStorageUsage";
import type { UploadStageReporter } from "@/lib/uploadProgress";

/** Below this the SDK upload is instant enough that a progress bar adds nothing. */
const XHR_MIN_BYTES = 1.5 * 1024 * 1024;

/** Every upload gets a new path and is never overwritten, so browsers and CDNs may keep it a year. */
const MEDIA_CACHE_SECONDS = "31536000";

type XhrError = Error & { status?: number };

/**
 * Same request the SDK makes (POST /storage/v1/object/<bucket>/<path>) but through XHR, so the browser
 * reports bytes sent and an AbortSignal really cancels the transfer. Returns null when it cannot be
 * set up (no session / unknown URL) so the caller falls back to the SDK.
 */
async function uploadWithProgress(
  path: string,
  body: Blob | File,
  contentType: string,
  signal: AbortSignal | undefined,
  onProgress: (pct: number) => void,
): Promise<{ error: XhrError | null } | null> {
  const { data: sess } = await sharedStorage.auth.getSession();
  const token = sess.session?.access_token;
  const apiKey = (sharedStorage as unknown as { supabaseKey?: string }).supabaseKey;
  const publicUrl = sharedStorage.storage.from(SHARED_MEDIA_BUCKET).getPublicUrl("x").data.publicUrl;
  const base = publicUrl.split("/object/public/")[0];
  if (!token || !apiKey || !base || !base.includes("/storage/v1")) return null;

  const encodedPath = path.split("/").map(encodeURIComponent).join("/");
  const url = `${base}/object/${SHARED_MEDIA_BUCKET}/${encodedPath}`;

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const onAbort = () => xhr.abort();
    signal?.addEventListener("abort", onAbort, { once: true });
    const done = () => signal?.removeEventListener("abort", onAbort);

    xhr.open("POST", url);
    xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.setRequestHeader("apikey", apiKey);
    xhr.setRequestHeader("x-upsert", "false");
    xhr.setRequestHeader("cache-control", `max-age=${MEDIA_CACHE_SECONDS}`);
    const form = new FormData();
    form.append("cacheControl", MEDIA_CACHE_SECONDS);
    form.append("", new Blob([body], { type: contentType }));
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && e.total > 0) onProgress((e.loaded / e.total) * 100);
    };
    xhr.onload = () => {
      done();
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve({ error: null });
        return;
      }
      let message = `Upload failed (${xhr.status})`;
      try {
        const j = JSON.parse(xhr.responseText) as { message?: string; error?: string };
        message = j.message ?? j.error ?? message;
      } catch {
        /* keep default */
      }
      const err: XhrError = Object.assign(new Error(message), { status: xhr.status });
      resolve({ error: err });
    };
    xhr.onerror = () => {
      done();
      resolve({ error: Object.assign(new Error("Failed to fetch"), { status: undefined }) });
    };
    xhr.onabort = () => {
      done();
      reject(new DOMException("Upload cancelled", "AbortError"));
    };
    xhr.send(form);
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** Retry only transient failures (network drop / 5xx), never client-side rejects. */
function isRetryable(error: unknown): boolean {
  const status = (error as { status?: number; statusCode?: number })?.status
    ?? (error as { statusCode?: number })?.statusCode;
  if (typeof status === "number") return status >= 500 || status === 429;
  const msg = (error as { message?: string })?.message?.toLowerCase() ?? "";
  return msg.includes("failed to fetch") || msg.includes("network") || msg.includes("timeout");
}

/**
 * Upload to the shared project-media bucket with a couple of retries on
 * transient network errors. The caller passes a unique path per file, so
 * retrying the same path is safe (the object was never created on failure).
 */
export async function uploadToSharedMedia(
  path: string,
  body: Blob | File,
  contentType: string,
  retries = 2,
  signal?: AbortSignal,
  onProgress?: (pct: number) => void,
): Promise<void> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (signal?.aborted) {
      throw new DOMException("Upload cancelled", "AbortError");
    }
    let result: { error: unknown } | null = null;
    if (onProgress && body.size >= XHR_MIN_BYTES) {
      result = await uploadWithProgress(path, body, contentType, signal, onProgress);
    }
    if (!result) {
      result = await sharedStorage.storage
        .from(SHARED_MEDIA_BUCKET)
        .upload(path, body, { contentType, upsert: false, cacheControl: MEDIA_CACHE_SECONDS });
    }
    const { error } = result;
    if (!error) return;
    lastErr = error;
    if (!isRetryable(error) || attempt === retries) break;
    await sleep(500 * (attempt + 1));
  }
  throw lastErr;
}

export type UploadAnthemMediaOptions = {
  /** The final bytes to store (already compressed / converted). */
  file: Blob | File;
  ext: string;
  contentType: string;
  userId: string;
  folder: string;
  tier?: Tier;
  /** Stage label shown while the bytes go up. */
  stage: string;
  reporter?: UploadStageReporter;
  signal?: AbortSignal;
  /** Do not block on a cold storage scan (quota refresh runs in the background). */
  fastQuotaCheck?: boolean;
};

/**
 * The shared tail of every media upload: quota check, unique `anthem/<user>/<folder>/<uuid>.<ext>` path,
 * upload (with progress + cancel), quota-cache bump, public URL. Callers only differ in how they prepare the bytes.
 */
export async function uploadAnthemMedia(opts: UploadAnthemMediaOptions): Promise<string> {
  const { file, ext, contentType, userId, folder, tier = "free", stage, reporter, signal } = opts;
  await assertAnthemStorageAvailable(userId, tier, file.size, { nonBlocking: opts.fastQuotaCheck });
  const path = `anthem/${userId}/${folder}/${crypto.randomUUID()}.${ext}`;

  reporter?.onStage?.(stage);
  if (signal?.aborted) throw new DOMException("Upload cancelled", "AbortError");
  await uploadToSharedMedia(path, file, contentType, 2, signal, reporter?.onPercent);

  bumpAnthemStorageCache(userId, file.size);
  return sharedStorage.storage.from(SHARED_MEDIA_BUCKET).getPublicUrl(path).data.publicUrl;
}

/**
 * Keep an artist's clean (un-watermarked) picture in the PRIVATE bucket: `originals/<user id>/<uuid>.<ext>`,
 * readable only by its owner (storage policy: Solo-Code/supabase/migrations/20270101143505_private_originals.sql).
 * Returns the path inside private-media.
 */
export async function uploadPrivateOriginal(file: Blob | File, userId: string, ext: string, contentType: string): Promise<string> {
  const path = `originals/${userId.toLowerCase()}/${crypto.randomUUID()}.${ext}`;
  const { error } = await sharedStorage.storage
    .from("private-media")
    .upload(path, file, { contentType, upsert: false, cacheControl: "3600" });
  if (error) throw error;
  return path;
}
