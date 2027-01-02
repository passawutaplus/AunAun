/* Takes the background away from a picture of a work. Everything happens in this browser: the picture isn't sent anywhere. */
import { withoutChunkReload } from "@/lib/lazyWithRetry";
import { asData } from "./photos";

/** `src` = the work alone on nothing, trimmed. `fill` = how much of its own box it covers: 1 for a sheet, 0.6 for a figure. */
export type Cut = { src: string; w: number; h: number; fill: number; /** It runs off the picture, or hardly anything was found. */ doubtful: boolean; /** What is behind it has many colours, so a part of it may be gone. */ messy?: boolean; /** A flat thing with four corners, turned level: a print, a card, a scarf. */ flat?: { src: string; w: number; h: number } };

const SIDE = 320;
type Net = (rgb: Float32Array) => Promise<Float32Array>;
/** A file, as long as it keeps coming: 20 seconds of nothing and it gives up. */
async function bytes(url: string): Promise<ArrayBuffer> {
  const stop = new AbortController(), parts: Uint8Array[] = [];
  let idle = setTimeout(() => stop.abort(), 20000);
  try {
    const r = await fetch(url, { signal: stop.signal });
    if (!r.ok || !r.body) throw new Error(`${r.status} ${url}`);
    for (const from = r.body.getReader(); ;) { const { done, value } = await from.read(); if (done) break; parts.push(value); clearTimeout(idle); idle = setTimeout(() => stop.abort(), 20000); }
  } finally { clearTimeout(idle); }
  return new Blob(parts as BlobPart[]).arrayBuffer();
}
let net: Promise<Net> | undefined;
/** 15 MB the first time, kept by the browser after that. So it waits for the first cut. */
const load = () => (net ??= (async (): Promise<Net> => {
  // A missing part makes the site load itself again. Not for this: the cover does the job, and a dialog is open.
  const parts = withoutChunkReload(() => [import("../../node_modules/onnxruntime-web/dist/ort.wasm.min.mjs"), import("../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url"), import("../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs?url"), import("./cut/u2netp.onnx?url")] as const);
  const [ort, { default: wasm }, { default: mjs }, { default: model }] = await Promise.all(parts);
  // It never tries again after a file that didn't come, so the files come first.
  const [code, net] = await Promise.all([bytes(wasm), bytes(model), bytes(mjs)]);
  ort.env.wasm.wasmPaths = { wasm, mjs };
  ort.env.wasm.wasmBinary = code;
  ort.env.wasm.numThreads = 1;
  const s = await ort.InferenceSession.create(new Uint8Array(net), { executionProviders: ["wasm"] });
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
  const pic = await open(src), [, s] = canvas(SIDE, SIDE), n = SIDE * SIDE;
  s.drawImage(pic, 0, 0, SIDE, SIDE);
  const d = s.getImageData(0, 0, SIDE, SIDE), clear = count(n, (i) => d.data[i * 4 + 3] < 20) > n * 0.02;
  // Cut out already: then that is the shape.
  let messy = false;
  if (!clear) {
    const plain = fromPaper(d.data, SIDE, SIDE), mask = await found(d).catch((e) => { if (plain) return plain; throw e; });
    // On one plain colour nothing gets lost: whatever isn't that colour is the work.
    const best = plain && count(n, (i) => mask[i] > 110) < 0.6 * count(n, (i) => plain[i] > 110) ? plain : mask;
    messy = !plain && patchy(d.data, SIDE, SIDE);
    for (let i = 0; i < n; i++) d.data[i * 4 + 3] = best[i];
  }
  const box = boxOf(d.data, SIDE, SIDE);
  if (!box) return { src, w: pic.naturalWidth, h: pic.naturalHeight, fill: 1, doubtful: true };
  s.putImageData(d, 0, 0);
  const k = Math.min(1, 1000 / Math.max(pic.naturalWidth, pic.naturalHeight)), [c, g] = canvas(pic.naturalWidth * k, pic.naturalHeight * k);
  g.drawImage(pic, 0, 0, c.width, c.height);
  const X = c.width / SIDE, Y = c.height / SIDE, corners = cornersOf(d.data, SIDE, SIDE);
  const flat = corners ? level(c, corners.map(([x, y]): Dot => [x * X, y * Y]) as [Dot, Dot, Dot, Dot]) : undefined;
  if (!clear) { g.globalCompositeOperation = "destination-in"; g.imageSmoothingQuality = "high"; g.drawImage(s.canvas, 0, 0, c.width, c.height); }
  const [t, h] = canvas(box.w * X, box.h * Y);
  h.drawImage(c, -box.x * X, -box.y * Y);
  const edges = [box.x < 2, box.y < 2, box.x + box.w > SIDE - 2, box.y + box.h > SIDE - 2].filter(Boolean).length, size = (box.w * box.h) / n;
  return { src: write(t), w: t.width, h: t.height, fill: box.fill, doubtful: !clear && (edges > 1 || size < 0.02 || (messy && box.fill < 0.15)), messy, flat };
}
const count = (n: number, yes: (i: number) => boolean) => { let c = 0; for (let i = 0; i < n; i++) if (yes(i)) c++; return c; };
/** What stands out in a picture, 0 to 255 for every dot. */
async function found(d: ImageData): Promise<Uint8Array> {
  const run = await load(), n = SIDE * SIDE, rgb = new Float32Array(3 * n), mean = [0.485, 0.456, 0.406], sd = [0.229, 0.224, 0.225], mask = new Uint8Array(n);
  let top = 1;
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) top = Math.max(top, d.data[i * 4 + c]);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) rgb[c * n + i] = (d.data[i * 4 + c] / top - mean[c]) / sd[c];
  const out = await run(rgb);
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < n; i++) { lo = Math.min(lo, out[i]); hi = Math.max(hi, out[i]); }
  for (let i = 0; i < n; i++) mask[i] = Math.round(255 * Math.min(1, Math.max(0, ((out[i] - lo) / (hi - lo || 1) - 0.12) / 0.7)));
  return mask;
}

