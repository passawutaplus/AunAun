/**
 * Turning a phone or tablet (owner 2026-12-23, "C ผสม"): the cards on screen glide from their old place to the new
 * one, pages without cards fade in softly, and the work being looked at stays on screen. The system animates the turn
 * itself; ours goes on from there. Reduced motion: the place is kept, nothing moves.
 *
 * A resize event already sees the new layout, so the old places are noted beforehand (after each scroll or page
 * change). Layouts that settle a frame later (Masonry measures itself) are picked up by `follow`.
 */
const CARDS = ".mn-tile, .pf-tile, .cr-card, .mn-ev-cell, .mo-card";
const EASE = "cubic-bezier(.22, 1, .36, 1)";
/** The system's own turn is still on screen at first: the cards wait a moment in their old place. */
const WAIT_MS = 140;
const MOVE_MS = 520;
const FOLLOW_MS = 360;

export type Box = { x: number; y: number; w: number; h: number };
type Snap = { vw: number; vh: number; top: boolean; cards: Map<HTMLElement, Box> };

/** Portrait ↔ landscape. Not the keyboard (the width stays) nor a window that only got a little wider. */
export function isTurn(was: { vw: number; vh: number }, vw: number, vh: number): boolean {
  return was.vw > was.vh !== vw > vh && Math.abs(vw - was.vw) > 120;
}

/** Transform (origin 0 0) that shows a box now at `to` where `from` was, keeping its shape. */
export function flip(from: Box, to: Box): string {
  const s = to.w > 0 ? from.w / to.w : 1;
  return `translate(${(from.x - to.x).toFixed(1)}px, ${(from.y - to.y).toFixed(1)}px) scale(${s.toFixed(4)})`;
}

/** The card nearest the middle of the screen: the one being looked at. */
export function middleCard<T>(cards: ReadonlyMap<T, Box>, vw: number, vh: number): T | null {
  let best: T | null = null;
  let near = Infinity;
  for (const [el, b] of cards) {
    const d = Math.hypot(b.x + b.w / 2 - vw / 2, b.y + b.h / 2 - vh / 2);
    if (d < near) {
      near = d;
      best = el;
    }
  }
  return best;
}

const boxOf = (el: Element): Box => {
  const r = el.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
};
/** Where the box ends up once our own move is over. */
const restOf = (el: HTMLElement): Box => {
  const b = boxOf(el);
  const t = getComputedStyle(el).transform;
  if (!t || t === "none") return b;
  const m = new DOMMatrixReadOnly(t);
  const s = m.a || 1;
  return { x: b.x - m.e, y: b.y - m.f, w: b.w / s, h: b.h / s };
};
const seen = (b: Box, vh: number) => b.w > 0 && b.h > 0 && b.y < vh && b.y + b.h > 0;
const still = () => !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Cards on screen, or the big picture of the quick view when that is open. */
function shown(vh: number, read: (el: HTMLElement) => Box = boxOf): Map<HTMLElement, Box> {
  const out = new Map<HTMLElement, Box>();
  const peek = document.querySelector<HTMLElement>(".pk-pic > img");
  const layer = document.querySelector(".wk-layer");
  const list = peek ? [peek] : layer ? [] : document.querySelectorAll<HTMLElement>(CARDS);
  for (const el of list) {
    if (el.parentElement?.closest(CARDS)) continue;
    const b = read(el);
    if (seen(b, vh)) out.set(el, b);
  }
  return out;
}

