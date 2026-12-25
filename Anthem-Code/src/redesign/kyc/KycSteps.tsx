import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { useMyKycRequests, useSubmitKycVerification } from "@/hooks/useKyc";
import { formatThaiNationalId } from "@/lib/kycIdentity";
import { analyzeKycImageQuality } from "@/lib/kycImageQuality";
import { getKycPdpaAgreementSections, KYC_PDPA_CONSENT_VERSION, maskBankAccount } from "@/lib/kycPdpa";
import { acceptForKycDoc, isAllowedKycFile, prepareKycImage, uploadKycDocument } from "@/lib/kycUpload";
import { listDistrictsForProvince, listPostalCodes, listSubdistrictsForDistrict } from "@/lib/thaiAddressLookup";
import { THAI_PROVINCES } from "@/lib/thaiProvinces";
import GiftHead from "../gift/GiftHead";
import { useBackGuard } from "../lib/useBackGuard";
import { SC_LINKS } from "../routes";
import { THAI_BANKS, tk, type KycTextKey } from "../text/kyc";
import { problemsOf, sameName, STEPS, type DocKey, type KycDoc, type KycDocs, type KycField, type KycForm } from "./kycForm";

const MAX_BYTES = 20 * 1024 * 1024;
const HEADS: [KycTextKey, KycTextKey][] = [
  ["startT", "startNote"],
  ["detailsT", "detailsNote"],
  ["docsT", "docsNote"],
  ["bankT", "bankNote"],
  ["reviewT", "reviewNote"],
];
const withOld = (list: readonly string[], v: string) => (v && !list.includes(v) ? [v, ...list] : [...list]);

