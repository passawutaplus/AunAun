/**
 * Artwork download protection (owner decision 2027-01-02): nobody can save a work's picture from the site. Right-click,
 * drag and the phone's long-press menu are off, and there is no download button. Pages show the picture as uploaded,
 * so a screenshot, or someone who digs the file's address out of the page, still gets it.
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

/** A press on one of these is the page's own (a button, a field). */
const NOT_A_PICTURE = "button, input, textarea, select, [contenteditable]";

/**
 * The protected picture under a press: the target itself, or the picture that a link or shade lies over (cards).
 * Only a cover about the size of the picture counts, so a dialog above a page never offers what is behind it.
 */
export function pictureAt(target: EventTarget | null, x: number, y: number): HTMLImageElement | null {
  if (!(target instanceof Element)) return null;
  if (target instanceof HTMLImageElement) return isProtectedMedia(target) ? target : null;
  if (target.closest(NOT_A_PICTURE)) return null;
  for (const el of document.elementsFromPoint?.(x, y) ?? []) {
    if (!(el instanceof HTMLImageElement) || !isProtectedMedia(el)) continue;
    const r = el.getBoundingClientRect();
    let box = el.parentElement;
    for (let up = 0; box && up < 4; up++, box = box.parentElement) {
      const b = box.getBoundingClientRect();
      if (b.width > r.width * 1.25 || b.height > r.height * 1.25) break;
      if (box.contains(target)) return el;
    }
  }
  return null;
}

export function installImageGuard(): void {
  if (typeof document === "undefined") return;
  document.addEventListener(
    "contextmenu",
    (event) => {
      // Also a picture under a card's link: Chrome's menu for the link offers "Save image" for what is beneath it.
      if (isProtectedMedia(event.target) || pictureAt(event.target, event.clientX, event.clientY)) event.preventDefault();
    },
    true,
  );
  document.addEventListener("dragstart", (event) => {
    if (isProtectedMedia(event.target)) event.preventDefault();
  }, true);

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
