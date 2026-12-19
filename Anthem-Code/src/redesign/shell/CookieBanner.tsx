import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  acceptAllCookies,
  acceptEssentialOnly,
  clearNonEssentialStorage,
  COOKIE_CONSENT_CHANGED_EVENT,
  COOKIE_PREFERENCES_OPEN_EVENT,
  hasConsentBannerPending,
  readCookieConsent,
  writeCookieConsent,
  type CookieConsentPreferences,
} from "@/lib/cookieConsent";
import { isNativeApp } from "@/lib/appShell";
import { shouldShowAppIntro } from "./appIntroGate";
import { onEscape } from "./panels";
import "../styles/cookie.css";
import { useT } from "@/lib/i18n";
import { SHELL } from "../text/shell";

const POLICY = "/legal/cookies";

/**
 * Cookie consent on the new design's pages (PDPA). Same stored choice as the old banner (lib/cookieConsent:
 * `anthem-cookie-consent`), so a choice made on either site counts on both. Settings → "ตั้งค่าคุกกี้" reopens
 * the choices through `requestOpenCookiePreferences()` (the old site's event).
 */
export default function CookieBanner() {
  const t = useT(SHELL);
  const [pending, setPending] = useState(() => hasConsentBannerPending());
  const [prefsOpen, setPrefsOpen] = useState(false);
  const inApp = isNativeApp();
  // first open with the intro: the intro asks after its last slide (owner 2026-12-19), so no bar under it
  const [introAsks] = useState(() => inApp && shouldShowAppIntro());

  useEffect(() => {
    const sync = () => setPending(hasConsentBannerPending());
    const openPrefs = () => setPrefsOpen(true);
    window.addEventListener(COOKIE_CONSENT_CHANGED_EVENT, sync);
    window.addEventListener(COOKIE_PREFERENCES_OPEN_EVENT, openPrefs);
    return () => {
      window.removeEventListener(COOKIE_CONSENT_CHANGED_EVENT, sync);
      window.removeEventListener(COOKIE_PREFERENCES_OPEN_EVENT, openPrefs);
    };
  }, []);

  // Store app (owner 2026-11-28): no cookie bar — one plain question on first open, same stored choice.
  if (inApp) {
    return (
      <>
        {pending && !prefsOpen && !introAsks ? (
          <section className="ck-bar ck-app" aria-label={t("ckStatsLabel")}>
            <div className="ck-row">
              <p className="ck-tx">
                <b>{t("ckStatsAsk")}</b>
                <br />
                {t("ckStatsWhy")}{" "}
                <Link to={POLICY} className="ck-ln">
                  {t("ckPolicy")}
                </Link>
              </p>
              <svg className="ck-ic" aria-hidden="true" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#282929" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2.5a9.5 9.5 0 1 0 9.5 9.5 3.8 3.8 0 0 1-4.8-4.7A3.8 3.8 0 0 1 12 2.5z" />
                <path d="M8.5 8.5v.01M15.5 15.5v.01M12 12v.01M11 16.5v.01M7.5 13.5v.01" strokeWidth="2.2" />
              </svg>
            </div>
            <div className="ck-btns">
              <button type="button" className="ck-b" onClick={() => acceptEssentialOnly()}>
                {t("ckNo")}
              </button>
              <button type="button" className="ck-b ck-b-pri" onClick={() => acceptAllCookies()}>
                {t("ckYes")}
              </button>
            </div>
          </section>
        ) : null}
        {prefsOpen ? <CookiePrefs onClose={() => setPrefsOpen(false)} /> : null}
      </>
    );
  }

  return (
    <>
      {pending && !prefsOpen ? (
        <section className="ck-bar" aria-label={t("ckBarLabel")}>
          <p className="ck-tx">
            {t("ckBarText")}{" "}
            <Link to={POLICY} className="ck-ln">
              {t("ckPolicy")}
            </Link>
          </p>
          <div className="ck-btns">
            <button type="button" className="ck-b ck-b-ln" onClick={() => setPrefsOpen(true)}>
              {t("ckSettings")}
            </button>
            <button type="button" className="ck-b" onClick={() => acceptEssentialOnly()}>
              {t("ckEssential")}
            </button>
            <button type="button" className="ck-b ck-b-pri" onClick={() => acceptAllCookies()}>
              {t("ckAcceptAll")}
            </button>
          </div>
        </section>
      ) : null}
      {prefsOpen ? <CookiePrefs onClose={() => setPrefsOpen(false)} /> : null}
    </>
  );
}

const ROWS: Array<["functional" | "analytics", keyof typeof SHELL, keyof typeof SHELL]> = [
  ["functional", "ckFunctional", "ckFunctionalDesc"],
  ["analytics", "ckAnalytics", "ckAnalyticsDesc"],
];

function CookiePrefs({ onClose }: { onClose: () => void }) {
  const t = useT(SHELL);
  const boxRef = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(typeof document === "undefined" ? null : (document.activeElement as HTMLElement | null));
  const saved = readCookieConsent();
  const [on, setOn] = useState({ functional: saved?.functional ?? true, analytics: saved?.analytics ?? false });

  const close = () => {
    onClose();
    opener.current?.focus?.();
  };

  useEffect(() => {
    boxRef.current?.querySelector<HTMLElement>("[role='switch']:not(:disabled)")?.focus();
  }, []);

  useEffect(() => onEscape(close));

  const persist = (fn: () => CookieConsentPreferences) => {
    const next = fn();
    if (!next.functional || !next.analytics) clearNonEssentialStorage();
    close();
  };

  return (
    <div className="ck-wrap">
      <div className="pv-veil" aria-hidden="true" onClick={close} />
      <div ref={boxRef} className="ck-box" role="dialog" aria-modal="true" aria-labelledby="sc-ck-h">
        <div className="ck-hd">
          <h2 id="sc-ck-h">{t("ckTitle")}</h2>
          <button type="button" className="ck-x" aria-label={t("close")} onClick={close}>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#282929" strokeWidth="1.5" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <div className="ck-rows">
          <div className="ck-row">
            <span className="ck-rl">
              <b>{t("ckNecessary")}</b>
              <span>{t("ckNecessaryDesc")}</span>
            </span>
            <button type="button" className="ck-sw" role="switch" aria-checked="true" aria-label={t("ckNecessary")} disabled>
              <i />
            </button>
          </div>
          {ROWS.map(([k, label, sub]) => (
            <div key={k} className="ck-row">
              <span className="ck-rl">
                <b>{t(label)}</b>
                <span>{t(sub)}</span>
              </span>
              <button
                type="button"
                className="ck-sw"
                role="switch"
                aria-checked={on[k]}
                aria-label={t(label)}
                onClick={() => setOn((v) => ({ ...v, [k]: !v[k] }))}
              >
                <i />
              </button>
            </div>
          ))}
        </div>
        <p className="ck-more">
          <Link to={POLICY} className="ck-ln" onClick={() => onClose()}>
            {t("ckReadPolicy")}
          </Link>
        </p>
        <div className="ck-btns">
          <button type="button" className="ck-b" onClick={() => persist(acceptAllCookies)}>
            {t("ckAcceptAll")}
          </button>
          <button type="button" className="ck-b ck-b-pri" onClick={() => persist(() => writeCookieConsent(on))}>
            {t("save")}
          </button>
        </div>
      </div>
    </div>
  );
}
