import { APP_STORE_URL } from "@/components/AndroidAppBanner";
import { getNativeAppVersion, isIosApp, isWebViewApp } from "@/lib/appShell";

/**
 * Forced update for the store apps (capacitor-shell).
 *
 * The app is a shell around samecor.com, so this check ships with the website: no store build needed.
 * When a new store version is live, raise `minimum` for that platform and deploy. Anyone on an older
 * build then sees UpdateRequiredScreen and cannot use the app until they update.
 *
 * - `minimum`: oldest version still allowed. null = check off for that platform.
 *   Only raise it AFTER the new version is live in the store, or people are sent to update to a
 *   version they cannot get yet.
 * - `latest`: the version on the store, shown on the screen ("Version 1.2.0").
 */
export const APP_UPDATE = {
  ios: { minimum: "1.4.0" as string | null, latest: "1.4.0" },
  android: { minimum: "1.3.0" as string | null, latest: "1.3.0" },
} as const;

export const PLAY_STORE_APP_URL = "https://play.google.com/store/apps/details?id=com.samecor.app";

export type AppPlatform = "ios" | "android";

export type RequiredUpdate = {
  platform: AppPlatform;
  latest: string;
  storeName: "the App Store" | "Google Play";
  storeUrl: string;
};

/** "1.2.0 (5)" → [1, 2, 0]. Null when the text holds no version number. */
export function parseVersion(text: string | null | undefined): number[] | null {
  const match = String(text ?? "").match(/\d+(?:\.\d+)*/);
  return match ? match[0].split(".").map((n) => Number(n)) : null;
}

/** Negative when a < b, 0 when equal, positive when a > b ("1.2" equals "1.2.0"). */
export function compareVersions(a: number[], b: number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/**
 * True when the installed version is older than the minimum. A shell that reports no version is a
 * build from before the version bridge, so it is older than any minimum.
 */
export function isOutdated(installed: string | null, minimum: string | null): boolean {
  const min = parseVersion(minimum);
  if (!min) return false;
  const have = parseVersion(installed);
  return !have || compareVersions(have, min) < 0;
}

/**
 * The update this app must install before it can be used, or null. Only the Capacitor shells
 * (iOS and Android) take part: the website, the PWA and the old Android TWA never see the screen.
 */
export function requiredUpdate(): RequiredUpdate | null {
  if (!isWebViewApp()) return null;
  const platform: AppPlatform = isIosApp() ? "ios" : "android";
  const rule = APP_UPDATE[platform];
  if (!isOutdated(getNativeAppVersion(), rule.minimum)) return null;
  return platform === "ios"
    ? { platform, latest: rule.latest, storeName: "the App Store", storeUrl: APP_STORE_URL }
    : { platform, latest: rule.latest, storeName: "Google Play", storeUrl: PLAY_STORE_APP_URL };
}