/** The five steps. Nothing leaves the browser before "Send for review": an abandoned form leaves no ID card behind. */
export default function KycSteps({ userId, initial, notice }: { userId: string; initial: { form: KycForm; docs: KycDocs }; notice: ReactNode }) {
  const [step, setStep] = useState(0);
  const [f, setF] = useState(initial.form);
  const [docs, setDocs] = useState(initial.docs);
  const [read, setRead] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const top = useRef<HTMLHeadingElement>(null);
  const submit = useSubmitKycVerification();
  const requests = useMyKycRequests();
  const set = (patch: Partial<KycForm>) => setF((v) => ({ ...v, ...patch }));

  const go = (n: number) => {
    setStep(n);
    setTried(false);
    setError("");
  };
  // Back goes one step back; it leaves the page only from the first step.
  const guard = useBackGuard(step > 0, () => { if (!busy) go(step - 1); }, SC_LINKS.myStudio);

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    window.scrollTo(0, 0);
    top.current?.focus({ preventScroll: true });
  }, [step]);
  useEffect(() => {
    if (step === 0) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [step]);

  const problems = problemsOf(step, f, docs);
  const count = Object.keys(problems).length;
  const err = (k: KycField) => (tried && problems[k] ? tk(problems[k]!) : "");

  const next = () => {
    if (busy) return;
    if (count) {
      setTried(true);
      setTimeout(() => document.querySelector<HTMLElement>(".gf-m [aria-invalid='true']")?.focus(), 0);
      return;
    }
    if (step < STEPS - 1) go(step + 1);
    else void send();
  };

  const send = async () => {
    setBusy(true);
    setError("");
    try {
      const documents: { doc_type: DocKey; storage_path: string }[] = [];
      for (const key of ["id_front", "selfie", "bank_book"] as const) {
        const d = docs[key]!;
        const path = d.path ?? (await uploadKycDocument(d.file!, userId, key));
        // Kept, so a second try after a failure does not send the same photo again.
        setDocs((v) => (v[key] === d ? { ...v, [key]: { ...d, path } } : v));
        documents.push({ doc_type: key, storage_path: path });
      }
      const legalName = `${f.given.trim()} ${f.family.trim()}`;
      const checks = (d?: KycDoc) => d?.quality && { passed: d.quality.passed, checks: d.quality.checks.map((c) => ({ id: c.id, pass: c.pass, score: c.score })) };
      await submit.mutateAsync({
        legalName,
        nationalIdNumber: f.nid.replace(/\D/g, ""),
        phone: f.phone.replace(/\D/g, ""),
        contactEmail: f.email.trim(),
        address: { line1: f.line1.trim(), subdistrict: f.subdistrict, district: f.district, province: f.province, postalCode: f.postal },
        bankName: f.bank,
        accountNumber: f.account.replace(/\D/g, ""),
        accountName: f.accountName.trim(),
        dateOfBirth: f.dob,
        pepDeclaration: true,
        sanctionsDeclaration: true,
        documents,
        submissionMeta: {
          submitted_from: "redesign_verify_v1",
          pdpa_consent_version: KYC_PDPA_CONSENT_VERSION,
          given_name: f.given.trim(),
          family_name: f.family.trim(),
          account_name_matched: sameName(f.accountName, legalName),
          pep_status: f.pep,
          pep_edd: f.pep === "yes" ? { position: f.pepPosition.trim(), organization: f.pepOrg.trim(), leftAt: "", relationship: f.pepRelation.trim() } : undefined,
          sanctions_status: "none",
          edd_required: f.pep === "yes",
          quality_checks: { id_front: checks(docs.id_front), selfie: checks(docs.selfie) },
        },
      });
    } catch {
      setError(tk("eSend"));
      setBusy(false);
      // The answer may have been lost after it was saved: then the page turns to "In review".
      void requests.refetch();
    }
  };

  const [head, note] = HEADS[step]!;
  return (
    <>
      <GiftHead title={tk("title")} onBack={() => (step > 0 ? !busy && go(step - 1) : guard.leave())} />
      <div className="ky-bar" role="progressbar" aria-valuemin={1} aria-valuemax={STEPS} aria-valuenow={step + 1} aria-valuetext={tk("stepOf", { n: step + 1, all: STEPS })}>
        {Array.from({ length: STEPS }, (_, i) => <i key={i} data-on={i <= step || undefined} />)}
      </div>
      <header className="ky-top">
        <h2 ref={top} tabIndex={-1}>{tk(head)}</h2>
        <p className="gf-note">{tk(note)}</p>
      </header>
      {step === 0 ? notice : null}

      {step === 0 ? <Start read={read} onRead={() => setRead(true)} consent={f.consent} onConsent={(consent) => set({ consent })} error={err("consent")} /> : null}
      {step === 1 ? <Details f={f} set={set} err={err} /> : null}
      {step === 2 ? (
        <>
          <DocTile kind="id_front" doc={docs.id_front} error={err("id_front")} onDoc={(d) => setDocs((v) => ({ ...v, id_front: d }))} />
          <DocTile kind="selfie" doc={docs.selfie} error={err("selfie")} onDoc={(d) => setDocs((v) => ({ ...v, selfie: d }))} />
        </>
      ) : null}
      {step === 3 ? (
        <>
          <section className="gf-card ky-fields">
            <Pick label={tk("bank")} value={f.bank} options={withOld(THAI_BANKS, f.bank)} error={err("bank")} onChange={(bank) => set({ bank })} />
            <Text label={tk("account")} value={f.account} error={err("account")} inputMode="numeric" onChange={(account) => set({ account })} />
            <Text label={tk("accountName")} value={f.accountName} error={err("accountName")} onChange={(accountName) => set({ accountName })} />
            {f.accountName.trim() && !sameName(f.accountName, `${f.given} ${f.family}`) ? <p className="gf-small">{tk("nameDiffers")}</p> : null}
          </section>
          <DocTile kind="bank_book" doc={docs.bank_book} error={err("bank_book")} onDoc={(d) => setDocs((v) => ({ ...v, bank_book: d }))} />
        </>
      ) : null}
      {step === 4 ? <Review f={f} docs={docs} set={set} err={err} busy={busy} go={go} /> : null}

      <button type="button" className="gf-btn" aria-busy={busy || undefined} onClick={next}>{tk(step === STEPS - 1 ? "send" : "next")}</button>
      <div aria-live="polite">
        {tried && count ? <p className="gf-err">{tk("fix", { n: count })}</p> : null}
        {busy ? <p className="gf-err">{tk("sending")}</p> : null}
        {error ? <p className="gf-err">{error}</p> : null}
      </div>
    </>
  );
}

type Err = (k: KycField) => string;

