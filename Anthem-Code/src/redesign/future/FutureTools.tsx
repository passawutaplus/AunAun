/* SAMECOR tools slides of the Future page (prototype "Future Feature", owner 2026-12-15): two tools a slide, each a
   short motion picture with no words. It plays once when its slide comes into view and holds the last frame; a tap
   plays it again. Drawn examples, no real data. */
import { useCallback, useEffect, useRef, type ReactNode } from "react";
import { BAHT } from "./baht";

const EASE = "cubic-bezier(.2,.8,.2,1)";
const DUR = [1800, 3400, 4200, 4200];
type Frame = [number, Keyframe];

const Tick = ({ w }: { w: number }) => (
  <svg
    width={w}
    height={w}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="3"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);

const ICONS: ReactNode[] = [
  <svg
    key="q"
    width="13"
    height="13"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <rect x="5" y="3" width="14" height="18" rx="2" />
    <path d="M9 8h6M9 12h6M9 16h3" />
  </svg>,
  <svg
    key="d"
    width="13"
    height="13"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <rect x="5" y="3" width="14" height="18" rx="2" />
    <path d="M9 9h6M9 13h6M12 16.5v.01" />
  </svg>,
  <svg
    key="t"
    width="13"
    height="13"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M7 17L17 7" />
    <circle cx="8" cy="8" r="2" />
    <circle cx="16" cy="16" r="2" />
  </svg>,
  <svg
    key="c"
    width="13"
    height="13"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <circle cx="9" cy="8" r="3" />
    <path d="M3 20a6 6 0 0 1 12 0M16 4a3 3 0 0 1 0 6M21 20a6 6 0 0 0-4-5.6" />
  </svg>,
];
export const TOOLS = ["Quotation", "Document", "Tax", "Mini CRM"] as const;

const TAXH = [70, 96, 82, 120, 104, 134];
const RECEIPTS: ReadonlyArray<readonly [number, number]> = [
  [84, -8],
  [112, 3],
  [140, 11],
];

/* the pictures, one per tool */
function Stage({ k }: { k: number }) {
  if (k === 0)
    return (
      <div className="mg-b">
        <div className="q-card">
          <i className="q-ic">
            <svg
              width="16"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="5" y="3" width="14" height="18" rx="2" />
              <path d="M9 8h6M9 12h6M9 16h3" />
            </svg>
          </i>
          <i className="q-tt" />
          {[
            [52, 76],
            [74, 58],
            [96, 66],
          ].map(([t, w]) => (
            <i key={t} className="q-r" style={{ top: t }}>
              <b style={{ width: w }} />
              <s />
            </i>
          ))}
          <i className="q-ln" />
          <span className="q-tot">{BAHT}25,000</span>
        </div>
      </div>
    );
  if (k === 1)
    return (
      <div className="mg-b">
        <i className="i-back" />
        {RECEIPTS.map(([l, r]) => (
          <div
            key={l}
            className="i-rc"
            style={{ left: l, transform: `rotate(${r}deg)` }}
            data-r={r}
          >
            <b style={{ top: 14, width: 40 }} />
            <b style={{ top: 24, width: 30 }} />
            <b style={{ top: 34, width: 46 }} />
            <b className="i-red" style={{ top: 54, width: 24 }} />
            <b className="i-dk" style={{ top: 54, width: 16 }} />
          </div>
        ))}
        <i className="i-front" />
        <i className="i-n">
          <span>1</span>
          <span>2</span>
          <span>3</span>
        </i>
        <i className="i-ok">
          <Tick w={16} />
        </i>
      </div>
    );
  if (k === 2)
    return (
      <div className="mg-b">
        <i className="t-base" />
        {TAXH.map((h, i) => (
          <i
            key={i}
            className="t-bar"
            style={{ left: 20 + 26 * i, top: 212 - h, height: h }}
          >
            <b className="t-cut" style={{ height: Math.round(h * 0.26) }} />
          </i>
        ))}
        <svg
          className="t-donut"
          width="104"
          height="104"
          viewBox="0 0 104 104"
          aria-hidden="true"
          style={{ position: "absolute" }}
        >
          <circle
            cx="52"
            cy="52"
            r="40"
            fill="none"
            stroke="#E2E2DF"
            strokeWidth="14"
          />
          <circle
            className="t-arc"
            cx="52"
            cy="52"
            r="40"
            fill="none"
            stroke="#EE3D29"
            strokeWidth="14"
            strokeDasharray="251.3"
            strokeDashoffset="181"
            transform="rotate(-90 52 52)"
          />
        </svg>
        <span className="t-pct">%</span>
        <i className="t-ok">
          <Tick w={15} />
        </i>
      </div>
    );
  return (
    <div className="mg-b">
      {[
        ["#6B4A3A", "BR"],
        ["#2D5C8A", "KT"],
        ["#3E7A72", "NP"],
        ["#EE3D29", "+"],
      ].map(([c, t], i) => (
        <span
          key={t}
          className="c-av"
          style={{ left: 10 + 26 * i, background: c }}
        >
          {t}
        </span>
      ))}
      {["#9A9A96", "#E0A526", "#2E9E5B"].map((c, i) => (
        <div key={c} className="c-col" style={{ left: 10 + 96 * i }}>
          <i style={{ background: c }} />
          <b />
        </div>
      ))}
      {(
        [
          [16, 130, "#2D5C8A"],
          [112, 84, "#3E7A72"],
          [208, 84, "#6B4A3A"],
        ] as const
      ).map(([l, t, c]) => (
        <div key={l} className="c-card c-st" style={{ left: l, top: t }}>
          <i style={{ background: c }} />
          <b />
          <s />
        </div>
      ))}
      <div className="c-card c-mv">
        <i style={{ background: "#EE3D29" }} />
        <b />
        <s />
        <i className="c-ok">
          <Tick w={11} />
        </i>
      </div>
      <i className="c-hand" />
    </div>
  );
}

