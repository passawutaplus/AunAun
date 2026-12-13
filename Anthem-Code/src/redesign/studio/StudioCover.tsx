import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CropBox } from "./CropBox";
import { useSubscription } from "@/core/subscription";
import { proxiedImageSrcSet, proxiedImageUrl } from "@/lib/imageProxy";
import { isSchemaMismatchError } from "@/lib/supabaseErrors";
import { assertImageWithinUploadLimit, uploadProjectImage } from "@/lib/uploadImage";
import { saveStudioProfile, type StudioProfilePatch } from "@/server/mutations/studio";
import { refreshMine } from "./useStudio";
import { ts } from "../text/studio";
import { InfoSheet } from "../upload/FieldInfo";
import "../styles/profile-extras.css";

/**
 * One crop (owner 2026-12-13): the computer (32:9) and phone (4:3) frames show together and both save.
 * A new picture is cropped and confirmed before it saves; "Crop" re-crops from the kept original.
 */
type Session = { file: File; original: File | null };

const isHttp = (v: string | null | undefined) => !!v && /^https?:\/\//i.test(v.trim());

async function fileOf(url: string): Promise<File> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(ts("coOrigFailed"));
  const blob = await res.blob();
  return new File([blob], "cover-original.jpg", { type: blob.type.startsWith("image/") ? blob.type : "image/jpeg" });
}

/**
 * Profile cover in My Studio › Profile, like the old profile header: upload → crop 32:9, then a 4:3 crop for
 * phones (cover_phone_url); "ปรับตำแหน่ง" / "ครอปมือถือ" re-crop from the kept original (cover_original_url),
 * so moving it never loses quality.
 */
