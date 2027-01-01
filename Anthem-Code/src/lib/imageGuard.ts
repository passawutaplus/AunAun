/**
 * Layer 1 of artwork download protection (owner decision 2027-01-01): make the quick ways of saving
 * a work's picture unavailable. It does NOT change any picture (size and sharpness stay as uploaded)
 * and cannot stop a screenshot. It only blocks the browser's own "save / drag / long-press" routes.
 *
 * Covers every <img>/<video> whose source is in the shared media bucket (directly or through the
 * Vercel image optimizer), so new screens are protected without touching each component.
 * Opt out for a subtree (e.g. a file the user is meant to download) with `data-allow-save`.
 */

const PROTECTED_SOURCE = /(?:\/|%2F)storage(?:\/|%2F)v1(?:\/|%2F)object(?:\/|%2F)public(?:\/|%2F)project-media(?:\/|%2F)/i;

export const IMAGE_GUARD_OPT_OUT = "data-allow-save";

function sourceOf(el: HTMLImageElement | HTMLVideoElement): string {
  if (el instanceof HTMLImageElement) return el.currentSrc || el.src || "";
  return el.currentSrc || el.src || el.querySelector("source")?.src || "";
}

/** True when `target` is a protected artwork picture/video that should not offer "save". */
export function isProtectedMedia(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLImageElement) && !(target instanceof HTMLVideoElement)) return false;
  if (target.closest(`[${IMAGE_GUARD_OPT_OUT}]`)) return false;
  return PROTECTED_SOURCE.test(sourceOf(target));
}

export function installImageGuard(): void {
  if (typeof document === "undefined") return;
  const block = (event: Event) => {
    if (isProtectedMedia(event.target)) event.preventDefault();
  };
  document.addEventListener("contextmenu", block, true);
  document.addEventListener("dragstart", block, true);

  // iOS long-press callout and text/image selection handles; CSS cannot match by source host.
  const mark = (root: ParentNode) => {
    root.querySelectorAll<HTMLImageElement | HTMLVideoElement>("img, video").forEach((el) => {
      if (el.dataset.guarded || !isProtectedMedia(el)) return;
      el.dataset.guarded = "1";
      el.draggable = false;
      el.style.setProperty("-webkit-touch-callout", "none");
      el.style.setProperty("-webkit-user-drag", "none");
      el.style.setProperty("user-select", "none");
    });
  };
  mark(document);
  new MutationObserver((records) => {
    for (const r of records) {
      r.addedNodes.forEach((n) => {
        if (n instanceof HTMLElement) {
          mark(n);
          if (n.matches("img, video")) mark(n.parentElement ?? document);
        }
      });
      if (r.type === "attributes" && r.target instanceof HTMLElement) mark(r.target.parentElement ?? document);
    }
  }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["src", "srcset"] });
}