/* the motion, one per tool: everything fades in and stays (no loop) */
function run(k: number, st: HTMLElement): Animation[] {
  const out: Animation[] = [];
  const dur = DUR[k];
  const anim = (el: Element | null, fr: Frame[]) => {
    if (el)
      out.push(
        el.animate(
          fr.map(([offset, p]) => ({ offset, easing: EASE, ...p })),
          { duration: dur, iterations: 1, fill: "both" },
        ),
      );
  };
  const stay = (el: Element | null, a: number, f: string, to = "none") =>
    anim(el, [
      [0, { opacity: 0, transform: f }],
      [a, { opacity: 0, transform: f }],
      [a + 0.05, { opacity: 1, transform: to }],
      [1, { opacity: 1, transform: to }],
    ]);
  const io = (el: Element | null, a: number, f: string, to = "none") =>
    anim(el, [
      [0, { opacity: 0, transform: f }],
      [a, { opacity: 0, transform: f }],
      [a + 0.06, { opacity: 1, transform: to }],
      [1, { opacity: 1, transform: to }],
    ]);
  const q = (s: string) => st.querySelector(s);
  const qa = (s: string) => Array.from(st.querySelectorAll<HTMLElement>(s));

  if (k === 0) {
    // quotation: the document fills in, line by line
    anim(q(".q-card"), [
      [0, { opacity: 0, transform: "translateY(16px)" }],
      [0.12, { opacity: 1, transform: "translateY(0)" }],
      [1, { opacity: 1, transform: "translateY(0)" }],
    ]);
    stay(q(".q-tt"), 0.14, "scaleX(0)");
    qa(".q-r").forEach((r, i) => {
      stay(r.querySelector("b"), 0.24 + 0.1 * i, "scaleX(0)");
      stay(r.querySelector("s"), 0.28 + 0.1 * i, "translateX(8px)");
    });
    stay(q(".q-ln"), 0.56, "scaleX(0)");
    stay(q(".q-tot"), 0.64, "translateY(8px)");
  } else if (k === 1) {
    // document: receipts drop into the folder, counted, then ticked
    io(q(".i-back"), 0.01, "translateY(16px)");
    io(q(".i-front"), 0.01, "translateY(16px)");
    qa(".i-rc").forEach((r, i) => {
      const d = Number(r.dataset.r);
      const L = 0.12 + 0.16 * i;
      const up = `translateY(-200px) rotate(${d - 18}deg)`;
      anim(r, [
        [0, { opacity: 0, transform: up }],
        [L - 0.08, { opacity: 0, transform: up }],
        [L - 0.07, { opacity: 1, transform: up }],
        [L, { opacity: 1, transform: `translateY(6px) rotate(${d}deg)` }],
        [L + 0.03, { opacity: 1, transform: `translateY(0) rotate(${d}deg)` }],
        [1, { opacity: 1, transform: `translateY(0) rotate(${d}deg)` }],
      ]);
    });
    const s = (v: number) => `scale(${v})`;
    anim(q(".i-n"), [
      [0, { opacity: 0, transform: s(0) }],
      [0.12, { opacity: 0, transform: s(0) }],
      [0.15, { opacity: 1, transform: s(1.2) }],
      [0.17, { opacity: 1, transform: s(1) }],
      [0.28, { opacity: 1, transform: s(1) }],
      [0.3, { opacity: 1, transform: s(1.2) }],
      [0.32, { opacity: 1, transform: s(1) }],
      [0.44, { opacity: 1, transform: s(1) }],
      [0.46, { opacity: 1, transform: s(1.2) }],
      [0.48, { opacity: 1, transform: s(1) }],
      [0.64, { opacity: 1, transform: s(1) }],
      [0.67, { opacity: 0, transform: s(0.6) }],
      [1, { opacity: 0, transform: s(0.6) }],
    ]);
    qa(".i-n span").forEach((x, i) => {
      const a = 0.12 + 0.16 * i;
      const b = i < 2 ? a + 0.16 : 0.68;
      anim(x, [
        [0, { opacity: 0 }],
        [a, { opacity: 0 }],
        [a + 0.01, { opacity: 1 }],
        [b, { opacity: 1 }],
        [b + 0.01, { opacity: 0 }],
        [1, { opacity: 0 }],
      ]);
    });
    anim(q(".i-ok"), [
      [0, { opacity: 0, transform: s(0) }],
      [0.66, { opacity: 0, transform: s(0) }],
      [0.7, { opacity: 1, transform: s(1.15) }],
      [0.72, { opacity: 1, transform: s(1) }],
      [1, { opacity: 1, transform: s(1) }],
    ]);
  } else if (k === 2) {
    // tax: income bars rise, the tax part peels off into the ring
    io(q(".t-base"), 0.01, "scaleX(0)");
    qa(".t-bar").forEach((b, i) => io(b, 0.04 + 0.035 * i, "scaleY(0)"));
    qa(".t-cut").forEach((c, i) => {
      const a = 0.36 + 0.025 * i;
      const f = `translate(${238 - (29 + 26 * i)}px,-40px) scale(.3)`;
      anim(c, [
        [0, { opacity: 0, transform: "translate(0,0) scaleY(0)" }],
        [a, { opacity: 0, transform: "translate(0,0) scaleY(0)" }],
        [a + 0.04, { opacity: 1, transform: "translate(0,0) scaleY(1)" }],
        [0.55, { opacity: 1, transform: "translate(0,0) scaleY(1)" }],
        [0.63, { opacity: 0, transform: f }],
        [1, { opacity: 0, transform: f }],
      ]);
    });
    io(q(".t-donut"), 0.28, "scale(.6)");
    anim(q(".t-arc"), [
      [0, { strokeDashoffset: 251.3 }],
      [0.59, { strokeDashoffset: 251.3 }],
      [0.72, { strokeDashoffset: 181 }],
      [1, { strokeDashoffset: 181 }],
    ]);
    io(q(".t-pct"), 0.64, "scale(.4)");
    io(q(".t-ok"), 0.76, "scale(0)");
  } else {
    // mini crm: clients come in, a deal moves across to won
    qa(".c-av").forEach((a, i) => io(a, 0.02 + 0.035 * i, "scale(0)"));
    qa(".c-col").forEach((c, i) => io(c, 0.02 + 0.03 * i, "translateY(14px)"));
    qa(".c-st").forEach((c, i) => io(c, 0.1 + 0.03 * i, "translateY(8px)"));
    const P = (x: number, y: number, sc: number) =>
      `translate(${x}px,${y}px) scale(${sc})`;
    const sh0 = "0 0 0 2px #EE3D29";
    const sh1 = "0 0 0 2px #EE3D29,0 12px 24px rgba(40,41,41,.18)";
    anim(q(".c-mv"), [
      [0, { opacity: 0, transform: P(0, 8, 1), boxShadow: sh0 }],
      [0.16, { opacity: 0, transform: P(0, 8, 1), boxShadow: sh0 }],
      [0.2, { opacity: 1, transform: P(0, 0, 1), boxShadow: sh0 }],
      [0.3, { opacity: 1, transform: P(0, 0, 1), boxShadow: sh0 }],
      [0.32, { opacity: 1, transform: P(0, 0, 1.06), boxShadow: sh1 }],
      [0.42, { opacity: 1, transform: P(96, 46, 1.06), boxShadow: sh1 }],
      [0.44, { opacity: 1, transform: P(96, 46, 1), boxShadow: sh0 }],
      [0.54, { opacity: 1, transform: P(96, 46, 1), boxShadow: sh0 }],
      [0.56, { opacity: 1, transform: P(96, 46, 1.06), boxShadow: sh1 }],
      [0.66, { opacity: 1, transform: P(192, 46, 1.06), boxShadow: sh1 }],
      [0.68, { opacity: 1, transform: P(192, 46, 1), boxShadow: sh0 }],
      [1, { opacity: 1, transform: P(192, 46, 1), boxShadow: sh0 }],
    ]);
    anim(q(".c-hand"), [
      [0, { opacity: 0, transform: P(0, 0, 1) }],
      [0.27, { opacity: 0, transform: P(0, 0, 1) }],
      [0.3, { opacity: 1, transform: P(0, 0, 1) }],
      [0.31, { opacity: 1, transform: P(0, 0, 0.8) }],
      [0.42, { opacity: 1, transform: P(96, 46, 0.8) }],
      [0.44, { opacity: 1, transform: P(96, 46, 1) }],
      [0.47, { opacity: 0, transform: P(96, 46, 1) }],
      [0.52, { opacity: 0, transform: P(96, 46, 1) }],
      [0.54, { opacity: 1, transform: P(96, 46, 1) }],
      [0.55, { opacity: 1, transform: P(96, 46, 0.8) }],
      [0.66, { opacity: 1, transform: P(192, 46, 0.8) }],
      [0.68, { opacity: 1, transform: P(192, 46, 1) }],
      [0.71, { opacity: 0, transform: P(192, 46, 1) }],
      [1, { opacity: 0, transform: P(192, 46, 1) }],
    ]);
    io(q(".c-ok"), 0.7, "scale(0)");
  }
  return out;
}

