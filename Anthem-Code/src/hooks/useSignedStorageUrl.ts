import { useCallback, useEffect, useState } from "react";
import { cachedMediaUrl, forgetMediaUrl, mediaUrl, mediaUrlRefreshAt } from "@/server/queries/privateMedia";

/**
 * A URL to show a stored media ref (chat picture / file, collab-plan file, CV — see lib/privateMediaRef.ts).
 * Private files get a signed URL (cached for the session, signed again before it runs out); files sent before
 * the move to the private bucket keep their old public URL. `""` while signing or when it cannot be shown.
 * `retry` (e.g. an <img> onError) signs it again once.
 */
export function useMediaUrl(ref: string | null | undefined): { url: string; retry: () => void } {
  const [url, setUrl] = useState(() => cachedMediaUrl(ref) ?? "");
  const [round, setRound] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const now = cachedMediaUrl(ref);
    setUrl(now ?? "");
    const arm = () => {
      const at = mediaUrlRefreshAt(ref);
      if (at != null) timer = setTimeout(() => setRound((n) => n + 1), Math.max(1_000, at - Date.now()));
    };
    if (now != null || !ref) arm();
    else
      void mediaUrl(ref).then((u) => {
        if (cancelled) return;
        setUrl(u ?? "");
        arm();
      });
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [ref, round]);

  const [retried, setRetried] = useState<string | null | undefined>(null);
  const retry = useCallback(() => {
    if (!ref || retried === ref) return;
    setRetried(ref);
    forgetMediaUrl(ref);
    setRound((n) => n + 1);
  }, [ref, retried]);

  return { url, retry };
}

/** The URL only (see useMediaUrl). */
export function useSignedStorageUrl(ref: string | null | undefined): string {
  return useMediaUrl(ref).url;
}
