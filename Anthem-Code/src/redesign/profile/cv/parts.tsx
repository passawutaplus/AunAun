import { useId, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";
import { toast } from "sonner";
import { useAboutEditLocale } from "@/components/profile/AboutEditLocale";
import { tr } from "@/lib/i18n";
import { moveItem } from "@/lib/listMove";
import { PROF } from "../../text/profile";

/*
 * Building blocks of the CV editor sheet (CvEditorSheet), in the My Studio form look:
 * small grey labels, 48px rounded inputs, pill choices, ink / line buttons. Styles: styles/cv-sheet.css.
 */

/** "แสดงบน CV" switch of a block, plus "not on CV yet" when the block is filled but switched off. */
export type CvVis = { on: boolean; set: (on: boolean) => void };

/** One block of a section: title row (count / show-on-CV tick on the right) and its fields. */
export function CvBlock({
  title,
  aside,
  vis,
  filled,
  children,
}: {
  title: string;
  /** Small text at the end of the title row, e.g. "120/500". */
  aside?: ReactNode;
  vis?: CvVis;
  /** The block has content: if it is switched off, say so beside the tick. */
  filled?: boolean;
  children: ReactNode;
}) {
  const { t } = useAboutEditLocale();
  return (
    <section className="cve-blk">
      <div className="cve-blk-hd">
        <h3>{title}</h3>
        <div className="cve-blk-end">
          {aside ? <span className="cve-mute">{aside}</span> : null}
          {vis ? <CvShowTick vis={vis} note={filled && !vis.on ? t.notOnCvYet : undefined} /> : null}
        </div>
      </div>
      {children}
    </section>
  );
}

export function CvShowTick({ vis, note }: { vis: CvVis; note?: string }) {
  const { t } = useAboutEditLocale();
  return (
    <span className="cve-show">
      {note ? <span className="cve-warn">{note}</span> : null}
      <CvTick checked={vis.on} onChange={vis.set} small>
        {t.showOnCv}
      </CvTick>
    </span>
  );
}

/** Checkbox in the new look. */
export function CvTick({
  checked,
  onChange,
  children,
  sub,
  small,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  children: ReactNode;
  /** Second, grey line under the label. */
  sub?: ReactNode;
  small?: boolean;
}) {
  return (
    <label className={small ? "cve-tick cve-tick-s" : "cve-tick"}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span aria-hidden="true" className="cve-box" />
      <span className="cve-tick-tx">
        {children}
        {sub ? <small>{sub}</small> : null}
      </span>
    </label>
  );
}

export function CvInput({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input type="text" {...rest} className={className ? `cve-inp ${className}` : "cve-inp"} />;
}

export function CvSelect({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...rest} className={className ? `cve-inp cve-sel ${className}` : "cve-inp cve-sel"}>
      {children}
    </select>
  );
}

/** Label above a control; `children` gets the id the label points at. */
export function CvField({
  label,
  aside,
  hint,
  children,
}: {
  label: string;
  aside?: ReactNode;
  hint?: ReactNode;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="cve-fld">
      <span className="cve-fld-hd">
        <label className="cve-lbl" htmlFor={id}>
          {label}
        </label>
        {aside ? <span className="cve-lbl">{aside}</span> : null}
      </span>
      {children(id)}
      {hint ? <p className="cve-hint">{hint}</p> : null}
    </div>
  );
}

/** Labelled one-line text field. */
export function CvText({
  label,
  value,
  onChange,
  hint,
  ...rest
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint?: ReactNode;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  return (
    <CvField label={label} hint={hint}>
      {(id) => <CvInput id={id} value={value} onChange={(e) => onChange(e.target.value)} {...rest} />}
    </CvField>
  );
}

/** One choice out of a few, as pills (role radio). `allowNone`: tapping the chosen one clears it. */
export function CvChoice<V extends string>({
  label,
  options,
  value,
  onChange,
  allowNone,
}: {
  label: string;
  options: ReadonlyArray<{ id: V; label: string }>;
  value: V | null;
  onChange: (next: V | null) => void;
  allowNone?: boolean;
}) {
  return (
    <div className="cve-pills" role="radiogroup" aria-label={label}>
      {options.map((o) => {
        const on = value === o.id;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={on}
            className={on ? "cve-pill cve-pill-on" : "cve-pill"}
            onClick={() => onChange(on && allowNone ? null : o.id)}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

const Chev = ({ up }: { up?: boolean }) => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={up ? "m6 15 6-6 6 6" : "m6 9 6 6 6-6"} />
  </svg>
);

/** ↑ / ↓ of a list item — the CV and its PDF follow this order. */
export function CvMove({
  index,
  count,
  disabled,
  onMove,
}: {
  index: number;
  count: number;
  disabled?: boolean;
  onMove: (from: number, to: number) => void;
}) {
  const { lang } = useAboutEditLocale();
  if (count < 2) return null;
  return (
    <>
      <button type="button" className="cve-ib" disabled={disabled || index === 0} onClick={() => onMove(index, index - 1)} aria-label={tr(PROF.ceMoveUp, undefined, lang)}>
        <Chev up />
      </button>
      <button type="button" className="cve-ib" disabled={disabled || index === count - 1} onClick={() => onMove(index, index + 1)} aria-label={tr(PROF.ceMoveDown, undefined, lang)}>
        <Chev />
      </button>
    </>
  );
}

/** One saved item of a list: title, grey line, then ↑ ↓ · แก้ไข · ลบ. */
export function CvRow({
  title,
  sub,
  current,
  actions,
}: {
  title: ReactNode;
  sub?: ReactNode;
  current?: boolean;
  actions: ReactNode;
}) {
  return (
    <li className={current ? "cve-row cve-row-on" : "cve-row"}>
      <div className="cve-row-tx">
        <b>{title}</b>
        {sub ? <span>{sub}</span> : null}
      </div>
      <div className="cve-row-act">{actions}</div>
    </li>
  );
}

export function CvRowEdit({ onClick }: { onClick: () => void }) {
  const { t } = useAboutEditLocale();
  return (
    <button type="button" className="cve-ib" onClick={onClick} aria-label={t.edit}>
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
      </svg>
    </button>
  );
}

export function CvRowRemove({ onClick, label }: { onClick: () => void; label?: string }) {
  const { t } = useAboutEditLocale();
  return (
    <button type="button" className="cve-ib" onClick={onClick} aria-label={label ?? t.remove}>
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
        <path d="M6 6l12 12M18 6 6 18" />
      </svg>
    </button>
  );
}

type ListCopy = {
  addTitle: string;
  editTitle: string;
  empty: string;
  incomplete: string;
  added?: string;
  updated?: string;
};

/**
 * A CV list (experience, education, …) the way the old editors work: a draft box on top
 * (add, or edit the item picked below), then the items with ↑ ↓ · แก้ไข · ลบ.
 */
export function CvListEditor<T>({
  items,
  onChange,
  blank,
  open,
  check,
  canAdd,
  form,
  summary,
  copy,
  max,
}: {
  items: T[];
  onChange: (next: T[]) => void;
  blank: () => T;
  /** Item → draft (defaults to `{ ...blank(), ...item }`). */
  open?: (item: T) => T;
  /** Cleaned + validated item, or null when it is not complete. */
  check: (draft: T) => T | null;
  canAdd: (draft: T) => boolean;
  form: (draft: T, patch: (p: Partial<T>) => void) => ReactNode;
  summary: (item: T) => { title: ReactNode; sub?: ReactNode };
  copy: ListCopy;
  max?: number;
}) {
  const { t } = useAboutEditLocale();
  const [draft, setDraft] = useState<T>(blank);
  const [editing, setEditing] = useState<number | null>(null);
  const full = max != null && items.length >= max && editing === null;

  const clear = () => {
    setDraft(blank());
    setEditing(null);
  };
  const confirm = () => {
    const item = check(draft);
    if (!item) {
      toast.error(copy.incomplete);
      return;
    }
    if (editing === null) {
      onChange(max != null ? [...items, item].slice(0, max) : [...items, item]);
      if (copy.added) toast.success(copy.added);
    } else {
      onChange(items.map((it, i) => (i === editing ? item : it)));
      if (copy.updated) toast.success(copy.updated);
    }
    clear();
  };
  const startEdit = (i: number) => {
    setEditing(i);
    setDraft(open ? open(items[i]) : { ...blank(), ...items[i] });
  };
  const remove = (i: number) => {
    onChange(items.filter((_, idx) => idx !== i));
    if (editing === i) clear();
    else if (editing !== null && editing > i) setEditing(editing - 1);
  };
  const patch = (p: Partial<T>) => setDraft((d) => ({ ...d, ...p }));

  return (
    <div className="cve-list">
      <div className={editing === null ? "cve-draft" : "cve-draft cve-draft-on"}>
        <div className="cve-draft-hd">
          <h3>{editing === null ? copy.addTitle : copy.editTitle}</h3>
          {editing !== null ? (
            <button type="button" className="cve-link" onClick={clear}>
              {t.cancelEdit}
            </button>
          ) : null}
        </div>
        {form(draft, patch)}
        <div className="cve-acts">
          <button type="button" className="cve-btn-ink cve-btn-s" disabled={!canAdd(draft) || full} onClick={confirm}>
            {editing === null ? t.add : t.update}
          </button>
          <button type="button" className="cve-btn-line cve-btn-s" onClick={clear}>
            {t.clear}
          </button>
        </div>
      </div>
      {items.length > 0 ? (
        <ul className="cve-rows">
          {items.map((it, i) => {
            const s = summary(it);
            return (
              <CvRow
                key={i}
                title={s.title}
                sub={s.sub}
                current={editing === i}
                actions={
                  <>
                    <CvMove index={i} count={items.length} disabled={editing !== null} onMove={(a, b) => onChange(moveItem(items, a, b))} />
                    <CvRowEdit onClick={() => startEdit(i)} />
                    <CvRowRemove onClick={() => remove(i)} />
                  </>
                }
              />
            );
          })}
        </ul>
      ) : (
        <p className="cve-empty">{copy.empty}</p>
      )}
    </div>
  );
}
