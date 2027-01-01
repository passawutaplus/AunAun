import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { Row } from "./market";
import { Sheet } from "./ui";
import { tx } from "./words";

/* Everything here is in centimetres: the work, the wall and the furniture share one scale, so what you see is how big it is. */
const PAINTS: [string, string][] = [["White", "#f4f2ed"], ["Grey", "#cfcfcb"], ["Sage", "#b9c4b2"], ["Clay", "#c99479"], ["Navy", "#38465c"]];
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

/** The work at its real size on a wall. Drag it, or move it with the arrow keys. */
export function Wall({ l, variants, onClose }: { l: Row; variants: Row[]; onClose: () => void }) {
  const sizes = [...new Map([l, ...variants].filter((v) => v.specs?.w > 0 && v.specs?.h > 0).map((v) => [`${Number(v.specs.w)} × ${Number(v.specs.h)}`, [Number(v.specs.w), Number(v.specs.h)] as const])).entries()].sort((a, b) => a[1][0] - b[1][0]);
  const [size, setSize] = useState(`${Number(l.specs.w)} × ${Number(l.specs.h)}`);
  const [w, h] = sizes.find(([k]) => k === size)![1];
  const [room, setRoom] = useState(Math.max(w, h) <= 32 ? "desk" : "sofa");
  const [paint, setPaint] = useState(0);
  const [at, setAt] = useState<[number, number] | null>(null);
  const r = ROOMS[room];
  // A work bigger than the room makes the room bigger, never the work smaller.
  const wide = Math.max(r.wide, w + 60), high = Math.max(r.high, h + r.eye - h / 2 + 20, h + 40);
  const clamp = ([x, y]: [number, number]): [number, number] => [Math.max(-wide / 2 + w / 2, Math.min(wide / 2 - w / 2, x)), Math.max(h / 2, Math.min(high - h / 2, y))];
  // Hung with its middle where people look, but never behind the furniture.
  const [x, y] = clamp(at ?? [0, Math.max(r.eye, (room === "bed" ? 118 : room === "sofa" ? 90 : 84) + h / 2 + 8)]);
  const svg = useRef<SVGSVGElement>(null);
  const grip = useRef<[number, number] | null>(null);
  const cm = (e: PointerEvent): [number, number] => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse()); return [p.x, -p.y]; };
  const keys = (e: KeyboardEvent) => {
    const by = ({ ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, 5], ArrowDown: [0, -5] } as Record<string, [number, number]>)[e.key];
    if (by) { e.preventDefault(); setAt(clamp([x + by[0], y + by[1]])); }
  };
  const pick = (k: string) => { setRoom(k); setAt(null); };
  return (
    <Sheet title="On your wall" sub={`${size} ${tx("ซม. ขนาดจริงเทียบกับห้อง", "cm, true to the room")}`} info="wall" look="wide" onClose={onClose}>
      <div className="wall">
        <svg ref={svg} viewBox={`${-wide / 2} ${-high} ${wide} ${high + FLOOR}`} role="img" aria-label={`${l.title}, ${size} cm, above a ${r.name.toLowerCase()}`}>
          <rect x={-wide * 1.5} y={-high * 1.5} width={wide * 3} height={high * 1.5} fill={PAINTS[paint][1]} />
          <rect x={-wide * 1.5} y="0" width={wide * 3} height={FLOOR * 3} fill="#b79f83" /><rect x={-wide * 1.5} y="-7" width={wide * 3} height="7" fill="#fff" opacity=".55" />
          {r.draw}
          <g className="wall-work" tabIndex={0} role="button" aria-label={tx("ลากเพื่อย้าย หรือใช้ปุ่มลูกศร", "Drag to move it, or use the arrow keys")} transform={`translate(${x - w / 2} ${-y - h / 2})`} onKeyDown={keys}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); const [px, py] = cm(e); grip.current = [px - x, py - y]; }}
            onPointerMove={(e) => { if (grip.current) { const [px, py] = cm(e); setAt(clamp([px - grip.current[0], py - grip.current[1]])); } }}
            onPointerUp={() => { grip.current = null; }} onPointerCancel={() => { grip.current = null; }}>
            <rect x="1.200" y="1.800" width={w} height={h} fill="#000" opacity=".22" /><image href={l.image} width={w} height={h} preserveAspectRatio="xMidYMid slice" />
          </g>
        </svg>
        <div className="wall-pick">
          {sizes.length > 1 && <div className="chips" role="group" aria-label="Size">{sizes.map(([k]) => <button type="button" key={k} aria-pressed={k === size} onClick={() => { setSize(k); setAt(null); }}>{k} cm</button>)}</div>}
          <div className="chips" role="group" aria-label="Room">{Object.entries(ROOMS).map(([k, v]) => <button type="button" key={k} aria-pressed={k === room} onClick={() => pick(k)}>{v.name}</button>)}</div>
          <div className="paints" role="group" aria-label="Wall colour">{PAINTS.map(([name, c], i) => <button type="button" key={name} aria-label={name} title={name} aria-pressed={i === paint} onClick={() => setPaint(i)}><i style={{ background: c }} /></button>)}</div>
          <small>{tx(...r.say)}</small>
        </div>
      </div>
    </Sheet>
  );
}
