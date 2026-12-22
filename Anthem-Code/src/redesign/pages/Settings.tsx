import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { checkUsernameAvailability } from "@/hooks/useUsernameAvailability";
import { isNativeApp } from "@/lib/appShell";
import { requestOpenCookiePreferences } from "@/lib/cookieConsent";
import { proxiedImageUrl } from "@/lib/imageProxy";
import { formatDate, useLang } from "@/lib/i18n";
import { t, type TextKey } from "../text/settings";
import LangSwitch from "../shell/LangSwitch";
import ThemeSwitch from "../shell/ThemeSwitch";
import { LOCATION_DETAILS, locationDetailOf, locationPatch, PROFILE_PUBLIC_FIELDS, saveProfileVisibility, type LocationDetail, type ProfilePublicField } from "@/lib/profileVisibility";
import {
  disablePush,
  enablePush,
  getPushState,
  getRecommendationPushes,
  pushBlockedMessage,
  setRecommendationPushes,
  type PushState,
} from "@/lib/pushNotifications";
import {
  isSensitiveActionVerified,
  markSensitiveActionVerified,
  userHasEmailPassword,
  verifyEmailConfirmation,
  verifyUserPassword,
} from "@/lib/sensitiveActionAuth";
import { userFacingError } from "@/lib/userFacingError";
import {
  cancelAccountDeletion,
  changeHandle,
  requestAccountDeletion,
  requestEmailChange,
  resendEmailChange,
  sendPasswordLink,
  setMySetting,
  setVisibilitySwitch,
  setLocationDetail,
  signOutOtherDevices,
  unblockPerson,
} from "@/server/mutations/account";
import {
  DEFAULT_SETTINGS,
  getBlockedPeople,
  getMyAccount,
  getMyDeleteRequest,
  getMySessionCount,
  getMySettings,
  getMyVisibility,
  type MySettings,
} from "@/server/queries/account";
import { exportMyData } from "../lib/exportMyData";
import { SC_LINKS } from "../routes";
import "../styles/fonts.css";
import "../styles/tokens.css";
import "../styles/reset.css";
import "../styles/settings.css";
import { FieldInfo } from "../upload/FieldInfo";
import { infoSteps, type InfoKey } from "../text/settingsInfo";

const TABS = ["Account", "Notifications", "Privacy"] as const;
type Tab = (typeof TABS)[number];

const HANDLE_LOCK_DAYS = 30;
/** "18 ธ.ค. 2569" / "18 Dec 2026" / "2026年12月18日" in the UI language. */
const thDate = (d: Date) => formatDate(d, { day: "numeric", month: "short", year: "numeric" });
const MAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Mock rule: a–z 0–9 . _ and 3–30 characters; reserved and taken names come from the old checker. */
function handleFormatError(h: string): string {
  return /^[a-z0-9._]{3,30}$/.test(h) ? "" : t("handleFormat");
}

const errMessage = (e: unknown) => String((e as { message?: string } | null)?.message ?? "");

/** Short message at the bottom of the page; `bad` = something failed. */
type Say = (text: string, bad?: boolean) => void;

/**
 * Tab from the address: `?tab=` (any case), the push button's `?mute=recommendations`, and the old site's
 * hashes that e-mail footers still use (`/settings#notifications`).
 */
function tabFromUrl(params: URLSearchParams, hash: string): Tab {
  const raw = (params.get("tab") ?? "").toLowerCase();
  const byParam = TABS.find((t) => t.toLowerCase() === raw);
  if (byParam) return byParam;
  if (params.get("mute") === "recommendations") return "Notifications";
  return TABS.find((t) => `#${t.toLowerCase()}` === hash.toLowerCase()) ?? "Account";
}

/**
 * How a sensitive step (delete account, download my data) is confirmed: the password, else the account's e-mail,
 * else — accounts with no e-mail (LINE sign-up) — the @handle.
 */
type ProofKind = "password" | "email" | "handle";

function proofKindOf(hasPassword: boolean, email: string): ProofKind {
  if (hasPassword && email) return "password";
  return email ? "email" : "handle";
}

