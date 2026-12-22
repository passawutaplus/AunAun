/** `list` with the item at `from` moved to `to`; the others keep their order. */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const out = [...list];
  const [x] = out.splice(from, 1);
  if (x !== undefined) out.splice(to, 0, x);
  return out;
}

/** The slot whose middle is nearest to a point (rows wrap, so both directions count). */
export function slotAt(slots: readonly { left: number; top: number; width: number; height: number }[], x: number, y: number): number {
  let best = 0;
  let far = Infinity;
  slots.forEach((s, i) => {
    const d = Math.hypot(s.left + s.width / 2 - x, s.top + s.height / 2 - y);
    if (d < far) {
      far = d;
      best = i;
    }
  });
  return best;
}
