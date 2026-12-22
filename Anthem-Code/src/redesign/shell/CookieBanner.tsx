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
import { APP_INTRO_DONE_EVENT, shouldShowAppIntro } from "./appIntroGate";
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
  // first open with the intro: wait until Explore has opened the home (owner 2026-12-19)
  const [introOn, setIntroOn] = useState(() => inApp && shouldShowAppIntro());

  // Store app: the answered question fades out instead of vanishing (owner 2026-12-22)
  const [out, setOut] = useState(false);
  const answer = (analytics: boolean) => {
    if (out) return;
    setOut(true);
    window.setTimeout(() => {
      writeCookieConsent({ functional: true, analytics });
      setOut(false);
    }, 260);
  };

  useEffect(() => {
    if (!introOn) return;
    const done = () => setIntroOn(false);
    window.addEventListener(APP_INTRO_DONE_EVENT, done);
    return () => window.removeEventListener(APP_INTRO_DONE_EVENT, done);
  }, [introOn]);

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
        {pending && !prefsOpen && !introOn ? (
          // owner 2026-12-19: a popup in the middle, the home blurred behind it (not a bar over the feed)
          <div className={out ? "ck-wrap ck-pop ck-out" : "ck-wrap ck-pop"}>
            <div className="pv-veil" aria-hidden="true" />
            <section className="ck-box ck-pop-box" role="dialog" aria-modal="true" aria-labelledby="sc-ck-ask">
              <svg className="ck-pop-ic" aria-hidden="true" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2.5a9.5 9.5 0 1 0 9.5 9.5 3.8 3.8 0 0 1-4.8-4.7A3.8 3.8 0 0 1 12 2.5z" />
                <path d="M8.5 8.5v.01M15.5 15.5v.01M12 12v.01M11 16.5v.01M7.5 13.5v.01" strokeWidth="2.2" />
              </svg>
              <h2 id="sc-ck-ask">{t("ckStatsAsk")}</h2>
              <p className="ck-pop-tx">
                {t("ckStatsWhy")}
                <br />
                {t("ckStatsLater")}
                <br />
                <Link to={POLICY} className="ck-ln">
                  {t("ckPolicy")}
                </Link>
              </p>
              <div className="ck-pop-btns">
                {/* the question is only about stats, so the answer changes only stats (functional stays on;
                    Settings › Cookies changes it) — owner 2026-12-19 */}
                <button type="button" className="ck-b" onClick={() => answer(false)}>
                  {t("ckNo")}
                </button>
                <button type="button" className="ck-b ck-b-pri" onClick={() => answer(true)}>
                  {t("ckYes")}
                </button>
              </div>
            </section>
          </div>
        ) : null}
        {prefsOpen ? <CookiePrefs onClose={() => setPrefsOpen(false)} /> : null}
      </>
    );
  }

  return (
    <>
      {pending && !prefsOpen ? (
        <section className="ck-bar" aria-label={t("ckBarLabel")}>
          {/* owner 2026-12-19: same cookie mark as the app question, at the front of the bar (computer) */}
          <svg className="ck-ic-web" aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 2.5a9.5 9.5 0 1 0 9.5 9.5 3.8 3.8 0 0 1-4.8-4.7A3.8 3.8 0 0 1 12 2.5z" />
            <path d="M8.5 8.5v.01M15.5 15.5v.01M12 12v.01M11 16.5v.01M7.5 13.5v.01" strokeWidth="2.2" />
          </svg>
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
