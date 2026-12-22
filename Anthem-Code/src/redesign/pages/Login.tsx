import { useEffect, useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { safeRelativePath } from "@/lib/oauthRedirect";
import {
  AuthFlowError,
  openRecoveryLink,
  resendSignupCode,
  sendPasswordReset,
  setNewPassword,
  signInWithEmail,
  signUpWithEmail,
  verifySignupCode,
} from "@/server/mutations/auth";
import { SC_LINKS } from "../routes";
import { useLang } from "@/lib/i18n";
import { ta, type AuthKey } from "../text/auth";
import { AgreeNote, AuthBox, CheckIcon, ClockIcon, MailIcon, NewPasswordFields, PasswordInput, Rich, SsoButtons } from "../auth/AuthBox";
import { useResendTimer } from "../auth/useResendTimer";
import "../styles/fonts.css";
import "../styles/tokens.css";
import "../styles/reset.css";

type Mode = "login" | "signup" | "verify" | "forgot" | "sent" | "checking" | "reset" | "resetDone" | "expired";

/** Heading (English) and line (Thai) of every step, from the mock; "verify" asks for the code (owner 2026-11-28). */
const HEAD: Record<Mode, [AuthKey, AuthKey]> = {
  login: ["hLoginT", "hLogin"],
  signup: ["hSignupT", "hSignup"],
  verify: ["hVerifyT", "hVerify"],
  forgot: ["hForgotT", "hForgot"],
  sent: ["hSentT", "hSent"],
  checking: ["hResetT", "hChecking"],
  reset: ["hResetT", "hReset"],
  resetDone: ["hResetDoneT", "hResetDone"],
  expired: ["hExpiredT", "hExpired"],
};

const MAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CODE_LEN = 6;

const errorText = (e: unknown): string => {
  const kind = e instanceof AuthFlowError ? e.kind : "other";
  if (kind === "bad_login") return ta("eBadLogin");
  if (kind === "rate_limited") return ta("eRate");
  if (kind === "email_taken") return ta("eTaken");
  if (kind === "bad_code") return ta("eBadCode");
  if (kind === "weak_password") return ta("eWeak");
  if (kind === "same_password") return ta("eSame");
  return ta("eOther");
};

/** `/auth` (login, ?tab=signup), `/auth/forgot`, `/reset-password` (link from the e-mail). */
export default function LoginPage() {
  useLang(); // re-render when the language changes (ta() reads the saved language)
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const redirect = safeRelativePath(params.get("redirect"), SC_LINKS.home);
  const onReset = pathname.startsWith("/reset-password");

  const [mode, setMode] = useState<Mode>(() =>
    onReset ? "checking" : pathname.startsWith("/auth/forgot") ? "forgot" : params.get("tab") === "signup" ? "signup" : "login",
  );
  const [mail, setMail] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [code, setCode] = useState("");
  const [eye, setEye] = useState(false);
  const [tried, setTried] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const resend = useResendTimer(60);

  useEffect(() => {
    if (!onReset) return;
    let live = true;
    void openRecoveryLink().then((ok) => {
      if (live) setMode(ok ? "reset" : "expired");
    });
    return () => {
      live = false;
    };
  }, [onReset]);

  const go = (m: Mode) => {
    setMode(m);
    setTried(false);
    setErr("");
    setPw("");
    setPw2("");
  };

  const close = () => {
    if (((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0) navigate(-1);
    else navigate(SC_LINKS.home, { replace: true });
  };

  // Signed in (also right after the code, Google, LINE or Apple): leave for where the visitor was going.
  // The welcome step (name + CATEGORY) shows over the page for new accounts (shell).
  if (!loading && user && !["checking", "reset", "resetDone", "expired"].includes(mode)) return <Navigate to={redirect} replace />;

  const mailOk = MAIL_RE.test(mail.trim());
  const mailBad = tried && !mailOk;
  const mailErr = !mail.trim() ? ta("mailMissing") : ta("mailFormat");

  const run = async (task: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setErr("");
    try {
      await task();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const tryLogin = () => {
    setTried(true);
    if (!mailOk || !pw) return;
    void run(() => signInWithEmail(mail, pw));
  };

  const trySignup = () => {
    setTried(true);
    if (!mailOk || pw.length < 8) return;
    void run(async () => {
      const { signedIn } = await signUpWithEmail(mail, pw);
      if (!signedIn) {
        setCode("");
        resend.start();
        go("verify");
      }
    });
  };

  const tryCode = (value: string) => {
    if (value.length < CODE_LEN) return;
    void run(() => verifySignupCode(mail, value)).then(() => setCode(""));
  };

  const sendReset = () => {
    setTried(true);
    if (!mailOk) return;
    void run(async () => {
      await sendPasswordReset(mail);
      resend.start();
      go("sent");
    });
  };

  const tryReset = () => {
    setTried(true);
    if (pw.length < 8 || pw !== pw2) return;
    void run(async () => {
      await setNewPassword(pw);
      go("resetDone");
    });
  };

  const [heading, sub] = HEAD[mode].map((k) => ta(k));
  const mailField = (id: string, onEnter: () => void) => (
    <div className="lg-field">
      <label className="lg-pfl" htmlFor={id} data-bad={mailBad ? "" : undefined}>
        {ta("lEmail")}
      </label>
      <input
        id={id}
        className="lg-pf"
        type="email"
        autoComplete="email"
        placeholder="you@email.com"
        value={mail}
        aria-invalid={mailBad || undefined}
        onChange={(e) => setMail(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") onEnter();
        }}
      />
    </div>
  );
  const errLine = (text: string) =>
    text ? (
      <p role="alert" className="lg-err">
        {text}
      </p>
    ) : null;
  const mainBtn = (label: string, onClick: () => void) => (
    <button type="button" className="lg-main" aria-busy={busy} onClick={onClick}>
      {label}
    </button>
  );
  const resendLink = (label: string, action: () => Promise<void>) => (
    <p className="lg-foot">
      {ta("noMail")}{" "}
      <button
        type="button"
        className="lg-ln"
        disabled={resend.left > 0}
        onClick={() =>
          void run(async () => {
            await action();
            resend.start();
          })
        }
      >
        {resend.left > 0 ? ta("verifyDisclaimer", { label, n: resend.left }) : label}
      </button>
    </p>
  );
  const backToLogin = (
    <p className="lg-foot">
      <button type="button" className="lg-ln" onClick={() => go("login")}>
        {ta("backToLogin")}
      </button>
    </p>
  );
  const pwLen = (value: string) => (value.length && value.length < 8 ? "" : undefined);

  return (
    <main className="sc-main lg-page">
      <AuthBox heading={heading} sub={sub} onClose={close}>
        {mode === "login" ? (
          <>
            <SsoButtons verb="Continue" redirectTo={redirect} onError={setErr} />
            <div className="lg-col">
              {mailField("lg-mail", tryLogin)}
              <div className="lg-field">
                <span className="lg-lab-row">
                  <label className="lg-pfl" htmlFor="lg-pw" data-bad={tried && !pw ? "" : undefined}>
                    {ta("lPassword")}
                  </label>
                  <button type="button" className="lg-ln lg-ln-quiet" onClick={() => go("forgot")}>
                    {ta("forgotPw")}
                  </button>
                </span>
                <PasswordInput id="lg-pw" value={pw} onChange={setPw} onEnter={tryLogin} autoComplete="current-password" show={eye} onToggle={() => setEye((v) => !v)} invalid={tried && !pw} />
              </div>
              {errLine(tried && !mailOk ? mailErr : tried && !pw ? ta("pwMissing") : err)}
              {mainBtn(ta("logIn"), tryLogin)}
            </div>
            <p className="lg-foot">
              {ta("noAccount")}{" "}
              <button type="button" className="lg-ln" onClick={() => go("signup")}>
                {ta("signUp")}
              </button>
            </p>
            {/* Google / LINE / Apple here also opens a new account, so the terms are shown before it (owner 2026-12-22). */}
            <p className="lg-note">
              <AgreeNote go />
            </p>
          </>
        ) : null}

        {mode === "signup" ? (
          <>
            <SsoButtons verb="Sign up" redirectTo={redirect} onError={setErr} />
            <div className="lg-col">
              {mailField("lg-smail", trySignup)}
              <div className="lg-field">
                <span className="lg-lab-row">
                  <label className="lg-pfl" htmlFor="lg-spw" data-bad={tried && pw.length < 8 ? "" : undefined}>
                    {ta("lPassword")}
                  </label>
                  <span className="lg-hint" data-bad={pwLen(pw)} data-ok={pw.length >= 8 ? "" : undefined}>
                    {ta("min8")}
                  </span>
                </span>
                <PasswordInput id="lg-spw" value={pw} onChange={setPw} onEnter={trySignup} autoComplete="new-password" show={eye} onToggle={() => setEye((v) => !v)} invalid={tried && pw.length < 8} />
              </div>
              {errLine(tried && !mailOk ? mailErr : tried && pw.length < 8 ? ta("pwMin8") : err)}
              {mainBtn(ta("createAccount"), trySignup)}
            </div>
            <p className="lg-foot">
              {ta("haveAccount")}{" "}
              <button type="button" className="lg-ln" onClick={() => go("login")}>
                {ta("logIn")}
              </button>
            </p>
            <p className="lg-note">
              <AgreeNote />
            </p>
          </>
        ) : null}

        {mode === "verify" ? (
          <>
            <div role="status" className="lg-status">
              <MailIcon />
              <span>
                <Rich text={ta("codeSent")} slots={{ mail: <b>{mail.trim()}</b> }} />
              </span>
            </div>
            <div className="lg-col">
              <div className="lg-field">
                <label className="lg-pfl" htmlFor="lg-code">
                  {ta("lCode")}
                </label>
                <input
                  id="lg-code"
                  className="lg-pf lg-code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={CODE_LEN}
                  value={code}
                  aria-invalid={!!err || undefined}
                  onChange={(e) => {
                    const v = e.target.value.replace(/\D/g, "").slice(0, CODE_LEN);
                    setCode(v);
                    if (v.length === CODE_LEN) tryCode(v);
                  }}
                  autoFocus
                />
              </div>
              {errLine(err)}
              {mainBtn(ta("confirm"), () => tryCode(code))}
            </div>
            {resendLink(ta("resend"), () => resendSignupCode(mail))}
            <p className="lg-foot">
              <button type="button" className="lg-ln" onClick={() => go("signup")}>
                {ta("editMail")}
              </button>
            </p>
          </>
        ) : null}

        {mode === "forgot" ? (
          <>
            <div className="lg-col">
              {mailField("lg-fmail", sendReset)}
              {errLine(tried && !mailOk ? mailErr : err)}
              {mainBtn(ta("sendReset"), sendReset)}
            </div>
            {backToLogin}
          </>
        ) : null}

        {mode === "sent" ? (
          <>
            <div role="status" className="lg-status">
              <MailIcon />
              <span>
                <Rich text={ta("ifAccount")} slots={{ mail: <b>{mail.trim()}</b> }} />
                <br />
                {ta("resetNote")}
              </span>
            </div>
            {errLine(err)}
            {mainBtn(ta("backLogin2"), () => go("login"))}
            {resendLink(ta("resend"), () => sendPasswordReset(mail))}
          </>
        ) : null}

        {mode === "checking" ? <div className="lg-status" aria-busy="true" style={{ minHeight: 96 }} /> : null}

        {mode === "reset" ? (
          <div className="lg-col">
            <NewPasswordFields pw={pw} pw2={pw2} onPw={setPw} onPw2={setPw2} show={eye} onToggle={() => setEye((v) => !v)} tried={tried} onEnter={tryReset} />
            {errLine(tried && pw.length < 8 ? ta("pwMin8") : tried && pw !== pw2 ? ta("pwDiffer") : err)}
            {mainBtn(ta("setNewPw"), tryReset)}
          </div>
        ) : null}

        {mode === "resetDone" ? (
          <>
            <div role="status" className="lg-status">
              <CheckIcon />
              <span>{ta("otherOut")}</span>
            </div>
            {mainBtn(ta("getStarted"), () => navigate(SC_LINKS.home, { replace: true }))}
          </>
        ) : null}

        {mode === "expired" ? (
          <>
            <div role="alert" className="lg-status">
              <ClockIcon />
              <span>{ta("askNewLink")}</span>
            </div>
            {mainBtn(ta("sendNewLink"), () => go("forgot"))}
            {backToLogin}
          </>
        ) : null}
      </AuthBox>
    </main>
  );
}
