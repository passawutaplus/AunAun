import { L, LANG, T } from "./i18n";
import { ART } from "./art";
import type { Persona } from "./persona";

/**
 * A 1080×1920 picture of the "คุณเป็นสายไหน" result, for an IG Story or a LINE chat (AI review 2026-12-31:
 * people want to post the card, not a link). Drawn on a canvas from the same character and the page's font.
 */

function svgImage(svg: string): Promise<HTMLImageElement> {
  return new Promise((ok, bad) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => bad(new Error("image"));
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.replace("<svg ", '<svg width="800" height="800" '))}`;
  });
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  // Thai has no spaces between words, so break on spaces first and then by characters when a piece is too wide.
  const out: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const tryLine = line ? `${line} ${word}` : word;
    if (ctx.measureText(tryLine).width <= max) line = tryLine;
    else {
      if (line) out.push(line);
      line = word;
    }
  }
  if (line) out.push(line);
  return out;
}

export async function resultImage(p: Persona, host: string): Promise<Blob> {
  await document.fonts?.ready;
  const W = 1080;
  const H = 1920;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("canvas");
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#fdeae7");
  g.addColorStop(0.55, "#ffffff");
  g.addColorStop(1, "#ffffff");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#ee3d29";
  ctx.fillRect(0, 0, W, 18);
  ctx.fillRect(0, H - 18, W, 18);
  const font = (w: number, s: number) => `${w} ${s}px "IBM Plex Sans Thai", system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.fillStyle = "#282929";
  ctx.font = font(700, 54);
  ctx.fillText("samecor.", W / 2, 150);
  ctx.fillStyle = "#c62f1d";
  ctx.font = font(600, 40);
  ctx.fillText(L("ผลแบบสอบถามของฉัน", "My survey result"), W / 2, 250);
  const art = await svgImage(ART[p.key] ?? "");
  ctx.drawImage(art, (W - 720) / 2, 320, 720, 720);
  ctx.fillStyle = "#55585a";
  ctx.font = font(400, 46);
  ctx.fillText(L("ฉันคือ", "I am"), W / 2, 1140);
  ctx.fillStyle = "#282929";
  ctx.font = font(700, 112);
  ctx.fillText(T(p.name), W / 2, 1280);
  ctx.fillStyle = "#55585a";
  ctx.font = font(400, 42);
  if (LANG !== "en") ctx.fillText(p.en, W / 2, 1350);
  ctx.fillStyle = "#282929";
  ctx.font = font(400, 46);
  wrap(ctx, T(p.line), 880).forEach((l, i) => ctx.fillText(l, W / 2, 1460 + i * 66));
  ctx.fillStyle = "#ee3d29";
  const bw = 760;
  ctx.beginPath();
  ctx.roundRect((W - bw) / 2, 1650, bw, 110, 55);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = font(600, 44);
  ctx.fillText(L("คุณเป็นสายไหน มาตอบกัน", "Which type are you? Find out"), W / 2, 1720);
  ctx.fillStyle = "#55585a";
  ctx.font = font(400, 38);
  ctx.fillText(`${host}/survey`, W / 2, 1840);
  return await new Promise<Blob>((ok, bad) => c.toBlob((b) => (b ? ok(b) : bad(new Error("picture"))), "image/png"));
}
