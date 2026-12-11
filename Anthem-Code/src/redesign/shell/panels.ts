import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { tr } from "@/lib/i18n";
import { SHELL } from "../text/shell";

/**
 * Store app header (owner 2026-11-28): the shell's bell (count + notification panel; log in when signed out),
 * for Main's header bar to place right after its search button.
 */
export const AppBellContext = createContext<ReactNode>(null);

/** Where the search was opened from: the home page's own button, or the header on every other page. */
export type SearchFrom = "main" | "header";

/** What a "ทักทาย" button or the chat icon asks the shell to open (mock ChatDock: greet-signal / big-signal / open-signal). */
export type OpenChatOpts = {
  /** Person to chat with: their existing 1:1 room, or a new one. */
  otherId?: string;
  roomId?: string;
  /** Greeting from a work: its card ("ทักจากงาน") sits on top of the small chat window. */
  work?: { id: string; title: string; cover: string } | null;
  /** The big chat popup (the whole chat page over the page) instead of the small window. */
  big?: boolean;
};

/** Popups owned by the shell that a page can open (mock: ChatDock + Main). */
export type ShellPanels = {
  openSearch: (opener: HTMLElement | null, from: SearchFrom) => void;
  /** The "+" chooser: Showcase or Event. */
  openNew: (opener: HTMLElement | null) => void;
  /** Event Calendar (Event page "Calendar", home Event tab "Full Calendar"). */
  openCalendar: (opener: HTMLElement | null) => void;
  /**
   * Chat: phones (≤600px) and pages without ChatDock go to `/chat/<room>`; larger screens open the room in the
   * small chat window (or the big popup with `big`). Rejects with a Thai message when the room cannot be opened.
   */
  openChat: (opts: OpenChatOpts, opener?: HTMLElement | null) => Promise<void>;
};

/**
 * The shell registers its `openChat` here, so a work open over the page (rendered outside the shell's tree,
 * see BackgroundAwareRoutes in App.tsx) still reaches ChatDock.
 */
let chatHost: ShellPanels["openChat"] | null = null;
export function setChatHost(fn: ShellPanels["openChat"] | null) {
  chatHost = fn;
}

/**
 * Phone website (owner 2026-12-11): the home page's search lives in the header next to Log In and opens the same
 * full-screen search as the store app (main/AppSearch, colour search inside). The home page registers its opener
 * here; `openHomeSearch` returns false when no home page is mounted.
 */
let homeSearchHost: ((el: HTMLButtonElement) => void) | null = null;
export function setHomeSearchHost(fn: ((el: HTMLButtonElement) => void) | null) {
  homeSearchHost = fn;
}
export function openHomeSearch(el: HTMLButtonElement): boolean {
  if (!homeSearchHost) return false;
  homeSearchHost(el);
  return true;
}

export const ShellPanelsContext = createContext<ShellPanels>({
  openSearch: () => undefined,
  openNew: () => undefined,
  openCalendar: () => undefined,
  openChat: (opts, opener) => (chatHost ? chatHost(opts, opener) : Promise.reject(new Error(tr(SHELL.openChatFailed)))),
});

export const useShellPanels = () => useContext(ShellPanelsContext);

/**
 * "ทักทาย" on a profile, a creator card, Following, My Studio: opens the chat; when that fails the reason shows
 * for a moment (`error`, rendered by the page as a `role="status"` pill, class `cd-say`).
 */
export function useGreet() {
  const { openChat } = useShellPanels();
  const [error, setError] = useState("");
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const greet = useCallback(
    (opts: OpenChatOpts, opener?: HTMLElement | null) => {
      openChat(opts, opener).catch((e: unknown) => {
        window.clearTimeout(timer.current);
        setError(e instanceof Error && e.message ? e.message : tr(SHELL.openChatFailed));
        timer.current = window.setTimeout(() => setError(""), 2600);
      });
    },
    [openChat],
  );
  return { greet, error };
}

/**
 * Esc closes one layer at a time. These two answer "is a layer above/beside me open?" for the page-wide
 * (document) Esc handlers: the big chat popup is on top, then the work overlay, then the small chat window.
 * (Esc inside the small chat stops at the chat itself — see ChatDock.)
 */
export const workOverlayOpen = () => document.documentElement.classList.contains("sc-wk-open");
export const bigChatOpen = () => document.querySelector(".ch-emb") !== null;

/**
 * Esc closes every popup (design rule A7.3: veil, ×, Esc), one layer at a time: an Esc already handled by
 * something inside (a menu that closed, marked with preventDefault) or ending a Thai/IME composition is left alone.
 */
export function onEscape(handler: () => void) {
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape" && !e.defaultPrevented && !e.isComposing) handler();
  };
  document.addEventListener("keydown", onKey);
  return () => document.removeEventListener("keydown", onKey);
}

/*
 * R18 · Back closes the popup first (Android Back button, iOS edge swipe, the browser's Back), like the apps people
 * know, instead of leaving the page (QA C14). While a layer is open it owns one extra history entry with the same
 * URL; Back pops it and closes only the top layer. Closing from the UI (×, veil, Esc) takes the entry off again,
 * unless a link already moved on to another page.
 */
type BackLayer = { close: () => void; popped: boolean };
const backLayers: BackLayer[] = [];
let ownBacks = 0;
let backListening = false;

function listenBack() {
  if (backListening || typeof window === "undefined") return;
  backListening = true;
  window.addEventListener("popstate", () => {
    if (ownBacks > 0) {
      ownBacks -= 1;
      return;
    }
    const top = backLayers.pop();
    if (!top) return;
    top.popped = true;
    top.close();
  });
}

export function useBackCloses(open: boolean, close: () => void) {
  const closeRef = useRef(close);
  useLayoutEffect(() => {
    closeRef.current = close;
  });
  useEffect(() => {
    if (!open) return;
    listenBack();
    const layer: BackLayer = { close: () => closeRef.current(), popped: false };
    let pushed = false;
    // A tick later, so React's dev double-mount (StrictMode) does not push and pop an entry.
    const t = window.setTimeout(() => {
      window.history.pushState({ ...(window.history.state ?? {}), scLayer: backLayers.length + 1 }, "");
      backLayers.push(layer);
      pushed = true;
    }, 0);
    return () => {
      window.clearTimeout(t);
      const i = backLayers.indexOf(layer);
      if (i >= 0) backLayers.splice(i, 1);
      if (pushed && !layer.popped && window.history.state?.scLayer) {
        ownBacks += 1;
        window.history.back();
      }
    };
  }, [open]);
}