export default function StudioCover({
  uid,
  cover,
  original,
  phone,
  say,
}: {
  uid: string;
  cover: string | null | undefined;
  original: string | null | undefined;
  phone?: string | null;
  say: (t: string) => void;
}) {
  const qc = useQueryClient();
  const { tier } = useSubscription();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [menu, setMenu] = useState(false);
  const hasCover = isHttp(cover);
  const hasPhone = isHttp(phone);

  const done = (text: string) => {
    refreshMine(qc, uid);
    void qc.invalidateQueries({ queryKey: ["profile", uid] });
    say(text);
  };

  const pick = (file: File | undefined) => {
    if (!file) return;
    try {
      assertImageWithinUploadLimit(file);
    } catch (e) {
      say(e instanceof Error ? e.message : ts("coTooBig"));
      return;
    }
    setSession({ file, original: file });
  };

  const adjust = async () => {
    if (!isHttp(original)) {
      // Covers made before the original was kept: pick the picture again.
      say(ts("coNoOrig"));
      input.current?.click();
      return;
    }
    setBusy(true);
    try {
      setSession({ file: await fileOf(original!.trim()), original: null });
    } catch (e) {
      say(e instanceof Error ? e.message : ts("coOpenFailed"));
    } finally {
      setBusy(false);
    }
  };

  /** Save; before the cover_phone_url migration is applied, save the rest without it and say so. */
  const save = async (patch: StudioProfilePatch): Promise<boolean> => {
    try {
      await saveStudioProfile(uid, patch);
      return true;
    } catch (e) {
      if (!("cover_phone_url" in patch) || !isSchemaMismatchError(e as { code?: string; message?: string })) throw e;
      const rest = { ...patch };
      delete rest.cover_phone_url;
      if (Object.keys(rest).length) await saveStudioProfile(uid, rest);
      return false;
    }
  };

  const upload = (file: File, folder: string) => uploadProjectImage(file, uid, folder, tier, { skipCompression: true });

  /** Both crops, plus the original when the picture is new. */
  const saveBoth = async (s: Session, wide: File, phoneCrop: File) => {
    const [originalUrl, coverUrl, phoneUrl] = await Promise.all([
      s.original ? uploadProjectImage(s.original, uid, "cover-original", tier) : Promise.resolve(null),
      upload(wide, "cover"),
      upload(phoneCrop, "cover"),
    ]);
    const patch: StudioProfilePatch = { cover_url: coverUrl, cover_phone_url: phoneUrl };
    if (originalUrl) patch.cover_original_url = originalUrl;
    return save(patch);
  };

  const run = async (work: () => Promise<boolean | void>, ok: string) => {
    setBusy(true);
    try {
      const saved = await work();
      done(saved === false ? ts("coPhoneNotReady") : ok);
    } catch (e) {
      say(e instanceof Error && e.message ? e.message : ts("coUploadFailed"));
    } finally {
      setBusy(false);
    }
  };

  const confirmBoth = (wide: File, phoneCrop: File) => {
    const s = session;
    setSession(null);
    if (s) void run(() => saveBoth(s, wide, phoneCrop), ts("coUpdated"));
  };

  const remove = async () => {
    if (!window.confirm(ts("coRemoveAsk"))) return;
    setBusy(true);
    try {
      await saveStudioProfile(uid, hasPhone ? { cover_url: null, cover_original_url: null, cover_phone_url: null } : { cover_url: null, cover_original_url: null });
      done(ts("coRemoved"));
    } catch {
      say(ts("stDelRetry"));
    } finally {
      setBusy(false);
    }
  };

  const src = hasCover ? proxiedImageUrl(cover!.trim(), 1200) : "";
  const pencil = () => (hasCover ? setMenu(true) : input.current?.click());
  return (
    <div className="ms-pfr">
      <span className="ms-pfl">{ts("coLabel")}</span>
      <div className={src ? "sc-cov sc-cov-one" : "sc-cov sc-cov-one sc-cov-none"} aria-busy={busy}>
        {src ? (
          <img alt={ts("coAlt")} src={src} srcSet={proxiedImageSrcSet(cover!.trim(), [640, 828, 1200]) || undefined} sizes="(max-width: 600px) 100vw, 640px" decoding="async" />
        ) : (
          <span>{ts("coNone")}</span>
        )}
        <button type="button" className="sc-cov-pen" disabled={busy} aria-label={hasCover ? ts("coEditAria") : ts("coAdd")} title={hasCover ? ts("coEditAria") : ts("coAdd")} onClick={pencil}>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13.5 6.5l4 4" /></svg>
        </button>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="ms-file"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          pick(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {menu ? (
        <InfoSheet title={ts("coMenuTitle")} lead={src ? <img className="mp-wsheet-cov mp-wsheet-cov-wide" src={proxiedImageUrl(cover!.trim(), 320)} alt="" /> : null} onClose={() => setMenu(false)}>
          <div className="sc-cov-menu">
            <button type="button" onClick={() => { setMenu(false); input.current?.click(); }}>
              <span className="sc-cov-mic"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="3.5" y="5" width="17" height="14" rx="2.5" /><circle cx="9" cy="10" r="1.6" /><path d="M20.5 15.5l-4.5-4.5-8 8" /></svg></span>
              <span><b lang="en">{ts("coPickNew")}</b></span>
            </button>
            <button type="button" onClick={() => { setMenu(false); void adjust(); }}>
              <span className="sc-cov-mic"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M6 2.5V18h15.5" /><path d="M2.5 6H18v15.5" /></svg></span>
              <span><b lang="en">{ts("coCropNow")}</b></span>
            </button>
            <button type="button" className="sc-cov-mdel" onClick={() => { setMenu(false); void remove(); }}>
              <span className="sc-cov-mic"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13" /></svg></span>
              <span><b lang="en">{ts("coRemoveH")}</b></span>
            </button>
          </div>
        </InfoSheet>
      ) : null}
      <CropBox
        file={session?.file ?? null}
        aspect="coverBanner"
        dual={{ onConfirm: confirmBoth }}
        onCancel={() => setSession(null)}
        onConfirm={() => undefined}
        title={ts("coDualTitle")}
        description={ts("coDualDesc")}
      />
    </div>
  );
}
