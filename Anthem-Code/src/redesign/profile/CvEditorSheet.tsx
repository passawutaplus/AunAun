import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentProps, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AboutDocumentSheet, type CvFit } from "@/components/profile/AboutDocumentPreview";
import { AboutEditLocaleProvider, useAboutEditLocale } from "@/components/profile/AboutEditLocale";
import { Wireframe } from "@/components/profile/CvTemplatePicker";
import { useProfile, useUpdateProfile } from "@/hooks/useProfile";
import { CV_DOC_COPY } from "@/lib/aboutCvCopy";
import {
  CV_SECTION_VIS_KEY,
  cvFormFromProfile,
  cvPreviewProfile,
  cvSectionCount,
  planCvSave,
  type CvFormState,
  type CvSectionId,
} from "@/lib/cvEditorForm";
import { CV_HEADING_FONTS, CV_MILITARY_STATUSES, CV_TEMPLATES, type CvMilitaryStatus, type CvVisibilityKey } from "@/lib/profileCv";
import { profilePublicUrl } from "@/lib/profileRoutes";
import { onEscape } from "../shell/panels";
import { refreshMine } from "../studio/useStudio";
import { CvAddressEditor } from "./cv/CvAddress";
import { CvBirthDate } from "./cv/CvBirthDate";
import { CvLinksEditor } from "./cv/CvLinks";
import { CvAwardList, CvCertificationList, CvEducationList, CvExperienceList, CvLanguageList, CvReferenceList } from "./cv/CvLists";
import { CvPhoto } from "./cv/CvPhoto";
import { CvSkillsEditor, CvToolsEditor } from "./cv/CvSkills";
import { CvBlock, CvChoice, CvField, CvInput, CvSelect, CvShowTick, CvText, CvTick } from "./cv/parts";
import type { CvProfileRow } from "./useAboutCv";
import { tp } from "../text/profile";
import "../styles/cv-sheet.css";

/**
 * Full-screen CV editor in the new look, opened from My Studio › Profile and My Profile › About.
 * Same fields, limits and save as the old editor (lib/cvEditorForm is shared with it); the live
 * A4 preview is the real CV document, kept outside `.sc-app` (see cv-sheet.css).
 */
