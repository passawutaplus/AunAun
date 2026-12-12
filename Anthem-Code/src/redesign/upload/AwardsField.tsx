import { useId, useState } from "react";
import { AWARD_RESULTS, AWARDS, AWARDS_MAX, awardLine, awardName, awt, type AwardItem } from "../lib/awards";
import { AwardMark } from "../work/AwardList";
import "../styles/awards.css";

const blank = (): AwardItem => ({ award: "reddot", year: new Date().getFullYear(), category: "", result: "" });

/**
 * "+ Award" in Upload › More (owner 2026-12-11): pick a known award (Red Dot, DEmark, Golden Pin …) or type
 * one, then year, category and result. Added awards show as rows; tap one to edit, × to remove.
 */
export function AwardsField({ value, onChange }: { value: AwardItem[]; onChange: (next: AwardItem[]) => void }) {
  const [edit, setEdit] = useState<{ i: number; a: AwardItem } | null>(null);
  const id = useId();
  const full = value.length >= AWARDS_MAX;

  const save = () => {
    if (!edit) return;
    const a = { ...edit.a, name: edit.a.award === "other" ? (edit.a.name ?? "").trim() : undefined, category: edit.a.category.trim(), result: edit.a.result.trim() };
    if (!awardName(a)) return;
    onChange(edit.i < 0 ? [...value, a] : value.map((x, k) => (k === edit.i ? a : x)));
    setEdit(null);
  };
  const put = (p: Partial<AwardItem>) => setEdit((e) => (e ? { ...e, a: { ...e.a, ...p } } : e));

  return (
    <div>
      {value.length ? (
        <ul className="aw-list aw-edit-list" aria-label={awt("title")}>
          {value.map((a, i) => (
            <li key={i} className="aw-row">
              <AwardMark a={a} />
              <button type="button" className="aw-txt aw-open" onClick={() => setEdit({ i, a })}>
                <b>{awardName(a)}</b>
                {awardLine(a) ? <span>{awardLine(a)}</span> : null}
              </button>
              <button type="button" className="aw-ib" aria-label={awt("remove")} title={awt("remove")} onClick={() => onChange(value.filter((_, k) => k !== i))}>
                <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {edit ? (
        <div className="aw-form" role="group" aria-label={awt("add")}>
          <label className="aw-wide">
            {awt("award")}
            <select value={edit.a.award} onChange={(e) => put({ award: e.target.value })}>
              {AWARDS.map(([k, name]) => (
                <option key={k} value={k}>
                  {name}
                </option>
              ))}
              <option value="other">{awt("other")}</option>
            </select>
          </label>
          {edit.a.award === "other" ? (
            <label className="aw-wide">
              {awt("name")}
              <input value={edit.a.name ?? ""} maxLength={80} onChange={(e) => put({ name: e.target.value })} autoFocus />
            </label>
          ) : null}
          <label>
            {awt("category")}
            <input value={edit.a.category} maxLength={80} placeholder={awt("categoryPh")} onChange={(e) => put({ category: e.target.value })} />
          </label>
          <label>
            {awt("year")}
            <input
              inputMode="numeric"
              value={edit.a.year ?? ""}
              maxLength={4}
              onChange={(e) => {
                const n = Number(e.target.value.replace(/\D/g, ""));
                put({ year: n ? n : null });
              }}
            />
          </label>
          <label className="aw-wide">
            {awt("result")}
            <input value={edit.a.result} maxLength={80} placeholder={awt("resultPh")} list={`${id}-res`} onChange={(e) => put({ result: e.target.value })} />
            <datalist id={`${id}-res`}>
              {AWARD_RESULTS.map((r) => (
                <option key={r} value={r} />
              ))}
            </datalist>
          </label>
          <div className="aw-form-end">
            <button type="button" className="aw-done" disabled={!awardName(edit.a) || (edit.a.year != null && (edit.a.year < 1900 || edit.a.year > 2100))} onClick={save}>
              {awt("done")}
            </button>
          </div>
        </div>
      ) : full ? (
        <p className="aw-txt">
          <span>{awt("full", { n: AWARDS_MAX })}</span>
        </p>
      ) : (
        <button type="button" className="aw-add" onClick={() => setEdit({ i: -1, a: blank() })}>
          <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
            <path d="M12 5v14M5 12h14" />
          </svg>
          {awt("add")}
        </button>
      )}
    </div>
  );
}
