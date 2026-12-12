import { useSyncExternalStore } from "react";

/** The new design's light / dark switch (owner 2026-12-12). public/theme-boot.js reads the same key before paint. */
export type ScTheme = "light" | "dark";
const KEY = "samecor-theme";
const EVENT = "samecor-theme-change";

export function getScTheme(): ScTheme {
  try {
    return localStorage.getItem(KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

export function applyScTheme(theme: ScTheme): void {
  const root = document.documentElement;
  if (theme === "dark") root.setAttribute("data-sc-theme", "dark");
  else root.removeAttribute("data-sc-theme");
}

export function setScTheme(theme: ScTheme): void {
  try {
    if (theme === "dark") localStorage.setItem(KEY, "dark");
    else localStorage.removeItem(KEY);
  } catch {
    /* private mode: this visit only */
  }
  applyScTheme(theme);
  window.dispatchEvent(new Event(EVENT));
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
  return useSyncExternalStore(subscribe, getScTheme, () => "light");
}
