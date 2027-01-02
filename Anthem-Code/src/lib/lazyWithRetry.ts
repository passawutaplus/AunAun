import { lazy, type ComponentType, type LazyExoticComponent } from "react";

const RELOAD_KEY = "aplus1_chunk_reload";

/**
 * Set once this tab has started a reload to pick up a new build. Until the page goes away, imports cancelled by
 * that reload resolve with undefined, so a lazy loader like `import(…).then((m) => ({ default: m.ReconsentBox }))`
 * throws "undefined is not an object (evaluating 'e.ReconsentBox')" (Sentry JAVASCRIPT-REACT-M). Error boundaries
 * read this to wait for the reload instead of showing (and reporting) a crash.
 */
let reloadPending = false;

export function isReloadPending(): boolean {
  return reloadPending;
}

function reloadForNewBuild() {
  reloadPending = true;
  window.location.reload();
}

/**
 * True when a Vite/SPA deploy left the tab holding a stale chunk URL (404). Vite reports a missing stylesheet of a
 * lazy chunk as "Unable to preload CSS for …" (Sentry JAVASCRIPT-REACT-K, ChatSheet-*.css), so that counts too.
 */
export function isChunkLoadError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS|Loading chunk [\d]+ failed|ChunkLoadError/i.test(
    msg,
  );
}

/**
 * Vite fires `vite:preloadError` when any dynamic import 404s (stale tab after a deploy, e.g. Sentry
 * "Failed to fetch dynamically imported module .../CollabDialog-*.js"). Reload once to pick up the new build.
 */
let optional = 0;
/** Runs imports the page can do without: when one fails, the page stays and the caller deals with it. */
export function withoutChunkReload<T extends readonly Promise<unknown>[]>(start: () => T): T {
  optional++;
  const imports = start();
  void Promise.allSettled(imports).then(() => optional--);
  return imports;
}

export function installChunkReload() {
  // A page that stays up 30 s after loading is healthy: allow one more reload for the next deploy.
  window.setTimeout(() => {
    try {
      sessionStorage.removeItem(RELOAD_KEY);
    } catch {
      /* ignore */
    }
  }, 30_000);
  window.addEventListener("vite:preloadError", (event) => {
    if (optional) return;
    try {
      if (sessionStorage.getItem(RELOAD_KEY)) return; // already reloaded once: let the error surface
      sessionStorage.setItem(RELOAD_KEY, "1");
    } catch {
      return;
    }
    event.preventDefault();
    reloadForNewBuild();
  });
}

/**
 * Like React.lazy, but one hard reload when a chunk 404s after deploy
 * (old index still in memory requesting a deleted hashed asset).
 */
// Same constraint as React.lazy, so components with props fit too.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyWithRetry<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
): LazyExoticComponent<T> {
  return lazy(() => loadChunk(factory));
}

/** The loader behind lazyWithRetry, exported for tests. */
export async function loadChunk<T>(factory: () => Promise<{ default: T }>): Promise<{ default: T }> {
  try {
    const mod = await factory();
    // When installChunkReload cancels Vite's preload error it is already reloading the page, and Vite then
    // resolves the import with undefined. React would read `.default` of it (Sentry JAVASCRIPT-REACT-G),
    // so keep suspending until the reload replaces the page.
    if (!mod) return await new Promise<{ default: T }>(() => {});
    try {
      sessionStorage.removeItem(RELOAD_KEY);
    } catch {
      /* ignore */
    }
    return mod;
  } catch (err) {
    // A loader that maps a named export fails on the cancelled import while the reload is under way: wait for it.
    if (reloadPending) return await new Promise<{ default: T }>(() => {});
    if (isChunkLoadError(err)) {
      try {
        if (!sessionStorage.getItem(RELOAD_KEY)) {
          sessionStorage.setItem(RELOAD_KEY, "1");
          reloadForNewBuild();
          return await new Promise<{ default: T }>(() => {});
        }
      } catch {
        /* fall through */
      }
    }
    throw err;
  }
}
