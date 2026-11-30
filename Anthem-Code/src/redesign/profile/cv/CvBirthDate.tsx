import { useEffect, useState } from "react";
import { CV_MONTHS_SHORT, type CvDateLang } from "@/lib/cvDates";
import { normalizeBirthDate } from "@/lib/profileCv";
import "../../styles/cv-sheet-fields.css";

type Props = {
  /** "YYYY-MM-DD" or "". */
  value: string;
  onChange: (value: string) => void;
  lang: CvDateLang;
  labels: { day: string; month: string; year: string; invalid: string };
};

const pad = (n: string) => n.padStart(2, "0");
const DAYS = Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, "0"));

function split(value: string): { day: string; month: string; year: string } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return m ? { year: m[1], month: m[2], day: m[3] } : { year: "", month: "", day: "" };
}

/**
 * Date of birth in the new look, same rules as the old BirthDateField: day / month / year in their own
 * controls (the order never follows the browser locale), an ISO date goes out only when the three
 * parts make a real, past date.
 */
export function CvBirthDate({ value, onChange, lang, labels }: Props) {
  const initial = split(value);
  const [day, setDay] = useState(initial.day);
  const [month, setMonth] = useState(initial.month);
  const [year, setYear] = useState(initial.year);

  // Follow outside changes (reset after save) but not our own partial typing.
  useEffect(() => {
    if (!value) return;
    const next = split(value);
    setDay(next.day);
    setMonth(next.month);
    setYear(next.year);
  }, [value]);

  const emit = (d: string, m: string, y: string) => {
    if (!d || !m || y.length !== 4) {
      onChange("");
      return;
    }
    onChange(normalizeBirthDate(`${y}-${m}-${pad(d)}`));
  };

  const complete = !!day && !!month && year.length === 4;
  const invalid = complete && !normalizeBirthDate(`${year}-${month}-${pad(day)}`);

  return (
    <div className="cve-fld">
      <div className="cvf-dob">
        <select
          className="cve-inp cve-sel"
          value={day}
          aria-label={labels.day}
          aria-invalid={invalid || undefined}
          data-empty={day ? undefined : ""}
          onChange={(e) => {
            setDay(e.target.value);
            emit(e.target.value, month, year);
          }}
        >
          <option value="">{labels.day}</option>
          {DAYS.map((d) => (
            <option key={d} value={d}>
              {Number(d)}
            </option>
          ))}
        </select>
        <select
          className="cve-inp cve-sel"
          value={month}
          aria-label={labels.month}
          aria-invalid={invalid || undefined}
          data-empty={month ? undefined : ""}
          onChange={(e) => {
            setMonth(e.target.value);
            emit(day, e.target.value, year);
          }}
        >
          <option value="">{labels.month}</option>
          {CV_MONTHS_SHORT[lang].map((name, i) => (
            <option key={name} value={String(i + 1).padStart(2, "0")}>
              {name}
            </option>
          ))}
        </select>
        <input
          type="text"
          className="cve-inp"
          value={year}
          inputMode="numeric"
          maxLength={4}
          placeholder={labels.year}
          aria-label={labels.year}
          aria-invalid={invalid || undefined}
          onChange={(e) => {
            const next = e.target.value.replace(/\D/g, "").slice(0, 4);
            setYear(next);
            emit(day, month, next);
          }}
        />
      </div>
      {invalid ? (
        <p role="alert" className="cvf-err">
          {labels.invalid}
        </p>
      ) : null}
    </div>
  );
}
