import { useState } from "react";
import { tu } from "../text/upload";
import { parseTags, TAGS_MAX } from "./model";

/**
 * TAGS (owner 2026-12-11): each tag becomes a chip. While typing, a "+" at the end of the box adds it
 * (Enter or a comma does too); × on a chip removes it. The draft keeps tags as "a, b" text, as before.
 */
type Props = {
  value: string;
  onChange: (next: string) => void;
  /** A chip drawn in red (First Step's #Firststep while the switch is on), with this title. */
  marked?: { is: (tag: string) => boolean; title: string };
  /** A chip that can't be removed (#Firststep after entries close). */
  isLocked?: (tag: string) => boolean;
};

export function TagsField({ value, onChange, marked, isLocked }: Props) {
  const tags = parseTags(value);
  const [draft, setDraft] = useState("");
  const full = tags.length >= TAGS_MAX;

  const add = () => {
    const next = parseTags([...tags, draft].join(", "));
    if (next.length !== tags.length) onChange(next.join(", "));
    setDraft("");
  };
  const locked = (t: string) => !!isLocked?.(t);
  const remove = (i: number) => {
    if (locked(tags[i])) return;
    onChange(tags.filter((_, k) => k !== i).join(", "));
  };

  return (
    <>
      {tags.length ? (
        <ul className="up-tools" aria-label={tu("upTags")}>
          {tags.map((t, i) => {
            const red = !!marked?.is(t);
            return (
              <li key={`${t}-${i}`} className={["up-tool", red ? "up-tool-fs" : "", locked(t) ? "up-tool-lock" : ""].filter(Boolean).join(" ")} title={red ? marked?.title : undefined}>
                #{t}
                {locked(t) ? null : (
                  <button type="button" className="up-tool-x" aria-label={tu("mfRemove", { name: t })} onClick={() => remove(i)}>
                    <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                      <path d="M6 6l12 12M18 6L6 18" />
                    </svg>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
      {full ? null : (
        <div className="up-tag-in">
          <input
            id="up-tags"
            className="up-fld"
            type="text"
            value={draft}
            maxLength={40}
            enterKeyHint="done"
            placeholder={tags.length ? tu("tgMore") : "riso, poster"}
            onChange={(e) => {
              const v = e.target.value;
              if (/[,，、]/.test(v)) {
                const next = parseTags([...tags, v].join(", "));
                onChange(next.join(", "));
                setDraft("");
              } else setDraft(v);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                if (draft.trim()) add();
              } else if (e.key === "Backspace" && !draft && tags.length) remove(tags.length - 1);
            }}
            onBlur={() => {
              if (draft.trim()) add();
            }}
          />
          {draft.trim() ? (
            <button type="button" className="up-tag-add" aria-label={tu("tgAdd", { name: draft.trim() })} title={tu("tgAdd", { name: draft.trim() })} onMouseDown={(e) => e.preventDefault()} onClick={add}>
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </button>
          ) : null}
        </div>
      )}
    </>
  );
}
