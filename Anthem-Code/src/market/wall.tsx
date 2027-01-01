import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { Row } from "./market";
import { shrink } from "./photos";
import { Icon, Sheet, useApp } from "./ui";
import { tx } from "./words";

/* Everything here is in centimetres: the work, the wall and the furniture share one scale, so what you see is how big it is. */
type Room = { name: string; wide: number; high: number; eye: number; say: [string, string]; draw: JSX.Element };
const FLOOR = 24;
/** Drawn from the floor up (y = 0 is the floor, up is negative), around x = 0. */
const ROOMS: Record<string, Room> = {
  sofa: { name: "Sofa", wide: 320, high: 250, eye: 155, say: ["โซฟากว้าง 210 ซม.", "The sofa is 210 cm wide"], draw: <g>
    <path d="M-96 0v-10M96 0v-10" stroke="#5b4a3c" strokeWidth="5" />
    <rect x="-105" y="-44" width="210" height="36" rx="9" fill="#8d8578" /><rect x="-96" y="-82" width="95" height="48" rx="10" fill="#9c9487" /><rect x="1" y="-82" width="95" height="48" rx="10" fill="#9c9487" />
    <rect x="-108" y="-62" width="20" height="54" rx="9" fill="#837b6f" /><rect x="88" y="-62" width="20" height="54" rx="9" fill="#837b6f" />
    <path d="M138 0v-128" stroke="#3b3b39" strokeWidth="2.400" /><path d="M126 0h24" stroke="#3b3b39" strokeWidth="4" /><path d="M124-128h28l-7-26h-14z" fill="#efe6d2" />
  </g> },
  bed: { name: "Bed", wide: 320, high: 250, eye: 165, say: ["เตียงกว้าง 180 ซม.", "The bed is 180 cm wide"], draw: <g>
    <rect x="-96" y="-112" width="192" height="100" rx="8" fill="#a78a6d" /><rect x="-90" y="-56" width="180" height="48" rx="8" fill="#e9e5dc" /><rect x="-80" y="-78" width="74" height="30" rx="11" fill="#f7f5f0" /><rect x="6" y="-78" width="74" height="30" rx="11" fill="#f7f5f0" /><rect x="-90" y="-44" width="180" height="36" rx="8" fill="#9aa5a0" />
    <path d="M-88 0v-9M88 0v-9" stroke="#6d5743" strokeWidth="6" /><rect x="108" y="-50" width="44" height="50" rx="4" fill="#8b7057" /><path d="M130-50v-18" stroke="#3b3b39" strokeWidth="2" /><path d="M118-68h24l-5-20h-14z" fill="#efe6d2" />
  </g> },
  desk: { name: "Desk", wide: 190, high: 175, eye: 118, say: ["โต๊ะกว้าง 120 ซม.", "The desk is 120 cm wide"], draw: <g>
    <path d="M-54 0v-70M54 0v-70" stroke="#6d5743" strokeWidth="4" /><rect x="-60" y="-75" width="120" height="5" rx="1.500" fill="#8b7057" /><rect x="18" y="-70" width="34" height="18" fill="#7c634c" />
    <rect x="-46" y="-80" width="26" height="5" fill="#c25b43" /><rect x="-44" y="-84" width="23" height="4" fill="#d9c48d" /><path d="M36-75v-11" stroke="#5c7a58" strokeWidth="1.600" /><path d="M36-84c-12-2-12-16-8-20 6 4 9 10 8 20zM36-84c12-4 12-16 7-21-6 5-9 12-7 21z" fill="#6f9169" /><path d="M30-85h12l-2 10h-8z" fill="#e6ddd0" />
    <path d="M-16 0l4-44h26l4 44" fill="none" stroke="#3b3b39" strokeWidth="2.600" /><rect x="-15" y="-48" width="32" height="5" rx="2.500" fill="#4a4a47" />
  </g> },
};

