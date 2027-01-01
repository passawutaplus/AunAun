/* Takes the background away from a picture of a work. Everything happens in this browser: the picture isn't sent anywhere. */
import { asData } from "./photos";

/** `src` = the work alone on nothing, trimmed. `fill` = how much of its own box it covers: 1 for a sheet, 0.6 for a figure. */
export type Cut = { src: string; w: number; h: number; fill: number; /** It runs off the picture, or hardly anything was found. */ doubtful: boolean; /** A flat thing with four corners, turned level: a print, a card, a scarf. */ flat?: { src: string; w: number; h: number } };

const SIDE = 320;
type Net = (rgb: Float32Array) => Promise<Float32Array>;
let net: Promise<Net> | undefined;
/** 15 MB the first time, kept by the browser after that. So it waits for the first cut. */
const load = () => (net ??= (async (): Promise<Net> => {
  const [ort, { default: wasm }, { default: mjs }, { default: model }] = await Promise.all([
    import("../../node_modules/onnxruntime-web/dist/ort.wasm.min.mjs"), import("../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url"), import("../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs?url"), import("./cut/u2netp.onnx?url"),
  ]);
  ort.env.wasm.wasmPaths = { wasm, mjs };
  ort.env.wasm.numThreads = 1;
  const s = await ort.InferenceSession.create(model, { executionProviders: ["wasm"] });
  return async (rgb) => (await s.run({ [s.inputNames[0]]: new ort.Tensor("float32", rgb, [1, 3, SIDE, SIDE]) }, [s.outputNames[0]]))[s.outputNames[0]].data as Float32Array;
})().catch((e) => { net = undefined; throw e; }));

const canvas = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return [c, c.getContext("2d", { willReadFrequently: true })!] as const; };
const open = async (src: string) => { const p = new Image(); p.src = await asData(src); await p.decode(); return p; };

/** The box around everything that is not see-through. */
export function boxOf(data: ArrayLike<number>, w: number, h: number): { x: number; y: number; w: number; h: number; fill: number } | null {
  let x0 = w, y0 = h, x1 = -1, y1 = -1, n = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > 110) { n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return n ? { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, fill: n / ((x1 - x0 + 1) * (y1 - y0 + 1)) } : null;
}

type Dot = [number, number];
/** The four corners of a flat thing, clockwise from the top left. Nothing when it has another shape. */
export function cornersOf(data: ArrayLike<number>, w: number, h: number): [Dot, Dot, Dot, Dot] | null {
  const far = [Infinity, -Infinity, -Infinity, Infinity], at: Dot[] = [];
  let n = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (data[(y * w + x) * 4 + 3] <= 110) continue;
    n++;
    if (x + y < far[0]) { far[0] = x + y; at[0] = [x, y]; }
    if (x - y > far[1]) { far[1] = x - y; at[1] = [x + 1, y]; }
    if (x + y > far[2]) { far[2] = x + y; at[2] = [x + 1, y + 1]; }
    if (x - y < far[3]) { far[3] = x - y; at[3] = [x, y + 1]; }
  }
  if (n < w * h * 0.01) return null;
  const area = Math.abs(at.reduce((sum, [x, y], i) => { const [X, Y] = at[(i + 1) % 4]; return sum + x * Y - X * y; }, 0)) / 2;
  return area / n > 0.94 && area / n < 1.05 ? (at as [Dot, Dot, Dot, Dot]) : null;
}

