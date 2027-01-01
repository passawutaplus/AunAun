import { useState } from "react";
import { Icon, Sheet, useApp, useRows } from "./ui";
import { tx } from "./words";

export const SAMPLE = { pack: "/images/market/sample-pack.webp", damage: "/images/market/sample-damage.webp", id: "/images/market/sample-id.webp", face: "/images/market/sample-selfie.webp" };

/** A photo small enough to keep in the preview's database. The real shop will put it in private storage. */
export async function shrink(file: File, most = 900, good = 0.7): Promise<string> {
  const pic = await createImageBitmap(file).catch(() => { throw new Error("photo_wrong"); });
  const k = Math.min(1, most / Math.max(pic.width, pic.height));
  const c = document.createElement("canvas");
  c.width = Math.round(pic.width * k);
  c.height = Math.round(pic.height * k);
  c.getContext("2d")!.drawImage(pic, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", good);
}

/** One picture as large as the screen allows. */
export const Big = ({ src, label, onClose }: { src: string; label: string; onClose: () => void }) => <Sheet title={label} look="photo" onClose={onClose}><img className="full" src={src} alt={label} /></Sheet>;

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