export default function CvEditorSheet({ uid, onClose }: { uid: string; onClose: () => void }) {
  const qc = useQueryClient();
  const q = useProfile(uid);
  const row = (q.data as CvProfileRow | null | undefined) ?? null;
  const backRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    backRef.current = document.activeElement as HTMLElement | null;
    const html = document.documentElement;
    const before = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      html.style.overflow = before;
      const back = backRef.current;
      if (back?.isConnected) back.focus();
    };
  }, []);

  // Profile, My Profile and My Studio read their own copies of the row.
  const close = () => {
    refreshMine(qc, uid);
    onClose();
  };

  // Esc while loading / on the error note closes; the form handles its own Esc (asks first if changed).
  useEffect(() => (row ? undefined : onEscape(onClose)), [row, onClose]);

  return createPortal(
    <div className="cve-host" role="dialog" aria-modal="true" aria-label={tp("acEdit")}>
      {row ? (
        <AboutEditLocaleProvider>
          <CvForm uid={uid} profile={row} onDone={close} />
        </AboutEditLocaleProvider>
      ) : (
        <div className="sc-app cve-scope">
          {q.isPending ? (
            <p className="cve-note" aria-busy="true">
              {tp("ceOpening")}
            </p>
          ) : (
            <div className="cve-note" role="alert">
              <p>{tp("acLoadFail")}</p>
              <div className="cve-acts">
                <button type="button" className="cve-btn-ink cve-btn-s" onClick={() => void q.refetch()}>
                  {tp("acRetry")}
                </button>
                <button type="button" className="cve-btn-line cve-btn-s" autoFocus onClick={onClose}>
                  {tp("ceClose")}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>,
    document.body,
  );
}

const GROUPS: { id: "design" | "profile" | "work" | "background"; items: CvSectionId[] }[] = [
  { id: "design", items: ["layout"] },
  { id: "profile", items: ["identity", "contact", "details"] },
  { id: "work", items: ["skills", "experience"] },
  { id: "background", items: ["education", "certification", "awards", "languages", "references"] },
];
const SECTIONS = GROUPS.flatMap((g) => g.items);

const FONT_SAMPLE: Record<(typeof CV_HEADING_FONTS)[number], { family: string; weight: number }> = {
  poppins: { family: '"Poppins", sans-serif', weight: 600 },
  ibm: { family: '"IBM Plex Sans", sans-serif', weight: 600 },
  agrandir: { family: '"Agrandir Wide", sans-serif', weight: 400 },
};

const XIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);
const EyeIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

function CvForm({ uid, profile, onDone }: { uid: string; profile: CvProfileRow; onDone: () => void }) {
  const { t, lang, setLang } = useAboutEditLocale();
  const save = useUpdateProfile(uid);
  const [form, setForm] = useState<CvFormState>(() => cvFormFromProfile(profile));
  const [baseline, setBaseline] = useState(() => JSON.stringify(cvFormFromProfile(profile)));
  const [section, setSection] = useState<CvSectionId>("identity");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [fit, setFit] = useState<CvFit>({ scale: 1, overflow: false });
  const cardRef = useRef<HTMLDivElement>(null);
  const wide = useWide();

  useEffect(() => {
    const next = cvFormFromProfile(profile);
    setForm(next);
    setBaseline(JSON.stringify(next));
  }, [profile]);

  const dirty = useMemo(() => JSON.stringify(form) !== baseline, [form, baseline]);

  // The browser's own "leave site?" prompt while there are unsaved edits.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const update = <K extends keyof CvFormState>(k: K, v: CvFormState[K]) => setForm((f) => ({ ...f, [k]: v }));
  const vis = (key: CvVisibilityKey) => ({
    on: form.visibility[key],
    set: (on: boolean) => setForm((f) => ({ ...f, visibility: { ...f.visibility, [key]: on } })),
  });

  // Another section starts at its top, under the sticky bar (phones: the pill row stays in view).
  const go = (id: CvSectionId) => {
    setSection(id);
    const main = cardRef.current?.closest(".cve-main");
    const host = main?.closest(".cve-host");
    if (!main || !host) return;
    const bar = host.querySelector<HTMLElement>(".cve-bar")?.offsetHeight ?? 0;
    const top = main.getBoundingClientRect().top - host.getBoundingClientRect().top + host.scrollTop - bar - 8;
    if (host.scrollTop > top) host.scrollTo({ top: Math.max(0, top) });
    const strip = main.querySelector<HTMLElement>(".cve-strip");
    const pill = strip?.querySelector<HTMLElement>(`[data-id="${id}"]`);
    if (strip && pill && strip.offsetParent) {
      strip.scrollTo({ left: Math.max(0, pill.offsetLeft - strip.offsetLeft - 12), behavior: "smooth" });
    }
  };

  const cancel = () => {
    if (dirty && !window.confirm(t.discardConfirm)) return;
    onDone();
  };

  const submit = async (exitAfter: boolean) => {
    const plan = planCvSave(form, profile, t, true);
    if (plan.error) {
      go(plan.error.section);
      toast.error(plan.error.message);
      return;
    }
    try {
      await save.mutateAsync(plan.patch);
      setBaseline(JSON.stringify(form));
      toast.success(exitAfter ? t.saved : t.savedStay);
      if (exitAfter) onDone();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : t.saveFailed);
    }
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || e.nativeEvent.isComposing) return;
    // CropBox and the preview box close themselves first.
    if ((e.target as Element | null)?.closest?.(".crp-veil, .cve-pvb, .cvf-pop")) return;
    if (previewOpen) return;
    e.stopPropagation();
    cancel();
  };

  const deferred = useDeferredValue(form);
  const docProps: ComponentProps<typeof AboutDocumentSheet> = {
    profile: cvPreviewProfile(deferred, profile),
    experience: deferred.experience,
    skills: deferred.skills,
    socialLinks: deferred.socialLinks,
    profileUrl: profilePublicUrl({ user_id: uid, username: profile.username ?? null }),
    forceShowApplicationContact: true,
    onFit: (next) => setFit((p) => (p.scale === next.scale && p.overflow === next.overflow ? p : next)),
  };

  const groupLabel = { design: t.groupDesign, profile: t.groupProfile, work: t.groupWork, background: t.groupBackground } as const;
  const listVisKey = CV_SECTION_VIS_KEY[section];
  const busy = save.isPending;

  const langSeg = (
    <div className="cve-seg" role="group" aria-label={t.langSwitch}>
      {(["th", "en"] as const).map((id) => (
        <button key={id} type="button" aria-pressed={lang === id} onClick={() => setLang(id)}>
          {id.toUpperCase()}
        </button>
      ))}
    </div>
  );

  const panel = (id: CvSectionId, children: ReactNode, note?: string) => (
    <div className="cve-panel" hidden={section !== id}>
      {note ? <p className="cve-card-note">{note}</p> : null}
      {children}
    </div>
  );

  return (
    <div className="cve-in" onKeyDown={onKey}>
      <div className="sc-app cve-scope cve-bar">
        <div className="cve-bar-in">
          <button type="button" className="cve-x" onClick={cancel} aria-label={t.cancel}>
            <XIcon />
          </button>
          <div className="cve-ttl">
            <h2>{t.pageTitle}</h2>
            <p>{t.pageHint}</p>
          </div>
          <div className="cve-bar-end">
            {dirty ? (
              <span role="status" className="cve-dirty">
                {t.unsaved}
              </span>
            ) : null}
            {langSeg}
            <button type="button" className="cve-x cve-pv-btn" onClick={() => setPreviewOpen(true)} aria-label={t.previewButton} title={t.previewButton}>
              <EyeIcon />
            </button>
            <button type="button" className="cve-btn-ink" aria-busy={busy || undefined} disabled={busy} onClick={() => void submit(true)}>
              {busy ? t.saving : t.saveAndBack}
            </button>
          </div>
        </div>
      </div>

      <div className="cve-lay">
        <div className="sc-app cve-scope cve-main">
          <nav className="cve-nav" aria-label={t.pageTitle}>
            {GROUPS.map((g) => (
              <div key={g.id} className="cve-nav-g">
                <span>{groupLabel[g.id]}</span>
                {g.items.map((id) => {
                  const n = cvSectionCount(id, form);
                  return (
                    <button key={id} type="button" aria-current={section === id ? "true" : undefined} onClick={() => go(id)}>
                      <span>{t[id]}</span>
                      {n != null ? <em>{n}</em> : null}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>

          <div className="cve-strip" role="group" aria-label={t.pageTitle}>
            {SECTIONS.map((id) => {
              const n = cvSectionCount(id, form);
              return (
                <button key={id} type="button" data-id={id} className={section === id ? "cve-pill cve-pill-on" : "cve-pill"} aria-current={section === id ? "true" : undefined} onClick={() => go(id)}>
                  {t[id]}
                  {n != null ? <em>{n}</em> : null}
                </button>
              );
            })}
          </div>

          <div ref={cardRef} className="cve-card">
            <div className="cve-card-hd">
              <h2>{t[section]}</h2>
              {listVisKey ? (
                <CvShowTick
                  vis={vis(listVisKey)}
                  note={!form.visibility[listVisKey] && (cvSectionCount(section, form) ?? 0) > 0 ? t.notOnCvYet : undefined}
                />
              ) : null}
            </div>

            {panel(
              "layout",
              <>
                <CvBlock title={t.layoutTitle}>
                  <div className="cve-tpls" role="radiogroup" aria-label={t.layoutTitle}>
                    {CV_TEMPLATES.map((id) => (
                      <button key={id} type="button" role="radio" aria-checked={form.cvTemplate === id} className="cve-tpl" onClick={() => update("cvTemplate", id)}>
                        <span className="cve-tpl-pic">
                          <Wireframe template={id} />
                        </span>
                        <b>{t.templateNames[id]}</b>
                        <span>{t.templateNotes[id]}</span>
                      </button>
                    ))}
                  </div>
                  <p className="cve-hint">{t.layoutHint}</p>
                </CvBlock>
                <CvBlock title={t.headingFontTitle}>
                  <div className="cve-fonts" role="radiogroup" aria-label={t.headingFontTitle}>
                    {CV_HEADING_FONTS.map((id) => (
                      <button key={id} type="button" role="radio" aria-checked={form.cvHeadingFont === id} className="cve-font" onClick={() => update("cvHeadingFont", id)}>
                        <span aria-hidden="true" style={{ fontFamily: FONT_SAMPLE[id].family, fontWeight: FONT_SAMPLE[id].weight }}>
                          Experience
                        </span>
                        <small>{t.headingFontNames[id]}</small>
                      </button>
                    ))}
                  </div>
                  <p className="cve-hint">{t.headingFontHint}</p>
                </CvBlock>
                <CvBlock title={t.cvLangTitle}>
                  <CvChoice
                    label={t.cvLangTitle}
                    options={[
                      { id: "en", label: "English" },
                      { id: "th", label: "ไทย" }, // i18n-ok: language name in its own script (CV document language)
                    ]}
                    value={form.docLang}
                    onChange={(v) => v && update("docLang", v)}
                  />
                  <p className="cve-hint">{t.cvLangHint}</p>
                </CvBlock>
              </>,
            )}

            {panel(
              "identity",
              <>
                <CvBlock title={t.photo}>
                  <CvPhoto
                    userId={uid}
                    cvPhotoUrl={form.cvPhotoUrl}
                    avatarUrl={profile.avatar_url}
                    displayName={profile.display_name}
                    username={profile.username}
                    onChange={(url) => update("cvPhotoUrl", url)}
                  />
                  <CvTick checked={form.cvShowPhoto} onChange={(v) => update("cvShowPhoto", v)} sub={t.photoShowOnCvHint}>
                    {t.photoShowOnCv}
                  </CvTick>
                </CvBlock>
                <CvBlock title={t.name}>
                  <div className="cve-two">
                    <CvText label={t.firstName} value={form.firstName} onChange={(v) => update("firstName", v)} maxLength={40} placeholder={t.firstName} />
                    <CvText label={t.lastName} value={form.lastName} onChange={(v) => update("lastName", v)} maxLength={40} placeholder={t.lastName} />
                  </div>
                  <p className="cve-hint">{t.nameHint}</p>
                  <CvText label={t.nameEn} value={form.nameEn} onChange={(v) => update("nameEn", v)} maxLength={80} placeholder={t.nameEnPh} hint={t.nameEnHint} />
                </CvBlock>
                <CvBlock title={t.desiredPosition}>
                  <CvInput aria-label={t.desiredPosition} value={form.desiredRole} onChange={(e) => update("desiredRole", e.target.value)} maxLength={60} placeholder={t.desiredPositionPh} />
                </CvBlock>
                <CvBlock title={t.addressUi.title} vis={vis("location")}>
                  <p className="cve-hint">{t.addressUi.hint}</p>
                  <CvAddressEditor idPrefix="cve-address" value={form.profileAddress} onChange={(v) => update("profileAddress", v)} copy={t.addressUi} />
                  <CvTick checked={form.addressDetail === "full"} onChange={(v) => update("addressDetail", v ? "full" : "short")} sub={t.addressFullHint}>
                    {t.addressFull}
                  </CvTick>
                </CvBlock>
                <CvBlock title={t.aboutMe} aside={`${form.about.length}/500`} vis={vis("about")}>
                  <textarea
                    className="cve-inp"
                    aria-label={t.aboutMe}
                    value={form.about}
                    onChange={(e) => update("about", e.target.value)}
                    rows={4}
                    maxLength={500}
                    placeholder={t.aboutMePh}
                  />
                  <p className="cve-hint">{t.aboutMeHint}</p>
                </CvBlock>
              </>,
            )}

            {panel(
              "contact",
              <>
                <div className="cve-blk">
                  <div className="cve-three cve-contact">
                    <CvBlock title={t.email} vis={vis("contactEmail")} filled={!!form.contactEmail.trim()}>
                      <CvInput aria-label={t.email} inputMode="email" value={form.contactEmail} onChange={(e) => update("contactEmail", e.target.value)} maxLength={120} placeholder="name@email.com" />
                    </CvBlock>
                    <CvBlock title={t.line} vis={vis("contactLine")} filled={!!form.contactLine.trim()}>
                      <CvInput aria-label={t.line} value={form.contactLine} onChange={(e) => update("contactLine", e.target.value)} maxLength={50} placeholder="LINE ID" />
                    </CvBlock>
                    <CvBlock title={t.phone} vis={vis("contactPhone")} filled={!!form.contactPhone.trim()}>
                      <CvInput aria-label={t.phone} type="tel" inputMode="tel" value={form.contactPhone} onChange={(e) => update("contactPhone", e.target.value)} maxLength={16} placeholder="0812345678" />
                    </CvBlock>
                  </div>
                  <p className="cve-hint">{t.contactHint}</p>
                </div>
                <CvBlock title={t.portfolio} vis={vis("portfolio")}>
                  <CvInput aria-label={t.portfolio} value={form.portfolioUrl} onChange={(e) => update("portfolioUrl", e.target.value)} placeholder={t.portfolioPh} />
                  <p className="cve-hint">{t.portfolioHint}</p>
                </CvBlock>
                <CvBlock title={t.website} vis={vis("website")}>
                  <CvInput aria-label={t.website} type="url" value={form.website} onChange={(e) => update("website", e.target.value)} placeholder="https://..." />
                </CvBlock>
                <CvBlock title={t.socials} vis={vis("socials")}>
                  <CvLinksEditor value={form.socialLinks} onChange={(v) => update("socialLinks", v)} />
                </CvBlock>
              </>,
            )}

            {panel(
              "details",
              <>
                <CvBlock title={t.birthDate} vis={vis("birthDate")} filled={!!form.birthDate}>
                  <CvBirthDate
                    value={form.birthDate}
                    onChange={(v) => update("birthDate", v)}
                    lang={lang}
                    labels={{ day: t.birthDay, month: t.monthPh, year: t.birthYearPh, invalid: t.birthDateInvalid }}
                  />
                </CvBlock>
                <CvBlock title={t.nationality} vis={vis("nationality")} filled={!!form.nationality.trim()}>
                  <CvInput aria-label={t.nationality} value={form.nationality} maxLength={40} onChange={(e) => update("nationality", e.target.value)} placeholder={t.nationalityPh} />
                </CvBlock>
                <CvBlock title={t.military} vis={vis("military")} filled={!!form.military}>
                  <CvField label={t.military}>
                    {(id) => (
                      <CvSelect
                        id={id}
                        value={form.military ?? ""}
                        data-empty={form.military ? undefined : ""}
                        onChange={(e) => update("military", (e.target.value || null) as CvMilitaryStatus | null)}
                      >
                        <option value="">{t.militaryNone}</option>
                        {CV_MILITARY_STATUSES.map((m) => (
                          <option key={m} value={m}>
                            {CV_DOC_COPY[lang].military[m]}
                          </option>
                        ))}
                      </CvSelect>
                    )}
                  </CvField>
                </CvBlock>
              </>,
              t.detailsHint,
            )}

            {panel(
              "skills",
              <>
                <CvBlock title={t.skills} vis={vis("skills")}>
                  <p className="cve-hint">{t.skillsHint}</p>
                  <CvSkillsEditor value={form.skills} onChange={(v) => update("skills", v)} />
                </CvBlock>
                <CvBlock title={t.software} vis={vis("software")}>
                  <p className="cve-hint">{t.softwareHint}</p>
                  <CvToolsEditor value={form.cvTools} onChange={(v) => update("cvTools", v)} />
                </CvBlock>
              </>,
            )}

            {panel("experience", <CvExperienceList value={form.experience} onChange={(v) => update("experience", v)} />)}
            {panel("education", <CvEducationList value={form.education} onChange={(v) => update("education", v)} />)}
            {panel("certification", <CvCertificationList value={form.certifications} onChange={(v) => update("certifications", v)} />)}
            {panel("awards", <CvAwardList value={form.awards} onChange={(v) => update("awards", v)} />)}
            {panel("languages", <CvLanguageList value={form.cvLanguages} onChange={(v) => update("cvLanguages", v)} />)}
            {panel("references", <CvReferenceList value={form.references} onChange={(v) => update("references", v)} />)}

            <div className="cve-foot">
              <div className="cve-foot-lang">{langSeg}</div>
              <button type="button" className="cve-btn-ink" aria-busy={busy || undefined} disabled={busy} onClick={() => void submit(false)}>
                {busy ? t.saving : t.save}
              </button>
            </div>
          </div>
        </div>

        {wide ? (
          <aside className="cve-pvx" aria-label={t.livePreview}>
            <p className="cve-pvx-lbl">{t.livePreview}</p>
            <CvA4 {...docProps} />
            <FitNote fit={fit} />
          </aside>
        ) : null}
      </div>

      {previewOpen && !wide ? <PreviewBox docProps={docProps} fit={fit} onClose={() => setPreviewOpen(false)} /> : null}
    </div>
  );
}

/** Room for the preview column (matches the 1279px rule in cv-sheet.css). */
function useWide() {
  const query = "(min-width: 1280px)";
  const [wide, setWide] = useState(() => typeof window !== "undefined" && window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return wide;
}

/** A4 at 96 dpi, laid out at full size and scaled to the column so the preview is exact. */
function CvA4(props: ComponentProps<typeof AboutDocumentSheet>) {
  const host = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  useLayoutEffect(() => {
    const el = host.current;
    if (!el) return;
    const measure = () => setScale(Math.min(1, el.clientWidth / 794));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={host} className="cve-a4" style={{ height: 1123 * scale }}>
      <div style={{ transform: `scale(${scale})` }}>
        <AboutDocumentSheet {...props} />
      </div>
    </div>
  );
}

/** Says when auto-fit shrank the CV, or when even the smallest step runs past one page. */
function FitNote({ fit }: { fit: CvFit }) {
  const { t } = useAboutEditLocale();
  if (!fit.overflow && fit.scale >= 1) return null;
  return (
    <p role="status" className="cve-fit" data-over={fit.overflow ? "" : undefined}>
      {fit.overflow ? t.fitOverflow : t.fitShrunk(Math.round(fit.scale * 100))}
    </p>
  );
}

/** The preview on its own (no room for the column): A4 as wide as fits, never taller than the screen. */
function PreviewBox({ docProps, fit, onClose }: { docProps: ComponentProps<typeof AboutDocumentSheet>; fit: CvFit; onClose: () => void }) {
  const { t } = useAboutEditLocale();
  const xRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    xRef.current?.focus();
    return () => {
      if (back?.isConnected) back.focus();
    };
  }, []);
  return (
    <div
      className="cve-pvb"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <div aria-hidden="true" className="cve-pvb-hit" onClick={onClose} />
      <div className="cve-pvb-box" role="dialog" aria-modal="true" aria-labelledby="cve-pvb-h">
        <div className="cve-pvb-hd">
          <h2 id="cve-pvb-h">{t.livePreview}</h2>
          <button ref={xRef} type="button" className="cve-pvb-x" onClick={onClose} aria-label={t.cancel}>
            <XIcon />
          </button>
        </div>
        <div style={{ width: "min(794px, calc(100vw - 48px), calc((100dvh - 140px) * 0.707))" }}>
          <CvA4 {...docProps} />
        </div>
        <FitNote fit={fit} />
      </div>
    </div>
  );
}
