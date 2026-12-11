import { useEffect, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { providerName, useReauthForm, type ReauthRequest } from "@/components/legal/SensitiveActionReauthDialog";
import { useLang } from "@/lib/i18n";
import { ta } from "../text/auth";
import "../styles/shell-popups.css";

/** "Confirm it's you" before a sensitive action, on pages of the new design (the old SensitiveActionReauthDialog's job). */
export function ReauthBox({ request, onClose }: { request: ReauthRequest | null; onClose: () => void }) {
  useLang(); // re-render when the language changes (ta() reads the saved language)
  const {
    user,
    open,
    hasPassword,
    password,
    setPassword,
    emailConfirm,
    setEmailConfirm,
    showPass,
    setShowPass,
    busy,
    error,
    cancel,
    confirm,
  } = useReauthForm(request, onClose);

  useEffect(() => {
    if (!open) return;
    const k = (ev: KeyboardEvent) => {
      if (ev.key === "Escape" && !busy) cancel();
    };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [open, busy, cancel]);

  if (!open) return null;

  const onEnter = (e: ReactKeyboardEvent) => {
    if (e.key === "Enter") void confirm();
  };

  return (
    <div className="sc-pop" data-top="">
      <div aria-hidden="true" className="sc-pop-hit" onClick={busy ? undefined : cancel} />
      <div className="sc-pop-box" role="dialog" aria-modal="true" aria-labelledby="sc-ra-h" aria-describedby="sc-ra-p">
        <h2 id="sc-ra-h">{ta("reauthTitle")}</h2>
        <p id="sc-ra-p" className="sc-pop-sub">
          {request?.reason ?? ta("reauthText")}
        </p>
        {hasPassword ? (
          <div className="sc-pop-field">
            <label htmlFor="sc-ra-pass">{ta("reauthPassword")}</label>
            <div className="sc-pop-pw">
              <input
                id="sc-ra-pass"
                className="sc-pop-in"
                type={showPass ? "text" : "password"}
                autoComplete="current-password"
                autoFocus
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={onEnter}
              />
              <button
                type="button"
                className="sc-pop-eye"
                aria-label={showPass ? ta("hidePw") : ta("showPw")}
                aria-pressed={showPass}
                onClick={() => setShowPass((s) => !s)}
              >
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8A8A87" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
                  <circle cx="12" cy="12" r="2.5" />
                  {showPass ? null : <path d="M4 4l16 16" />}
                </svg>
              </button>
            </div>
            <p className="sc-pop-note">{user?.email}</p>
          </div>
        ) : !user?.email ? (
          <p className="sc-pop-sub">{ta("reauthSocial", { provider: providerName(user) })}</p>
        ) : (
          <div className="sc-pop-field">
            <label htmlFor="sc-ra-email">{ta("reauthTypeMail")}</label>
            <input
              id="sc-ra-email"
              className="sc-pop-in"
              type="email"
              autoComplete="email"
              autoFocus
              value={emailConfirm}
              placeholder={user.email}
              onChange={(e) => setEmailConfirm(e.target.value)}
              onKeyDown={onEnter}
            />
            <p className="sc-pop-note">{ta("reauthSocialMail", { provider: providerName(user) })}</p>
          </div>
        )}
        {error ? (
          <p className="sc-pop-err" role="alert">
            {error}
          </p>
        ) : null}
        <div className="sc-pop-row">
          <button type="button" className="sc-pop-line" onClick={cancel} disabled={busy}>
            {ta("cancel")}
          </button>
          <button
            type="button"
            className="sc-pop-ink"
            onClick={() => void confirm()}
            disabled={busy}
            aria-busy={busy || undefined}
            autoFocus={!user?.email}
          >
            {ta("confirm")}
          </button>
        </div>
      </div>
    </div>
  );
}