function Start({ read, onRead, consent, onConsent, error }: { read: boolean; onRead: () => void; consent: boolean; onConsent: (v: boolean) => void; error: string }) {
  const box = useRef<HTMLDivElement>(null);
  const check = () => {
    const el = box.current;
    if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 24) onRead();
  };
  return (
    <>
      <section className="gf-card">
        <h2>{tk("need")}</h2>
        <ol className="ky-need">
          <li>{tk("need1")}</li>
          <li>{tk("need2")}</li>
          <li>{tk("need3")}</li>
        </ol>
        <p className="gf-small">{tk("age")}</p>
      </section>
      <section className="gf-card">
        <h2 id="ky-agr">{tk("agreement")}</h2>
        <p className="gf-small">{tk("readAll")}</p>
        <div ref={box} className="ky-read" role="region" aria-labelledby="ky-agr" tabIndex={0} lang="th" onScroll={check}>
          {getKycPdpaAgreementSections().map((s) => (
            <section key={s.title}>
              <h3>{s.title}</h3>
              {s.paragraphs.map((p) => <p key={p}>{p}</p>)}
            </section>
          ))}
        </div>
        <Tick checked={consent} disabled={!read} error={error} onChange={onConsent}>{tk("consent")}</Tick>
      </section>
    </>
  );
}

function Details({ f, set, err }: { f: KycForm; set: (p: Partial<KycForm>) => void; err: Err }) {
  const districts = useMemo(() => listDistrictsForProvince(f.province), [f.province]);
  const subs = useMemo(() => listSubdistrictsForDistrict(f.province, f.district), [f.province, f.district]);
  return (
    <>
      <section className="gf-card ky-fields">
        <Text label={tk("given")} value={f.given} error={err("given")} onChange={(given) => set({ given })} />
        <Text label={tk("family")} value={f.family} error={err("family")} onChange={(family) => set({ family })} />
        <Text label={tk("nid")} value={f.nid} error={err("nid")} inputMode="numeric" placeholder="0-0000-00000-00-0" onChange={(v) => set({ nid: formatThaiNationalId(v) })} />
        <Text label={tk("dob")} value={f.dob} error={err("dob")} type="date" onChange={(dob) => set({ dob })} />
      </section>
      <section className="gf-card ky-fields">
        <Text label={tk("phone")} value={f.phone} error={err("phone")} type="tel" autoComplete="tel" onChange={(phone) => set({ phone })} />
        <Text label={tk("email")} value={f.email} error={err("email")} type="email" autoComplete="email" onChange={(email) => set({ email })} />
        <p className="gf-small">{tk("contactNote")}</p>
      </section>
      <section className="gf-card ky-fields">
        <div>
          <h2>{tk("addressT")}</h2>
          <p className="gf-small">{tk("addressNote")}</p>
        </div>
        <Text label={tk("line1")} value={f.line1} error={err("line1")} onChange={(line1) => set({ line1 })} />
        <Pick label={tk("province")} value={f.province} options={withOld(THAI_PROVINCES, f.province)} error={err("province")} onChange={(province) => set({ province, district: "", subdistrict: "", postal: "" })} />
        <Pick label={tk("district")} value={f.district} options={withOld(districts, f.district)} disabled={!f.province} error={err("district")} onChange={(district) => set({ district, subdistrict: "", postal: "" })} />
        <Pick
          label={tk("subdistrict")} value={f.subdistrict} options={withOld(subs, f.subdistrict)} disabled={!f.district} error={err("subdistrict")}
          onChange={(subdistrict) => {
            const codes = listPostalCodes(f.province, f.district, subdistrict);
            set({ subdistrict, postal: codes.length === 1 ? codes[0]! : "" });
          }}
        />
        <Text label={tk("postal")} value={f.postal} error={err("postal")} inputMode="numeric" onChange={(v) => set({ postal: v.replace(/\D/g, "").slice(0, 5) })} />
      </section>
    </>
  );
}

