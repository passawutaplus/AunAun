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
  let base = up ? -90 : 90;
  const tilt = 45;
  if (x < vw * 0.3) base += up ? tilt : -tilt;
  else if (x > vw * 0.7) base += up ? -tilt : tilt;
  const half = HOLD_BTN / 2 + EDGE;
  const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));
  return Array.from({ length: n }, (_, k) => {
    const a = ((base + (k - (n - 1) / 2) * SPREAD) * Math.PI) / 180;
    return {
      x: Math.round(clamp(x + RADIUS * Math.cos(a), half, vw - half)),
      y: Math.round(clamp(y + RADIUS * Math.sin(a), half, vh - half)),
    };
  });
}

/** The button (of an open hold menu) under a point, for a finger that slides onto it. */
export const holdButtonAt = (at: { x: number; y: number }): HTMLButtonElement | null =>
  (document.elementFromPoint(at.x, at.y)?.closest("[data-hold-act]") as HTMLButtonElement | null) ?? null;
