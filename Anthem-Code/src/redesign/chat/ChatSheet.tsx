import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import "../styles/chat-sheet.css";

/**
 * A box over the chat (report reasons, a document): veil, Esc / a click outside closes only this box, the focus
 * goes back where it was. Drawn in the nearest `.sc-app` (portal): the chat popups move with transforms, which would
 * trap a fixed veil, and the old Dialog (z 50) would sit under the big chat popup (z 60).
 */
export default function ChatSheet({
  label,
  onClose,
  wide = false,
  blur = false,
  role = "dialog",
  children,
}: {
  /** id of the heading inside, or the dialog name. */
  label: { id: string } | { text: string };
  onClose: () => void;
  wide?: boolean;
  /** Blurred light veil instead of the grey one (chat list boxes, owner 2026-12-16). */
  blur?: boolean;
  /** "alertdialog" for a box that asks before deleting. */
  role?: "dialog" | "alertdialog";
  children: ReactNode;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const anchorRef = useRef<HTMLSpanElement>(null);
  const backRef = useRef<HTMLElement | null>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);
  /** A long-press opens a box while the finger is still down; lifting it must not close the box at once. */
  const hitDown = useRef(false);

  useLayoutEffect(() => {
    backRef.current = document.activeElement as HTMLElement | null;
    setHost((anchorRef.current?.closest(".sc-app") as HTMLElement | null) ?? document.body);
    return () => {
      const back = backRef.current;
      if (back?.isConnected) back.focus();
    };
  }, []);

  useEffect(() => {
    if (host) boxRef.current?.querySelector<HTMLElement>("input, button:not([disabled]), [href]")?.focus();
  }, [host]);

  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || e.nativeEvent.isComposing) return;
    e.stopPropagation();
    onClose();
  };

  const veil = (
    <div className="cs-veil" data-blur={blur || undefined} onKeyDown={onKey}>
      <div
        aria-hidden="true"
        className="cs-hit"
        onPointerDown={() => {
          hitDown.current = true;
        }}
        onClick={(e) => {
          if (e.detail !== 0 && !hitDown.current) return;
          onClose();
        }}
      />
      <div
        ref={boxRef}
        className="cs-box"
        data-wide={wide || undefined}
        role={role}
        aria-modal="true"
        {...("id" in label ? { "aria-labelledby": label.id } : { "aria-label": label.text })}
      >
        {children}
      </div>
    </div>
  );

  return (
    <>
      <span ref={anchorRef} hidden />
      {host ? createPortal(veil, host) : null}
    </>
  );
}