async function checkProof(kind: ProofKind, typed: string, email: string, handle: string): Promise<void> {
  if (kind === "password") {
    await verifyUserPassword(email, typed);
    return;
  }
  if (kind === "email") {
    verifyEmailConfirmation(email, typed);
    return;
  }
  if (!handle || typed.trim().replace(/^@/, "").toLowerCase() !== handle.toLowerCase()) throw new Error(t("handleMismatch"));
  markSensitiveActionVerified();
}

const proofFallback = (k: ProofKind): string => t(k === "password" ? "wrongPassword" : k === "email" ? "emailMismatch" : "handleMismatch");

function ProofField({ kind, handle, value, error, onChange }: { kind: ProofKind; handle: string; value: string; error: string; onChange: (v: string) => void }) {
  return (
    <label className="st-rl st-proof">
      <span>{kind === "password" ? t("proofPassword") : kind === "email" ? t("proofEmail") : t("proofHandle", { handle })}</span>
      <input
        className="st-inp"
        type={kind === "password" ? "password" : kind === "email" ? "email" : "text"}
        autoComplete={kind === "password" ? "current-password" : "off"}
        autoCapitalize="off"
        spellCheck={false}
        placeholder={kind === "handle" && handle ? `@${handle}` : undefined}
        value={value}
        aria-invalid={!!error || undefined}
        onChange={(e) => onChange(e.target.value)}
      />
      {error ? (
        <span role="alert" data-bad="">
          {error}
        </span>
      ) : null}
    </label>
  );
}

/** `/settings` (mock: Settings.dc.html): Account, Notifications, Privacy. Plan is hidden with the Pro page. */
export default function SettingsPage() {
  const { user, loading } = useAuth();
  if (loading) return <main className="sc-main st-m" aria-busy="true" style={{ minHeight: "70vh" }} />;
  if (!user) return <Navigate to={`${SC_LINKS.login}?redirect=${encodeURIComponent(SC_LINKS.settings)}`} replace />;
  return <SettingsView />;
}

