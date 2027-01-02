/**
 * The mark on a saved work (owner decision 2027-01-02): pages show the clean picture, and "Save image" gives a copy
 * with a faint diagonal, tiled "artist · samecor" on it, for every work old and new. Stored files are never changed.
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

/**
 * The picture with the mark on it, at the same pixel size. PNG stays PNG; anything else becomes a high-quality
 * JPEG, which every phone's photo library takes. Throws rather than ever giving back a clean picture.
 */
export async function watermarkImage(picture: Blob, artistName: string): Promise<Blob> {
  const bmp = await createImageBitmap(picture);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = bmp.width;
    canvas.height = bmp.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("watermark failed");
    const png = picture.type === "image/png";
    if (!png) {
      ctx.fillStyle = "#ffffff"; // JPEG has no transparency
      ctx.fillRect(0, 0, bmp.width, bmp.height);
    }
    ctx.drawImage(bmp, 0, 0);
    drawWatermark(ctx, bmp.width, bmp.height, watermarkLabel(artistName));
    return await toBlob(canvas, png ? "image/png" : "image/jpeg", 0.95);
  } finally {
    bmp.close?.();
  }
}
