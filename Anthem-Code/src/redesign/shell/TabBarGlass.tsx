import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";

/**
 * Outline of the phone tab bar in the old app's look (owner 2026-12-05): the pill of tabs and the round "+"
 * as one piece of glass, joined by a soft neck. Coordinates are from the nav's top-left corner.
 * `pillRight` = right edge of the pill, `h` = its height; the circle is centred at `cx` with radius `r`.
 */
export function tabBarPath(pillRight: number, h: number, cx: number, r: number): string {
  const pr = h / 2; // the pill's round ends
  const cy = h / 2;
  const pc = pillRight - pr; // centre of the pill's right end
  const t = (50 * Math.PI) / 180; // where the neck leaves the two round ends
  const sin = Math.sin(t);
  const cos = Math.cos(t);
  const a = Math.max(6, (cx - r * cos - (pc + pr * cos)) * 0.4); // neck curve handle
  const f = (n: number) => Math.round(n * 100) / 100;
  const p1 = [pc + pr * cos, cy - pr * sin];
  const p2 = [cx - r * cos, cy - r * sin];
  const p3 = [cx - r * cos, cy + r * sin];
  const p4 = [pc + pr * cos, cy + pr * sin];
  return [
    `M ${f(pr)} 0`,
    `L ${f(pc)} 0`,
    `A ${f(pr)} ${f(pr)} 0 0 1 ${f(p1[0])} ${f(p1[1])}`,
    `C ${f(p1[0] + a * sin)} ${f(p1[1] + a * cos)} ${f(p2[0] - a * sin)} ${f(p2[1] + a * cos)} ${f(p2[0])} ${f(p2[1])}`,
    `A ${f(r)} ${f(r)} 0 1 1 ${f(p3[0])} ${f(p3[1])}`,
    `C ${f(p3[0] - a * sin)} ${f(p3[1] - a * cos)} ${f(p4[0] + a * sin)} ${f(p4[1] - a * cos)} ${f(p4[0])} ${f(p4[1])}`,
    `A ${f(pr)} ${f(pr)} 0 0 1 ${f(pc)} ${f(h)}`,
    `L ${f(pr)} ${f(h)}`,
    `A ${f(pr)} ${f(pr)} 0 0 1 0 ${f(cy)}`,
    `A ${f(pr)} ${f(pr)} 0 0 1 ${f(pr)} 0`,
    "Z",
  ].join(" ");
}

type Shape = { d: string; w: number; h: number };

/**
 * The glass behind the tab bar: a soft shadow, the blurred glass cut to `tabBarPath`, and a thin light rim.
 * Sits first inside the tab bar <nav> and measures its pill (.sc-tb-pill) and "+" ([data-k="add"]);
 * draws nothing while the bar is hidden (wider screens).
 */
export default function TabBarGlass() {
  const ref = useRef<HTMLSpanElement>(null);
  const [shape, setShape] = useState<Shape | null>(null);

  useLayoutEffect(() => {
    const nav = ref.current?.parentElement;
    if (!nav) return;
    const measure = () => {
      const pill = nav.querySelector<HTMLElement>(".sc-tb-pill");
      const add = nav.querySelector<HTMLElement>('[data-k="add"]');
      const box = nav.getBoundingClientRect();
      if (!pill || !add || !box.width) {
        setShape(null);
        return;
      }
      const p = pill.getBoundingClientRect();
      const c = add.getBoundingClientRect();
      const d = tabBarPath(p.right - box.left, p.height, c.left - box.left + c.width / 2, c.width / 2);
      setShape((s) => (s && s.d === d ? s : { d, w: Math.round(box.width), h: Math.round(box.height) }));
    };
    measure();
    if (typeof ResizeObserver !== "function") return;
    const ro = new ResizeObserver(measure);
    ro.observe(nav);
    return () => ro.disconnect();
  }, []);

  const style = shape ? ({ "--sc-tb-path": `path("${shape.d}")` } as CSSProperties) : undefined;
  return (
    <span ref={ref} className="sc-tb-bg" aria-hidden="true" style={style}>
      {shape ? (
        <>
          <svg className="sc-tb-shade" width={shape.w} height={shape.h} viewBox={`0 0 ${shape.w} ${shape.h}`}>
            <path d={shape.d} />
          </svg>
          <i className="sc-tb-glass" />
          <svg className="sc-tb-rim" width={shape.w} height={shape.h} viewBox={`0 0 ${shape.w} ${shape.h}`}>
            <path d={shape.d} />
          </svg>
        </>
      ) : null}
    </span>
  );
}
