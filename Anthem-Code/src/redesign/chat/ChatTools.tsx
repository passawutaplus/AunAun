import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n";
import { CHM } from "../text/chatMore";
import type { ChatRoom } from "./useChatStore";
import "../styles/chat-tools.css";

const QuoteSheet = lazy(() => import("./QuoteSheet"));
const InstallmentSheet = lazy(() => import("./InstallmentSheet"));
const CollabSheet = lazy(() => import("./CollabSheet"));
const PlanSheet = lazy(() => import("./PlanSheet"));

export type ChatTool = "quote" | "invoice" | "receipt" | "collab" | "plan";

const Icon = ({ k }: { k: ChatTool }) => (
  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
    {k === "collab" ? (
      <>
        <circle cx="8.5" cy="9" r="3" />
        <circle cx="16" cy="9" r="3" />
        <path d="M3.5 19a5 5 0 0 1 10 0M11 19a5 5 0 0 1 9.5-1" />
      </>
    ) : k === "plan" ? (
      <>
        <rect x="4.5" y="4" width="15" height="16.5" rx="2" />
        <path d="M8.5 9l1.5 1.5L13 7.5M8.5 15h7" />
      </>
    ) : (
      <>
        <path d="M6.5 3.5h7l4 4v13h-11z" />
        <path d="M13.5 3.5v4h4" />
        {k === "quote" ? <path d="M9 12.5h6M9 16h4" /> : k === "invoice" ? <path d="M12 11v6M10 12.5c0-.8.9-1.5 2-1.5s2 .7 2 1.5-.9 1.5-2 1.5-2 .7-2 1.5.9 1.5 2 1.5 2-.7 2-1.5" /> : <path d="M9 14l2 2 4-4" />}
      </>
    )}
  </svg>
);

/**
 * "+" in the chat composer (Chat page, big popup, ChatDock): the quotation tools and the collab tools that came
 * back (owner 2026-11-28). Each opens its box over the chat; the documents and invites post their own cards.
 * No hiring here: no Hire button, no job queue, no platform payment.
 */
type ToolsProps = Parameters<typeof ChatToolsInner>[0];

/** Quotation / collab tools are 1:1 only: a group room has none. */
export default function ChatTools(props: ToolsProps) {
  return props.room.group ? null : <ChatToolsInner {...props} />;
}

function ChatToolsInner({
  room,
  say,
  onOpenRoom,
  small = false,
  open: openTool = null,
  onOpenChange,
  top = false,
  extra = [],
}: {
  room: Pick<ChatRoom, "id" | "other" | "kind" | "group">;
  say: (t: string) => void;
  /** A collab invite opens its own room: the chat goes there. */
  onOpenRoom: (roomId: string) => void;
  small?: boolean;
  /** A tool opened from outside (a card / the collab bar). */
  open?: ChatTool | null;
  onOpenChange?: (t: ChatTool | null) => void;
  /** In the room header (owner 2026-11-29): a handshake button, the menu opens downward. */
  top?: boolean;
  /** More items under the built-in ones (the composer's "+" items in 1:1 rooms, owner 2026-12-11). */
  extra?: ReadonlyArray<{ key: string; label: string; d: string; onPick: () => void }>;
}) {
  const tx = useT(CHM);
  const [menu, setMenu] = useState(false);
  const [own, setOwn] = useState<ChatTool | null>(null);
  const tool = openTool ?? own;
  const setTool = (t: ChatTool | null) => {
    setOwn(t);
    onOpenChange?.(t);
  };
  const wrapRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!menu) return;
    const out = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setMenu(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setMenu(false);
    };
    document.addEventListener("pointerdown", out);
    document.addEventListener("keydown", esc, true);
    return () => {
      document.removeEventListener("pointerdown", out);
      document.removeEventListener("keydown", esc, true);
    };
  }, [menu]);

  // Owner 2026-11-29: two ways to start — invite to collab, or a quotation. Invoices and receipts follow from the
  // quotation (its document: ออกใบแจ้งหนี้ / บันทึกรับเงิน); the collab plan from the collab card.
  const items: ReadonlyArray<readonly [ChatTool, string]> = [
    ["collab", tx("toolCollab")],
    ["quote", tx("toolQuote")],
  ];
  const pick = (t: ChatTool) => {
    setMenu(false);
    setTool(t);
  };
  const close = () => setTool(null);

  return (
    <span ref={wrapRef} className="ct-wrap" data-small={small || undefined} data-top={top || undefined}>
      <button
        type="button"
        className={small ? "cd-ib ct-plus" : "ch-rb ct-plus"}
        aria-label={tx("toolsLabel")}
        title={tx("toolsTitle")}
        aria-haspopup="menu"
        aria-expanded={menu}
        data-on={menu || undefined}
        onClick={() => setMenu((v) => !v)}
      >
        {top ? (
          // Handshake: "let's work together" (owner 2026-11-29).
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M11 17l2 2a1 1 0 1 0 3-3" />
            <path d="M14 14l2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4" />
            <path d="M21 3l1 11h-2" />
            <path d="M3 3L2 14l6.5 6.5a1 1 0 1 0 3-3" />
            <path d="M3 4h8" />
          </svg>
        ) : (
          <svg aria-hidden="true" width={small ? 16 : 20} height={small ? 16 : 20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
            <path d="M12 5v14M5 12h14" />
          </svg>
        )}
      </button>
      {menu ? (
        <span role="menu" className="ct-menu" aria-label={tx("tools")}>
          {items.map(([k, label]) => (
            <button key={k} type="button" role="menuitem" className="ct-mi" onClick={() => pick(k)}>
              <span className="ct-mi-ic">
                <Icon k={k} />
              </span>
              {label}
            </button>
          ))}
          {extra.map((x) => (
            <button
              key={x.key}
              type="button"
              role="menuitem"
              className="ct-mi"
              onClick={() => {
                setMenu(false);
                x.onPick();
              }}
            >
              <span className="ct-mi-ic">
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d={x.d} />
                </svg>
              </span>
              {x.label}
            </button>
          ))}
        </span>
      ) : null}
      {tool ? (
        <Suspense fallback={null}>
          {tool === "quote" ? (
            <QuoteSheet room={room} onClose={close} say={say} />
          ) : tool === "invoice" || tool === "receipt" ? (
            <InstallmentSheet mode={tool} roomId={room.id} onClose={close} say={say} onNeedQuote={() => setTool("quote")} />
          ) : tool === "plan" ? (
            <PlanSheet room={room} onClose={close} say={say} />
          ) : (
            <CollabSheet room={room} onClose={close} say={say} onOpened={onOpenRoom} />
          )}
        </Suspense>
      ) : null}
    </span>
  );
}
