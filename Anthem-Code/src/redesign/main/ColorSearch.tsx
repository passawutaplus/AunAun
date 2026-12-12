import { useEffect, useRef, useState } from "react";
import { MAX_SEARCH_COLORS } from "@/lib/colorSearch";
import { onEscape, useBackCloses } from "../shell/panels";
import { usePresence } from "../lib/usePresence";
import { u } from "../text/ui";

/** HSV → "#RRGGBB": the hue slider plus the spot in the shade box (x = saturation, y = brightness). */
function hsvHex(h: number, s: number, v: number): string {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    const c = v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
    return Math.round(c * 255).toString(16).padStart(2, "0");
  };
  return `#${f(5)}${f(3)}${f(1)}`.toUpperCase();
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

type Props = {
  /** Colours in use ("#2E4A6B" …), from the URL. */
  colors: string[];
  onApply: (colors: string[]) => void;
};

/**
 * Colour search on the Showcase tab (mock: Main.dc.html): a hue slider, up to three colours,
 * and a search button. Applying with no colour turns it off. The saturation box is a picture of the hue
 * only, as in the mock.
 */
export default function ColorSearch({ colors, onApply }: Props) {
  const panel = usePresence(180);
  const [hue, setHue] = useState(8);
  const [picked, setPicked] = useState<string[]>(colors);
  const btnRef = useRef<HTMLButtonElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  // Owner 2026-12-11: the shade box can be dragged (it was a picture only).
  const [sv, setSv] = useState({ s: 0.76, v: 0.74 });
  const hex = hsvHex(hue, sv.s, sv.v);
  const pickAt = (el: HTMLElement, x: number, y: number) => {
    const r = el.getBoundingClientRect();
    setSv({ s: clamp01((x - r.left) / r.width), v: clamp01(1 - (y - r.top) / r.height) });
  };
  const { close } = panel;

  const closeToButton = () => {
    close();
    btnRef.current?.focus();
  };

  useEffect(() => {
    if (!panel.isOpen) return;
    boxRef.current?.querySelector<HTMLElement>("input")?.focus();
    return onEscape(() => {
      close();
      btnRef.current?.focus();
    });
  }, [panel.isOpen, close]);

  useBackCloses(panel.isOpen, close);

  const toggle = () => {
    if (panel.isOpen) {
      closeToButton();
      return;
    }
    setPicked(colors.map((c) => c.toUpperCase()));
    panel.open();
  };

  const apply = () => {
    onApply(picked);
    closeToButton();
  };

  const on = colors.length > 0;

  return (
    <div className="cs">
      <button
        ref={btnRef}
        type="button"
        className="mn-tool"
        aria-label={u("csTitle")}
        aria-expanded={panel.isOpen}
        data-open={panel.isOpen ? "" : undefined}
        onClick={toggle}
      >
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#282929" strokeWidth="1.33">
          <circle cx="12" cy="8.5" r="5" />
          <circle cx="8.5" cy="14.5" r="5" />
          <circle cx="15.5" cy="14.5" r="5" />
        </svg>
        {on ? <span aria-hidden="true" className="cs-on" style={{ background: colors[0] }} /> : null}
      </button>
      {panel.mounted ? (
        <>
          <div className="cs-catch" aria-hidden="true" onClick={closeToButton} />
          <div ref={boxRef} className="cs-box pv-drop" role="dialog" aria-label={u("csTitle")} data-leaving={panel.leaving ? "" : undefined}>
            <div
              className="cs-sat"
              role="slider"
              tabIndex={0}
              aria-label={u("csShade")}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(sv.s * 100)}
              aria-valuetext={hex}
              style={{ ["--cs-hue" as string]: String(hue) }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                pickAt(e.currentTarget, e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (e.currentTarget.hasPointerCapture(e.pointerId)) pickAt(e.currentTarget, e.clientX, e.clientY);
              }}
              onKeyDown={(e) => {
                const d = e.shiftKey ? 0.1 : 0.02;
                const step: Record<string, [number, number]> = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] };
                const m = step[e.key];
                if (!m) return;
                e.preventDefault();
                setSv((p) => ({ s: clamp01(p.s + m[0]), v: clamp01(p.v + m[1]) }));
              }}
            >
              <span className="cs-mark" style={{ left: `${sv.s * 100}%`, top: `${(1 - sv.v) * 100}%`, background: hex }} />
            </div>
            <label className="sc-sr" htmlFor="sc-cs-hue">
              {u("csShade")}
            </label>
            <input id="sc-cs-hue" className="cs-hue" type="range" min={0} max={360} value={hue} onChange={(e) => setHue(Number(e.target.value))} />
            <div className="cs-row">
              <div className="cs-slots">
                {Array.from({ length: MAX_SEARCH_COLORS }, (_, i) => {
                  const c = picked[i];
                  if (c) {
                    return (
                      <button
                        key={i}
                        type="button"
                        className="cs-slot"
                        aria-label={u("csRemove", { c })}
                        style={{ background: c }}
                        onClick={() => setPicked(picked.filter((_, j) => j !== i))}
                      />
                    );
                  }
                  const next = i === picked.length;
                  return (
                    <button
                      key={i}
                      type="button"
                      className="cs-slot cs-add"
                      aria-label={next ? u("csAdd", { hex }) : u("csEmpty")}
                      disabled={!next}
                      onClick={() => {
                        if (!picked.includes(hex)) setPicked([...picked, hex]);
                      }}
                    >
                      +
                    </button>
                  );
                })}
              </div>
              <button type="button" className="cs-go" aria-label={u("csGo")} onClick={apply}>
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="1.33">
                  <circle cx="11" cy="11" r="7" />
                  <path d="M20 20l-3.5-3.5" />
                </svg>
              </button>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
