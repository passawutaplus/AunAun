import { useEffect, useMemo, useState } from "react";
import { useAboutEditLocale } from "@/components/profile/AboutEditLocale";
import { languageDisplayName } from "@/lib/aboutEditCopy";
import { CV_MONTHS_SHORT, composePeriodPoint, parsePeriodPoint, type CvDateLang } from "@/lib/cvDates";
import { moveItem } from "@/lib/listMove";
import {
  CV_LANGUAGE_LEVELS,
  CV_LANGUAGE_OPTIONS,
  CV_LANGUAGE_OTHER,
  CV_REFERENCES_MAX,
  EDUCATION_DEGREES,
  awardItemSchema,
  certificationItemSchema,
  educationDetailLine,
  educationItemSchema,
  educationNeedsFaculty,
  educationNeedsField,
  formatEducationPeriod,
  normalizeCvLanguage,
  type AwardItem,
  type CertificationItem,
  type CvLanguageItem,
  type CvLanguageLevel,
  type EducationDegree,
  type EducationItem,
  type ReferenceItem,
} from "@/lib/profileCv";
import {
  experienceEmploymentTypes,
  experienceItemSchema,
  formatExperiencePeriod,
  type ExperienceEmploymentType,
  type ExperienceItem,
} from "@/lib/validators";
import { CvChoice, CvField, CvInput, CvListEditor, CvMove, CvRow, CvRowRemove, CvSelect, CvText, CvTick } from "./parts";

/*
 * The list sections of the CV editor sheet, with the same rules as the old editors
 * (components/profile/{Experience,Education,Certification,Award,Language}Editor, CvReferencesEditor).
 */

