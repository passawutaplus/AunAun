import { useEffect, useRef, useState } from "react";
import { BellRing } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { enablePush, getPushState, pushBlockedMessage } from "@/lib/pushNotifications";
import { markPushAsked, mayAskPush, onPushAsk, type PushAskMoment } from "@/lib/pushAsk";

const COPY: Record<PushAskMoment, { title: string; body: string }> = {
  chat: {
    title: "รู้ทันทีเมื่อเขาตอบกลับ",
    body: "เปิดแจ้งเตือนไว้ ข้อความตอบกลับและคำชวนจ้างงานจะเด้งบอกบนเครื่องนี้",
  },
  follow: {
    title: "ไม่พลาดผลงานใหม่ของคนที่คุณติดตาม",
    body: "เราสรุปผลงานใหม่และผลงานที่น่าจะถูกใจคุณให้ ไม่เด้งรัว",
  },
  post: {
    title: "รู้ทันทีเมื่อมีคนสนใจผลงานของคุณ",
    body: "คอมเมนต์ คำชวนจ้างงาน และคนติดตามใหม่ จะเด้งบอกบนเครื่องนี้",
  },
};

/** Shows the "turn on notifications?" sheet after a moment requested with requestPushAsk(). */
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
              setMoment(m);
            })
            .catch(() => undefined);
        }, 900);
      }),
    [],
  );

  useEffect(() => () => window.clearTimeout(timer.current), []);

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
          <DialogTitle className="mt-1 font-display text-xl font-normal leading-snug text-foreground">{copy.title}</DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">{copy.body}</DialogDescription>
          <p className="text-xs text-muted-foreground">
            ช่วง 22:00–08:00 เราจะเงียบไว้ ยกเว้นแชทและงานจ้าง · ปิดได้ทุกเมื่อในหน้าตั้งค่า
          </p>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row-reverse">
            <button
              type="button"
              disabled={busy}
              onClick={() => void turnOn()}
              className="inline-flex h-12 w-full items-center sm:flex-1 justify-center rounded-full bg-primary px-6 text-base font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60"
            >
              เปิดแจ้งเตือน
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setMoment(null)}
              className="inline-flex h-12 w-full items-center sm:flex-1 justify-center rounded-full px-6 text-base text-foreground hover:bg-secondary"
            >
              ไว้ทีหลัง
            </button>
          </div>
        </DialogContent>
      ) : null}
    </Dialog>
  );
}
