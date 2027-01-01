/**
 * Layer 3 of artwork download protection (owner decision 2027-01-01): a faint diagonal, tiled
 * "artist · samecor" mark baked into the picture that visitors see. The picture keeps its size and
 * quality; the clean file is kept privately for the artist (see uploadPrivateOriginal).
 * Style B of the owner's sample sheet: white, ~27% opacity, 25° rotation, repeated.
 */

export const WATERMARK_SITE = "samecor";

export function watermarkLabel(artistName: string): string {
  const name = artistName.replace(/\s+/g, " ").trim().slice(0, 24);
  return name ? `${name} · ${WATERMARK_SITE}` : WATERMARK_SITE;
}

/** Tile geometry as fractions of the picture width (matches the approved sample). */
export const WATERMARK_STYLE = { font: 0.04, stepX: 0.42, stepY: 0.22, rowShift: 0.2, gap: 0.12, angleDeg: 25, alpha: 0.27 } as const;

/** Draw the mark over `ctx` (already holding the picture of size w x h). */
export function drawWatermark(ctx: CanvasRenderingContext2D, w: number, h: number, label: string): void {
  const s = WATERMARK_STYLE;
  ctx.save();
  ctx.globalAlpha = s.alpha;
  ctx.fillStyle = "#ffffff";
  // A hairline shadow keeps the mark readable on white artwork without making it heavier.
  ctx.shadowColor = "rgba(0,0,0,0.35)";
  ctx.shadowBlur = Math.max(1, w * 0.002);
  ctx.font = `500 ${Math.round(w * s.font)}px "IBM Plex Sans", "IBM Plex Sans Thai", system-ui, sans-serif`;
  ctx.textBaseline = "top";
  ctx.translate(w / 2, h / 2);
  ctx.rotate((-s.angleDeg * Math.PI) / 180);
  const reach = Math.hypot(w, h);
  // A long artist name pushes the next one along, so two marks never run into each other.
  const stepX = Math.max(w * s.stepX, ctx.measureText(label).width + w * s.gap);
  const stepY = w * s.stepY;
  let row = 0;
  for (let y = -reach; y < reach; y += stepY, row++) {
    for (let x = -reach; x < reach; x += stepX) ctx.fillText(label, x + (row % 2) * w * s.rowShift, y);
  }
  ctx.restore();
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("watermark failed"))), type, quality));
}

/** The picture with the mark on it, at the same pixel size; same type (PNG stays PNG, others high-quality WebP/JPEG). */
export async function watermarkImage(file: File, artistName: string): Promise<File> {
  const bmp = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = bmp.width;
    canvas.height = bmp.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("watermark failed");
    ctx.drawImage(bmp, 0, 0);
    drawWatermark(ctx, bmp.width, bmp.height, watermarkLabel(artistName));
    const type = file.type === "image/png" ? "image/png" : file.type === "image/jpeg" ? "image/jpeg" : "image/webp";
    const blob = await toBlob(canvas, type, 0.95);
    return new File([blob], file.name, { type });
  } finally {
    bmp.close?.();
  }
}
