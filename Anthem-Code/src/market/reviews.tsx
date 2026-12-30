import { useEffect, useState } from "react";
import { WHO } from "../../api/_market/people.js";
import { Face } from "./face";
import { Stars } from "./order";
import { sets } from "./parcel";
import type { Row } from "./market";
import { shrink } from "./photos";
import { Ask, BackBtn, Btn, Field, Icon, Sheet, useApp, useRows } from "./ui";
import { day, tx } from "./words";

export const MOST_PHOTOS = 5;
const SECONDS = 30, BYTES = 3_000_000;
type Media = { id?: string; gone?: boolean; kind: "photo" | "video"; thumb: string; data?: string };

function drawn(source: CanvasImageSource, w: number, h: number, most: number, quality: number) {
  const k = Math.min(1, most / Math.max(w, h)), c = document.createElement("canvas");
  c.width = Math.max(2, Math.round((w * k) / 2) * 2); c.height = Math.max(2, Math.round((h * k) / 2) * 2);
  c.getContext("2d")!.drawImage(source, 0, 0, c.width, c.height);
  return { c, url: () => c.toDataURL("image/jpeg", quality) };
}
const asData = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).replace(/^data:(video\/\w+)[^,]*,/, "data:$1;base64,")); r.onerror = no; r.readAsDataURL(b); });

async function photo(file: File): Promise<Media> {
  const data = await shrink(file);
  const pic = new Image(); pic.src = data; await pic.decode();
  return { kind: "photo", data, thumb: drawn(pic, pic.naturalWidth, pic.naturalHeight, 260, 0.6).url() };
}
/** A clip that is small enough goes as it is. A bigger one is played through once and saved smaller, without sound. */
async function clip(file: File, progress: (share: number) => void): Promise<Media> {
  const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = URL.createObjectURL(file);
  const once = (name: string) => new Promise<void>((ok, no) => { v.addEventListener(name, () => ok(), { once: true }); v.addEventListener("error", () => no(new Error("video_wrong")), { once: true }); setTimeout(() => no(new Error("video_wrong")), 15_000); });
  try {
    await once("loadeddata");
    if (Number.isFinite(v.duration) && v.duration > SECONDS + 0.9) throw new Error("video_long");
    const seen = once("seeked"); v.currentTime = Math.min(0.2, (v.duration || 1) / 2); await seen;
    const thumb = drawn(v, v.videoWidth, v.videoHeight, 260, 0.6).url();
    if (file.size <= BYTES && /^video\/(mp4|webm)$/.test(file.type)) return { kind: "video", thumb, data: await asData(file) };
    if (!("MediaRecorder" in window)) throw new Error("video_big");
    const { c } = drawn(v, v.videoWidth, v.videoHeight, 720, 1), g = c.getContext("2d")!;
    const type = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp8", "video/webm"].find((t) => MediaRecorder.isTypeSupported(t));
    if (!type) throw new Error("video_big");
    const long = Number.isFinite(v.duration) ? v.duration : SECONDS;
    const rec = new MediaRecorder(c.captureStream(24), { mimeType: type, videoBitsPerSecond: Math.min(1_400_000, (BYTES * 8 * 0.8) / long) });
    const parts: Blob[] = []; rec.ondataavailable = (e) => parts.push(e.data);
    const back = new Promise<void>((ok) => { v.addEventListener("seeked", () => ok(), { once: true }); }); v.currentTime = 0; await back;
    rec.start(500); await v.play();
    await new Promise<void>((ok) => {
      const t = setInterval(() => { g.drawImage(v, 0, 0, c.width, c.height); progress(Math.min(1, v.currentTime / long)); if (v.ended || v.currentTime > SECONDS + 1) { clearInterval(t); ok(); } }, 1000 / 24);
    });
    const done = new Promise<void>((ok) => { rec.onstop = () => ok(); }); rec.stop(); await done;
    const small = new Blob(parts, { type: type.split(";")[0] });
    if (small.size > BYTES) throw new Error("video_big");
    return { kind: "video", thumb, data: await asData(small) };
  } finally { v.pause(); URL.revokeObjectURL(v.src); }
}

