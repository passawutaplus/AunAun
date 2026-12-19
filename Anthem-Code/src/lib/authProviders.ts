import type { OAuthProviderId } from "@/integrations/oauth";

export type ExtraProviderKey = "apple" | "line" | "facebook";
export type ExtraProvider = { key: ExtraProviderKey; id: OAuthProviderId; name: string };

/** Sign-in options beyond Google, in display order. */
export const EXTRA_PROVIDERS: ExtraProvider[] = [
  { key: "apple", id: "apple", name: "Apple" },
  { key: "line", id: "custom:line", name: "LINE" },
  { key: "facebook", id: "facebook", name: "Facebook" },
];

/**
 * Providers taken off every sign-in screen and the linked-accounts list, whatever the env says.
 * Facebook: hidden until the Meta app is published (owner 2026-12-11). Remove the key to bring it back.
 */
export const HIDDEN_PROVIDERS: ReadonlySet<ExtraProviderKey> = new Set<ExtraProviderKey>(["facebook"]);

/**
 * Extra sign-in buttons are off until the provider is set up in Supabase.
 * VITE_AUTH_EXTRA_PROVIDERS="apple,line,facebook" (any subset). "apple" turns on Apple's web
 * sign-in (Services ID + secret in Supabase); the iOS app always uses the native sheet instead.
 */
export function enabledExtraProviders(): ExtraProvider[] {
  const raw = String(import.meta.env.VITE_AUTH_EXTRA_PROVIDERS ?? "");
  const keys = new Set(
    raw
      .split(",")
      .map((k) => k.trim().toLowerCase())
      .filter(Boolean),
  );
  return EXTRA_PROVIDERS.filter((p) => keys.has(p.key) && !HIDDEN_PROVIDERS.has(p.key));
}

/**
 * Sign-in rows in display order: Apple (native sheet in the iOS app, web sign-in elsewhere when
 * enabled), then Google, then the other enabled providers.
 */
export function signInProviders(nativeApple: boolean): { key: "google" | ExtraProviderKey; id: OAuthProviderId; name: string }[] {
  const extras = enabledExtraProviders();
  const apple = nativeApple || extras.some((p) => p.key === "apple") ? EXTRA_PROVIDERS.filter((p) => p.key === "apple") : [];
  return [...apple, { key: "google", id: "google", name: "Google" }, ...extras.filter((p) => p.key !== "apple")];
}

export type SignInProvider = { key: "google" | ExtraProviderKey; id: OAuthProviderId; name: string; enabled: boolean };

/** iPhone, iPad or Mac. No longer gates Apple sign-in (owner 2026-12-19); kept for callers that order buttons. */
export function isAppleDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  return /iPhone|iPad|iPod|Macintosh|Mac OS X/i.test(ua) || (/Mac/i.test(navigator.platform || "") && navigator.maxTouchPoints > 1);
}

/**
 * Every button is always shown so visitors can see every option (owner 2026-11-29), except HIDDEN_PROVIDERS. A button
 * whose provider is not switched on yet (VITE_AUTH_EXTRA_PROVIDERS / the iOS app) is shown with `enabled: false` and
 * only explains itself.
 */
export function allSignInProviders(nativeApple: boolean): SignInProvider[] {
  const on = new Set<string>(["google", ...enabledExtraProviders().map((p) => p.key)]);
  if (nativeApple) on.add("apple");
  const order = (["google", "apple", "line", "facebook"] as SignInProvider["key"][]).filter(
    (key) => key === "google" || !HIDDEN_PROVIDERS.has(key),
  );
  const info = { google: { id: "google", name: "Google" }, ...Object.fromEntries(EXTRA_PROVIDERS.map((p) => [p.key, { id: p.id, name: p.name }])) } as Record<string, { id: OAuthProviderId; name: string }>;
  return order.map((key) => ({ key, id: info[key].id, name: info[key].name, enabled: on.has(key) }));
}