/** The part of a picture between four corners, as if seen straight on. */
function level(from: HTMLCanvasElement, at: [Dot, Dot, Dot, Dot]): { src: string; w: number; h: number } {
  const mid: Dot = [at.reduce((n, p) => n + p[0], 0) / 4, at.reduce((n, p) => n + p[1], 0) / 4];
  // A hair inside its edge, so nothing of what was behind comes along.
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = at.map(([x, y]): Dot => [x + (mid[0] - x) * 0.012, y + (mid[1] - y) * 0.012]);
  const side = (a: number, b: number, c: number, d: number) => Math.hypot(a - c, b - d);
  const W = Math.max(8, Math.round((side(x0, y0, x1, y1) + side(x3, y3, x2, y2)) / 2)), H = Math.max(8, Math.round((side(x0, y0, x3, y3) + side(x1, y1, x2, y2)) / 2));
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3, D = dx1 * dy2 - dx2 * dy1 || 1;
  const g = (dx3 * dy2 - dx2 * dy3) / D, q = (dx1 * dy3 - dx3 * dy1) / D, a = x1 - x0 + g * x1, b = x3 - x0 + q * x3, d = y1 - y0 + g * y1, e = y3 - y0 + q * y3;
  const w = from.width, h = from.height, src = from.getContext("2d")!.getImageData(0, 0, w, h).data, [c, ctx] = canvas(W, H), out = ctx.createImageData(W, H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const u = (i + 0.5) / W, v = (j + 0.5) / H, k = g * u + q * v + 1, X = Math.max(0, Math.min(w - 1.001, (a * u + b * v + x0) / k - 0.5)), Y = Math.max(0, Math.min(h - 1.001, (d * u + e * v + y0) / k - 0.5));
    const X0 = X | 0, Y0 = Y | 0, fx = X - X0, fy = Y - Y0, p = (Y0 * w + X0) * 4, o = (j * W + i) * 4;
    for (let t = 0; t < 3; t++) out.data[o + t] = (src[p + t] * (1 - fx) + src[p + 4 + t] * fx) * (1 - fy) + (src[p + w * 4 + t] * (1 - fx) + src[p + w * 4 + 4 + t] * fx) * fy;
    out.data[o + 3] = 255;
  }
  ctx.putImageData(out, 0, 0);
  return { src: write(c), w: W, h: H };
}

/** Small enough to keep: the database takes 600,000 letters a picture. */
function write(c: HTMLCanvasElement): string {
  for (let most = Math.max(c.width, c.height), k = 1; ; k *= 0.8) {
    const [d, g] = canvas(c.width * k, c.height * k); g.drawImage(c, 0, 0, d.width, d.height);
    // Safari writes PNG here, which is bigger.
    const s = d.toDataURL("image/webp", 0.85);
    if (s.length < 560000 || most * k < 120) return s;
  }
}

const done = new Map<string, Promise<Cut>>();
/** The same picture is cut once. */
export const cutOut = (src: string): Promise<Cut> => {
  const was = done.get(src);
  if (was) return was;
  const now = cut(src);
  done.set(src, now);
  now.catch(() => done.delete(src));
  return now;
};
async function cut(src: string): Promise<Cut> {
  const [pic, run] = await Promise.all([open(src), load()]);
  const [, s] = canvas(SIDE, SIDE);
  s.drawImage(pic, 0, 0, SIDE, SIDE);
  const d = s.getImageData(0, 0, SIDE, SIDE), n = SIDE * SIDE, rgb = new Float32Array(3 * n), mean = [0.485, 0.456, 0.406], sd = [0.229, 0.224, 0.225];
  let top = 1;
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) top = Math.max(top, d.data[i * 4 + c]);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) rgb[c * n + i] = (d.data[i * 4 + c] / top - mean[c]) / sd[c];
  const out = await run(rgb);
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < n; i++) { lo = Math.min(lo, out[i]); hi = Math.max(hi, out[i]); }
  for (let i = 0; i < n; i++) { const a = (out[i] - lo) / (hi - lo || 1); d.data[i * 4 + 3] = Math.round(255 * Math.min(1, Math.max(0, (a - 0.12) / 0.7))); }
  const box = boxOf(d.data, SIDE, SIDE);
  if (!box) return { src, w: pic.naturalWidth, h: pic.naturalHeight, fill: 1, doubtful: true };
  s.putImageData(d, 0, 0);
  const k = Math.min(1, 1000 / Math.max(pic.naturalWidth, pic.naturalHeight)), [c, g] = canvas(pic.naturalWidth * k, pic.naturalHeight * k);
  g.drawImage(pic, 0, 0, c.width, c.height);
  const X = c.width / SIDE, Y = c.height / SIDE, corners = cornersOf(d.data, SIDE, SIDE);
  const flat = corners ? level(c, corners.map(([x, y]): Dot => [x * X, y * Y]) as [Dot, Dot, Dot, Dot]) : undefined;
  g.globalCompositeOperation = "destination-in"; g.imageSmoothingQuality = "high";
  g.drawImage(s.canvas, 0, 0, c.width, c.height);
  const [t, h] = canvas(box.w * X, box.h * Y);
  h.drawImage(c, -box.x * X, -box.y * Y);
  const edges = [box.x < 2, box.y < 2, box.x + box.w > SIDE - 2, box.y + box.h > SIDE - 2].filter(Boolean).length, size = (box.w * box.h) / n;
  return { src: write(t), w: t.width, h: t.height, fill: box.fill, doubtful: edges > 1 || size < 0.02, flat };
}

