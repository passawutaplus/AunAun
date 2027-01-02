import { useEffect, useRef, useState } from "react";
import { Icon, Sheet, useApp, useRows } from "./ui";
import { tx } from "./words";

export const SAMPLE = { pack: "/images/market/sample-pack.webp", damage: "/images/market/sample-damage.webp", id: "/images/market/sample-id.webp", face: "/images/market/sample-selfie.webp" };

/** A photo small enough to keep in the preview's database. The real shop will put it in private storage. */
export async function shrink(file: File, most = 900, good = 0.7, /** A picture that is cut out already stays so. */ clear = false): Promise<string> {
  const pic = await createImageBitmap(file).catch(() => { throw new Error("photo_wrong"); });
  const k = Math.min(1, most / Math.max(pic.width, pic.height));
  const c = document.createElement("canvas");
  c.width = Math.round(pic.width * k);
  c.height = Math.round(pic.height * k);
  const g = c.getContext("2d")!;
  g.drawImage(pic, 0, 0, c.width, c.height);
  if (clear && /png|webp|avif|gif/.test(file.type)) {
    const d = g.getImageData(0, 0, c.width, c.height).data; let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] < 20) n++;
    if (n > d.length / 200) for (let s = c, size = 1; ; size *= 0.8) {
      const url = s.toDataURL("image/webp", 0.9);
      if (url.length < 560000 || size < 0.2) return url;
      s = document.createElement("canvas"); s.width = Math.round(c.width * size * 0.8); s.height = Math.round(c.height * size * 0.8); s.getContext("2d")!.drawImage(c, 0, 0, s.width, s.height);
    }
  }
  // JPEG has no see-through: what was clear would turn black.
  g.globalCompositeOperation = "destination-over"; g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", good);
}

/** A picture as text, wherever it lives. */
export const asData = async (url: string) => {
  if (url.startsWith("data:")) return url;
  const blob = await (await fetch(url)).blob();
  return new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = no; r.readAsDataURL(blob); });
};

/** One picture as large as the screen allows. */
/** From one picture to the next: its width and the gap. */
const step = (t: HTMLElement) => t.clientWidth + 12;
/** Pictures side by side: a finger slides them, a mouse has arrows, a keyboard ← and →. `at` is the one in view. */
export function Gallery({ pics, at, onAt, label, onZoom }: { pics: string[]; at: number; onAt: (i: number) => void; label: string; onZoom?: () => void }) {
  const track = useRef<HTMLDivElement>(null);
  // Where the page sent it: the pictures on the way there don't count.
  const aim = useRef(at);
  const first = useRef(true);
  useEffect(() => {
    const t = track.current;
    if (!t || (aim.current === at && !first.current)) return;
    aim.current = at;
    t.scrollTo({ left: at * step(t), behavior: first.current || matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    first.current = false;
  }, [at]);
  // Turning the phone changes the width of a picture.
  useEffect(() => {
    const t = track.current;
    if (!t) return;
    const o = new ResizeObserver(() => t.scrollTo({ left: aim.current * step(t), behavior: "instant" }));
    o.observe(t);
    return () => o.disconnect();
  }, []);
  const seen = () => {
    const t = track.current!, x = t.scrollLeft / step(t), i = Math.round(x);
    if (i === aim.current) return;
    // On the way to where a button sent it, or moved there by a finger?
    if (Math.abs(x - i) < 0.02) { aim.current = i; onAt(i); }
  };
  const many = pics.length > 1;
  const turn = (by: number) => { const i = at + by; if (i >= 0 && i < pics.length) onAt(i); };
  return (
    <div className={onZoom ? "hero" : "hero in-big"} role={many ? "group" : undefined} aria-label={many ? label : undefined} onKeyDown={(e) => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); turn(e.key === "ArrowRight" ? 1 : -1); } }}>
      <div className="slides" ref={track} onScroll={seen}>{pics.map((src, i) => {
        const pic = <img src={src} alt={i === at ? label : ""} loading={i > 1 ? "lazy" : undefined} />;
        return onZoom ? <button type="button" key={i} aria-label="Zoom" aria-hidden={i !== at} tabIndex={i === at ? undefined : -1} onClick={onZoom}>{pic}</button> : <div key={i}>{pic}</div>;
      })}</div>
      {many && <><button type="button" className="turn prev" aria-label="Previous picture" disabled={at === 0} onClick={() => turn(-1)}><Icon name="back" /></button><button type="button" className="turn next" aria-label="Next picture" disabled={at === pics.length - 1} onClick={() => turn(1)}><Icon name="right" /></button><span className="count" aria-live="polite">{at + 1} / {pics.length}</span></>}
    </div>
  );
}
export const Big = ({ src, label, onClose, pics, at = 0, onAt }: { src: string; label: string; onClose: () => void; pics?: string[]; at?: number; onAt?: (i: number) => void }) => <Sheet title={label} look="photo" onClose={onClose}>{pics && onAt && pics.length > 1 ? <Gallery pics={pics} at={at} onAt={onAt} label={label} /> : <img className="full" src={src} alt={label} />}</Sheet>;

/** Small pictures in a row; a tap shows one large. */
export function Pics({ list, label }: { list: string[]; label: string }) {
  const [big, setBig] = useState("");
  if (!list.length) return null;
  return (
    <>
      <div className="thumbs">{list.map((src, i) => <button type="button" key={i} aria-label={`${label} ${i + 1}`} onClick={() => setBig(src)}><img src={src} alt="" /></button>)}</div>
      {big && <Big src={big} label={label} onClose={() => setBig("")} />}
    </>
  );
}

/** Pick, see and remove photos. `sample` stands in for a camera in the preview. */
export function PhotoInput({ value, onChange, max = 3, sample, sampleOnly, label }: { value: string[]; onChange: (v: string[]) => void; max?: number; sample?: string; sampleOnly?: boolean; label: string }) {
  const { act } = useApp();
  return (
    <div className="photo-in">
      <span className="lab">{label}</span>
      <div className="thumbs">
        {value.map((src, i) => <span key={i}><img src={src} alt={`${label} ${i + 1}`} /><button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => onChange(value.filter((_, j) => j !== i))}><Icon name="close" /></button></span>)}
        {value.length < max && !sampleOnly && (
          <label className="add"><Icon name="camera" /><small>{value.length ? `${value.length}/${max}` : "Add photo"}</small>
            <input type="file" accept="image/*" multiple={max > 1} aria-label={label} onChange={(e) => {
              const files = [...(e.target.files ?? [])].slice(0, max - value.length);
              e.target.value = "";
              if (files.length) void act(async () => onChange([...value, ...(await Promise.all(files.map((f) => shrink(f))))]));
            }} />
          </label>
        )}
      </div>
      {sample && value.length < max && <button type="button" className="link" onClick={() => onChange([...value, sample])}>{tx("ใช้รูปตัวอย่าง (พรีวิว)", "Use a sample photo (preview)")}</button>}
    </div>
  );
}

/** A photo in a conversation: fetched by itself, so opening a chat stays quick. */
export function ChatPhoto({ id }: { id: string }) {
  const src = useRows("photo", [id])?.[0]?.photo;
  const [big, setBig] = useState(false);
  return (
    <>
      <button type="button" className="chat-pic" aria-label="Photo" onClick={() => setBig(true)}>{src && <img src={src} alt="" />}</button>
      {big && src && <Big src={src} label="Photo" onClose={() => setBig(false)} />}
    </>
  );
}
