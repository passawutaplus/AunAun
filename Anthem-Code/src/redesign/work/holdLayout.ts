/** Where the round buttons of a held picture go (tested in __tests__/pictureGestures.test.ts). */
export const HOLD_BTN = 56;
const RADIUS = 92;
const SPREAD = 48;
const EDGE = 8;

/**
 * `n` button centres on an arc around the finger at (x, y), like Pinterest: above the finger, below it near the top
 * of the screen, tilted inwards near a side; every button stays inside the viewport.
 */
export function holdLayout(x: number, y: number, n: number, vw: number, vh: number): { x: number; y: number }[] {
  const up = y > RADIUS + HOLD_BTN + EDGE;
  const lean = x < vw * 0.3 ? 1 : x > vw * 0.7 ? -1 : 0;
  const half = HOLD_BTN / 2 + EDGE;
  const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));
  const arc = (tilt: number, r: number) =>
    Array.from({ length: n }, (_, k) => {
      const a = (((up ? -90 + tilt : 90 - tilt) + (k - (n - 1) / 2) * SPREAD) * Math.PI) / 180;
      return {
        x: Math.round(clamp(x + r * Math.cos(a), half, vw - half)),
        y: Math.round(clamp(y + r * Math.sin(a), half, vh - half)),
      };
    });
  const gap = (s: { x: number; y: number }[]) =>
    Math.min(Infinity, ...s.flatMap((p, k) => s.slice(k + 1).map((q) => Math.hypot(p.x - q.x, p.y - q.y))));
  // The usual lean first; near an edge, where the screen would push two buttons together, lean (and reach) further.
  const first = arc(lean * 45, RADIUS);
  let best = first;
  for (const r of [RADIUS, RADIUS + 24, RADIUS + 48]) {
    for (const t of [45, 60, 75, 90, 30, 15, 0]) {
      if (gap(best) >= HOLD_BTN) return best;
      const s = arc((lean || 1) * t, r);
      if (gap(s) > gap(best)) best = s;
    }
  }
  return best;
}

/** The button (of an open hold menu) under a point, for a finger that slides onto it. */
export const holdButtonAt = (at: { x: number; y: number }): HTMLButtonElement | null =>
  (document.elementFromPoint(at.x, at.y)?.closest("[data-hold-act]") as HTMLButtonElement | null) ?? null;