/** The whole photo or clip, read when it is opened. */
function Viewer({ list, at, onClose }: { list: Row[]; at: number; onClose: () => void }) {
  const { m, me } = useApp();
  const [i, setI] = useState(at);
  const it = list[i];
  const data = useRows("reviewMedia", [it.id])?.[0]?.data as string | undefined;
  const [url, setUrl] = useState("");
  useEffect(() => {
    setUrl("");
    if (!data) return;
    if (it.kind === "photo") { setUrl(data); return; }
    // Safari plays a clip from a blob, not from text.
    const [head, body] = data.split(","), bytes = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
    const made = URL.createObjectURL(new Blob([bytes], { type: head.slice(5, head.indexOf(";")) })); setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [data]);
  return (
    <Sheet title={list.length > 1 ? `${i + 1} / ${list.length}` : "Review"} look="photo" onClose={onClose}>
      {it.kind === "video" && url ? <video className="full" src={url} poster={it.thumb} controls autoPlay playsInline /> : <img className="full" src={url || it.thumb} alt="From the review" />}
      <div className="acts">
        {list.length > 1 && <><Btn kind="line" onClick={() => setI((i + list.length - 1) % list.length)}>Previous</Btn><Btn kind="line" onClick={() => setI((i + 1) % list.length)}>Next</Btn></>}
        {me === WHO.admin && <Ask label="Remove" title="Remove it from the review?" run={() => m.call(me, "review_media_remove", it.id).then(onClose)} ok="Remove" />}
      </div>
    </Sheet>
  );
}
const Play = () => <i className="play" aria-hidden="true"><svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M8 5v14l11-7z" /></svg></i>;

/** Under a review of the artist's own work: answer it, or ask us to look at it. */
function Mine({ r }: { r: Row }) {
  const sent = useRows("myReports")?.find((x) => x.order_item_id === r.order_item_id);
  const { m, me, act } = useApp();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState<string>(r.reply);
  return (
    <span className="qty">
      <button type="button" className="link" onClick={() => { setText(r.reply); setOpen(true); }}>{r.reply ? "Edit answer" : "Answer"}</button>
      {sent ? <small>{sent.closed_at ? tx("ทีมงานดูแล้ว", "Our team has looked") : tx("แจ้งแล้ว ทีมงานกำลังดู", "Reported, our team is looking")}</small> : <Ask link label="Report" title="Report this review?" sub={tx("ใช้เมื่อหยาบคาย มีข้อมูลส่วนตัว หรือไม่เกี่ยวกับงาน", "For insults, private details, or things that aren't about the work")} field="What is wrong with it" ok="Send" run={(t) => m.call(me, "review_report", r.order_item_id, t)} done={tx("ส่งให้ทีมงานแล้ว", "With our team now")} />}
      {open && (
        <Sheet title="Answer the review" sub={tx("ทุกคนที่เห็นรีวิวจะเห็น", "Everyone who sees the review sees it")} dirty={text !== r.reply} onClose={() => setOpen(false)}>
          <Field label="Your answer"><textarea rows={3} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} /></Field>
          <div className="acts"><BackBtn /><Btn disabled={!text.trim() && !r.reply} onClick={async () => { if (await act(() => m.call(me, "review_reply", r.order_item_id, text), tx("ตอบแล้ว", "Answered"))) setOpen(false); }}>{text.trim() || !r.reply ? "Post" : "Remove"}</Btn></div>
        </Sheet>
      )}
    </span>
  );
}