/* In a photo nobody knows the scale: its long side counts as 300 cm until the person makes the work bigger or smaller. */
const LONG = 300, LEAST = 0.25, MOST = 5;
type Spot = [number, number];
type Photo = { src: string; wide: number; high: number };
const apart = (a: Spot, b: Spot) => Math.hypot(a[0] - b[0], a[1] - b[1]);

const asData = async (url: string) => {
  if (url.startsWith("data:")) return url;
  const blob = await (await fetch(url)).blob();
  return new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = no; r.readAsDataURL(blob); });
};
/** What is on the screen as a picture file, made in the browser: nothing is sent or kept. */
async function savePicture(from: SVGSVGElement, title: string) {
  const copy = from.cloneNode(true) as SVGSVGElement, { width, height } = from.viewBox.baseVal, k = 1800 / Math.max(width, height);
  copy.querySelector(".wall-grip")?.remove();
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg"); copy.setAttribute("width", String(width * k)); copy.setAttribute("height", String(height * k));
  // A picture drawn from a file can't fetch others: they go in as they are.
  await Promise.all([...copy.querySelectorAll("image")].map(async (i) => i.setAttribute("href", await asData(i.getAttribute("href")!))));
  const pic = new Image(), url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], { type: "image/svg+xml" }));
  try {
    pic.src = url; await pic.decode();
    const c = document.createElement("canvas"); c.width = Math.round(width * k); c.height = Math.round(height * k);
    c.getContext("2d")!.drawImage(pic, 0, 0, c.width, c.height);
    const file = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.9));
    if (!file) throw new Error("server_error");
    const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = `${title.replace(/[\\/:*?"<>|]/g, "").trim() || "work"} at home.jpg`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  } finally { URL.revokeObjectURL(url); }
}