function DocTile({ kind, doc, error, onDoc }: { kind: DocKey; doc?: KycDoc; error: string; onDoc: (d: KycDoc) => void }) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState<KycTextKey | null>(null);
  const url = useObjectUrl(doc?.file);
  const isPdf = doc?.file?.type === "application/pdf";

  const pick = async (file: File | undefined) => {
    if (!file || busy) return;
    setBad(null);
    if (!isAllowedKycFile(file, { allowPdf: kind === "bank_book" })) return setBad("eType");
    if (file.size > MAX_BYTES) return setBad("eBig");
    setBusy(true);
    try {
      if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
        onDoc({ file: file.type ? file : new File([file], file.name, { type: "application/pdf" }) });
      } else {
        const ready = await prepareKycImage(file);
        // Only advice: the check guesses from light and edges, a person decides.
        const quality = await analyzeKycImageQuality(ready, kind === "id_front" ? "id_card" : kind).catch(() => undefined);
        onDoc({ file: ready, quality });
      }
    } catch {
      setBad("eType");
    }
    setBusy(false);
  };

  const has = !!(doc?.file || doc?.path);
  const message = bad ? tk(bad) : error;
  return (
    <section className="gf-card ky-doc">
      <div>
        <h2 id={`${id}h`}>{tk(kind)}</h2>
        <p id={`${id}n`} className="gf-small">{tk(`${kind}Hint`)}</p>
      </div>
      <label className="ky-drop" data-bad={message ? true : undefined}>
        <input
          type="file" accept={acceptForKycDoc(kind)} aria-labelledby={`${id}h`} aria-describedby={`${id}n ${id}e`} aria-invalid={!!message || undefined}
          onChange={(e) => {
            void pick(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        {busy ? <span>{tk("checking")}</span> : url && !isPdf ? <img src={url} alt="" /> : has ? <span>{tk(isPdf ? "pdf" : "kept")}</span> : <DocArt kind={kind} />}
        <b>{tk(has ? "change" : "add")}</b>
      </label>
      <div id={`${id}e`} aria-live="polite">
        {message ? <p className="ky-e">{message}</p> : doc?.quality && !doc.quality.passed ? <p className="gf-small">{tk("unclear")}</p> : null}
      </div>
    </section>
  );
}

function useObjectUrl(file: File | undefined) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!file) return setUrl("");
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return url;
}

/** What the photo should look like. */
function DocArt({ kind }: { kind: DocKey }) {
  return (
    <svg aria-hidden="true" width="132" height="88" viewBox="0 0 132 88" fill="none" stroke="#282929" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
      {kind === "id_front" ? (
        <>
          <rect x="16" y="12" width="100" height="64" rx="7" />
          <path d="M28 30h34M28 41h26M28 52h30M28 63h18" />
          <rect x="80" y="28" width="24" height="32" rx="3" fill="#EE3D29" stroke="none" />
        </>
      ) : kind === "selfie" ? (
        <>
          <circle cx="50" cy="32" r="17" />
          <path d="M18 82c2-19 15-27 32-27 10 0 18 3 24 9" />
          <rect x="78" y="30" width="38" height="25" rx="4" fill="#EE3D29" stroke="none" />
          <path d="M98 55v12c0 8-5 12-12 15" />
        </>
      ) : (
        <>
          <path d="M66 18v58M66 18c-10-6-26-7-46-5v58c20-2 36-1 46 5 10-6 26-7 46-5V13c-20-2-36-1-46 5Z" />
          <path d="M30 28h24M30 38h24M78 28h24" />
          <rect x="78" y="38" width="24" height="7" rx="2" fill="#EE3D29" stroke="none" />
        </>
      )}
    </svg>
  );
}