/** What buyers said: who, how many stars, words, pictures. `work` also says about which work; `mine` = the artist is reading. */
export function ReviewList({ rows, work, cols, mine }: { rows: Row[]; work?: boolean; cols?: boolean; mine?: boolean }) {
  const [open, setOpen] = useState<{ list: Row[]; at: number } | null>(null);
  return (
    <>
      <ul className={cols ? "said cols-2" : "said"}>{rows.map((r) => (
        <li key={r.order_item_id}>
          <Face src={r.avatar} name={r.buyer_name} />
          <div>
            <b>{r.buyer_name}</b><Stars n={r.stars} />
            {r.body && <p>{r.body}</p>}
            {!!r.media?.length && <div className="thumbs">{r.media.map((x: Row, i: number) => <button type="button" key={x.id} aria-label={x.kind === "video" ? "Play the clip" : `Photo ${i + 1}`} onClick={() => setOpen({ list: r.media, at: i })}><img src={x.thumb} alt="" loading="lazy" />{x.kind === "video" && <Play />}</button>)}</div>}
            <small>{work && `${r.title} · `}{day(r.created_at)}{r.edited_at && ` · ${tx("แก้ไขแล้ว", "Edited")}`}</small>
            {r.reply && <div className="answer"><small>{tx("ศิลปินตอบ", "The artist")}{r.reply_at && ` · ${day(r.reply_at)}`}</small><p>{r.reply}</p></div>}
            {mine && <Mine r={r} />}
          </div>
        </li>
      ))}</ul>
      {open && <Viewer list={open.list} at={open.at} onClose={() => setOpen(null)} />}
    </>
  );
}

/** The three questions. */
const ASKED = [
  { k: "stars_work", icon: "image", name: "Quality", th: "คุณภาพงาน", en: "The work itself" },
  { k: "stars_ship", icon: "box", name: "Packing and delivery", th: "การแพ็กและจัดส่ง", en: "How it was packed and sent" },
  { k: "stars_shop", icon: "chat", name: "Buying experience", th: "ตั้งแต่สั่งจนถึงมือ กับศิลปินคนนี้", en: "With this artist, from order to arrival" },
] as const;
const FILE = { icon: "save", name: "File and download", th: "ไฟล์และการดาวน์โหลด", en: "The file and getting it" };
type Marks = { stars_work: number; stars_ship: number; stars_shop: number };

/** The average of each question, above the reviews. */
export function ReviewSum({ rows, file }: { rows: Row[]; file?: boolean }) {
  const mean = (k: string) => rows.reduce((n, r) => n + r[k], 0) / rows.length;
  return (
    <div className="rated">
      <p><b>{mean("stars").toFixed(1)}</b><Stars n={mean("stars")} /><small>{rows.length} {rows.length > 1 ? "reviews" : "review"}</small></p>
      <dl>{ASKED.map(({ k, name }) => <div key={k}><dt>{file && k === "stars_ship" ? FILE.name : name}</dt><dd><i aria-hidden="true"><i style={{ width: `${mean(k) * 20}%` }} /></i>{mean(k).toFixed(1)}</dd></div>)}</dl>
    </div>
  );
}

