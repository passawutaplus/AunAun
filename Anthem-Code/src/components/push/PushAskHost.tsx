import { useEffect, useRef, useState } from "react";
import { BellRing } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/hooks/useAuth";
import { hasNativePush, syncNativePush } from "@/lib/nativePush";
import {
  enablePush,
  getPushState,
  pushBlockedMessage,
} from "@/lib/pushNotifications";
import {
  markPushAsked,
  mayAskPush,
  onPushAsk,
  requestPushAsk,
  type PushAskMoment,
} from "@/lib/pushAsk";

const WELCOME_KEY = "samecor:push-welcome-asked";

const COPY: Record<PushAskMoment, { title: string; body: string }> = {
  welcome: {
    title: "Stay in the loop",
    body: "แชทใหม่ คำขอจ้างงาน และการรับเงิน จะเด้งบอกบนเครื่องนี้ทันที",
  },
  chat: {
    title: "Know when they reply",
    body: "เปิดแจ้งเตือนไว้ ข้อความตอบกลับและคำชวนจ้างงานจะเด้งบอกบนเครื่องนี้",
  },
  follow: {
    title: "Never miss new work",
    body: "เราสรุปผลงานใหม่และผลงานที่น่าจะถูกใจคุณให้ ไม่เด้งรัว",
  },
  post: {
    title: "Know when people notice your work",
    body: "คอมเมนต์ คำชวนจ้างงาน และคนติดตามใหม่ จะเด้งบอกบนเครื่องนี้",
  },
};

/** Opens the OS prompt directly when the store app asks for notification permission. */
async function enablePushNow() {
  try {
    const s = await enablePush();
    if (s === "on") toast.success("เปิดแจ้งเตือนแล้ว");
  } catch {
    /* the person can turn it on later in Settings */
  }
}

/** Shows the "turn on notifications?" sheet (web) or the OS prompt (store app) after requestPushAsk(). */
export default function PushAskHost() {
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

  const copy = moment ? COPY[moment] : null;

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

  return (
    <Dialog open={!!copy} onOpenChange={(o) => !o && !busy && setMoment(null)}>
      {copy ? (
        <DialogContent className="max-w-[400px] rounded-[24px] border-border p-6 sm:rounded-[24px] sm:p-7">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-foreground">
            <BellRing className="h-5 w-5" strokeWidth={1.5} aria-hidden />
          </span>
          <DialogTitle className="mt-1 font-display text-xl font-normal leading-snug text-foreground">
            {copy.title}
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            {copy.body}
          </DialogDescription>
          <p className="text-xs text-muted-foreground">
            ช่วง 22:00–08:00 เราจะเงียบไว้ ยกเว้นแชทและงานจ้าง ·
            ปิดได้ทุกเมื่อในหน้าตั้งค่า
          </p>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row-reverse">
            <button
              type="button"
              disabled={busy}
              onClick={() => void turnOn()}
              className="inline-flex h-12 w-full items-center sm:flex-1 justify-center rounded-full bg-primary px-6 text-base font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60"
            >
              Turn on
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setMoment(null)}
              className="inline-flex h-12 w-full items-center sm:flex-1 justify-center rounded-full px-6 text-base text-foreground hover:bg-secondary"
            >
              Not now
            </button>
          </div>
        </DialogContent>
      ) : null}
    </Dialog>
  );
}
