import { useEffect } from "react";
import { Link } from "react-router-dom";
import { u } from "../text/ui";

const useEscape = (on: () => void) =>
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") on();
    };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [on]);

/** × with something typed or changed (leave-confirm dialog). EventPost keeps no draft by itself. */
export function EpLeaveDialog({ isEditPub, onGo, onStay }: { isEditPub: boolean; onGo: () => void; onStay: () => void }) {
  useEscape(onStay);
  return (
    <div className="ep-veil pv-veil">
      <div aria-hidden="true" className="ep-veil-hit" onClick={onStay} />
      <div className="ep-box ep-box-lv pv-box" role="alertdialog" aria-modal="true" aria-labelledby="ep-lv-h">
        <h2 id="ep-lv-h">{u("pdLeave")}</h2>
        <p>{u(isEditPub ? "pdLeaveEdit" : "pdLeaveNew")}</p>
        <div className="ep-box-row">
          <button type="button" className="ep-btn-line" onClick={onGo}>
            {u(isEditPub ? "pdLeaveBtnEdit" : "pdLeaveBtn")}
          </button>
          <button type="button" className="ep-btn-ink" autoFocus onClick={onStay}>
            {u("pdStay")}
          </button>
        </div>
      </div>
    </div>
  );
}

/** "ลบอีเว้นท์" in edit mode (old My Exhibition page asked first too): deleting cannot be undone. */
export function EpDeleteDialog({ live, busy, onDelete, onCancel }: { live: boolean; busy: boolean; onDelete: () => void; onCancel: () => void }) {
  useEscape(onCancel);
  return (
    <div className="ep-veil pv-veil">
      <div aria-hidden="true" className="ep-veil-hit" onClick={onCancel} />
      <div className="ep-box ep-box-lv pv-box" role="alertdialog" aria-modal="true" aria-labelledby="ep-del-h">
        <h2 id="ep-del-h">{u("pdDelete")}</h2>
        <p>{u(live ? "pdDelLive" : "pdDelDraft")}</p>
        <div className="ep-box-row">
          <button type="button" className="ep-btn-line" autoFocus onClick={onCancel}>
            {u("pdCancel")}
          </button>
          <button type="button" className="ep-btn-ink ep-btn-del" aria-busy={busy || undefined} onClick={onDelete}>
            {u("pdDel")}
          </button>
        </div>
      </div>
    </div>
  );
}

type PublishedProps ={ cover: string; title: string; isEditPub: boolean; studioHref: string; onAgain: () => void };

/**
 * After Publish / บันทึกการแก้ไข (mock "ลงงานแล้ว"). A member's event goes to the team first, so the line under
 * the title says that instead of the mock's "ขึ้นใน Exhibition แล้ว" (question for Beam).
 */
export function EpPublishedDialog(p: PublishedProps) {
  return (
    <div className="ep-veil pv-veil">
      <div className="ep-box ep-box-pub pv-box" role="dialog" aria-modal="true" aria-labelledby="ep-pub-h">
        <span aria-hidden="true" className="ep-pub-img" style={p.cover ? { backgroundImage: `url("${p.cover}")` } : undefined} />
        <h2 id="ep-pub-h">{p.title.trim() || u("ppUntitled")}</h2>
        <p>{u(p.isEditPub ? "pdPubEdit" : "pdPubNew")}</p>
        <div className="ep-pub-row" data-one={p.isEditPub ? "" : undefined}>
          <Link to={p.studioHref} className="ep-btn-ink">
            {u("pdBack")}
          </Link>
          {p.isEditPub ? null : (
            <button type="button" className="ep-btn-line" onClick={p.onAgain}>
              {u("pdAnother")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
