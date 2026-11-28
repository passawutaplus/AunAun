import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";

export type UpSelectOption<T extends string> = { value: T; label: string };

/**
 * Dropdown in the new look (owner 2026-11-29: the system list looked out of place). A button shows the choice; the
 * list opens under it (above it when there is no room over the Upload bottom bar). Keys: ↑ ↓ Home End, Enter /
 * Space to pick, Esc / outside to close. Styles: upload.css `.up-ss*`.
 */
export function UpSelect<T extends string>({
  id,
  value,
  options,
  placeholder,
  invalid = false,
  labelledBy,
  onChange,
}: {
  id: string;
  value: T | null;
  options: ReadonlyArray<UpSelectOption<T>>;
  placeholder?: string;
  invalid?: boolean;
  labelledBy?: string;
  onChange: (v: T) => void;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [up, setUp] = useState(false);
  const [maxH, setMaxH] = useState(320);
  const wrapRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const current = options.find((o) => o.value === value) ?? null;

  const openList = () => {
    setActive(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen(true);
  };
  const close = (focusBtn = true) => {
    setOpen(false);
    if (focusBtn) btnRef.current?.focus();
  };
  const pick = (k: number) => {
    const o = options[k];
    if (o) onChange(o.value);
    close();
  };

  // Room below? The Upload page keeps ~110px of buttons at the bottom of the screen.
  useLayoutEffect(() => {
    if (!open) return;
    const r = btnRef.current?.getBoundingClientRect();
    if (!r) return;
    const below = window.innerHeight - r.bottom - 110;
    // Above: keep clear of the page header (~72px).
    const above = r.top - 80;
    const flip = below < Math.min(320, options.length * 44 + 16) && above > below;
    setUp(flip);
    setMaxH(Math.max(160, Math.min(320, flip ? above : below)));
  }, [open, options.length]);

  useEffect(() => {
    if (!open) return;
    listRef.current?.focus();
    const out = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", out);
    return () => document.removeEventListener("pointerdown", out);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector<HTMLElement>(`[data-k="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  return (
    <div ref={wrapRef} className="up-ss" data-open={open || undefined} data-up={up || undefined}>
      <button
        ref={btnRef}
        id={id}
        type="button"
        className={invalid ? "up-fld up-ss-btn up-fld-miss" : "up-fld up-ss-btn"}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-labelledby={labelledBy ? `${labelledBy} ${id}` : undefined}
        aria-invalid={invalid || undefined}
        data-empty={current ? undefined : ""}
        onClick={() => (open ? close() : openList())}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            openList();
          }
        }}
      >
        <span className="up-ss-val">{current ? current.label : placeholder ?? ""}</span>
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#666666" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="up-ss-ar">
          <path d="M6 9.5l6 6 6-6" />
        </svg>
      </button>
      {open ? (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          tabIndex={-1}
          className="up-ss-list"
          style={{ maxHeight: maxH }}
          aria-labelledby={labelledBy}
          aria-activedescendant={`${listId}-${active}`}
          onKeyDown={(e) => {
            const last = options.length - 1;
            if (e.key === "ArrowDown") setActive((k) => Math.min(last, k + 1));
            else if (e.key === "ArrowUp") setActive((k) => Math.max(0, k - 1));
            else if (e.key === "Home") setActive(0);
            else if (e.key === "End") setActive(last);
            else if (e.key === "Enter" || e.key === " ") pick(active);
            else if (e.key === "Escape") {
              e.stopPropagation();
              close();
            } else if (e.key === "Tab") close(false);
            else return;
            if (e.key !== "Tab") e.preventDefault();
          }}
        >
          {options.map((o, k) => {
            const on = o.value === value;
            return (
              <li
                key={o.value}
                id={`${listId}-${k}`}
                data-k={k}
                role="option"
                aria-selected={on}
                className="up-ss-opt"
                data-active={k === active || undefined}
                onPointerEnter={() => setActive(k)}
                onClick={() => pick(k)}
              >
                <span>{o.label}</span>
                {on ? (
                  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#282929" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