type Rgb = [number, number, number];
const unlike = (a: ArrayLike<number>, p: number, b: ArrayLike<number>) => Math.abs(a[p] - b[0]) + Math.abs(a[p + 1] - b[1]) + Math.abs(a[p + 2] - b[2]);
/** 60 dots along each side, `deep` inside the edge. */
function rimOf(data: ArrayLike<number>, w: number, h: number, deep: number): Rgb[][] {
  const inX = Math.round(w * deep), inY = Math.round(h * deep), sides: Rgb[][] = [[], [], [], []];
  for (let i = 0; i < 60; i++) { const fx = Math.round(inX + ((w - 1 - 2 * inX) * i) / 59), fy = Math.round(inY + ((h - 1 - 2 * inY) * i) / 59); [[fx, inY], [fx, h - 1 - inY], [inX, fy], [w - 1 - inX, fy]].forEach(([x, y], k) => { const p = (y * w + x) * 4; if (data[p + 3] > 200) sides[k].push([data[p], data[p + 1], data[p + 2]]); }); }
  return sides;
}
/** The one colour along the edge of a picture, if it is one. */
function paperOf(data: ArrayLike<number>, w: number, h: number, deep: number): Rgb | null {
  const rim = rimOf(data, w, h, deep).flat();
  // Mostly see-through: something cut out, not a sheet.
  if (rim.length < 180) return null;
  const mid = [0, 1, 2].map((c) => rim.map((r) => r[c]).sort((a, b) => a - b)[rim.length >> 1]) as Rgb;
  return rim.filter((r) => unlike(r, 0, mid) > EDGE).length > rim.length * 0.15 ? null : mid;
}
/** Many colours behind it: from one dot of the edge to the next it jumps. A wall with light on it changes slowly. */
export const patchy = (data: ArrayLike<number>, w: number, h: number) => { const steps = rimOf(data, w, h, 0.015).flatMap((s) => s.slice(1).map((c, i) => unlike(c, 0, s[i]))); return steps.filter((d) => d > 45).length > steps.length * 0.2; };
/** On one plain colour: all that the colour, coming in from the edge, doesn't reach. Nothing when the edge has more colours. */
export function fromPaper(data: ArrayLike<number>, w: number, h: number): Uint8Array | null {
  const paper = paperOf(data, w, h, 0.01);
  if (!paper) return null;
  const mask = new Uint8Array(w * h).fill(255), queue: number[] = [], go = (x: number, y: number) => { const p = y * w + x; if (x >= 0 && y >= 0 && x < w && y < h && mask[p] && unlike(data, p * 4, paper) <= EDGE) { mask[p] = 0; queue.push(p); } };
  for (let x = 0; x < w; x++) { go(x, 0); go(x, h - 1); }
  for (let y = 0; y < h; y++) { go(0, y); go(w - 1, y); }
  for (let q = 0; q < queue.length; q++) { const x = queue[q] % w, y = (queue[q] / w) | 0; go(x - 1, y); go(x + 1, y); go(x, y - 1); go(x, y + 1); }
  const left = count(w * h, (i) => mask[i] > 0);
  return left > w * h * 0.01 && left < w * h * 0.9 ? mask : null;
}