/** How far from the paper a colour has to be. Lower takes shadows along, higher loses pale stickers. */
const EDGE = 26;
/** The pieces on a sheet, as [x, y, w, h] in its own dots: what differs from the colour the sheet has along its edge. */
export function piecesOf(data: ArrayLike<number>, w: number, h: number, most = Infinity): { box: [number, number, number, number]; dots: number[] }[] {
  const at = (x: number, y: number) => (y * w + x) * 4, rim: [number, number, number][] = [];
  const inX = Math.round(w * 0.06), inY = Math.round(h * 0.06);
  for (let i = 0; i < 60; i++) { const fx = Math.round(inX + ((w - 1 - 2 * inX) * i) / 59), fy = Math.round(inY + ((h - 1 - 2 * inY) * i) / 59); for (const p of [at(fx, inY), at(fx, h - 1 - inY), at(inX, fy), at(w - 1 - inX, fy)]) if (data[p + 3] > 200) rim.push([data[p], data[p + 1], data[p + 2]]); }
  if (rim.length < 60) return [];
  const mid = [0, 1, 2].map((c) => rim.map((r) => r[c]).sort((a, b) => a - b)[rim.length >> 1]);
  const far = (p: number) => Math.abs(data[p] - mid[0]) + Math.abs(data[p + 1] - mid[1]) + Math.abs(data[p + 2] - mid[2]) > EDGE;
  // A sheet has one colour along its edge; a picture printed to the edge doesn't.
  if (rim.filter((r) => Math.abs(r[0] - mid[0]) + Math.abs(r[1] - mid[1]) + Math.abs(r[2] - mid[2]) > EDGE).length > rim.length * 0.15) return [];
  const on = new Uint8Array(w * h), grow = Math.max(1, Math.round(w / 110));
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (data[at(x, y) + 3] > 200 && far(at(x, y))) for (let j = -grow; j <= grow; j++) for (let i = -grow; i <= grow; i++) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < w && Y < h) on[Y * w + X] = 1; }
  const out: { box: [number, number, number, number]; dots: number[] }[] = [], seen = new Uint8Array(w * h);
  for (let s = 0; s < w * h; s++) {
    if (!on[s] || seen[s]) continue;
    const dots = [s]; seen[s] = 1; let x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (let q = 0; q < dots.length; q++) { const p = dots[q], x = p % w, y = (p / w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); for (const t of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (t >= 0 && t < w * h && on[t] && !seen[t]) { seen[t] = 1; dots.push(t); } }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    // The shadow along an edge of the sheet is long and thin, or touches it.
    if (dots.length > w * h * 0.006 && bw > w * 0.04 && bh > h * 0.04 && !(x0 < 2 && y0 < 2) && Math.max(bw / bh, bh / bw) < 8 && bw * bh < w * h * 0.9) out.push({ box: [x0, y0, bw, bh], dots });
  }
  // More than the artist says there are: the nearest two belong together, such as a cup and its steam.
  const gap = ([a, b, c, d]: number[], [e, f, g, i]: number[]) => Math.hypot(Math.max(0, e - a - c, a - e - g), Math.max(0, f - b - d, b - f - i));
  while (out.length > Math.max(1, most)) {
    let pair = [0, 1], near = Infinity;
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) { const g = gap(out[i].box, out[j].box); if (g < near) { near = g; pair = [i, j]; } }
    const [p] = out.splice(pair[1], 1), q = out[pair[0]], x = Math.min(p.box[0], q.box[0]), y = Math.min(p.box[1], q.box[1]);
    q.box = [x, y, Math.max(p.box[0] + p.box[2], q.box[0] + q.box[2]) - x, Math.max(p.box[1] + p.box[3], q.box[1] + q.box[3]) - y]; q.dots = q.dots.concat(p.dots);
  }
  return out.sort((a, b) => a.box[1] + a.box[3] / 2 - (b.box[1] + b.box[3] / 2) > h * 0.1 ? 1 : a.box[0] - b.box[0]);
}

