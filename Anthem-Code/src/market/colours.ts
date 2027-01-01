/** The colours a buyer can look for. [name, Thai, swatch] */
export const COLOURS: [name: string, th: string, hex: string][] = [
  ["Red", "แดง", "#d23a2e"], ["Orange", "ส้ม", "#ec7a2c"], ["Yellow", "เหลือง", "#f0c435"], ["Green", "เขียว", "#4b8a55"], ["Blue", "น้ำเงิน ฟ้า", "#3a6fb5"], ["Purple", "ม่วง", "#7d57a8"],
  ["Pink", "ชมพู", "#ea9bb4"], ["Brown", "น้ำตาล", "#85593a"], ["Cream", "ครีม", "#eadfc8"], ["White", "ขาว", "#ffffff"], ["Grey", "เทา", "#9a9a96"], ["Black", "ดำ", "#222222"],
];

/** What people would call one dot of a picture. */
export function colourName(r: number, g: number, b: number): string {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 510;
  const s = d ? d / (255 - Math.abs(max + min - 255)) : 0;
  const h = !d ? 0 : max === r ? (((g - b) / d + 6) % 6) * 60 : max === g ? ((b - r) / d + 2) * 60 : ((r - g) / d + 4) * 60;
  if (l < 0.14) return "Black";
  if (d < 22 || s < 0.12) return l > 0.9 ? "White" : l < 0.24 ? "Black" : l > 0.8 && h > 15 && h < 75 && d > 8 ? "Cream" : "Grey";
  if (h >= 20 && h < 70 && l > 0.76 && d < 75) return "Cream";
  if (h >= 320 || h < 12) return l > 0.66 || (h >= 320 && h < 345 && l > 0.45) ? "Pink" : l < 0.24 ? "Brown" : "Red";
  if (h < 42) return l < 0.42 || s < 0.38 ? "Brown" : l > 0.76 && h < 22 ? "Pink" : "Orange";
  if (h < 68) return l < 0.34 ? "Brown" : "Yellow";
  if (h < 168) return "Green";
  if (h < 255) return "Blue";
  return "Purple";
}

/**
 * The one to three colours that fill a picture. `data` = red, green, blue, alpha of every dot, `side` dots to a line.
 * A photo of a work has the wall around it: the edges are left out, and plain grey and white count for little beside a real colour.
 */
export function coloursIn(data: ArrayLike<number>, side = 48): string[] {
  const n = new Map<string, number>();
  const edge = Math.floor(side * 0.16);
  let all = 0;
  for (let i = 0; i + 3 < data.length; i += 4) {
    const x = (i / 4) % side, y = Math.floor(i / 4 / side);
    if (x < edge || y < edge || x >= side - edge || y >= side - edge || data[i + 3] < 128) continue;
    const name = colourName(data[i], data[i + 1], data[i + 2]);
    const w = name === "White" || name === "Grey" ? 0.12 : name === "Cream" ? 0.4 : 1;
    n.set(name, (n.get(name) ?? 0) + w);
    all += w;
  }
  const top = [...n].sort((a, b) => b[1] - a[1]);
  return top.filter(([, k], i) => !i || k / all >= 0.13).slice(0, 3).map(([name]) => name);
}

/** Read from a picture on this page. Nothing when it can't be read: then the artist picks. */
export async function coloursOf(src: string): Promise<string[]> {
  if (!src) return [];
  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = src;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = c.height = 48;
    const g = c.getContext("2d", { willReadFrequently: true })!;
    g.drawImage(img, 0, 0, 48, 48);
    return coloursIn(g.getImageData(0, 0, 48, 48).data);
  } catch { return []; }
}

/** Where a work would hang or stand. */
export const ROOMS: [name: string, th: string][] = [["Living room", "ห้องนั่งเล่น"], ["Bedroom", "ห้องนอน"], ["Work room", "ห้องทำงาน"], ["Dining and kitchen", "ห้องอาหาร ครัว"], ["Hallway", "ทางเดิน"], ["Kids' room", "ห้องเด็ก"]];