/** How far apart two shapes are, width to height: 0 = the same. */
export const off = (a: number, b: number) => Math.abs(Math.log(a / b));
/** A picture of something that hangs: the work alone when there is a wall around it, or all of it when the picture is the work. `near` = it has the shape it is listed with. */
export async function hanging(src: string, shape: number, cloth = false): Promise<{ src: string; ratio: number; near: boolean; whole: boolean; messy?: boolean }> {
  const pic = await open(src), ratio = pic.naturalWidth / pic.naturalHeight, whole = { src, ratio, near: off(ratio, shape) < 0.16, whole: true };
  const c = await cutOut(src).catch((e) => { if (whole.near) return null; throw e; });
  if (!c || c.doubtful) return whole;
  const of = (x: { src: string; w: number; h: number }) => ({ src: x.src, ratio: x.w / x.h, near: off(x.w / x.h, shape) < 0.3, whole: false, messy: c.messy });
  // Tassels, a rod and a cord aren't in a straight frame.
  if (cloth) return whole.near && c.fill < 0.5 ? whole : { ...of(c), near: true };
  // A sun in a painting stands out too, so it has to have the shape of the work.
  if (c.flat && c.flat.w > 120 && (off(c.flat.w / c.flat.h, shape) < (whole.near ? 0.12 : 0.3) || (!whole.near && off(c.flat.w / c.flat.h, 1 / shape) < 0.3))) return { ...of(c.flat), near: true };
  return whole.near || c.fill < 0.86 ? whole : of(c);
}

/** How far from the paper a colour has to be. Lower takes shadows along, higher loses pale stickers. */
const EDGE = 26;
type Found = { box: [number, number, number, number]; dots: number[] };
/** The pieces on a sheet, as [x, y, w, h] in its own dots: what differs from the colour the sheet has along its edge. `most` = how many the artist says there are. */
export function piecesOf(data: ArrayLike<number>, w: number, h: number, most = Infinity): Found[] {
  // A sheet has one colour along its edge; a picture printed to the edge doesn't.
  const mid = paperOf(data, w, h, 0.06) ?? paperOf(data, w, h, 0.01), wide = Math.max(1, Math.round(w / 110));
  if (!mid) return [];
  const area = (all: Found[]) => all.reduce((n, { box: [, , a, b] }) => n + a * b, 0);
  const usual = piecesAt(data, w, h, mid, EDGE, wide), pale = piecesAt(data, w, h, mid, EDGE / 2, wide);
  // White on white: the faint line around each is what tells them.
  const first = pale.length >= usual.length && area(pale) > 1.3 * area(usual) ? pale : usual;
  if (most === Infinity || first.length === most) return inRows(first, h);
  // Close together, they come as one: then look more sharply.
  const other = [usual, pale];
  for (let g = wide - 1; g >= 0; g--) other.push(piecesAt(data, w, h, mid, EDGE, g), piecesAt(data, w, h, mid, EDGE / 2, g));
  const exact = other.filter((o) => o.length === most).sort((a, b) => area(b) - area(a))[0];
  if (exact) return inRows(exact, h);
  const out = first.length > most ? first : other.filter((o) => o.length > most).sort((a, b) => a.length - b.length)[0] ?? first;
  // More than the artist says there are: the nearest two belong together, such as a cup and its steam.
  const gap = ([a, b, c, d]: number[], [e, f, g, i]: number[]) => Math.hypot(Math.max(0, e - a - c, a - e - g), Math.max(0, f - b - d, b - f - i));
  while (out.length > Math.max(1, most)) {
    let pair = [0, 1], near = Infinity;
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) { const g = gap(out[i].box, out[j].box); if (g < near) { near = g; pair = [i, j]; } }
    const [p] = out.splice(pair[1], 1), q = out[pair[0]], x = Math.min(p.box[0], q.box[0]), y = Math.min(p.box[1], q.box[1]);
    q.box = [x, y, Math.max(p.box[0] + p.box[2], q.box[0] + q.box[2]) - x, Math.max(p.box[1] + p.box[3], q.box[1] + q.box[3]) - y]; q.dots = q.dots.concat(p.dots);
  }
  return inRows(out, h);
}
/** As you read them: row by row. */
function inRows(all: Found[], h: number): Found[] {
  const mid = (f: Found) => f.box[1] + f.box[3] / 2, rows: Found[][] = [];
  for (const f of [...all].sort((a, b) => mid(a) - mid(b))) { const row = rows[rows.length - 1]; if (row && mid(f) - mid(row[0]) < h * 0.08) row.push(f); else rows.push([f]); }
  return rows.flatMap((r) => r.sort((a, b) => a.box[0] - b.box[0]));
}
function piecesAt(data: ArrayLike<number>, w: number, h: number, paper: Rgb, edge: number, grow: number): Found[] {
  const on = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const p = (y * w + x) * 4; if (data[p + 3] > 200 && unlike(data, p, paper) > edge) for (let j = -grow; j <= grow; j++) for (let i = -grow; i <= grow; i++) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < w && Y < h) on[Y * w + X] = 1; } }
  const out: Found[] = [], seen = new Uint8Array(w * h);
  for (let s = 0; s < w * h; s++) {
    if (!on[s] || seen[s]) continue;
    const dots = [s]; seen[s] = 1; let x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (let q = 0; q < dots.length; q++) { const p = dots[q], x = p % w, y = (p / w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); for (const t of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (t >= 0 && t < w * h && on[t] && !seen[t]) { seen[t] = 1; dots.push(t); } }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    // The shadow along an edge of the sheet is long and thin, or touches it.
    if (dots.length > w * h * (edge < EDGE ? 0.002 : 0.006) && bw > w * 0.04 && bh > h * 0.04 && !(x0 < 2 && y0 < 2) && Math.max(bw / bh, bh / bw) < 8 && bw * bh < w * h * 0.9) out.push({ box: [x0, y0, bw, bh], dots });
  }
  // What lies inside another is part of it: the eyes in a face that is only an outline.
  return out.filter((a) => !out.some((b) => a !== b && a.box[0] >= b.box[0] && a.box[1] >= b.box[1] && a.box[0] + a.box[2] <= b.box[0] + b.box[2] && a.box[1] + a.box[3] <= b.box[1] + b.box[3]));
}

