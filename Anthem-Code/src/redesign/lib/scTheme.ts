import { useSyncExternalStore } from "react";

/**
 * The new design's theme switch (owner 2026-12-12): Light / Dark / System (System added 2026-12-13).
 * Nothing saved = Light. public/theme-boot.js reads the same key before paint.
 */
export type ScTheme = "light" | "dark" | "system";
const KEY = "samecor-theme";
const EVENT = "samecor-theme-change";
const DARK_QUERY = "(prefers-color-scheme: dark)";

export function getScTheme(): ScTheme {
  try {
    const v = localStorage.getItem(KEY);
    return v === "dark" || v === "system" ? v : "light";
  } catch {
    return "light";
  }
}

function systemIsDark(): boolean {
  try {
    return window.matchMedia(DARK_QUERY).matches;
  } catch {
    return false;
  }
}

export function applyScTheme(theme: ScTheme): void {
  const root = document.documentElement;
  const dark = theme === "dark" || (theme === "system" && systemIsDark());
  if (dark) root.setAttribute("data-sc-theme", "dark");
  else root.removeAttribute("data-sc-theme");
}

export function setScTheme(theme: ScTheme): void {
  try {
    if (theme === "light") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, theme);
  } catch {
    /* private mode: this visit only */
  }
  applyScTheme(theme);
  window.dispatchEvent(new Event(EVENT));
}

/** With "System", follow the phone/computer when it switches between light and dark. */
let systemWatch = false;
export function watchSystemTheme(): void {
  if (systemWatch || typeof window === "undefined" || !window.matchMedia) return;
  systemWatch = true;
  const mq = window.matchMedia(DARK_QUERY);
  const onChange = () => {
    if (getScTheme() === "system") applyScTheme("system");
  };
  if (mq.addEventListener) mq.addEventListener("change", onChange);
  else mq.addListener(onChange);
}

const subscribe = (cb: () => void) => {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
};

export function useScTheme(): ScTheme {
  watchSystemTheme();
  return useSyncExternalStore(subscribe, getScTheme, () => "light");
}