function SettingsView() {
  useLang(); // re-render the whole page (t() reads the saved language) when it changes
  const { user } = useAuth();
  const uid = user!.id;
  const navigate = useNavigate();
  const { hash } = useLocation();
  const [params, setParams] = useSearchParams();
  const tab = tabFromUrl(params, hash);
  const account = useQuery({ queryKey: ["sc-account", uid], queryFn: () => getMyAccount(uid), staleTime: 30_000 });
  const handle = account.data?.username ?? "";

  // Arrived from a hash or `?mute=` link: write the tab into `?tab=`, so it stays when those go away.
  useEffect(() => {
    if (tab === "Account" || params.get("tab")) return;
    const next = new URLSearchParams(params);
    next.set("tab", tab);
    navigate({ search: `?${next}`, hash: "" }, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on arrival
  }, []);

  const [toast, setToast] = useState<{ text: string; bad: boolean } | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const say = useCallback<Say>((text, bad = true) => {
    window.clearTimeout(toastTimer.current);
    setToast({ text, bad });
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  }, []);
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  const goBack = () => {
    if (((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0) navigate(-1);
    else navigate(SC_LINKS.myProfile);
  };

  return (
    <main className="sc-main st-m">
      <div className="st-lay">
        <aside className="st-side" aria-label={t("settingsLabel")}>
          <span aria-hidden="true" className="st-av" style={account.data?.avatar_url ? { backgroundImage: `url(${JSON.stringify(proxiedImageUrl(account.data.avatar_url, 224))})` } : undefined} />
          <h1>{t("settingsTitle")}</h1>
          {handle ? <p>@{handle}</p> : null}
        </aside>

        <div className="st-top">
          <button type="button" className="st-back" aria-label={t("back")} onClick={goBack}>
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#282929" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M19 12H5M11 6l-6 6 6 6" />
            </svg>
          </button>
          <h1>{t("settingsTitle")}</h1>
        </div>

        <section className="st-card" aria-label={t("settingsLabel")}>
          <nav className="st-tabs" aria-label={t("settingsTabs")}>
            {TABS.map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={tab === name}
                onClick={() => {
                  const next = new URLSearchParams(params);
                  if (name === "Account") next.delete("tab");
                  else next.set("tab", name);
                  setParams(next, { replace: true });
                }}
              >
                {t(name === "Account" ? "tabAccount" : name === "Notifications" ? "tabNotifications" : "tabPrivacy")}
              </button>
            ))}
          </nav>
          {tab === "Account" ? <AccountTab key={account.data ? "ready" : "wait"} handle={handle} changedAt={account.data?.username_changed_at ?? null} say={say} /> : null}
          {tab === "Notifications" ? <NotificationsTab say={say} /> : null}
          {tab === "Privacy" ? <PrivacyTab handle={handle} say={say} /> : null}
        </section>
      </div>
      {toast ? (
        <div className="st-toast" role={toast.bad ? "alert" : "status"} data-bad={toast.bad ? "" : undefined}>
          {toast.text}
        </div>
      ) : null}
    </main>
  );
}

/** The (i) beside a row title: the explanation as numbered points in a sheet (owner 2026-12-11). */
function Info({ k, title }: { k: InfoKey; title: string }) {
  return (
    <FieldInfo title={title}>
      <ol className="up-info-steps">
        {infoSteps(k).map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ol>
    </FieldInfo>
  );
}

function Row({
  label,
  sub,
  subBad,
  htmlFor,
  info,
  children,
}: {
  label: string;
  /** Only state now (an error, a count, a link) — explanations go in `info`. */
  sub?: ReactNode;
  subBad?: boolean;
  htmlFor?: string;
  info?: InfoKey;
  children?: ReactNode;
}) {
  const Label = htmlFor ? "label" : "span";
  return (
    <div className="st-row">
      <div className="st-rl">
        <span className="st-rt">
          <Label {...(htmlFor ? { htmlFor } : {})}>
            <b>{label}</b>
          </Label>
          {info ? <Info k={info} title={label} /> : null}
        </span>
        {sub ? <span data-bad={subBad ? "" : undefined}>{sub}</span> : null}
      </div>
      {children}
    </div>
  );
}

function AccountTab({ handle: savedHandle, changedAt, say }: { handle: string; changedAt: string | null; say: Say }) {
  const { user } = useAuth();
  const uid = user!.id;
  const qc = useQueryClient();
  const email = user?.email ?? "";
  const pendingEmail = (user as { new_email?: string } | null)?.new_email ?? "";
  const hasPassword = userHasEmailPassword(user);
  const proofKind = proofKindOf(hasPassword, email);

  const lockEnds = changedAt ? new Date(new Date(changedAt).getTime() + HANDLE_LOCK_DAYS * 86_400_000) : null;
  const locked = !!lockEnds && lockEnds.getTime() > Date.now();

  const [h, setH] = useState(savedHandle);
  const [mail, setMail] = useState(email);
  const [hErr, setHErr] = useState("");
  const [mailErr, setMailErr] = useState("");
  const [saved, setSaved] = useState("");
  const [saving, setSaving] = useState(false);
  const [pwSent, setPwSent] = useState(false);
  const [vSent, setVSent] = useState(false);
  const [outOpen, setOutOpen] = useState(false);
  const [outDone, setOutDone] = useState(false);
  const [delOpen, setDelOpen] = useState(false);
  const [delProof, setDelProof] = useState("");
  const [delErr, setDelErr] = useState("");
  const [busy, setBusy] = useState("");

  const sessions = useQuery({ queryKey: ["sc-sessions", uid], queryFn: getMySessionCount, staleTime: 60_000 });
  const delReq = useQuery({ queryKey: ["sc-delete-request", uid], queryFn: getMyDeleteRequest, staleTime: 30_000 });

  useEffect(() => setMail(email), [email]);

  const hClean = h.trim().replace(/^@/, "").toLowerCase();
  const hFormat = hClean === savedHandle ? "" : handleFormatError(hClean);
  const hShownErr = hFormat || hErr;
  const mailChanged = mail.trim().toLowerCase() !== email.toLowerCase();

  const save = async () => {
    setSaved("");
    setHErr("");
    setMailErr("");
    if (saving) return;
    const wantHandle = !locked && hClean !== savedHandle;
    if (wantHandle && hFormat) return;
    if (mailChanged && !MAIL_RE.test(mail.trim())) {
      setMailErr(t("mailFormat"));
      return;
    }
    if (!wantHandle && !mailChanged) {
      setSaved(t("saved"));
      return;
    }
    setSaving(true);
    const notes: string[] = [];
    try {
      if (wantHandle) {
        const check = await checkUsernameAvailability(hClean, uid);
        if (!check.ok) {
          setHErr(check.reason === "taken" ? t("handleTaken") : check.message);
          return;
        }
        try {
          await changeHandle(uid, hClean);
          notes.push(t("saved"));
          await qc.invalidateQueries({ queryKey: ["sc-account", uid] });
          void qc.invalidateQueries({ queryKey: ["profile", uid] });
        } catch (e) {
          setHErr(errMessage(e).includes("USERNAME_COOLDOWN") ? t("handleDays", { n: HANDLE_LOCK_DAYS }) : errMessage(e).includes("duplicate") ? t("handleTaken") : t("saveFailed"));
          return;
        }
      }
      if (mailChanged) {
        try {
          await requestEmailChange(mail);
          notes.push(t("verifySent"));
        } catch (e) {
          setMailErr(errMessage(e).toLowerCase().includes("already") ? t("mailTaken") : t("mailChangeFailed"));
        }
      }
      setSaved(notes.join(" · "));
    } finally {
      setSaving(false);
    }
  };

  const act = async (key: string, task: () => Promise<void>) => {
    if (busy) return;
    setBusy(key);
    try {
      await task();
    } finally {
      setBusy("");
    }
  };

  const deleteAccount = () =>
    act("del", async () => {
      setDelErr("");
      try {
        await checkProof(proofKind, delProof, email, savedHandle);
      } catch (e) {
        setDelErr(errMessage(e) || proofFallback(proofKind));
        return;
      }
      try {
        await requestAccountDeletion();
        setDelOpen(false);
        setDelProof("");
        await qc.invalidateQueries({ queryKey: ["sc-delete-request", uid] });
      } catch {
        setDelErr(t("requestFailed"));
      }
    });

  const purge = delReq.data?.status === "approved" && delReq.data.scheduled_purge_at ? thDate(new Date(delReq.data.scheduled_purge_at)) : null;

  return (
    <>
      <div>
        <Row label={t("language")} info="language">
          <div className="ls-pair">
            <LangSwitch />
            <ThemeSwitch />
          </div>
        </Row>

        <Row
          label={t("handle")}
          info="handle"
          htmlFor={locked ? undefined : "st-handle"}
          sub={hShownErr || (locked && lockEnds ? t("handleLockUntil", { base: `samecor.com/@${savedHandle}`, date: thDate(lockEnds) }) : `samecor.com/@${locked ? savedHandle : hClean || savedHandle}`)}
          subBad={!!hShownErr}
        >
          {locked ? (
            <span className="st-inp st-inp-lock">@{savedHandle}</span>
          ) : (
            <span className="st-at">
              <span aria-hidden="true">@</span>
              <input
                id="st-handle"
                className="st-inp"
                type="text"
                autoComplete="off"
                spellCheck={false}
                value={h}
                aria-invalid={!!hShownErr || undefined}
                onChange={(e) => {
                  setH(e.target.value.replace(/^@/, "").toLowerCase());
                  setHErr("");
                  setSaved("");
                }}
              />
            </span>
          )}
        </Row>

        <Row label={t("email")} htmlFor="st-mail" sub={mailErr || undefined} subBad={!!mailErr} info="email">
          <input
            id="st-mail"
            className="st-inp"
            type="email"
            autoComplete="email"
            value={mail}
            aria-invalid={!!mailErr || undefined}
            onChange={(e) => {
              setMail(e.target.value);
              setMailErr("");
              setSaved("");
            }}
          />
        </Row>

        {pendingEmail ? (
          <Row label={t("verifyNew")} sub={vSent ? t("verifySentCheck") : t("verifyWaiting", { email: pendingEmail })} subBad={!vSent}>
            <button
              type="button"
              className="st-ln"
              aria-busy={busy === "verify"}
              onClick={() =>
                void act("verify", async () =>
                  resendEmailChange(pendingEmail)
                    .then(() => setVSent(true))
                    .catch(() => say(t("linkFailed"))),
                )
              }
            >
              {t("sendVerify")}
            </button>
          </Row>
        ) : null}

        <Row
          label={t("password")}
          info="password"
          sub={
            !email
              ? t("pwNoEmail")
              : pwSent
                ? hasPassword
                  ? t("pwChangeSent")
                  : t("pwSetSent")
                : hasPassword
                  ? t("pwChangeHint")
                  : t("pwSocial")
          }
        >
          <button
            type="button"
            className="st-ln"
            disabled={!email}
            aria-busy={busy === "pw"}
            onClick={() =>
              void act("pw", async () =>
                sendPasswordLink(email)
                  .then(() => setPwSent(true))
                  .catch(() => say(t("linkFailed"))),
              )
            }
          >
            {hasPassword ? t("pwChange") : t("pwSet")}
          </button>
        </Row>

        <Row
          label={t("devices")}
          info="devices"
          sub={outDone ? t("devicesOut") : sessions.data ? t("devicesN", { n: sessions.data }) : t("thisDevice")}
        >
          <button type="button" className="st-ln" aria-expanded={outOpen} onClick={() => setOutOpen((v) => !v)}>
            {t("devicesOutBtn")}
          </button>
        </Row>
        {outOpen ? (
          <div className="st-confirm">
            <span className="st-rl">
              <b>{t("devicesOutAsk")}</b>
              <span>{t("devicesOutNote")}</span>
            </span>
            <div className="st-confirm-btns">
              <button type="button" className="st-ln" onClick={() => setOutOpen(false)}>
                {t("cancel")}
              </button>
              <button
                type="button"
                className="st-pri"
                aria-busy={busy === "out"}
                onClick={() =>
                  void act("out", async () => {
                    try {
                      await signOutOtherDevices();
                      setOutOpen(false);
                      setOutDone(true);
                    } catch {
                      say(t("devicesOutFailed"));
                    }
                    void qc.invalidateQueries({ queryKey: ["sc-sessions", uid] });
                  })
                }
              >
                {t("signOut")}
              </button>
            </div>
          </div>
        ) : null}
      </div>

      <div className="st-foot">
        {delReq.data ? (
          <span className="st-del-pending">
            {purge ? t("delPurge", { date: purge }) : t("delRequested")}
            <button
              type="button"
              className="st-ln"
              aria-busy={busy === "cancel"}
              onClick={() =>
                void act("cancel", async () => {
                  const cancelled = await cancelAccountDeletion().catch(() => false);
                  if (!cancelled) say(t("delCancelFailed"));
                  await qc.invalidateQueries({ queryKey: ["sc-delete-request", uid] });
                })
              }
            >
              {t("delCancel")}
            </button>
          </span>
        ) : (
          <button type="button" className="st-del" aria-expanded={delOpen} onClick={() => setDelOpen((v) => !v)}>
            {t("delBtn")}
          </button>
        )}
        <div className="st-save">
          <span role="status">{saved}</span>
          <button type="button" className="st-pri" aria-busy={saving} onClick={() => void save()}>
            {t("save")}
          </button>
        </div>
      </div>

      {delOpen && !delReq.data ? (
        <div className="st-confirm st-confirm-del">
          <span className="st-rl">
            <b>{t("delAsk")}</b>
            <span>{t("delNote")}</span>
          </span>
          <ProofField
            kind={proofKind}
            handle={savedHandle}
            value={delProof}
            error={delErr}
            onChange={(v) => {
              setDelProof(v);
              setDelErr("");
            }}
          />
          <div className="st-confirm-btns">
            <button type="button" className="st-ln" onClick={() => setDelOpen(false)}>
              {t("cancel")}
            </button>
            <button type="button" className="st-pri st-pri-red" aria-busy={busy === "del"} disabled={!delProof.trim()} onClick={() => void deleteAccount()}>
              {t("delBtn")}
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}

function Switch({ label, on, disabled, onToggle }: { label: string; on: boolean; disabled?: boolean; onToggle: () => void }) {
  return (
    <button type="button" className="st-sw" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={onToggle}>
      <i />
    </button>
  );
}

type SwitchKey = "chat" | "comment" | "follow" | "event" | "moment" | "weekly";

/**
 * Mock rows. "อีเมลสรุปรายสัปดาห์" = the weekly-digest edge function (Mondays 09:00), off by default like the
 * mock; the row shows once its SQL (20261129120000) has run.
 */
const NOTI_ROWS: Array<[SwitchKey, TextKey, TextKey]> = [
  ["chat", "nChat", "nChatSub"],
  ["comment", "nComment", "nCommentSub"],
  ["follow", "nFollow", "nFollowSub"],
  ["event", "nEvent", "nEventSub"],
  ["moment", "nMoment", "nMomentSub"],
  ["weekly", "nWeekly", "nWeeklySub"],
];

/** Settings shared by the Notifications and Privacy tabs, saved one switch at a time (optimistic). */
function useMySettings() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const key = ["sc-settings", user?.id];
  const q = useQuery({ queryKey: key, queryFn: getMySettings, staleTime: 60_000 });
  const [err, setErr] = useState("");
  const set = async <K extends keyof MySettings>(k: K, v: MySettings[K]) => {
    const before = qc.getQueryData<MySettings & { ready: boolean; weeklyReady: boolean }>(key);
    qc.setQueryData(key, { ...(before ?? { ...DEFAULT_SETTINGS, ready: false, weeklyReady: false }), [k]: v });
    setErr("");
    try {
      await setMySetting(k, v as never);
    } catch {
      qc.setQueryData(key, before);
      setErr(t("saveFailed"));
    }
  };
  return { settings: q.data ?? { ...DEFAULT_SETTINGS, ready: false, weeklyReady: false }, set, err };
}

/** Push on this device (web push, or APNs / FCM inside the store apps — lib/pushNotifications). Old PushNotificationSection. */
function usePushState(say: Say) {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    void getPushState()
      .then((s) => alive && setState(s))
      .catch(() => alive && setState("unsupported"));
    return () => {
      alive = false;
    };
  }, []);

  const set = async (on: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      const next = on ? await enablePush() : await disablePush();
      setState(next);
      if (on && next === "on") say(t("pushOn"), false);
      if (on && next === "denied") say(pushBlockedMessage());
    } catch (e) {
      say(userFacingError(e, t("pushOnFailed")));
    } finally {
      setBusy(false);
    }
  };

  return { state, busy, set };
}

/** Recommendation pushes for the account; the push's own button opens `?mute=recommendations`, which turns them off. */
function useRecommendationPushes(say: Say) {
  const [, setParams] = useSearchParams();
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  const set = async (next: boolean) => {
    setBusy(true);
    try {
      await setRecommendationPushes(next);
      setOn(next);
      say(next ? t("recsOn") : t("recsOff"), false);
    } catch (e) {
      say(userFacingError(e, t("saveFailed2")));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    let alive = true;
    void getRecommendationPushes().then((value) => {
      if (!alive) return;
      setOn(value);
      // The address as it is now (the tab may have been written into it meanwhile).
      const url = new URLSearchParams(window.location.search);
      if (value !== null && url.get("mute") === "recommendations") {
        url.delete("mute");
        setParams(url, { replace: true });
        if (value) void set(false);
      }
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read once on open
  }, []);

  return { on, busy, set };
}

function NotificationsTab({ say }: { say: Say }) {
  const { settings, set, err } = useMySettings();
  const push = usePushState(say);
  const recs = useRecommendationPushes(say);
  const pushShown = push.state === "on" || push.state === "off" || push.state === "denied";
  return (
    <div>
      {pushShown ? (
        <Row
          label={t("pushDevice")}
          sub={push.state === "denied" ? pushBlockedMessage() : undefined}
          info="push"
          subBad={push.state === "denied"}
        >
          <Switch label={t("pushDevice")} on={push.state === "on"} disabled={push.busy || push.state === "denied"} onToggle={() => void push.set(push.state !== "on")} />
        </Row>
      ) : null}
      {pushShown && recs.on !== null ? (
        <Row label={t("recs")} info="recs">
          <Switch label={t("recs")} on={recs.on} disabled={recs.busy} onToggle={() => void recs.set(!recs.on)} />
        </Row>
      ) : null}
      {NOTI_ROWS.filter(([k]) => (k !== "weekly" || settings.weeklyReady) && (k !== "moment" || ("momentReady" in settings && settings.momentReady))).map(([k, label]) => (
        <Row key={k} label={t(label)} info={k}>
          <Switch label={t(label)} on={settings[k]} onToggle={() => void set(k, !settings[k])} />
        </Row>
      ))}
      {err ? (
        <p role="alert" className="st-err">
          {err}
        </p>
      ) : null}
    </div>
  );
}

const GREET_OPTIONS = [
  ["everyone", "everyone"],
  ["following", "following"],
] as const;

/** "ดาวน์โหลดข้อมูลของฉัน" (PDPA): confirmed like the old site (password / e-mail / @handle; skipped for 10 minutes after). */
function useExportMyData(handle: string, say: Say) {
  const { user } = useAuth();
  const email = user?.email ?? "";
  const kind = proofKindOf(userHasEmailPassword(user), email);
  const [open, setOpen] = useState(false);
  const [proof, setProof] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const run = async (withProof: boolean) => {
    if (busy || !user) return;
    setBusy(true);
    setErr("");
    try {
      if (withProof) {
        try {
          await checkProof(kind, proof, email, handle);
        } catch (e) {
          setErr(errMessage(e) || proofFallback(kind));
          return;
        }
      }
      try {
        await exportMyData(user);
        setOpen(false);
        setProof("");
        say(t("downloaded"), false);
      } catch {
        say(t("downloadFailed"));
      }
    } finally {
      setBusy(false);
    }
  };

  const start = () => {
    if (isSensitiveActionVerified()) void run(false);
    else setOpen((v) => !v);
  };

  return { kind, open, setOpen, proof, setProof, err, setErr, busy, start, confirm: () => void run(true) };
}

type VisKey = "creators" | "search" | ProfilePublicField;

/** Words of the profile fields (lib/profileVisibility keeps Thai labels for the old pages). */
const FIELD_LABEL: Record<ProfilePublicField, TextKey> = {
  bio: "fieldBio",
  skills: "fieldSkills",
  location: "fieldLocation",
  socials: "fieldSocials",
  joined: "fieldJoined",
};

function PrivacyTab({ handle, say }: { handle: string; say: Say }) {
  const { user } = useAuth();
  const uid = user!.id;
  const qc = useQueryClient();
  const { settings, set, err } = useMySettings();
  const dl = useExportMyData(handle, say);
  const vis = useQuery({ queryKey: ["sc-visibility", uid], queryFn: () => getMyVisibility(uid), staleTime: 60_000 });
  const blocked = useQuery({ queryKey: ["sc-blocked", uid], queryFn: () => getBlockedPeople(uid), staleTime: 60_000 });
  const [blockOpen, setBlockOpen] = useState(false);
  const [visErr, setVisErr] = useState("");
  const pv = vis.data ?? {};
  // Every key is on unless saved as false (same default as lib/profileVisibility).
  const isOn = (k: VisKey) => pv[k] !== false;

  const locDetail = locationDetailOf(pv);

  const toggleVis = (k: VisKey) => saveVis(k, { [k]: !isOn(k) }, () => setVisibilitySwitch(uid, k, !isOn(k)));
  const pickLocation = (d: LocationDetail) => (d === locDetail ? undefined : saveVis("location", locationPatch(d), () => setLocationDetail(uid, d)));

  const saveVis = async (k: VisKey, patch: Record<string, unknown>, save: () => Promise<void>) => {
    const before = vis.data;
    const next: Record<string, unknown> = { ...(before ?? {}), ...patch };
    qc.setQueryData(["sc-visibility", uid], next);
    setVisErr("");
    try {
      await save();
      if (k === "creators" || k === "search") void qc.invalidateQueries({ queryKey: ["sc-creators"] });
      else {
        // The old site's copy for this browser (its fallback), and the profile pages that read it.
        saveProfileVisibility(uid, Object.fromEntries(PROFILE_PUBLIC_FIELDS.map((f) => [f.key, next[f.key] !== false])) as Record<ProfilePublicField, boolean>);
        void qc.invalidateQueries({ queryKey: ["sc-my-profile", uid] });
        void qc.invalidateQueries({ queryKey: ["sc-profile"] });
        void qc.invalidateQueries({ queryKey: ["profile", uid] });
      }
    } catch {
      qc.setQueryData(["sc-visibility", uid], before);
      setVisErr(t("saveFailed"));
    }
  };

  const unblock = async (id: string) => {
    try {
      await unblockPerson(uid, id);
    } finally {
      void qc.invalidateQueries({ queryKey: ["sc-blocked", uid] });
      void qc.invalidateQueries({ queryKey: ["blocked-user-ids"] });
    }
  };

  const people = blocked.data ?? [];
  return (
    <div>
      <Row label={t("greetWho")} info="greet">
        <div className="st-seg" role="group" aria-label={t("greetWho")}>
          {GREET_OPTIONS.map(([v, label]) => (
            <button key={v} type="button" aria-pressed={settings.greet_from === v} onClick={() => void set("greet_from", v)}>
              {t(label)}
            </button>
          ))}
        </div>
      </Row>
      <Row label={t("showCreators")} info="showCreators">
        <Switch label={t("showCreators")} on={isOn("creators")} onToggle={() => void toggleVis("creators")} />
      </Row>
      <Row label={t("googleFind")} info="googleFind">
        <Switch label={t("googleFind")} on={isOn("search")} onToggle={() => void toggleVis("search")} />
      </Row>
      <Row label={t("blocked")} sub={t(people.length === 1 ? "blockedN1" : "blockedN", { n: people.length })} info="blocked">
        <button type="button" className="st-ln" aria-expanded={blockOpen} disabled={!people.length} onClick={() => setBlockOpen((v) => !v)}>
          {blockOpen ? t("hide") : t("showList")}
        </button>
      </Row>
      {blockOpen
        ? people.map((b) => (
            <div key={b.user_id} className="st-row st-blocked">
              <span className="st-person">
                <span aria-hidden="true" style={b.avatar_url ? { backgroundImage: `url(${JSON.stringify(proxiedImageUrl(b.avatar_url, 72))})` } : undefined} />
                {b.name}
              </span>
              <button type="button" className="st-ln st-ln-sm" onClick={() => void unblock(b.user_id)}>
                {t("unblock")}
              </button>
            </div>
          ))
        : null}
      <Row label={t("exportData")} info="exportData">
        <button type="button" className="st-ln" aria-expanded={dl.open} aria-busy={dl.busy && !dl.open} onClick={dl.start}>
          {t("download")}
        </button>
      </Row>
      {dl.open ? (
        <div className="st-confirm">
          <ProofField
            kind={dl.kind}
            handle={handle}
            value={dl.proof}
            error={dl.err}
            onChange={(v) => {
              dl.setProof(v);
              dl.setErr("");
            }}
          />
          <div className="st-confirm-btns">
            <button type="button" className="st-ln" onClick={() => dl.setOpen(false)}>
              {t("cancel")}
            </button>
            <button type="button" className="st-pri" aria-busy={dl.busy} disabled={!dl.proof.trim()} onClick={dl.confirm}>
              {t("download")}
            </button>
          </div>
        </div>
      ) : null}
      {/* Store app: no "cookie" wording (owner 2026-11-28) — same choices, asked once on first open. */}
      <Row label={isNativeApp() ? t("statsRow") : t("cookies")} info={isNativeApp() ? "stats" : "cookies"}>
        <button type="button" className="st-ln" aria-haspopup="dialog" onClick={() => requestOpenCookiePreferences()}>
          {isNativeApp() ? t("settingsLabel") : t("cookieSettings")}
        </button>
      </Row>

      {/* Old ProfileVisibilitySection: the same public_visibility keys, which the profile pages respect. */}
      <div className="st-group">
        <h2 className="st-h-info">
          {t("whoSees")}
          <Info k="whoSees" title={t("whoSees")} />
        </h2>
        <Link to={handle ? `/@${handle}` : `/u/${uid}`} target="_blank" rel="noopener" className="st-group-ln">
          {t("viewAsOthers")}
        </Link>
      </div>
      {PROFILE_PUBLIC_FIELDS.map((f) => f.key === "location" ? (
        <Row key={f.key} label={t(FIELD_LABEL[f.key])} sub={t(`locSub_${locDetail}`)} subBad={locDetail === "full"}>
          <div className="st-seg" role="group" aria-label={t(FIELD_LABEL[f.key])}>
            {LOCATION_DETAILS.map((d) => (
              <button key={d} type="button" aria-pressed={locDetail === d} onClick={() => void pickLocation(d)}>
                {t(`loc_${d}`)}
              </button>
            ))}
          </div>
        </Row>
      ) : (
        <Row key={f.key} label={t(FIELD_LABEL[f.key])} sub={isOn(f.key) ? t("seenByAll") : t("hidden")}>
          <Switch label={t("showField", { label: t(FIELD_LABEL[f.key]) })} on={isOn(f.key)} onToggle={() => void toggleVis(f.key)} />
        </Row>
      ))}
      {err || visErr ? (
        <p role="alert" className="st-err">
          {err || visErr}
        </p>
      ) : null}
    </div>
  );
}
