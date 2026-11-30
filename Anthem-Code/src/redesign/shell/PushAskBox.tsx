import { useEffect, useRef } from "react";
import { usePushAsk } from "@/components/push/usePushAsk";
import type { PushAskMoment } from "@/lib/pushAsk";
import "../styles/shell-popups.css";

const COPY: Record<PushAskMoment, { title: string; body: string }> = {
  welcome: { title: "Stay in the loop", body: "แชทใหม่และเรื่องสำคัญ จะเด้งบอกบนเครื่องนี้เลย" },
  chat: { title: "Know when they reply", body: "เปิดไว้ พอมีคนตอบแชท จะเด้งบอกทันที" },
  follow: { title: "Never miss new work", body: "สรุปผลงานใหม่ที่น่าจะถูกใจให้ ไม่เด้งรัวแน่นอน" },
  post: { title: "Know when people notice your work", body: "มีคอมเมนต์หรือคนติดตามใหม่ จะเด้งบอกบนเครื่องนี้" },
};

/**
 * "Turn on notifications?" on pages of the new design (the old PushAskHost's Dialog, same logic via
 * usePushAsk). Store app: no box — the system prompt opens straight away.
 */
export function PushAskBox() {
  const { moment, busy, turnOn, dismiss } = usePushAsk();
  const okRef = useRef<HTMLButtonElement>(null);
  const copy = moment ? COPY[moment] : null;

  // Focus "Turn on" while open; give focus back when it closes.
  useEffect(() => {
    if (!copy) return;
    const back = document.activeElement as HTMLElement | null;
    okRef.current?.focus();
    return () => {
      if (back?.isConnected) back.focus();
    };
  }, [copy]);

  useEffect(() => {
    if (!copy) return;
    const k = (ev: KeyboardEvent) => {
      if (ev.key === "Escape" && !ev.defaultPrevented && !busy) dismiss();
    };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [copy, busy, dismiss]);

  if (!copy) return null;
  return (
    <div className="sc-pop">
      <div aria-hidden="true" className="sc-pop-hit" onClick={busy ? undefined : dismiss} />
      <div className="sc-pop-box" role="dialog" aria-modal="true" aria-labelledby="sc-pa-h" aria-describedby="sc-pa-p">
        <span aria-hidden="true" className="sc-pop-ic">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#282929" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 9.5a6 6 0 0 1 12 0c0 5 2 6.5 2 6.5H4s2-1.5 2-6.5" />
            <path d="M10.3 19.5a1.9 1.9 0 0 0 3.4 0" />
          </svg>
        </span>
        <h2 id="sc-pa-h" lang="en">
          {copy.title}
        </h2>
        <p id="sc-pa-p" className="sc-pop-sub">
          {copy.body}
        </p>
        <p className="sc-pop-note sc-pop-center">22:00–08:00 เงียบไว้ ยกเว้นแชท · ปิดได้ในตั้งค่า</p>
        <div className="sc-pop-row">
          <button type="button" className="sc-pop-line" disabled={busy} onClick={dismiss}>
            Not now
          </button>
          <button ref={okRef} type="button" className="sc-pop-ink" disabled={busy} aria-busy={busy || undefined} onClick={() => void turnOn()}>
            Turn on
          </button>
        </div>
      </div>
    </div>
  );
}
