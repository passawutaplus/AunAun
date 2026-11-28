import { useEffect, useId, useRef } from "react";
import "../styles/chat-tools.css";

/**
 * Asks before unsending a message (owner 2026-11-29). Esc / outside / "เก็บไว้" keep it.
 * Styles: chat-tools.css (.uc-*), loaded by the chat page and the dock.
 */
export default function UnsendConfirm({ onYes, onClose }: { onYes: () => void; onClose: () => void }) {
  const id = useId();
  const keepRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    keepRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onClose();
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      opener?.focus?.();
    };
  }, [onClose]);

  return (
    <div className="uc-veil" onClick={onClose}>
      <div className="uc-box" role="alertdialog" aria-modal="true" aria-labelledby={id} onClick={(e) => e.stopPropagation()}>
        <h2 id={id}>ยกเลิกการส่งข้อความนี้?</h2>
        <p>อีกฝ่ายจะไม่เห็นข้อความนี้แล้วนะ</p>
        <div className="uc-row">
          <button ref={keepRef} type="button" className="uc-keep" onClick={onClose}>
            เก็บไว้
          </button>
          <button
            type="button"
            className="uc-yes"
            onClick={() => {
              onYes();
              onClose();
            }}
          >
            ยกเลิกส่ง
          </button>
        </div>
      </div>
    </div>
  );
}