/** Month (optional) + 4-digit year; old free-text periods stay editable as plain text (old MonthYearField). */
export function CvMonthYear({
  label,
  value,
  onChange,
  lang,
  disabled,
  disabledText,
}: {
  label: string;
  /** "YYYY-MM", "YYYY" or legacy free text. */
  value: string;
  onChange: (value: string) => void;
  lang: CvDateLang;
  disabled?: boolean;
  /** Shown instead of the inputs while disabled (e.g. "Present"). */
  disabledText?: string;
}) {
  const { t } = useAboutEditLocale();
  const parsed = parsePeriodPoint(value);
  const [year, setYear] = useState(parsed?.year ?? "");
  const [month, setMonth] = useState(parsed?.month ?? "");

  // Follow outside changes (switching entry, reset) but not our own partial typing.
  useEffect(() => {
    if (!parsed) return;
    if (composePeriodPoint({ year, month }) !== value) {
      setYear(parsed.year);
      setMonth(parsed.month);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to the external value
  }, [value]);

  if (disabled) {
    return (
      <CvField label={label}>{(id) => <CvInput id={id} value={disabledText ?? ""} disabled readOnly className="cve-inp-off" />}</CvField>
    );
  }
  if (!parsed) {
    return <CvText label={label} value={value} maxLength={40} onChange={onChange} />;
  }
  const emit = (y: string, m: string) => onChange(composePeriodPoint({ year: y, month: m }));
  return (
    <CvField label={label}>
      {(id) => (
        <div className="cve-my">
          <CvSelect
            id={id}
            value={month}
            data-empty={month ? undefined : ""}
            aria-label={`${label} — ${t.monthPh}`}
            onChange={(e) => {
              setMonth(e.target.value);
              emit(year, e.target.value);
            }}
          >
            <option value="">{t.monthPh}</option>
            {CV_MONTHS_SHORT[lang].map((name, i) => (
              <option key={name} value={String(i + 1).padStart(2, "0")}>
                {name}
              </option>
            ))}
          </CvSelect>
          <CvInput
            value={year}
            inputMode="numeric"
            maxLength={4}
            placeholder={t.yearPh}
            aria-label={`${label} — ${t.yearPh}`}
            onChange={(e) => {
              const next = e.target.value.replace(/\D/g, "").slice(0, 4);
              setYear(next);
              emit(next, month);
            }}
          />
        </div>
      )}
    </CvField>
  );
}

/* ---------- experience ---------- */

const blankExperience = (): ExperienceItem => ({
  title: "",
  company: "",
  period: "",
  periodStart: "",
  periodEnd: "",
  isCurrent: false,
  employmentType: null,
  description: "",
  highlights: [],
});

function composeExperience(draft: ExperienceItem): ExperienceItem {
  const period = formatExperiencePeriod(draft);
  return {
    ...draft,
    title: draft.title.trim(),
    company: (draft.company ?? "").trim(),
    periodStart: (draft.periodStart ?? "").trim(),
    periodEnd: draft.isCurrent ? "" : (draft.periodEnd ?? "").trim(),
    period,
    highlights: (draft.highlights ?? []).map((s) => s.trim()).filter(Boolean).slice(0, 4),
    description:
      (draft.highlights ?? []).map((s) => s.trim()).filter(Boolean).join("\n") ||
      (draft.description ?? "").trim(),
    employmentType: draft.employmentType ?? null,
    isCurrent: !!draft.isCurrent,
  };
}

export function CvExperienceList({ value, onChange }: { value: ExperienceItem[]; onChange: (v: ExperienceItem[]) => void }) {
  const { t, lang } = useAboutEditLocale();
  const types = experienceEmploymentTypes.map((id) => ({ id, label: t.employment[id] }));
  return (
    <CvListEditor
      items={value}
      onChange={onChange}
      blank={blankExperience}
      open={(it) => ({
        ...blankExperience(),
        ...it,
        periodStart: it.periodStart || "",
        periodEnd: it.isCurrent ? "" : it.periodEnd || "",
        isCurrent: !!it.isCurrent,
        employmentType: it.employmentType ?? null,
      })}
      check={(d) => {
        const parsed = experienceItemSchema.safeParse(composeExperience(d));
        return parsed.success ? parsed.data : null;
      }}
      canAdd={(d) => d.title.trim().length > 0}
      copy={{
        addTitle: t.addExperience,
        editTitle: t.editExperience,
        empty: t.experienceEmpty,
        incomplete: t.experienceIncomplete,
        added: t.experienceAdded,
        updated: t.experienceUpdated,
      }}
      summary={(it) => {
        const period = formatExperiencePeriod(it, t.present) || it.period;
        const type = it.employmentType ? t.employment[it.employmentType as ExperienceEmploymentType] : null;
        const lines = (it.highlights?.length ? it.highlights : it.description ? [it.description] : []).filter(Boolean);
        return {
          title: it.title,
          sub: (
            <>
              {[it.company, period, type].filter(Boolean).join(" · ")}
              {lines.length ? <span className="cve-row-more">{lines.join(" · ")}</span> : null}
            </>
          ),
        };
      }}
      form={(d, patch) => (
        <>
          <div className="cve-two">
            <CvText label={t.jobTitle} value={d.title} onChange={(title) => patch({ title })} placeholder={t.desiredPositionPh} />
            <CvText label={t.company} value={d.company ?? ""} onChange={(company) => patch({ company })} placeholder={t.companyPh} />
          </div>
          <div className="cve-fld">
            <span className="cve-lbl">{t.employmentType}</span>
            <CvChoice
              label={t.employmentType}
              options={types}
              value={d.employmentType ?? null}
              onChange={(employmentType) => patch({ employmentType })}
              allowNone
            />
          </div>
          <div className="cve-two">
            <CvMonthYear label={t.start} value={d.periodStart ?? ""} onChange={(periodStart) => patch({ periodStart })} lang={lang} />
            <CvMonthYear
              label={t.end}
              value={d.periodEnd ?? ""}
              onChange={(periodEnd) => patch({ periodEnd, isCurrent: false })}
              lang={lang}
              disabled={!!d.isCurrent}
              disabledText={t.present}
            />
          </div>
          <CvTick checked={!!d.isCurrent} onChange={(on) => patch({ isCurrent: on, periodEnd: on ? "" : d.periodEnd })}>
            {t.currentlyWorking}
          </CvTick>
          <div className="cve-fld">
            <span className="cve-lbl">{t.highlights}</span>
            {[0, 1, 2, 3].map((i) => (
              <CvInput
                key={i}
                value={d.highlights?.[i] ?? ""}
                maxLength={200}
                aria-label={`${t.highlights} ${i + 1}`}
                placeholder={i === 0 ? t.highlightPh0 : t.highlightPhNext}
                onChange={(e) => {
                  const next = [...(d.highlights ?? [])];
                  while (next.length <= i) next.push("");
                  next[i] = e.target.value;
                  patch({ highlights: next });
                }}
              />
            ))}
          </div>
        </>
      )}
    />
  );
}

/* ---------- education ---------- */

const blankEducation = (): EducationItem => ({
  school: "",
  degree: null,
  faculty: "",
  field: "",
  period: "",
  periodStart: "",
  periodEnd: "",
  isCurrent: false,
});

function composeEducation(draft: EducationItem): EducationItem {
  const degree = draft.degree ?? null;
  const period = formatEducationPeriod(draft);
  return {
    school: draft.school.trim(),
    degree,
    faculty: educationNeedsFaculty(degree) ? (draft.faculty ?? "").trim() : "",
    field: (draft.field ?? "").trim(),
    periodStart: (draft.periodStart ?? "").trim(),
    periodEnd: draft.isCurrent ? "" : (draft.periodEnd ?? "").trim(),
    period,
    isCurrent: !!draft.isCurrent,
  };
}

export function CvEducationList({ value, onChange }: { value: EducationItem[]; onChange: (v: EducationItem[]) => void }) {
  const { t, lang } = useAboutEditLocale();
  return (
    <CvListEditor
      items={value}
      onChange={onChange}
      blank={blankEducation}
      open={(it) => ({
        ...blankEducation(),
        ...it,
        periodStart: it.periodStart || "",
        periodEnd: it.isCurrent ? "" : it.periodEnd || "",
        isCurrent: !!it.isCurrent,
      })}
      check={(d) => {
        const parsed = educationItemSchema.safeParse(composeEducation(d));
        return parsed.success ? parsed.data : null;
      }}
      canAdd={(d) => d.school.trim().length > 0}
      copy={{
        addTitle: t.addEducation,
        editTitle: t.editEducation,
        empty: t.educationEmpty,
        incomplete: t.educationIncomplete,
        added: t.educationAdded,
        updated: t.educationUpdated,
      }}
      summary={(it) => ({
        title: it.school,
        sub: [educationDetailLine(it, t.degreeLabels), formatEducationPeriod(it, t.present) || it.period].filter(Boolean).join(" · "),
      })}
      form={(d, patch) => {
        const degree = d.degree ?? null;
        return (
          <>
            <div className="cve-two">
              <CvField label={t.degree}>
                {(id) => (
                  <CvSelect
                    id={id}
                    value={degree ?? ""}
                    data-empty={degree ? undefined : ""}
                    onChange={(e) => {
                      const next = (e.target.value || null) as EducationDegree | null;
                      patch({
                        degree: next,
                        faculty: educationNeedsFaculty(next) ? d.faculty : "",
                        field: educationNeedsField(next) ? d.field : "",
                      });
                    }}
                  >
                    <option value="">{t.selectDegree}</option>
                    {EDUCATION_DEGREES.map((deg) => (
                      <option key={deg} value={deg}>
                        {t.degreeLabels[deg]}
                      </option>
                    ))}
                  </CvSelect>
                )}
              </CvField>
              <CvText label={t.institution} value={d.school} onChange={(school) => patch({ school })} placeholder={t.institutionPh} />
            </div>
            {educationNeedsFaculty(degree) ? (
              <CvText label={t.faculty} value={d.faculty ?? ""} onChange={(faculty) => patch({ faculty })} placeholder={t.facultyPh} />
            ) : null}
            {educationNeedsField(degree) || !!(d.field ?? "").trim() ? (
              <CvText label={t.fieldOfStudy} value={d.field ?? ""} onChange={(field) => patch({ field })} placeholder={t.fieldPh} />
            ) : null}
            <div className="cve-two">
              <CvMonthYear label={t.start} value={d.periodStart ?? ""} onChange={(periodStart) => patch({ periodStart })} lang={lang} />
              <CvMonthYear
                label={t.end}
                value={d.periodEnd ?? ""}
                onChange={(periodEnd) => patch({ periodEnd, isCurrent: false })}
                lang={lang}
                disabled={!!d.isCurrent}
                disabledText={t.present}
              />
            </div>
            <CvTick checked={!!d.isCurrent} onChange={(on) => patch({ isCurrent: on, periodEnd: on ? "" : d.periodEnd })}>
              {t.currentlyStudying}
            </CvTick>
          </>
        );
      }}
    />
  );
}

/* ---------- certificates + awards (8 each) ---------- */

export function CvCertificationList({ value, onChange }: { value: CertificationItem[]; onChange: (v: CertificationItem[]) => void }) {
  const { t } = useAboutEditLocale();
  return (
    <CvListEditor
      items={value}
      onChange={onChange}
      max={8}
      blank={() => ({ title: "", issuer: "", year: "" })}
      check={(d) => {
        const parsed = certificationItemSchema.safeParse({ title: d.title.trim(), issuer: d.issuer.trim(), year: d.year.trim() });
        return parsed.success ? parsed.data : null;
      }}
      canAdd={(d) => d.title.trim().length > 0}
      copy={{ addTitle: t.addCertification, editTitle: t.editCertification, empty: t.certEmpty, incomplete: t.certIncomplete }}
      summary={(it) => ({ title: it.title, sub: [it.issuer, it.year].filter(Boolean).join(" · ") })}
      form={(d, patch) => (
        <>
          <CvText label={t.course} value={d.title} onChange={(title) => patch({ title })} placeholder={t.coursePh} />
          <div className="cve-two">
            <CvText label={t.issuedBy} value={d.issuer} onChange={(issuer) => patch({ issuer })} placeholder={t.issuedByPh} />
            <CvText label={t.year} value={d.year} onChange={(year) => patch({ year })} placeholder="e.g. 2567" />
          </div>
        </>
      )}
    />
  );
}

export function CvAwardList({ value, onChange }: { value: AwardItem[]; onChange: (v: AwardItem[]) => void }) {
  const { t } = useAboutEditLocale();
  return (
    <CvListEditor
      items={value}
      onChange={onChange}
      max={8}
      blank={() => ({ event: "", award: "", year: "" })}
      check={(d) => {
        const parsed = awardItemSchema.safeParse({ event: d.event.trim(), award: d.award.trim(), year: d.year.trim() });
        return parsed.success ? parsed.data : null;
      }}
      canAdd={(d) => d.event.trim().length > 0 && d.award.trim().length > 0}
      copy={{ addTitle: t.addAward, editTitle: t.editAward, empty: t.awardsEmpty, incomplete: t.awardIncomplete }}
      summary={(it) => ({ title: it.award, sub: [it.event, it.year].filter(Boolean).join(" · ") })}
      form={(d, patch) => (
        <>
          <CvText label={t.event} value={d.event} onChange={(event) => patch({ event })} placeholder={t.eventPh} />
          <div className="cve-two">
            <CvText label={t.award} value={d.award} onChange={(award) => patch({ award })} placeholder={t.awardPh} />
            <CvText label={t.year} value={d.year} onChange={(year) => patch({ year })} placeholder="e.g. 2566" />
          </div>
        </>
      )}
    />
  );
}

/* ---------- languages (8) ---------- */

export function CvLanguageList({ value, onChange }: { value: CvLanguageItem[]; onChange: (v: CvLanguageItem[]) => void }) {
  const { t } = useAboutEditLocale();
  const [name, setName] = useState("");
  const [customName, setCustomName] = useState("");
  const [level, setLevel] = useState<CvLanguageLevel | "">("");
  const taken = useMemo(() => new Set(value.map((item) => item.name.toLowerCase())), [value]);
  const available = useMemo(() => CV_LANGUAGE_OPTIONS.filter((item) => !taken.has(item.toLowerCase())), [taken]);
  const resolvedName = name === CV_LANGUAGE_OTHER ? (normalizeCvLanguage(customName) ?? "") : name;
  const canAdd = !!resolvedName && !!level && value.length < 8 && !taken.has(resolvedName.toLowerCase());

  const add = () => {
    if (!canAdd || !level) return;
    onChange([...value, { name: resolvedName, level }]);
    setName("");
    setCustomName("");
    setLevel("");
  };
  const setItemLevel = (index: number, next: CvLanguageLevel | "") =>
    onChange(value.map((item, i) => (i === index ? { ...item, level: next } : item)));
  const levels = (
    <>
      <option value="">{t.selectLevel}</option>
      {CV_LANGUAGE_LEVELS.map((id) => (
        <option key={id} value={id}>
          {t.languageLevels[id]}
        </option>
      ))}
    </>
  );

  return (
    <div className="cve-list">
      {value.length < 8 ? (
        <div className="cve-draft">
          <div className="cve-draft-hd">
            <h3>{t.addLanguage}</h3>
          </div>
          <div className="cve-two">
            <CvField label={t.language}>
              {(id) => (
                <CvSelect
                  id={id}
                  value={name}
                  data-empty={name ? undefined : ""}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (e.target.value !== CV_LANGUAGE_OTHER) setCustomName("");
                  }}
                >
                  <option value="">{t.selectLanguage}</option>
                  {available.map((item) => (
                    <option key={item} value={item}>
                      {languageDisplayName(item, t)}
                    </option>
                  ))}
                  <option value={CV_LANGUAGE_OTHER}>{t.other}</option>
                </CvSelect>
              )}
            </CvField>
            <CvField label={t.level}>
              {(id) => (
                <CvSelect id={id} value={level} data-empty={level ? undefined : ""} onChange={(e) => setLevel((e.target.value || "") as CvLanguageLevel | "")}>
                  {levels}
                </CvSelect>
              )}
            </CvField>
          </div>
          {name === CV_LANGUAGE_OTHER ? (
            <CvText label={t.other} value={customName} onChange={setCustomName} placeholder={t.otherLanguagePh} maxLength={40} />
          ) : null}
          <div className="cve-acts">
            <button type="button" className="cve-btn-ink cve-btn-s" disabled={!canAdd} onClick={add}>
              {t.add}
            </button>
          </div>
        </div>
      ) : null}
      {value.length > 0 ? (
        <ul className="cve-rows">
          {value.map((item, i) => {
            const label = languageDisplayName(item.name, t);
            return (
              <CvRow
                key={`${item.name}-${i}`}
                title={label}
                actions={
                  <>
                    <CvSelect
                      className="cve-sel-s"
                      value={item.level}
                      aria-label={`${label} ${t.level}`}
                      onChange={(e) => setItemLevel(i, (e.target.value || "") as CvLanguageLevel | "")}
                    >
                      {levels}
                    </CvSelect>
                    <CvMove index={i} count={value.length} onMove={(a, b) => onChange(moveItem(value, a, b))} />
                    <CvRowRemove onClick={() => onChange(value.filter((_, idx) => idx !== i))} label={`${t.remove} ${label}`} />
                  </>
                }
              />
            );
          })}
        </ul>
      ) : (
        <p className="cve-empty">{t.languagesEmpty}</p>
      )}
    </div>
  );
}