/** Runs for the whole visit on touch devices; returns its clean-up. */
export function installRotateMotion(): () => void {
  let snap: Snap = { vw: 0, vh: 0, top: true, cards: new Map() };
  let timer = 0;
  let frame = 0;
  let turning = false;
  let touched = false;
  const moves = new Map<HTMLElement, { a: Animation; to: Box }>();

  const note = () => {
    if (turning) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    snap = { vw, vh, top: window.scrollY < 80, cards: shown(vh) };
  };
  const later = (ms: number) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(note, ms);
  };

  const move = (el: HTMLElement, from: Box, to: Box, wait: number, ms: number) => {
    moves.get(el)?.a.cancel();
    const a = el.animate([{ transform: flip(from, to), transformOrigin: "0 0" }, { transform: "none", transformOrigin: "0 0" }], {
      delay: wait,
      duration: ms,
      easing: EASE,
      fill: "backwards",
    });
    moves.set(el, { a, to });
    a.onfinish = () => {
      if (moves.get(el)?.a === a) moves.delete(el);
    };
  };

  const stop = () => {
    cancelAnimationFrame(frame);
    turning = false;
    later(MOVE_MS);
  };

  const turn = (was: Snap) => {
    cancelAnimationFrame(frame);
    turning = true;
    touched = false;
    for (const { a } of moves.values()) a.cancel();
    moves.clear();
    const calm = still();
    const eye = was.top ? null : middleCard(was.cards, was.vw, was.vh);
    const at = eye ? was.cards.get(eye)! : null;
    const peek = !!eye?.closest(".pk-veil");

    const keepPlace = (vh: number) => {
      if (!eye || !at || peek || touched || !eye.isConnected) return;
      const b = restOf(eye);
      const d = b.y + b.h / 2 - ((at.y + at.h / 2) / was.vh) * vh;
      if (Math.abs(d) > 1) window.scrollBy({ top: d, behavior: "instant" });
    };

    keepPlace(window.innerHeight);
    if (!calm) {
      const now = shown(window.innerHeight);
      let glides = 0;
      for (const [el, to] of now) {
        const from = was.cards.get(el);
        if (from) {
          move(el, from, to, WAIT_MS, MOVE_MS);
          glides += 1;
        } else el.animate([{ opacity: 0 }], { delay: WAIT_MS, duration: 360, easing: "ease-out", fill: "backwards" });
      }
      if (!glides) {
        const page = document.querySelector<HTMLElement>(".wk-layer main, .wk-layer") ?? document.querySelector<HTMLElement>(".sc-app main");
        page?.animate([{ opacity: 0.15 }], { delay: WAIT_MS, duration: 280, easing: "ease-out", fill: "backwards" });
      }
    }

    const t0 = performance.now();
    const follow = () => {
      const past = performance.now() - t0;
      const vh = window.innerHeight;
      keepPlace(vh);
      for (const [el, m] of [...moves]) {
        const to = restOf(el);
        if (Math.abs(to.x - m.to.x) + Math.abs(to.y - m.to.y) + Math.abs(to.w - m.to.w) < 1.5) continue;
        // still waiting: start again from the old place; already moving: from where it is now
        const wait = Math.max(0, WAIT_MS - past);
        const from = wait ? was.cards.get(el) ?? boxOf(el) : boxOf(el);
        move(el, from, to, wait, MOVE_MS - Math.max(0, past - WAIT_MS));
      }
      snap = { vw: window.innerWidth, vh, top: window.scrollY < 80, cards: shown(vh) };
      if (past < FOLLOW_MS) frame = requestAnimationFrame(follow);
      else stop();
    };
    frame = requestAnimationFrame(follow);
  };

  const onResize = () => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (snap.vw && isTurn(snap, vw, vh)) turn(snap);
    else later(200);
  };
  const onScroll = () => later(150);
  const onTouch = () => {
    touched = true;
  };

  note();
  window.addEventListener("resize", onResize);
  document.addEventListener("scroll", onScroll, { passive: true, capture: true });
  document.addEventListener("touchmove", onTouch, { passive: true });
  const mo = new MutationObserver(() => later(300));
  mo.observe(document.body, { childList: true, subtree: true });
  return () => {
    window.clearTimeout(timer);
    cancelAnimationFrame(frame);
    window.removeEventListener("resize", onResize);
    document.removeEventListener("scroll", onScroll, { capture: true });
    document.removeEventListener("touchmove", onTouch);
    mo.disconnect();
  };
}
