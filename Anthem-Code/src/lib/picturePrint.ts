import { supabase } from "@/integrations/supabase/client";
import { proxiedImageUrl } from "@/lib/imageProxy";

/**
 * Fingerprints of a published work's pictures, so a copy of someone else's work is noticed (owner 2027-01-02).
 * 64-bit difference hash: it survives resizing, recompression and colour changes. Each picture also leaves the prints
 * of its mirrored and cropped (up to 20% off each side) versions; a new picture is compared as it is.
 * The database does the comparing and tells only the team (public.check_copied_pictures).
 */
const CROPS = [0, 0.03, 0.06, 0.1, 0.15, 0.2];
const COLS = 9;
const ROWS = 8;
const SIDE = 256;

/** Mean brightness of each cell of a COLS × ROWS grid over the picture minus `crop` of every side. */
function cells(grey: Float32Array, w: number, h: number, crop: number): number[] {
  const x0 = w * crop;
  const y0 = h * crop;
  const cw = (w - 2 * x0) / COLS;
  const ch = (h - 2 * y0) / ROWS;
  const out: number[] = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      let sum = 0;
      let n = 0;
      for (let y = Math.floor(y0 + r * ch); y < Math.max(Math.floor(y0 + r * ch) + 1, Math.floor(y0 + (r + 1) * ch)); y++) {
        for (let x = Math.floor(x0 + c * cw); x < Math.max(Math.floor(x0 + c * cw) + 1, Math.floor(x0 + (c + 1) * cw)); x++) {
          sum += grey[y * w + x];
          n++;
        }
      }
      out.push(Math.round(sum / n));
    }
  }
  return out;
}

function hash(grid: number[], mirrored: boolean): string {
  let hex = "";
  let nibble = 0;
  let k = 0;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS - 1; c++) {
      const a = grid[r * COLS + (mirrored ? COLS - 1 - c : c)];
      const b = grid[r * COLS + (mirrored ? COLS - 2 - c : c + 1)];
      nibble = (nibble << 1) | (b > a ? 1 : 0);
      if (++k % 4 === 0) {
        hex += nibble.toString(16);
        nibble = 0;
      }
    }
  }
  return hex;
}

/** Almost one flat colour: its print says nothing and would match every other plain picture. */
function plain(grid: number[]): boolean {
  let steps = 0;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS - 1; c++) if (Math.abs(grid[r * COLS + c] - grid[r * COLS + c + 1]) >= 3) steps++;
  return steps < 20;
}

/** Prints of a picture given as brightness values; [0] is the picture itself. Empty for a plain one. */
export function printsOf(grey: Float32Array, w: number, h: number): string[] {
  if (w < COLS * 2 || h < ROWS * 2) return [];
  const grids = CROPS.map((c) => cells(grey, w, h, c));
  if (plain(grids[0])) return [];
  return grids.flatMap((g) => [hash(g, false), hash(g, true)]);
}

async function printPicture(url: string): Promise<string[]> {
  const res = await fetch(proxiedImageUrl(url, 384));
  if (!res.ok) return [];
  const bmp = await createImageBitmap(await res.blob());
  const k = Math.min(1, SIDE / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * k));
  const h = Math.max(1, Math.round(bmp.height * k));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return [];
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const px = ctx.getImageData(0, 0, w, h).data;
  const grey = new Float32Array(w * h);
  for (let i = 0; i < grey.length; i++) grey[i] = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
  return printsOf(grey, w, h);
}

const MAX_PICTURES = 80;

/** Prints of a work's pictures; one that cannot be read is left out. */
export async function printWork(urls: readonly (string | null | undefined)[]): Promise<{ u: string; h: string[] }[]> {
  const out: { u: string; h: string[] }[] = [];
  const all = [...new Set(urls.filter((u): u is string => !!u))].slice(0, MAX_PICTURES);
  for (const u of all) {
    const h = await printPicture(u).catch(() => []);
    if (h.length) out.push({ u, h });
  }
  return out;
}

/** After a work went public (or changed while public). Never throws: publishing does not wait for it. */
export async function checkCopiedPictures(projectId: string, urls: readonly (string | null | undefined)[]): Promise<void> {
  try {
    const prints = await printWork(urls);
    if (!prints.length) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (supabase.rpc as any)("check_copied_pictures", { _project_id: projectId, _prints: prints });
  } catch {
    // Missed this time; the next save of the work tries again.
  }
}