/** One tool card: its name and its picture. Plays when `active` turns on; a tap or Enter plays it again. */
export function ToolCard({
  k,
  active,
  delay,
}: {
  k: number;
  active: boolean;
  delay: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const anims = useRef<Animation[]>([]);
  const play = useCallback(() => {
    const st = box.current;
    if (!st || typeof st.animate !== "function") return;
    anims.current.forEach((a) => a.cancel());
    anims.current = run(k, st);
    // reduced motion: show the last frame straight away
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
      anims.current.forEach((a) => a.finish());
  }, [k]);
  useEffect(() => {
    if (!active) return;
    const t = window.setTimeout(play, 180 + delay);
    return () => window.clearTimeout(t);
  }, [active, play, delay]);
  useEffect(() => () => anims.current.forEach((a) => a.cancel()), []);
  const name = TOOLS[k];
  return (
    <div
      className="tc pop"
      style={{ transitionDelay: `${(0.1 + delay / 2600).toFixed(2)}s` }}
    >
      <p className="tc-h">
        {ICONS[k]}
        {name}
      </p>
      <div
        ref={box}
        className="mg"
        role="button"
        tabIndex={0}
        aria-label={`Replay ${name}`}
        onClick={play}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            play();
          }
        }}
      >
        <Stage k={k} />
      </div>
    </div>
  );
}