/** Write or change a review: three questions, words, up to 5 photos and one clip. `like` = the marks given to another work of the same order. */
/** `also` = other options of the same work in this order: one opinion counts for all of them. */
export function ReviewSheet({ item, also = [], mine, like, onPosted, onClose }: { item: Row; also?: Row[]; mine?: Row; like?: Marks; onPosted?: (m: Marks) => void; onClose: () => void }) {
  const { m, me, act } = useApp();
  const [old] = useState<Media[]>((mine?.media ?? []) as Media[]);
  const [marks, setMarks] = useState<Marks>({ stars_work: mine?.stars_work ?? 0, stars_ship: mine?.stars_ship ?? like?.stars_ship ?? 0, stars_shop: mine?.stars_shop ?? like?.stars_shop ?? 0 });
  const [text, setText] = useState<string>(mine?.body ?? "");
  const [media, setMedia] = useState<Media[]>(old);
  const [busy, setBusy] = useState("");
  const photos = media.filter((x) => x.kind === "photo").length, video = media.some((x) => x.kind === "video");
  const pick = (kind: "photo" | "video", files: File[]) => files.length && void act(async () => {
    setBusy(tx("กำลังเตรียมรูป", "Getting it ready"));
    try {
      if (kind === "photo") { const made = await Promise.all(files.slice(0, MOST_PHOTOS - photos).map(photo)); setMedia((l) => [...l, ...made]); }
      else { const made = await clip(files[0], (s) => setBusy(`${tx("กำลังย่อวิดีโอ", "Making the clip smaller")} ${Math.round(s * 100)}%`)); setMedia((l) => [...l, made]); }
    } finally { setBusy(""); }
  });
  const post = () => act(async () => {
    await m.call(me, "review_save", item.id, marks.stars_work, marks.stars_ship, marks.stars_shop, text);
    for (const i of also) await m.call(me, "review_save", i.id, marks.stars_work, marks.stars_ship, marks.stars_shop, text);
    for (const x of old) if (!x.gone && !media.some((y) => y.id === x.id)) { await m.call(me, "review_media_remove", x.id); x.gone = true; }
    // Kept as they go up, so pressing Post again after a lost connection sends only the rest.
    for (const x of media) if (!x.id) x.id = (await m.call(me, "review_media_add", item.id, x.kind, x.thumb, x.data)) as string;
  }, tx("ลงรีวิวแล้ว ขอบคุณ", "Review posted. Thank you"));
  return (
    <Sheet title={mine ? "Edit your review" : "How was it?"} sub={sets([item, ...also])[0].title} dirty={text !== (mine?.body ?? "") || media.length !== old.length || media.some((x) => !x.id)} onClose={onClose}>
      <div className="ask-stars">{ASKED.map((q) => {
        const { icon, name, th, en } = q.k === "stars_ship" && item.kind === "digital" ? FILE : q;
        return (
          <div key={q.k} role="group" aria-label={name}>
            <Icon name={icon} /><p><b>{name}</b><small>{tx(th, en)}</small></p>
            <span className="stars">{[1, 2, 3, 4, 5].map((n) => <button type="button" key={n} aria-label={`${n} of 5`} aria-pressed={n === marks[q.k]} className={n <= marks[q.k] ? "on" : ""} onClick={() => setMarks({ ...marks, [q.k]: n })}><Icon name="star" /></button>)}</span>
          </div>
        );
      })}</div>
      <Field label="Your words"><textarea rows={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} placeholder={tx("ไม่ใส่ก็ได้", "Optional")} /></Field>
      <div className="photo-in">
        <span className="lab">Photos and video</span>
        <div className="thumbs">
          {media.map((x, i) => <span key={x.id ?? x.thumb + i}><img src={x.thumb} alt={x.kind === "video" ? "Your clip" : `Photo ${i + 1}`} />{x.kind === "video" && <Play />}<button type="button" aria-label={`Remove ${i + 1}`} onClick={() => setMedia(media.filter((_, j) => j !== i))}><Icon name="close" /></button></span>)}
          {photos < MOST_PHOTOS && !busy && <label className="add"><Icon name="camera" /><small>{photos ? `${photos}/${MOST_PHOTOS}` : "Photos"}</small><input type="file" accept="image/*" multiple aria-label="Add photos" onChange={(e) => { const l = [...(e.target.files ?? [])]; e.target.value = ""; pick("photo", l); }} /></label>}
          {!video && !busy && <label className="add"><Icon name="video" /><small>Video</small><input type="file" accept="video/*" aria-label="Add a video" onChange={(e) => { const l = [...(e.target.files ?? [])]; e.target.value = ""; pick("video", l); }} /></label>}
        </div>
        <small className="th" role="status">{busy || tx(`ไม่เกิน ${MOST_PHOTOS} รูป และ 1 คลิป ${SECONDS} วินาที`, `Up to ${MOST_PHOTOS} photos and one ${SECONDS}-second clip`)}</small>
      </div>
      <div className="acts"><BackBtn /><Btn disabled={!!busy || Object.values(marks).some((n) => !n)} onClick={async () => { if (await post()) { if (onPosted) onPosted(marks); else onClose(); }; }}>Post</Btn></div>
    </Sheet>
  );
}

/** Next to a work the buyer has: write, or change. */
export function Review({ item, also, mine }: { item: Row; also?: Row[]; mine?: Row }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {mine && <span className="mine-stars"><Stars n={mine.stars} /></span>}
      <button type="button" className="link" onClick={() => setOpen(true)}>{mine ? "Edit your review" : "Write a review"}</button>
      {open && <ReviewSheet item={item} also={also} mine={mine} onClose={() => setOpen(false)} />}
    </>
  );
}
