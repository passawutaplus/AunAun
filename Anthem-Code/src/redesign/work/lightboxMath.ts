/**
 * Pure helpers for the full-screen picture's tools (filters, guides, turning, colour codes).
 * The maths comes from the old LightboxViewTools / ImageLightbox; that file also carries the old UI, so it is
 * copied here instead of imported.
 */
import { cmykText, rgbText, toHexColor } from "@/lib/imagePalette";

/** One look at a time: blur over a colour-blind filter only confuses. */
export type ViewMode = "normal" | "blur" | "pixelate" | "invert" | "protan" | "deutan" | "tritan";
export type Guide = "none" | "thirds" | "golden";

/** SVG filter ids (rendered once by the lightbox; prefixed so they never meet the old lightbox's). */
const FILTER_IDS: Partial<Record<ViewMode, string>> = {
  pixelate: "wk-lb-pixelate",
  protan: "wk-lb-protan",
  deutan: "wk-lb-deutan",
  tritan: "wk-lb-tritan",
};
export const PIXELATE_ID = "wk-lb-pixelate";

/** Colour-blindness simulation matrices (Viénot / Machado approximations, full severity). */
export const CVD: Record<"protan" | "deutan" | "tritan", string> = {
  protan: "0.567 0.433 0 0 0  0.558 0.442 0 0 0  0 0.242 0.758 0 0  0 0 0 1 0",
  deutan: "0.625 0.375 0 0 0  0.7 0.3 0 0 0  0 0.3 0.7 0 0  0 0 0 1 0",
  tritan: "0.95 0.05 0 0 0  0 0.433 0.567 0 0  0 0.475 0.525 0 0  0 0 0 1 0",
};

/** CSS `filter` for the picture (and the loupe, so both show the same thing). */
export function viewFilter(mode: ViewMode, blurPx: number, grayscale: boolean): string | undefined {
  const parts: string[] = [];
  if (grayscale) parts.push("grayscale(1)");
  if (mode === "blur") parts.push(`blur(${blurPx}px)`);
  if (mode === "invert") parts.push("invert(1)");
  const id = FILTER_IDS[mode];
  if (id) parts.push(`url(#${id})`);
  return parts.length ? parts.join(" ") : undefined;
}

/** Mirror (left-right), flip (top-bottom) and quarter turns. */
export type Orientation = { mirror: boolean; flip?: boolean; rotate: 0 | 90 | 180 | 270 };
export const UPRIGHT: Orientation = { mirror: false, flip: false, rotate: 0 };
export const isUpright = (o: Orientation) => !o.mirror && !o.flip && !o.rotate;
export const turned = (o: Orientation) => o.rotate % 180 !== 0;
export const rotateNext = (o: Orientation): Orientation => ({ ...o, rotate: ((o.rotate + 90) % 360) as Orientation["rotate"] });

export function orientationTransform(o: Orientation): string | undefined {
  if (isUpright(o)) return undefined;
  return `rotate(${o.rotate}deg) scale(${o.mirror ? -1 : 1}, ${o.flip ? -1 : 1})`;
}

/**
 * Screen point → point on the upright picture (px in its layout box), or null when outside it.
 * Undoes the turn (around the picture's centre) and the zoom `scale`.
 */
export function toImagePoint(
  rect: { left: number; top: number; width: number; height: number },
  w: number,
  h: number,
  clientX: number,
  clientY: number,
  o: Orientation,
  scale = 1,
) {
  if (!w || !h) return null;
  const dx = (clientX - (rect.left + rect.width / 2)) / scale;
  const dy = (clientY - (rect.top + rect.height / 2)) / scale;
  const t = (o.rotate * Math.PI) / 180;
  let lx = dx * Math.cos(t) + dy * Math.sin(t);
  let ly = -dx * Math.sin(t) + dy * Math.cos(t);
  if (o.mirror) lx = -lx;
  if (o.flip) ly = -ly;
  const x = w / 2 + lx;
  const y = h / 2 + ly;
  if (x < 0 || y < 0 || x > w || y > h) return null;
  return { x, y, w, h };
}

export const PHI = (1 + Math.sqrt(5)) / 2;

/** Golden spiral in a φ×1 box, built from shrinking squares (each arc = a quarter circle). */
function goldenSpiralPath(): string {
  // Rectangle left to carve: x, y, w, h. Squares are cut from the left, top, right, bottom in turn.
  let [x, y, w, h] = [0, 0, PHI, 1];
  let d = "M 0 1";
  for (let i = 0; i < 10; i++) {
    const s = Math.min(w, h);
    const side = i % 4;
    if (side === 0) {
      d += ` A ${s} ${s} 0 0 1 ${x + s} ${y}`;
      x += s;
      w -= s;
    } else if (side === 1) {
      d += ` A ${s} ${s} 0 0 1 ${x + w} ${y + s}`;
      y += s;
      h -= s;
    } else if (side === 2) {
      d += ` A ${s} ${s} 0 0 1 ${x + w - s} ${y + h}`;
      w -= s;
    } else {
      d += ` A ${s} ${s} 0 0 1 ${x} ${y + h - s}`;
      h -= s;
    }
  }
  return d;
}
export const SPIRAL = goldenSpiralPath();
/** The spiral's four corners: one tap on "turn" moves it to the next. */
export const SPIRAL_FLIPS = ["", `translate(${PHI} 0) scale(-1 1)`, `translate(${PHI} 1) scale(-1 -1)`, `translate(0 1) scale(1 -1)`];

/** Read one pixel of the picture at a relative point (0–1). Null when the host blocks reading pixels. */
export async function sampleImageColor(src: string, rx: number, ry: number): Promise<string | null> {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = src;
  try {
    await img.decode();
  } catch {
    return null;
  }
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  const sx = Math.min(img.naturalWidth - 1, Math.max(0, Math.floor(rx * img.naturalWidth)));
  const sy = Math.min(img.naturalHeight - 1, Math.max(0, Math.floor(ry * img.naturalHeight)));
  ctx.drawImage(img, sx, sy, 1, 1, 0, 0, 1, 1);
  try {
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
  } catch {
    return null;
  }
}

/** A colour's codes, each copied on its own. CMYK is a naive conversion (no ICC profile): a start for print, not a proof. */
export function colorCodes(hex: string): [name: "HEX" | "RGB" | "CMYK" | "Figma", value: string][] {
  const h = toHexColor(hex).toUpperCase();
  const [c, m, y, k] = cmykText(h).split(",").map((v) => v.trim());
  return [
    ["HEX", h],
    ["RGB", rgbText(h)],
    ["CMYK", `C${c} M${m} Y${y} K${k}`],
    // Figma variable (design token JSON), pasted into Figma's Variables panel.
    ["Figma", JSON.stringify({ $type: "color", $value: h })],
  ];
}

/** Showcase filtered to one tone (Main reads `?color=2e4a6b`). */
export const toneSearchHref = (hex: string) => `/?color=${toHexColor(hex).replace("#", "").toLowerCase()}`;

export const LOUPE_ZOOMS = [2, 4, 8] as const;