/** One sticker of a sheet: `part` = how wide it is beside the whole sheet. */
export type Piece = { src: string; w: number; h: number; part: number };
/** The stickers of a sheet, each with the white rim it is cut with. Nothing when it isn't a sheet of several things. */
export async function sheetPieces(sheet: { src: string }, most = Infinity): Promise<Piece[]> {
  const pic = await open(sheet.src), k = 360 / Math.max(pic.naturalWidth, pic.naturalHeight), [s, g] = canvas(pic.naturalWidth * k, pic.naturalHeight * k);
  g.drawImage(pic, 0, 0, s.width, s.height);
  const w = s.width, h = s.height;
  return piecesOf(g.getImageData(0, 0, w, h).data, w, h, most).slice(0, 12).map(({ box: [x, y, bw, bh], dots }) => {
    const pad = Math.ceil(w / 90), W = bw + 2 * pad, H = bh + 2 * pad, Z = Math.min(pic.naturalWidth / w, 400 / Math.max(W, H)), [m, mg] = canvas(W, H), mask = mg.createImageData(W, H);
    // Its outline with the holes filled: whatever the outside can't reach belongs to it.
    const mine = new Uint8Array(W * H), out = new Uint8Array(W * H), queue = [0];
    for (const p of dots) { const px = (p % w) - x + pad, py = ((p / w) | 0) - y + pad; mine[py * W + px] = 1; }
    out[0] = 1;
    for (let q = 0; q < queue.length; q++) { const p = queue[q], px = p % W; for (const t of [px > 0 ? p - 1 : -1, px < W - 1 ? p + 1 : -1, p - W, p + W]) if (t >= 0 && t < W * H && !out[t] && !mine[t]) { out[t] = 1; queue.push(t); } }
    for (let i = 0; i < W * H; i++) { mask.data[i * 4 + 3] = out[i] ? 0 : 255; }
    mg.putImageData(mask, 0, 0);
    const [c, cg] = canvas(W * Z, H * Z), [r, rg] = canvas(W * Z, H * Z), rim = Math.max(2, W * Z * 0.02);
    for (let a = 0; a < 16; a++) rg.drawImage(m, Math.cos((a * Math.PI) / 8) * rim, Math.sin((a * Math.PI) / 8) * rim, c.width, c.height);
    rg.globalCompositeOperation = "source-in"; rg.fillStyle = "#fff"; rg.fillRect(0, 0, r.width, r.height);
    cg.drawImage(m, 0, 0, c.width, c.height); cg.globalCompositeOperation = "source-in";
    cg.drawImage(pic, ((x - pad) / w) * pic.naturalWidth, ((y - pad) / h) * pic.naturalHeight, (W / w) * pic.naturalWidth, (H / h) * pic.naturalHeight, 0, 0, c.width, c.height);
    rg.globalCompositeOperation = "source-over"; rg.drawImage(c, 0, 0);
    return { src: write(r), w: r.width, h: r.height, part: W / w };
  });
}
