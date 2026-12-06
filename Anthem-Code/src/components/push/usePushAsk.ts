import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { hasNativePush, syncNativePush } from "@/lib/nativePush";
import { enablePush, getPushState, pushBlockedMessage } from "@/lib/pushNotifications";
import { markPushAsked, mayAskPush, onPushAsk, requestPushAsk, type PushAskMoment } from "@/lib/pushAsk";

const WELCOME_KEY = "samecor:push-welcome-asked";

/** Opens the OS prompt directly when the store app asks for notification permission. */
async function enablePushNow() {
  try {
    const s = await enablePush();
    if (s === "on") toast.success("เปิดแจ้งเตือนแล้ว");
  } catch {
    /* the person can turn it on later in Settings */
  }
}

/**
 * The "turn on notifications?" ask (shared by PushAskHost and the new design's PushAskBox):
 * which moment asked (web: show the box), the store app's system prompt, and Turn on / Not now.
 */
export function usePushAsk() {
  const [moment, setMoment] = useState<PushAskMoment | null>(null);
  const [busy, setBusy] = useState(false);
  const timer = useRef<number>();

  useEffect(
    () =>
      onPushAsk((m) => {
        if (!mayAskPush()) return;
        window.clearTimeout(timer.current);
        // Let the action's own toast / navigation settle first.
        timer.current = window.setTimeout(() => {
          void getPushState()
            .then((s) => {
              // Only "off" can be fixed with one tap; denied / unsupported stay quiet.
              if (s !== "off" || !mayAskPush()) return;
              markPushAsked();
              // Store app: go straight to the system prompt (our sheet + the OS prompt was a double ask).
              // Browsers still need a tap first, so the web keeps the sheet.
              if (hasNativePush()) {
                void enablePushNow();
                return;
              }
              setMoment(m);
            })
            .catch(() => undefined);
        }, 900);
      }),
    [],
  );

  useEffect(() => () => window.clearTimeout(timer.current), []);

  // Store app only: ask once, a few seconds after the first signed-in open, with the system prompt directly.
  const { user } = useAuth();
  useEffect(() => {
    if (!user || !hasNativePush()) return;
    void syncNativePush().catch(() => undefined);
    try {
      if (localStorage.getItem(WELCOME_KEY)) return;
    } catch {
      return;
    }
    const t = window.setTimeout(() => {
      try {
        localStorage.setItem(WELCOME_KEY, "1");
      } catch {
        /* storage blocked */
      }
      requestPushAsk("welcome");
    }, 4000);
    return () => window.clearTimeout(t);
  }, [user]);

  const turnOn = async () => {
    setBusy(true);
    try {
      const s = await enablePush();
      if (s === "on") toast.success("เปิดแจ้งเตือนแล้ว");
      else if (s === "denied") toast.error(pushBlockedMessage());
      setMoment(null);
    } catch {
      toast.error("เปิดแจ้งเตือนไม่สำเร็จ ลองใหม่ได้ในหน้าตั้งค่า");
      setMoment(null);
    } finally {
      setBusy(false);
    }
  };

  const dismiss = useCallback(() => setMoment(null), []);

  return { moment, busy, turnOn, dismiss };
}