/**
 * Inside the browser of a social app (Facebook, Messenger, Instagram, LINE, TikTok, KakaoTalk). Google refuses
 * sign-in there (403 disallowed_useragent), so its button explains instead of opening Google's error page
 * (2026-12-19, promo posts on Facebook pages). Same list as IN_APP_UA in smart-links.js.
 */
export function isSocialInAppBrowser(ua: string = typeof navigator === "undefined" ? "" : navigator.userAgent || ""): boolean {
  return /FBAN|FBAV|FB_IAB|FBIOS|Instagram|\bLine\/|musical_ly|BytedanceWebview|KAKAOTALK/i.test(ua);
}

/**
 * Where to send this page so it opens outside a social app's browser, or null when there is no known way.
 * - LINE (Android and iPhone): LINE's own `openExternalBrowser=1` query opens the page in the phone's browser.
 * - Android (Facebook, Instagram, TikTok…): an intent:// link opens the same address in Chrome.
 * - iPhone on iOS 17+: `x-safari-https://` asks iOS to open the page in Safari. Some apps ignore it.
 * The page's own path and query are kept, so /admin or /auth?redirect=… come back where they were.
 */
export function externalBrowserUrl(href: string, ua: string): string | null {
  let u: URL;
  try {
    u = new URL(href);
  } catch {
    return null;
  }
  if (u.protocol !== "https:") return null;
  if (/\bLine\//i.test(ua)) {
    u.searchParams.set("openExternalBrowser", "1");
    return u.toString();
  }
  if (/android/i.test(ua)) {
    return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=https;package=com.android.chrome;end`;
  }
  const ios = /(?:iPhone|iPad|iPod).*? OS (\d+)_/i.exec(ua);
  if (ios && Number(ios[1]) >= 17) return `x-safari-${u.toString()}`;
  return null;
}

/**
 * Google refuses sign-in inside social apps' browsers (403 disallowed_useragent). The Google button stays
 * tappable there (owner 2026-12-19: "มันต้องกดเข้าได้ดิ"): a tap opens this same page in the phone's browser,
 * where Google works, and returns the note to show in case the app did not let the page out.
 */
export function openGoogleOutsideInAppBrowser(
  go: (url: string) => void = (url) => {
    window.location.href = url;
  },
): string {
  const url = typeof window === "undefined" ? null : externalBrowserUrl(window.location.href, navigator.userAgent || "");
  if (url) {
    go(url);
    return "Google ไม่ให้ล็อกอินในแอปนี้ เลยเปิดหน้านี้ใน Chrome หรือ Safari ให้แล้ว ล็อกอินด้วย Google ต่อในนั้นได้เลย ถ้าไม่เปิดขึ้นมา ให้กดเมนูของแอป (⋮ หรือ ⋯) แล้วเลือกเปิดในเบราว์เซอร์ หรือใช้ LINE หรืออีเมลแทน";
  }
  return "Google ไม่ให้ล็อกอินในแอปนี้ ให้กดเมนูของแอป (⋮ หรือ ⋯) แล้วเลือกเปิดในเบราว์เซอร์ หรือใช้ LINE หรืออีเมลแทน";
}

/** Friendly note for a button that cannot start a sign-in here, or null when it can. */
export function signInUnavailableNote(p: SignInProvider, nativeApple: boolean): string | null {
  // Apple's web sign-in works in any browser, Android and Windows included, so its button is live everywhere
  // it is switched on (owner 2026-12-19: every sign-in button must be tappable everywhere).
  if (!p.enabled) return isSocialInAppBrowser() ? `เข้าสู่ระบบด้วย ${p.name} เร็วๆ นี้ ตอนนี้ใช้อีเมลไปก่อนได้เลย` : `เข้าสู่ระบบด้วย ${p.name} เร็วๆ นี้ ตอนนี้ใช้ Google หรืออีเมลไปก่อนได้เลย`;
  return null;
}
