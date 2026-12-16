import { useId, useRef } from "react";
import { useT } from "@/lib/i18n";
import { CHL } from "../text/chatList";
import { useBackCloses } from "../shell/panels";
import ChatSheet from "./ChatSheet";
import type { ChatRoom } from "./useChatStore";
import "../styles/chat-extras.css";

const Ic = ({ d }: { d: string }) => (
  <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);
export const PIN_D = "M9 4h6l-1 5 3 3v2H7v-2l3-3-1-5zM12 14v6";
export const UNPIN_D = "M9 4h6l-1 5 3 3v2H7v-2l3-3-1-5zM12 14v6M4 4l16 16";
export const DEL_D = "M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13M10 11v6M14 11v6";
const MUTE_D = "M6 16V11a6 6 0 0 1 9.5-4.9M18 11v5l1.5 2H8M10 20.5a2 2 0 0 0 4 0M4 4l16 16";
const BELL_D = "M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15L6 16zM10 20.5a2 2 0 0 0 4 0";

/** Long-press (phones) / right-click (computers) on a chat in the list: pin, mute, delete. Blurred veil. */
export function RoomSheet({
  room,
  pinned,
  onPin,
  onMute,
  onDelete,
  onClose,
}: {
  room: ChatRoom;
  pinned: boolean;
  onPin: () => void;
  onMute: () => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const t = useT(CHL);
  const id = useId();
  useBackCloses(true, onClose);
  // The box opens while the finger is still down (long-press), so lifting it would tap whatever option sits
  // under it (owner 2026-12-16). An option counts only after a fresh press inside the box; keyboard clicks
  // (detail 0) always count.
  const pressed = useRef(false);
  const acts = [
    { key: "pin", label: pinned ? t("unpin") : t("pinTop"), d: pinned ? UNPIN_D : PIN_D, run: onPin },
    { key: "mute", label: room.muted ? t("unmute") : t("mute"), d: room.muted ? BELL_D : MUTE_D, run: onMute },
    { key: "del", label: t("del"), d: DEL_D, run: onDelete, danger: true },
  ];
  return (
    <ChatSheet label={{ id }} onClose={onClose} blur>
      <h2 id={id} className="cs-h cl-h">
        <span className="sc-sr">{t("chatOptions", { name: room.other.name })}</span>
        <span aria-hidden="true">{room.other.name}</span>
      </h2>
      <div
        className="cx-acts"
        onPointerDown={() => {
          pressed.current = true;
        }}
      >
        {acts.map((a) => (
          <button
            key={a.key}
            type="button"
            className="cr-opt"
            data-danger={a.danger || undefined}
            onClick={(e) => {
              if (e.detail !== 0 && !pressed.current) return;
              onClose();
              a.run();
            }}
          >
            <span aria-hidden="true" className="cx-ic">
              <Ic d={a.d} />
            </span>
            <span>{a.label}</span>
          </button>
        ))}
      </div>
    </ChatSheet>
  );
}

/** Asks before a chat leaves my list (the other person keeps it; it comes back when they write). */
export function DeleteRoomConfirm({ room, onYes, onClose }: { room: ChatRoom; onYes: () => void; onClose: () => void }) {
  const t = useT(CHL);
  const id = useId();
  useBackCloses(true, onClose);
  return (
    <ChatSheet label={{ id }} onClose={onClose} blur role="alertdialog">
      <h2 id={id} className="cs-h">
        {t("delQ", { name: room.other.name })}
      </h2>
      <p className="cs-sub">{t("delSub")}</p>
      <div className="cs-acts">
        <button type="button" className="cs-cancel" onClick={onClose}>
          {t("cancel")}
        </button>
        <button
          type="button"
          className="cr-send"
          onClick={() => {
            onClose();
            onYes();
          }}
        >
          {t("delOk")}
        </button>
      </div>
    </ChatSheet>
  );
}
