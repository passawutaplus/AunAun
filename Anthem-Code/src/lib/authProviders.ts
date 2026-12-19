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

/** Apple's web sign-in works on iPhone, iPad and Mac only; Windows/Android visitors get a note instead (owner 2026-11-29). */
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

/** Friendly note for a button that cannot start a sign-in here, or null when it can. */
export function signInUnavailableNote(p: SignInProvider, nativeApple: boolean): string | null {
  if (p.key === "google" && isSocialInAppBrowser()) {
    return "Google ไม่ให้เข้าสู่ระบบในแอป Facebook, IG หรือ LINE กด ⋯ มุมขวาบนแล้วเลือกเปิดในเบราว์เซอร์ (Safari หรือ Chrome) หรือใช้ LINE หรืออีเมลแทนได้เลย";
  }
  if (p.key === "apple" && !nativeApple && !isAppleDevice()) return "เข้าสู่ระบบด้วย Apple ใช้ได้เฉพาะ iPhone, iPad และ Mac เท่านั้น ลองใช้ Google, LINE หรืออีเมลแทนได้";
  if (!p.enabled) return isSocialInAppBrowser() ? `เข้าสู่ระบบด้วย ${p.name} เร็วๆ นี้ ตอนนี้ใช้อีเมลไปก่อนได้เลย` : `เข้าสู่ระบบด้วย ${p.name} เร็วๆ นี้ ตอนนี้ใช้ Google หรืออีเมลไปก่อนได้เลย`;
  return null;
}
