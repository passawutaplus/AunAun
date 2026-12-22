import { useCallback, useEffect, useState } from "react";
import { isNativeApp } from "@/lib/appShell";
import { pullCloudPrefs } from "@/lib/settingsCloudPrefs";
import { getFirstWorkState } from "@/server/queries/firstWork";
import { isFirstWorkOff, markAsked, wasAsked } from "./firstWork";

export type FirstWorkAsk = { from: "signup" | "open"; category: string | null; draftId: string | null };

/**
 * When the "first work" question shows. `ready`: signed in, sign-up finished, on a top page with nothing else over it.
 * Any failed read keeps it quiet.
 */
export function useFirstWorkAsk(uid: string | undefined, ready: boolean, category: string | null) {
  const [ask, setAsk] = useState<FirstWorkAsk | null>(null);

  useEffect(() => {
    if (!uid || !ready || isFirstWorkOff(uid) || wasAsked(uid, isNativeApp())) return;
    let on = true;
    void (async () => {
      const state = await getFirstWorkState(uid).catch(() => null);
      if (!on || !state || state.posted) return;
      await pullCloudPrefs(uid);
      if (!on || isFirstWorkOff(uid) || wasAsked(uid, isNativeApp())) return;
      markAsked(uid);
      setAsk({ from: "open", category, draftId: state.draftId });
    })();
    return () => {
      on = false;
    };
  }, [uid, ready, category]);

  const askNow = useCallback(
    (cat: string | null) => {
      if (uid) markAsked(uid);
      setAsk({ from: "signup", category: cat, draftId: null });
    },
    [uid],
  );
  const close = useCallback(() => setAsk(null), []);
  return { ask, askNow, close };
}
