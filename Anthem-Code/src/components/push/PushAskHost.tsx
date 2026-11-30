import { BellRing } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import type { PushAskMoment } from "@/lib/pushAsk";
import { usePushAsk } from "./usePushAsk";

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

/** Shows the "turn on notifications?" sheet (web) or the OS prompt (store app) after requestPushAsk(). */
export default function PushAskHost() {
  const { moment, busy, turnOn, dismiss } = usePushAsk();

  const copy = moment ? COPY[moment] : null;

  return (
    <Dialog open={!!copy} onOpenChange={(o) => !o && !busy && dismiss()}>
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
              onClick={dismiss}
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