function Review({ f, docs, set, err, busy, go }: { f: KycForm; docs: KycDocs; set: (p: Partial<KycForm>) => void; err: Err; busy: boolean; go: (n: number) => void }) {
  const nid = f.nid.replace(/\D/g, "");
  return (
    <>
      <Block title={tk("detailsT")} busy={busy} onEdit={() => go(1)} lines={[`${f.given} ${f.family}`, `${nid.slice(0, 1)}-xxxx-xxxxx-${nid.slice(10, 12)}-${nid.slice(12)}`, f.phone, f.email, [f.line1, f.subdistrict, f.district, f.province, f.postal].join(" ")]} />
      <section className="gf-card">
        <EditRow title={tk("docsT")} busy={busy} onEdit={() => go(2)} />
        <div className="ky-thumbs">
          {(["id_front", "selfie"] as const).map((k) => <Thumb key={k} kind={k} doc={docs[k]} />)}
        </div>
      </section>
      <section className="gf-card">
        <EditRow title={tk("bankT")} busy={busy} onEdit={() => go(3)} />
        <p className="gf-note">{f.bank} {maskBankAccount(f.account)}</p>
        <p className="gf-note">{f.accountName}</p>
        <div className="ky-thumbs"><Thumb kind="bank_book" doc={docs.bank_book} /></div>
      </section>
      <section className="gf-card ky-fields">
        <h2>{tk("declareT")}</h2>
        <fieldset className="ky-pep">
          <legend>{tk("pepQ")}</legend>
          <div>
            {(["none", "yes"] as const).map((v) => (
              <label key={v} className="ky-opt">
                <input type="radio" name="ky-pep" checked={f.pep === v} aria-invalid={!!err("pep") || undefined} onChange={() => set({ pep: v })} />
                <span>{tk(v === "none" ? "pepNo" : "pepYes")}</span>
              </label>
            ))}
          </div>
          {err("pep") ? <p className="ky-e">{err("pep")}</p> : null}
        </fieldset>
        {f.pep === "yes" ? (
          <>
            <p className="gf-small">{tk("pepMore")}</p>
            <Text label={tk("pepPosition")} value={f.pepPosition} error={err("pepPosition")} onChange={(pepPosition) => set({ pepPosition })} />
            <Text label={tk("pepOrg")} value={f.pepOrg} error={err("pepOrg")} onChange={(pepOrg) => set({ pepOrg })} />
            <Text label={tk("pepRelation")} value={f.pepRelation} error={err("pepRelation")} onChange={(pepRelation) => set({ pepRelation })} />
          </>
        ) : null}
        <Tick checked={f.sanctions} error={err("sanctions")} onChange={(sanctions) => set({ sanctions })}>{tk("sanctions")}</Tick>
        <Tick checked={f.truth} error={err("truth")} onChange={(truth) => set({ truth })}>{tk("truth")}</Tick>
      </section>
    </>
  );
}

function Thumb({ kind, doc }: { kind: DocKey; doc?: KycDoc }) {
  const url = useObjectUrl(doc?.file);
  return (
    <div>
      {url && doc?.file?.type !== "application/pdf" ? <img src={url} alt="" /> : <span>{tk(doc?.file ? "pdf" : "kept")}</span>}
      <p className="gf-small">{tk(kind)}</p>
    </div>
  );
}

function EditRow({ title, busy, onEdit }: { title: string; busy: boolean; onEdit: () => void }) {
  return (
    <div className="ky-row">
      <h2>{title}</h2>
      <button type="button" className="gf-link" disabled={busy} aria-label={`${tk("edit")} ${title}`} onClick={onEdit}>{tk("edit")}</button>
    </div>
  );
}

function Block({ title, lines, busy, onEdit }: { title: string; lines: string[]; busy: boolean; onEdit: () => void }) {
  return (
    <section className="gf-card">
      <EditRow title={title} busy={busy} onEdit={onEdit} />
      {lines.map((l, i) => <p key={i} className="gf-note">{l}</p>)}
    </section>
  );
}

type FieldProps = { label: string; value: string; error: string; onChange: (v: string) => void };

function Text({ label, value, error, onChange, ...rest }: FieldProps & { type?: string; inputMode?: "numeric"; placeholder?: string; autoComplete?: string }) {
  const id = useId();
  return (
    <div className="ky-f">
      <label htmlFor={id}>{label}</label>
      <input id={id} autoComplete="off" {...rest} value={value} aria-invalid={!!error || undefined} aria-describedby={error ? `${id}e` : undefined} onChange={(e) => onChange(e.target.value)} />
      {error ? <p id={`${id}e`} className="ky-e">{error}</p> : null}
    </div>
  );
}

function Pick({ label, value, error, onChange, options, disabled }: FieldProps & { options: string[]; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="ky-f">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} disabled={disabled} aria-invalid={!!error || undefined} aria-describedby={error ? `${id}e` : undefined} onChange={(e) => onChange(e.target.value)}>
        <option value="" disabled>{tk("choose")}</option>
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
      {error ? <p id={`${id}e`} className="ky-e">{error}</p> : null}
    </div>
  );
}

function Tick({ checked, disabled, error, onChange, children }: { checked: boolean; disabled?: boolean; error: string; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <div>
      <label className="ky-tick" data-off={disabled || undefined}>
        <input type="checkbox" checked={checked} disabled={disabled} aria-invalid={!!error || undefined} onChange={(e) => onChange(e.target.checked)} />
        <span>{children}</span>
      </label>
      {error ? <p className="ky-e">{error}</p> : null}
    </div>
  );
}