/* ---------- references (3, edited in place) ---------- */

/** Up to three people who can vouch for the owner. Rows with an empty name are dropped on save. */
export function CvReferenceList({ value, onChange }: { value: ReferenceItem[]; onChange: (v: ReferenceItem[]) => void }) {
  const { t } = useAboutEditLocale();
  const patch = (index: number, change: Partial<ReferenceItem>) =>
    onChange(value.map((item, i) => (i === index ? { ...item, ...change } : item)));
  return (
    <div className="cve-list">
      <p className="cve-hint">{t.referencesHint}</p>
      {value.map((item, i) => (
        <div key={i} className="cve-ref">
          <div className="cve-three">
            <CvInput value={item.name} maxLength={60} placeholder={t.referenceName} aria-label={t.referenceName} onChange={(e) => patch(i, { name: e.target.value })} />
            <CvInput value={item.role ?? ""} maxLength={80} placeholder={t.referenceRole} aria-label={t.referenceRole} onChange={(e) => patch(i, { role: e.target.value })} />
            <CvInput value={item.contact ?? ""} maxLength={80} placeholder={t.referenceContact} aria-label={t.referenceContact} onChange={(e) => patch(i, { contact: e.target.value })} />
          </div>
          <div className="cve-row-act">
            <CvMove index={i} count={value.length} onMove={(a, b) => onChange(moveItem(value, a, b))} />
            <CvRowRemove onClick={() => onChange(value.filter((_, idx) => idx !== i))} label={t.removeLabel} />
          </div>
        </div>
      ))}
      {value.length < CV_REFERENCES_MAX ? (
        <div className="cve-acts">
          <button type="button" className="cve-btn-line cve-btn-s" onClick={() => onChange([...value, { name: "", role: "", contact: "" }])}>
            + {t.addReference}
          </button>
        </div>
      ) : null}
    </div>
  );
}
