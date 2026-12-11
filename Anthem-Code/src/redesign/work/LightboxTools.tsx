import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Link } from "react-router-dom";
import { extractImagePalette, toHexColor } from "@/lib/imagePalette";
import { palettePercentages } from "@/lib/imageColorTools";
import { tw, type WorkKey } from "../text/work";
import {
  CVD,
  LOUPE_ZOOMS,
  PHI,
  PIXELATE_ID,
  SPIRAL,
  SPIRAL_FLIPS,
  colorCodes,
  orientationTransform,
  toImagePoint,
  toneSearchHref,
  type Guide,
  type Orientation,
  type ViewMode,
} from "./lightboxMath";

/* The full-screen picture's tools (old LightboxColorTools / LightboxViewTools, new look): an icon bar at the
   bottom with one small panel above it; on phones the bar and its panel sit in a bottom sheet. */

export type ToolPanel = "colors" | "view" | "guides" | "loupe";

const S = { fill: "none", stroke: "currentColor", strokeWidth: 1.4, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const Svg = ({ children, size = 20 }: { children: ReactNode; size?: number }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" {...S}>
    {children}
  </svg>
);

const I = {
  colors: (
    <Svg>
      <path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-.5-.2-.9-.5-1.2-.3-.4-.5-.8-.5-1.2 0-.9.7-1.6 1.6-1.6h2a4.1 4.1 0 0 0 4.1-4.1C20.5 6.8 16.7 3.5 12 3.5Z" />
      <circle cx="7.6" cy="11.2" r="1" />
      <circle cx="10.4" cy="7.4" r="1" />
      <circle cx="15" cy="7.6" r="1" />
    </Svg>
  ),
  pick: (
    <Svg>
      <path d="m14.5 6.5 3 3M4 20l1-4 8.8-8.8a2.1 2.1 0 0 1 3 3L8 19l-4 1Z" />
      <path d="m13 5 1.6-1.6a2.1 2.1 0 0 1 3 0l3 3a2.1 2.1 0 0 1 0 3L19 11" />
    </Svg>
  ),
  view: (
    <Svg>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="3" />
    </Svg>
  ),
  guides: (
    <Svg>
      <rect x="3.5" y="3.5" width="17" height="17" rx="2" />
      <path d="M9.2 3.5v17M14.8 3.5v17M3.5 9.2h17M3.5 14.8h17" />
    </Svg>
  ),
  loupe: (
    <Svg>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m15.5 15.5 5 5M8 10.5h5M10.5 8v5" />
    </Svg>
  ),
  rotate: (
    <Svg>
      <path d="M20 12a8 8 0 1 1-2.3-5.7" />
      <path d="M20 4v4.5h-4.5" />
    </Svg>
  ),
  mirror: (
    <Svg>
      <path d="M12 3v18" strokeDasharray="2 2.4" />
      <path d="M8.5 7 3.5 17h5V7ZM15.5 7l5 10h-5V7Z" />
    </Svg>
  ),
  flip: (
    <Svg>
      <path d="M3 12h18" strokeDasharray="2 2.4" />
      <path d="M7 8.5 17 3.5v5H7ZM7 15.5l10 5v-5H7Z" />
    </Svg>
  ),
  tools: (
    <Svg>
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="17" r="2" />
    </Svg>
  ),
  close: (
    <Svg size={18}>
      <path d="M6 6l12 12M18 6L6 18" />
    </Svg>
  ),
  copy: (
    <Svg size={16}>
      <rect x="8.5" y="8.5" width="11" height="11" rx="2" />
      <path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2" />
    </Svg>
  ),
  turn: (
    <Svg size={16}>
      <path d="M4 12a8 8 0 1 0 2.3-5.7" />
      <path d="M4 4v4.5h4.5" />
    </Svg>
  ),
};

/** SVG filters used by `viewFilter` (pixelate, colour-blindness): rendered once inside the lightbox. */
export function LightboxDefs() {
  return (
    <svg aria-hidden="true" width="0" height="0" className="wk-lb-defs">
      <defs>
        {/* Pixelate: sample one pixel per 12px cell, then grow it to fill the cell. */}
        <filter id={PIXELATE_ID} x="0" y="0" width="100%" height="100%">
          <feFlood x="5" y="5" width="2" height="2" />
          <feComposite width="12" height="12" />
          <feTile result="grid" />
          <feComposite in="SourceGraphic" in2="grid" operator="in" />
          <feMorphology operator="dilate" radius="6" />
        </filter>
        {(Object.keys(CVD) as (keyof typeof CVD)[]).map((k) => (
          <filter key={k} id={`wk-lb-${k}`} colorInterpolationFilters="linearRGB">
            <feColorMatrix type="matrix" values={CVD[k]} />
          </filter>
        ))}
      </defs>
    </svg>
  );
}

/** A dark halo under a light line, so the guides read on any picture. */
function GuideLine(p: { x1: number; x2: number; y1: number; y2: number }) {
  return (
    <>
      <line {...p} stroke="rgba(0,0,0,.45)" strokeWidth="3" vectorEffect="non-scaling-stroke" />
      <line {...p} stroke="rgba(255,255,255,.9)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
    </>
  );
}

/** Rule of thirds / golden ratio (grid + spiral) over the picture; turns with it. A tall picture gets the spiral stood up. */
export function GuidesOverlay({ guide, spiralTurn, portrait }: { guide: Guide; spiralTurn: number; portrait: boolean }) {
  if (guide === "none") return null;
  if (guide === "golden") {
    const a = 1 / PHI ** 2;
    const pos = [a, 1 - a];
    return (
      <svg aria-hidden="true" className="wk-lb-guides" viewBox={portrait ? `0 0 1 ${PHI}` : `0 0 ${PHI} 1`} preserveAspectRatio="none">
        <g transform={portrait ? "translate(1 0) rotate(90)" : undefined}>
          {pos.map((p) => (
            <GuideLine key={`v${p}`} x1={p * PHI} x2={p * PHI} y1={0} y2={1} />
          ))}
          {pos.map((p) => (
            <GuideLine key={`h${p}`} x1={0} x2={PHI} y1={p} y2={p} />
          ))}
          <g transform={SPIRAL_FLIPS[spiralTurn % 4]}>
            <path d={SPIRAL} fill="none" stroke="rgba(0,0,0,.45)" strokeWidth="3" vectorEffect="non-scaling-stroke" />
            <path d={SPIRAL} fill="none" stroke="rgba(255,255,255,.9)" strokeWidth="1.25" vectorEffect="non-scaling-stroke" />
          </g>
        </g>
      </svg>
    );
  }
  const steps = [100 / 3, 200 / 3];
  return (
    <svg aria-hidden="true" className="wk-lb-guides" viewBox="0 0 100 100" preserveAspectRatio="none">
      {steps.map((p) => (
        <GuideLine key={`v${p}`} x1={p} x2={p} y1={0} y2={100} />
      ))}
      {steps.map((p) => (
        <GuideLine key={`h${p}`} x1={0} x2={100} y1={p} y2={p} />
      ))}
    </svg>
  );
}


const LENS = 168;
const HOLD_MS = 300;

/**
 * The magnifier: follows the mouse (the wheel changes 2× / 4× / 8×); on touch, press and hold, then drag —
 * the lens floats above the finger so it is not hidden. Covers the whole lightbox so it works on a turned picture.
 */
export function Loupe({
  img,
  filter,
  orientation,
  zoom,
  onZoom,
}: {
  img: RefObject<HTMLImageElement>;
  filter?: string;
  orientation: Orientation;
  zoom: number;
  onZoom: (z: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const hold = useRef<number | undefined>(undefined);
  const [lens, setLens] = useState<{ sx: number; sy: number; x: number; y: number; w: number; h: number; touch: boolean; src: string } | null>(null);

  useEffect(() => () => window.clearTimeout(hold.current), []);

  // React's onWheel is passive: attach natively so the page does not scroll while changing the level.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const at = LOUPE_ZOOMS.indexOf(zoom as (typeof LOUPE_ZOOMS)[number]);
      const next = LOUPE_ZOOMS[Math.max(0, Math.min(LOUPE_ZOOMS.length - 1, at + (e.deltaY < 0 ? 1 : -1)))];
      if (next !== zoom) onZoom(next);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoom, onZoom]);

  const place = (cx: number, cy: number, touch: boolean) => {
    const el = img.current;
    const pt = el ? toImagePoint(el.getBoundingClientRect(), el.offsetWidth, el.offsetHeight, cx, cy, orientation) : null;
    if (!el || !pt) return setLens(null);
    setLens({ sx: cx, sy: cy, ...pt, touch, src: el.currentSrc || el.src });
  };
  const end = () => {
    window.clearTimeout(hold.current);
    setLens(null);
  };
  const lift = lens?.touch ? LENS * 0.75 : 0;

  return (
    <div
      ref={box}
      className="wk-lb-loupe"
      data-on={lens ? "" : undefined}
      onPointerDown={(e) => {
        if (e.pointerType !== "touch") return;
        const { clientX, clientY } = e;
        window.clearTimeout(hold.current);
        hold.current = window.setTimeout(() => place(clientX, clientY, true), HOLD_MS);
      }}
      onPointerMove={(e) => {
        if (e.pointerType !== "touch") place(e.clientX, e.clientY, false);
        else if (lens) place(e.clientX, e.clientY, true);
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onPointerLeave={end}
      onContextMenu={(e) => e.preventDefault()}
    >
      {lens ? (
        <div aria-hidden="true" className="wk-lb-lens" style={{ left: lens.sx - LENS / 2, top: lens.sy - LENS / 2 - lift }}>
          <div
            style={{
              backgroundImage: `url("${lens.src.replace(/"/g, "%22")}")`,
              backgroundSize: `${lens.w * zoom}px ${lens.h * zoom}px`,
              backgroundPosition: `${LENS / 2 - lens.x * zoom}px ${LENS / 2 - lens.y * zoom}px`,
              filter,
              transform: orientationTransform(orientation),
            }}
          />
          <span>{zoom}×</span>
        </div>
      ) : null}
    </div>
  );
}

/* ---------- panels ---------- */

const Chip = ({ on, onClick, children, title }: { on: boolean; onClick: () => void; children: ReactNode; title?: string }) => (
  <button type="button" className="wk-lb-chip" aria-pressed={on} title={title} onClick={onClick}>
    {children}
  </button>
);

const VIEW_LOOKS: { id: ViewMode; label: WorkKey }[] = [
  { id: "normal", label: "ltNormal" },
  { id: "blur", label: "ltBlur" },
  { id: "pixelate", label: "ltPixelate" },
  { id: "invert", label: "ltNegative" },
];
const VIEW_CVD: { id: ViewMode; label: WorkKey }[] = [
  { id: "protan", label: "ltProtan" },
  { id: "deutan", label: "ltDeutan" },
  { id: "tritan", label: "ltTritan" },
];
const VIEW_HINT: Partial<Record<ViewMode, WorkKey>> = {
  blur: "ltBlurHint",
  pixelate: "ltPixelateHint",
  invert: "ltInvertHint",
  protan: "ltProtanHint",
  deutan: "ltDeutanHint",
  tritan: "ltTritanHint",
};

export function ViewPanel(p: {
  mode: ViewMode;
  onMode: (m: ViewMode) => void;
  blurPx: number;
  onBlur: (px: number) => void;
  gray: boolean;
  onGray: (on: boolean) => void;
}) {
  const hint = VIEW_HINT[p.mode];
  return (
    <>
      <p className="wk-lb-cap">{tw("ltView")}</p>
      <div className="wk-lb-chips">
        {VIEW_LOOKS.map((m) => (
          <Chip key={m.id} on={p.mode === m.id} onClick={() => p.onMode(m.id)}>
            {tw(m.label)}
          </Chip>
        ))}
      </div>
      <p className="wk-lb-cap">{tw("ltColourVision")}</p>
      <div className="wk-lb-chips">
        {VIEW_CVD.map((m) => (
          <Chip key={m.id} on={p.mode === m.id} onClick={() => p.onMode(m.id)}>
            {tw(m.label)}
          </Chip>
        ))}
      </div>
      {hint ? <p className="wk-lb-hint">{tw(hint)}</p> : null}
      {p.mode === "blur" ? (
        <input
          className="wk-lb-range"
          type="range"
          min={2}
          max={16}
          step={1}
          value={p.blurPx}
          aria-label={tw("ltBlurAmount")}
          onChange={(e) => p.onBlur(Number(e.target.value))}
        />
      ) : null}
      <div className="wk-lb-row">
        <span>{tw("ltGray")}</span>
        <button type="button" role="switch" aria-checked={p.gray} aria-label={tw("ltGray")} className="wk-lb-switch" onClick={() => p.onGray(!p.gray)} />
      </div>
    </>
  );
}

export function GuidesPanel(p: { guide: Guide; onGuide: (g: Guide) => void; onTurn: () => void }) {
  return (
    <>
      <p className="wk-lb-cap">{tw("ltGuides")}</p>
      <div className="wk-lb-chips">
        <Chip on={p.guide === "none"} onClick={() => p.onGuide("none")}>
          {tw("ltNone")}
        </Chip>
        <Chip on={p.guide === "thirds"} onClick={() => p.onGuide("thirds")}>
          {tw("ltThirds")}
        </Chip>
        <Chip on={p.guide === "golden"} onClick={() => p.onGuide("golden")}>
          {tw("ltGolden")}
        </Chip>
      </div>
      {p.guide === "golden" ? (
        <button type="button" className="wk-lb-line" onClick={p.onTurn}>
          {I.turn}
          <span>{tw("ltTurn")}</span>
        </button>
      ) : null}
    </>
  );
}

export function LoupePanel({ zoom, onZoom }: { zoom: number; onZoom: (z: number) => void }) {
  const hover = typeof window !== "undefined" && window.matchMedia?.("(hover: hover)").matches;
  return (
    <>
      <p className="wk-lb-cap">{tw("ltLoupe")}</p>
      <div className="wk-lb-chips">
        {LOUPE_ZOOMS.map((z) => (
          <Chip key={z} on={zoom === z} onClick={() => onZoom(z)}>
            {z}×
          </Chip>
        ))}
      </div>
      <p className="wk-lb-hint">{tw(hover ? "ltLoupeHintMouse" : "ltLoupeHintTouch")}</p>
    </>
  );
}

/**
 * The picture's palette (6 colours, each with its share of the picture) plus a picked colour; the chosen one
 * shows its HEX / RGB / CMYK, each copied with one tap, and can be isolated or searched for.
 */
export function ColorsPanel(p: {
  src: string;
  picked: string | null;
  chosen: string | null;
  onChoose: (hex: string) => void;
  isolate: string | null;
  onIsolate: (hex: string | null) => void;
  onCopy: (name: string, value: string) => void;
}) {
  const [palette, setPalette] = useState<string[] | null>(null); // null = still reading
  useEffect(() => {
    let alive = true;
    setPalette(null);
    void extractImagePalette(p.src, 6).then((raw) => {
      // Made-up hsl() colours come back when the picture cannot be read: do not show those as "from the picture".
      if (alive) setPalette(raw.length && raw.every((c) => !c.startsWith("hsl(")) ? [...new Set(raw.map(toHexColor))] : []);
    });
    return () => {
      alive = false;
    };
  }, [p.src]);

  const list = palette ?? [];
  const extra = p.picked && !list.includes(p.picked) ? p.picked : null;
  const all = extra ? [...list, extra] : list;
  const current = p.chosen && all.includes(p.chosen) ? p.chosen : (all[0] ?? null);

  const key = all.join(",");
  const [shares, setShares] = useState<Record<string, number>>({});
  useEffect(() => {
    let alive = true;
    const colors = key.split(",").filter(Boolean);
    void palettePercentages(p.src, colors).then((m) => alive && setShares(m));
    return () => {
      alive = false;
    };
  }, [p.src, key]);
  const bar = Object.entries(shares)
    .filter(([, pct]) => pct > 0)
    .sort((a, b) => b[1] - a[1]);

  const swatch = (hex: string, label?: string) => (
    <button
      key={hex}
      type="button"
      className="wk-lb-sw"
      aria-pressed={current === hex}
      aria-label={`${tw("ltColorAria", { hex: hex.toUpperCase() })}${label ? ` (${label})` : ""}${shares[hex] != null ? ` ${shares[hex]}%` : ""}`}
      title={hex.toUpperCase()}
      style={{ backgroundColor: hex }}
      onClick={() => p.onChoose(hex)}
    />
  );

  return (
    <>
      <p className="wk-lb-cap">{tw("ltColors")}</p>
      {palette === null && !extra ? <p className="wk-lb-hint">{tw("ltReading")}</p> : null}
      {palette !== null && !all.length ? <p className="wk-lb-hint">{tw("ltReadFailed")}</p> : null}
      {all.length ? (
        <div className="wk-lb-sws" aria-label={tw("ltPalette")}>
          {list.map((hex) => swatch(hex))}
          {extra ? (
            <>
              <span aria-hidden="true" className="wk-lb-sep" />
              {swatch(extra, tw("ltPicked"))}
            </>
          ) : null}
        </div>
      ) : null}
      {bar.length > 1 ? (
        <div className="wk-lb-dna" aria-hidden="true">
          {bar.map(([c, pct]) => (
            <span key={c} data-on={c === current ? "" : undefined} style={{ backgroundColor: c, width: `${pct}%` }} />
          ))}
        </div>
      ) : null}
      {current ? (
        <>
          <div className="wk-lb-codes">
            {colorCodes(current).map(([name, value]) => (
              <button key={name} type="button" className="wk-lb-code" title={tw("ltCopy", { name })} onClick={() => p.onCopy(name, value)}>
                <span className="wk-lb-code-k">{name}</span>
                <span className="wk-lb-code-v">{name === "Figma" ? "Token (JSON)" : value}</span>
                {I.copy}
              </button>
            ))}
          </div>
          <div className="wk-lb-chips">
            <Chip on={p.isolate === current} title={tw("ltIsolateHint")} onClick={() => p.onIsolate(p.isolate === current ? null : current)}>
              {tw("ltIsolate")}
            </Chip>
            <Link className="wk-lb-chip" to={toneSearchHref(current)}>
              {tw("ltFindTone")}
            </Link>
          </div>
          {shares[current] != null ? <p className="wk-lb-hint">{tw("ltShare", { hex: current.toUpperCase(), pct: shares[current] })}</p> : null}
        </>
      ) : null}
    </>
  );
}

/* ---------- the bar ---------- */

type BarKey = ToolPanel | "pick" | "rotate" | "mirror" | "flip";
const PANEL_LABEL: Record<ToolPanel, WorkKey> = { colors: "ltColors", view: "ltView", guides: "ltGuides", loupe: "ltLoupe" };

/**
 * Icons only. Colors / View / Guides open their panel above the bar (one at a time); the eyedropper, loupe,
 * rotate and mirror act at once (the loupe also opens its level panel). Phones: one Tools button opens a sheet
 * with the same bar and panel.
 */
export function ToolBar(p: {
  panel: ToolPanel | null;
  onPanel: (x: ToolPanel | null) => void;
  on: Record<BarKey, boolean>;
  onPick: () => void;
  onLoupe: () => void;
  onRotate: () => void;
  onMirror: () => void;
  onFlip: () => void;
  /** Buttons by key, so Esc can hand focus back to the one that opened a panel. */
  btns: RefObject<Partial<Record<BarKey, HTMLButtonElement | null>>>;
  sheet: boolean;
  onSheet: (open: boolean) => void;
  toolsBtn: RefObject<HTMLButtonElement>;
  children?: ReactNode;
}) {
  const anyOn = Object.values(p.on).some(Boolean);
  const tool = (key: BarKey, label: string, icon: ReactNode, act: () => void) => {
    const opens = key === "colors" || key === "view" || key === "guides";
    return (
      <button
        key={key}
        ref={(el) => {
          if (p.btns.current) p.btns.current[key] = el;
        }}
        type="button"
        className="wk-lb-tool"
        data-on={p.on[key] ? "" : undefined}
        data-open={p.panel === key ? "" : undefined}
        aria-label={label}
        title={label}
        aria-expanded={opens ? p.panel === key : undefined}
        aria-controls={opens && p.panel === key ? "wk-lb-panel" : undefined}
        aria-pressed={opens ? undefined : p.on[key]}
        onClick={act}
      >
        {icon}
      </button>
    );
  };
  const toggle = (x: ToolPanel) => () => p.onPanel(p.panel === x ? null : x);

  return (
    <>
      <button
        ref={p.toolsBtn}
        type="button"
        className="wk-lb-btn wk-lb-toolsbtn"
        aria-label={tw("ltTools")}
        aria-expanded={p.sheet}
        data-on={anyOn ? "" : undefined}
        onClick={() => p.onSheet(!p.sheet)}
      >
        {I.tools}
      </button>
      <div className="wk-lb-tools" data-sheet={p.sheet ? "" : undefined}>
        <div className="wk-lb-head">
          <span>{tw("ltTools")}</span>
          <button type="button" className="wk-lb-shut" aria-label={tw("ltCloseTools")} onClick={() => p.onSheet(false)}>
            {I.close}
          </button>
        </div>
        {p.panel ? (
          <div key={p.panel} id="wk-lb-panel" className="wk-lb-pop" role="group" aria-label={tw(PANEL_LABEL[p.panel])}>
            {p.children}
          </div>
        ) : null}
        <div className="wk-lb-bar" role="toolbar" aria-label={tw("ltTools")}>
          {tool("colors", tw("ltColors"), I.colors, toggle("colors"))}
          {tool("pick", tw("ltEyedropper"), I.pick, p.onPick)}
          <span aria-hidden="true" className="wk-lb-sep" />
          {tool("view", tw("ltView"), I.view, toggle("view"))}
          {tool("guides", tw("ltGuides"), I.guides, toggle("guides"))}
          {tool("loupe", tw("ltLoupeKey"), I.loupe, p.onLoupe)}
          {tool("rotate", tw("ltRotate"), I.rotate, p.onRotate)}
          {tool("mirror", tw("ltMirror"), I.mirror, p.onMirror)}
          {tool("flip", tw("ltFlip"), I.flip, p.onFlip)}
        </div>
      </div>
    </>
  );
}
