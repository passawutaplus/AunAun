import { isNativeApp } from "@/lib/appShell";

/** Set when Explore is pressed on the app intro (shell/AppIntro.tsx). */
export const APP_INTRO_KEY = "sc-app-intro-done";
/** Fired when the intro has gone and the home is on screen. */
export const APP_INTRO_DONE_EVENT = "sc-app-intro-done";

/**
 * Whether the first-open intro shows: in the store app only (owner 2026-12-13, "เฉพาะแอป"), once per install, and not
 * for people already signed in (they had the app before the intro existed). `?intro` shows it anywhere, for checking.
 */
export function shouldShowAppIntro(): boolean {
  try {
    if (new URLSearchParams(window.location.search).has("intro")) return true;
    if (!isNativeApp() || localStorage.getItem(APP_INTRO_KEY)) return false;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) ?? "";
      if (k.startsWith("sb-") && k.endsWith("-auth-token")) {
        localStorage.setItem(APP_INTRO_KEY, "1");
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}