/** One sticker of a sheet: `part` = how wide it is beside the whole sheet, `at` = where its left top corner is, in widths of the sheet. */
export type Piece = { src: string; w: number; h: number; part: number; at: [number, number] };
/** The stickers of a sheet, each with the white rim it is cut with. Nothing when it isn't a sheet of several things. */
export async function sheetPieces(sheet: { src: string }, most = Infinity): Promise<Piece[]> {
  const pic = await open(sheet.src), k = 360 / Math.max(pic.naturalWidth, pic.naturalHeight), [s, g] = canvas(pic.naturalWidth * k, pic.naturalHeight * k);
  g.drawImage(pic, 0, 0, s.width, s.height);
  const w = s.width, h = s.height;
  let all = piecesOf(g.getImageData(0, 0, w, h).data, w, h, most);
  // Three pins that touch make one strip, three times as long as it is wide.
  if (all.length === 1 && most > 1 && most < 9) {
    const [{ box: [x, y, bw, bh], dots }] = all, tall = bh > bw, one = (tall ? bh : bw) / most;
    if (off((tall ? bh / bw : bw / bh), most) < 0.25) all = Array.from({ length: most }, (_, i): Found => { const from = (tall ? y : x) + one * i, mine = dots.filter((p) => { const t = tall ? (p / w) | 0 : p % w; return t >= from && t < from + one; }); return { box: tall ? [x, Math.round(from), bw, Math.round(one)] : [Math.round(from), y, Math.round(one), bh], dots: mine }; });
  }
  return all.slice(0, 20).map(({ box: [x, y, bw, bh], dots }) => {
    const pad = Math.ceil(w / 90), W = bw + 2 * pad, H = bh + 2 * pad, Z = Math.min(pic.naturalWidth / w, 400 / Math.max(W, H)), [m, mg] = canvas(W, H), mask = mg.createImageData(W, H);
    // Its outline with the holes filled: whatever the outside can't reach belongs to it.
    const mine = new Uint8Array(W * H), out = new Uint8Array(W * H), queue = [0];
    for (const p of dots) { const px = (p % w) - x + pad, py = ((p / w) | 0) - y + pad; if (px >= 0 && py >= 0 && px < W && py < H) mine[py * W + px] = 1; }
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
    return { src: write(r), w: r.width, h: r.height, part: W / w, at: [(x - pad) / w, (y - pad) / w] };
  });
}

/** The stickers in a picture: as it is, or once the table it was photographed on is gone. Fewer than two = it is one thing. */
export async function stickersIn(src: string, most = Infinity): Promise<Piece[]> {
  const here = await sheetPieces({ src }, most);
  if (here.length > 1) return here;
  const c = await cutOut(src).catch(() => null);
  return !c || c.doubtful ? [] : sheetPieces(c.flat ?? c, most);
}
/** Why a picture is no use for showing a work, if it is none. */
export async function useless(src: string): Promise<"small" | "blank" | ""> {
  const pic = await open(src), [, g] = canvas(48, 48);
  if (Math.min(pic.naturalWidth, pic.naturalHeight) < 120) return "small";
  g.drawImage(pic, 0, 0, 48, 48);
  const d = g.getImageData(0, 0, 48, 48).data, alike = (c: number) => { let lo = 255, hi = 0; for (let i = c; i < d.length; i += 4) { lo = Math.min(lo, d[i]); hi = Math.max(hi, d[i]); } return hi - lo < 8; };
  return [0, 1, 2, 3].every(alike) ? "blank" : "";
}
