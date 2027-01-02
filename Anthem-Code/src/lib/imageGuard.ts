import { useSaveImage } from "@/lib/saveImageStore";

/**
 * Artwork download protection (owner decisions 2027-01-01 / 01-02): the browser's own "save / drag / long-press" on
 * a work's picture is off, and a right-click or a long press opens our "Save image" instead, which gives a
 * watermarked copy (lib/artworkSave.ts). Pages keep showing the picture as uploaded, so a screenshot, or someone
 * who digs the file's address out of the page, still gets it without the mark.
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

/** A press on one of these is the page's own (a button, a field), or the element handles holds itself. */
const NOT_A_PICTURE = "button, input, textarea, select, [contenteditable]";
/** Elements with their own press-and-hold (the work page's ring, the quick view, sorting): no second menu there. */
export const OWN_HOLD = "[data-gesture], [data-own-hold]";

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

const HOLD_MS = 450;
const HOLD_SLOP = 10;

/** Fingers: holding a picture opens the same menu (iPhone has no contextmenu event). */
function installHold(): () => boolean {
  let timer: number | undefined;
  let start: { x: number; y: number; id: number } | null = null;
  let heldAt = -Infinity;
  const drop = () => {
    window.clearTimeout(timer);
    start = null;
  };
  document.addEventListener(
    "pointerdown",
    (e) => {
      const second = start !== null;
      drop();
      if (second || e.pointerType === "mouse" || !(e.target instanceof Element) || e.target.closest(OWN_HOLD)) return;
      const img = pictureAt(e.target, e.clientX, e.clientY);
      if (!img) return;
      const { target, pointerId, pointerType, clientX: x, clientY: y } = e;
      start = { x, y, id: pointerId };
      timer = window.setTimeout(() => {
        drop();
        heldAt = Date.now();
        navigator.vibrate?.(10);
        // The press is ours now: whatever the page started with it (a tap, a swipe) is called off.
        target.dispatchEvent(new PointerEvent("pointercancel", { bubbles: true, pointerId, pointerType }));
        useSaveImage.getState().open({ src: sourceOf(img), x, y, touch: true, href: null });
      }, HOLD_MS);
    },
    true,
  );
  document.addEventListener(
    "pointermove",
    (e) => {
      if (start && e.pointerId === start.id && Math.hypot(e.clientX - start.x, e.clientY - start.y) > HOLD_SLOP) drop();
    },
    true,
  );
  document.addEventListener("pointerup", () => {
    drop();
    if (Date.now() - heldAt < 10_000) heldAt = Date.now(); // the click of this press follows right after
  }, true);
  document.addEventListener("pointercancel", drop, true);
  document.addEventListener("scroll", drop, true);
  // The click that ends the hold opens nothing. A tap in the menu itself starts with its own pointerdown.
  document.addEventListener("pointerdown", () => (heldAt = -Infinity), true);
  document.addEventListener(
    "click",
    (e) => {
      if (Date.now() - heldAt > 400) return;
      heldAt = -Infinity;
      e.preventDefault();
      e.stopPropagation();
    },
    true,
  );
  return () => start !== null || useSaveImage.getState().menu?.touch === true;
}

export function installImageGuard(): void {
  if (typeof document === "undefined") return;
  const pressing = installHold();
  let lastPointer = "mouse";
  document.addEventListener("pointerdown", (e) => (lastPointer = e.pointerType), true);
  document.addEventListener(
    "contextmenu",
    (event) => {
      const own = isProtectedMedia(event.target);
      if (own) event.preventDefault();
      if (lastPointer !== "mouse") {
        if (pressing()) event.preventDefault(); // Android's own menu for the link over a held picture
        return;
      }
      const img = pictureAt(event.target, event.clientX, event.clientY);
      if (!img) return;
      event.preventDefault();
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      useSaveImage.getState().open({ src: sourceOf(img), x: event.clientX, y: event.clientY, touch: false, href: link?.href ?? null });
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