/** The work at its real size in a drawn room, or on a photo of the person's own wall. The photo stays in this page: nothing is sent, and closing forgets it. */
export function Wall({ l, variants, onClose }: { l: Row; variants: Row[]; onClose: () => void }) {
  const { act } = useApp();
  const sizes = [...new Map([l, ...variants].filter((v) => v.specs?.w > 0 && v.specs?.h > 0).map((v) => [`${Number(v.specs.w)} × ${Number(v.specs.h)}`, [Number(v.specs.w), Number(v.specs.h)] as const])).entries()].sort((a, b) => a[1][0] - b[1][0]);
  const [size, setSize] = useState(`${Number(l.specs.w)} × ${Number(l.specs.h)}`);
  const real = sizes.find(([k]) => k === size)![1];
  const [room, setRoom] = useState(Math.max(...real) <= 32 ? "desk" : "sofa");
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [zoom, setZoom] = useState(1);
  /** The size it came onto the photo with. */
  const [first, setFirst] = useState(1);
  const [at, setAt] = useState<Spot | null>(null);
  const own = room === "photo" ? photo : null, r = ROOMS[room] ?? ROOMS.sofa;
  /** Quarter turns to the right. */
  const [turn, setTurn] = useState(0);
  const [flatW, flatH] = own ? [real[0] * zoom, real[1] * zoom] : real;
  const [w, h] = turn % 2 ? [flatH, flatW] : [flatW, flatH];
  // A work bigger than the room makes the room bigger, never the work smaller.
  const wide = own?.wide ?? Math.max(r.wide, w + 60), high = own?.high ?? Math.max(r.high, h + r.eye - h / 2 + 20, h + 40);
  const between = (least: number, v: number, most: number) => Math.max(least, Math.min(most, v));
  // On a photo it may run over the edge, as long as its middle stays in the picture.
  const clamp = ([x, y]: Spot): Spot => own ? [between(-wide / 2, x, wide / 2), between(0, y, high)] : [between(-wide / 2 + w / 2, x, wide / 2 - w / 2), between(h / 2, y, high - h / 2)];
  // Hung with its middle where people look, but never behind the furniture.
  const [x, y] = clamp(at ?? [0, own ? high * 0.6 : Math.max(r.eye, (room === "bed" ? 118 : room === "sofa" ? 90 : 84) + h / 2 + 8)]);
  const svg = useRef<SVGSVGElement>(null);
  const [saving, setSaving] = useState(false);
  const fingers = useRef(new Map<number, Spot>());
  const hold = useRef<{ how: "move"; dx: number; dy: number } | { how: "size"; from: number; zoom: number } | null>(null);
  const resize = (z: number) => setZoom(between(LEAST, z, MOST));
  const cm = (e: PointerEvent): Spot => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse()); return [p.x, -p.y]; };
  const down = (e: PointerEvent<SVGSVGElement>) => {
    const p = cm(e), on = (name: string) => (e.target as Element).closest(name);
    fingers.current.set(e.pointerId, p);
    const two = [...fingers.current.values()];
    if (own && two.length === 2) hold.current = { how: "size", from: apart(two[0], two[1]), zoom };
    else if (on(".wall-grip")) hold.current = { how: "size", from: apart(p, [x, y]), zoom };
    // Anywhere else moves it too: a finger hides a small work.
    else hold.current = { how: "move", dx: p[0] - x, dy: p[1] - y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (!fingers.current.has(e.pointerId)) return;
    const p = cm(e), g = hold.current;
    fingers.current.set(e.pointerId, p);
    const two = [...fingers.current.values()];
    if (g?.how === "move") setAt(clamp([p[0] - g.dx, p[1] - g.dy]));
    if (g?.how === "size" && g.from > 0) resize(g.zoom * (two.length === 2 ? apart(two[0], two[1]) : apart(p, [x, y])) / g.from);
  };
  const up = (e: PointerEvent) => {
    fingers.current.delete(e.pointerId);
    // After two fingers, the one still down goes on moving it.
    const [p] = [...fingers.current.values()];
    hold.current = p ? { how: "move", dx: p[0] - x, dy: p[1] - y } : null;
  };
  const keys = (e: KeyboardEvent) => {
    const by = ({ ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, 5], ArrowDown: [0, -5] } as Record<string, Spot>)[e.key];
    if (by) { e.preventDefault(); setAt(clamp([x + by[0], y + by[1]])); }
    if (own && "+=-".includes(e.key)) { e.preventDefault(); resize(e.key === "-" ? zoom / 1.05 : zoom * 1.05); }
  };
  // The wheel sizes the work on a photo. React's own wheel listener can't stop the page from scrolling.
  useEffect(() => {
    const el = svg.current;
    if (!own || !el) return;
    const roll = (e: WheelEvent) => { e.preventDefault(); setZoom((z) => Math.max(LEAST, Math.min(MOST, z * Math.exp(-e.deltaY / 600)))); };
    el.addEventListener("wheel", roll, { passive: false });
    return () => el.removeEventListener("wheel", roll);
  }, [own]);
  const pick = (k: string) => { setRoom(k); setAt(null); };
  const load = (file?: File) => file && void act(async () => {
    const src = await shrink(file, 1800, 0.88), pic = new Image();
    pic.src = src; await pic.decode();
    const k = LONG / Math.max(pic.naturalWidth, pic.naturalHeight), p = { src, wide: pic.naturalWidth * k, high: pic.naturalHeight * k };
    const z = Math.min(1, (p.wide * 0.7) / real[0], (p.high * 0.7) / real[1]);
    setPhoto(p); setFirst(z); setZoom(z); pick("photo");
  });
  const add = (label: string, icon: "camera" | "image", camera: boolean) => (
    <label className={`btn ghost file-btn${camera ? " by-touch" : ""}`}><span><Icon name={icon} />{label}</span><input type="file" accept="image/*" capture={camera ? "environment" : undefined} aria-label={label} onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; load(file); }} /></label>
  );
  const grip = Math.max(wide, high) / 45;
  return (
    <Sheet title="On your wall" sub={own ? `${size} ${tx("ซม. ย่อขยายให้พอดีกับห้อง", "cm, sized by you")}` : `${size} ${tx("ซม. ขนาดจริงเทียบกับห้อง", "cm, true to the room")}`} info="wall" look="wide" onClose={onClose}>
      <div className="wall">
        <button type="button" className="wall-save" disabled={saving} onClick={async () => { setSaving(true); await act(() => savePicture(svg.current!, l.title), tx("เซฟลงเครื่องแล้ว", "Saved to your device")); setSaving(false); }}><Icon name="save" />Save</button>
        <svg ref={svg} className={own ? "own" : undefined} viewBox={`${-wide / 2} ${-high} ${wide} ${high + (own ? 0 : FLOOR)}`} role="img" aria-label={own ? `${l.title}, on your photo` : `${l.title}, ${size} cm, above a ${r.name.toLowerCase()}`}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onContextMenu={(e) => e.preventDefault()}>
          {own ? <image className="wall-photo" href={own.src} x={-wide / 2} y={-high} width={wide} height={high} /> : <>
            <rect x={-wide * 1.5} y={-high * 1.5} width={wide * 3} height={high * 1.5} fill="#f4f2ed" />
            <rect x={-wide * 1.5} y="0" width={wide * 3} height={FLOOR * 3} fill="#b79f83" /><rect x={-wide * 1.5} y="-7" width={wide * 3} height="7" fill="#fff" opacity=".55" />
            {r.draw}
          </>}
          <g className="wall-work" tabIndex={0} role="button" aria-label={own ? tx("ลากเพื่อย้าย ปุ่มลูกศรก็ได้ + และ - ปรับขนาด", "Drag to move it, or use the arrow keys. + and - change the size") : tx("ลากเพื่อย้าย หรือใช้ปุ่มลูกศร", "Drag to move it, or use the arrow keys")} transform={`translate(${x - w / 2} ${-y - h / 2})`} onKeyDown={keys}>
            <rect x={w * 0.02} y={w * 0.03} width={w} height={h} fill="#000" opacity=".22" /><image href={l.image} x={-flatW / 2} y={-flatH / 2} width={flatW} height={flatH} transform={`translate(${w / 2} ${h / 2}) rotate(${turn * 90})`} preserveAspectRatio="xMidYMid slice" />
          </g>
          {own && <g className="wall-grip" transform={`translate(${x + w / 2 + grip * 0.5} ${-y + h / 2 + grip * 0.5})`}><circle r={Math.min(grip * 2, Math.min(w, h) / 3 + grip * 0.8)} fill="transparent" /><circle r={grip * 0.8} fill="#fff" stroke="#282929" strokeWidth={grip * 0.16} /></g>}
        </svg>
        <div className="wall-size">
          {own && <button type="button" className="round soft" aria-label="Back to the first size" title="Back to the first size" disabled={Math.abs(zoom - first) < 0.005} onClick={() => resize(first)}><Icon name="undo" /></button>}
          {own && <label><span>Size</span><input type="range" min={Math.log(LEAST)} max={Math.log(MOST)} step="0.01" value={Math.log(zoom)} aria-label="Size of the work" onChange={(e) => resize(Math.exp(Number(e.target.value)))} /></label>}
          <button type="button" className="round soft" aria-label="Turn 90°" title="Turn 90°" onClick={() => setTurn((turn + 1) % 4)}><Icon name="turn" /></button>
        </div>
        <div className="wall-pick">
          <div className="wall-add">{add("Take a photo", "camera", true)}{add("Upload", "image", false)}</div>
          {sizes.length > 1 && <div className="chips" role="group" aria-label="Size">{sizes.map(([k]) => <button type="button" key={k} aria-pressed={k === size} onClick={() => { setSize(k); if (!own) setAt(null); }}>{k} cm</button>)}</div>}
          <div className="chips" role="group" aria-label="Room">{photo && <button type="button" aria-pressed={!!own} onClick={() => pick("photo")}>Your photo</button>}{Object.entries(ROOMS).map(([k, v]) => <button type="button" key={k} aria-pressed={k === room} onClick={() => pick(k)}>{v.name}</button>)}</div>
          <small>{own ? tx("ภาพอยู่ในเครื่องคุณเท่านั้น ปิดแล้วหายไป", "The photo stays on your device and is gone when you close this") : tx(...r.say)}</small>
        </div>
      </div>
    </Sheet>
  );
}
