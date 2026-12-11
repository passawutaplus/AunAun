import { useEffect, useRef, useState } from "react";
import { useSubscription } from "@/core/subscription/useSubscription";
import { createEventMoment, momentErrorText } from "@/server/mutations/eventMoments";
import { clampLine, lineLength, MOMENT_LINE_MAX, MOMENT_MAX_ITEMS, MOMENT_MAX_VIDEO_SEC, whyCannotAdd } from "./momentLimits";
import { readPicked, uploadPicked, pickKind, type PickedMedia } from "./uploadMomentMedia";
import { u } from "../text/ui";

type Props = { eventId: string; userId: string; onClose: () => void; onPosted: () => void; say: (t: string) => void };

/** Share a moment: pick pictures / one short clip, one line, optionally "Would you go again?". */
export default function ShareMoment({ eventId, userId, onClose, onPosted, say }: Props) {
  const { tier } = useSubscription();
  const [items, setItems] = useState<PickedMedia[]>([]);
  const [line, setLine] = useState("");
  const [again, setAgain] = useState<boolean | null>(null);
  const [busy, setBusy] = useState<string>("");
  const [err, setErr] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [busy, onClose]);
  useEffect(() => () => itemsRef.current.forEach((i) => URL.revokeObjectURL(i.preview)), []);

  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    setErr("");
    let next = [...items];
    for (const f of Array.from(files)) {
      const why = whyCannotAdd(next.map((i) => i.kind), pickKind(f));
      if (why) {
        setErr(why);
        break;
      }
      try {
        next = [...next, await readPicked(f)];
      } catch (e) {
        setErr(e instanceof Error ? e.message : u("mmOpenFail"));
      }
    }
    setItems(next);
    if (file.current) file.current.value = "";
  };

  const remove = (id: string) =>
    setItems((cur) => {
      cur.filter((i) => i.id === id).forEach((i) => URL.revokeObjectURL(i.preview));
      return cur.filter((i) => i.id !== id);
    });

  const ready = items.length > 0 && lineLength(line.trim()) > 0 && !busy;

  const post = async () => {
    if (!ready) return;
    setErr("");
    try {
      setBusy(u("mmPreparing"));
      const media = await uploadPicked(items, userId, eventId, tier, (d, t, pct) => setBusy(`${u("mmUploading", { a: Math.min(d + 1, t), b: t })}${pct != null ? ` · ${pct}%` : ""}`));
      setBusy(u("mmPosting"));
      await createEventMoment(eventId, line.trim(), media, again);
      say(u("mmPosted"));
      onPosted();
      onClose();
    } catch (e) {
      setErr(momentErrorText(e));
      setBusy("");
    }
  };

  return (
    <div className="mo-veil" data-sheet="" onClick={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className="mo-sheet" role="dialog" aria-modal="true" aria-labelledby="mo-sh-t">
        <span className="mo-grab" aria-hidden="true" />
        <h2 id="mo-sh-t">{u("mmTitle")}</h2>

        <div className="mo-pick">
          {items.map((i) => (
            <div key={i.id} className="mo-pk">
              {i.kind === "video" ? <video src={i.preview} muted playsInline preload="metadata" /> : <img src={i.preview} alt="" />}
              {i.kind === "video" ? <span className="mo-dur">{i.sec ? `0:${String(Math.round(i.sec)).padStart(2, "0")}` : "▶"}</span> : null}
              <button type="button" aria-label={u("mmRemove")} disabled={!!busy} onClick={() => remove(i.id)}>
                ✕
              </button>
            </div>
          ))}
          {items.length < MOMENT_MAX_ITEMS ? (
            <button type="button" className="mo-add" disabled={!!busy} onClick={() => file.current?.click()}>
              {u("mmAdd")}
            </button>
          ) : null}
          <input ref={file} type="file" accept="image/*,video/*" multiple hidden onChange={(e) => void add(e.target.files)} />
        </div>
        <p className="mo-hint">{u("mmHint", { n: MOMENT_MAX_ITEMS, s: MOMENT_MAX_VIDEO_SEC })}</p>

        <label className="mo-fl" htmlFor="mo-line">
          {u("mmLine")}
        </label>
        <input
          id="mo-line"
          className="mo-in"
          value={line}
          maxLength={MOMENT_LINE_MAX * 2}
          disabled={!!busy}
          onChange={(e) => setLine(clampLine(e.target.value))}
          placeholder={u("mmCaptionPh")}
        />
        <p className="mo-hint mo-r">
          {lineLength(line)} / {MOMENT_LINE_MAX}
        </p>

        <span className="mo-fl" id="mo-ag">
          {u("mmAgainQ")} <em>{u("mmOptional")}</em>
        </span>
        <div className="mo-seg" role="group" aria-labelledby="mo-ag">
          <button type="button" aria-pressed={again === true} disabled={!!busy} onClick={() => setAgain(again === true ? null : true)}>
            {u("mmYes")}
          </button>
          <button type="button" aria-pressed={again === false} disabled={!!busy} onClick={() => setAgain(again === false ? null : false)}>
            {u("mmNo")}
          </button>
        </div>

        {err ? (
          <p className="mo-err" role="alert">
            {err}
          </p>
        ) : null}
        <div className="mo-foot">
          <button type="button" className="mo-b" disabled={!!busy} onClick={onClose}>
            {u("mmCancel")}
          </button>
          <button type="button" className="mo-b mo-k" disabled={!ready} onClick={() => void post()}>
            {busy || u("mmPost")}
          </button>
        </div>
      </div>
    </div>
  );
}
