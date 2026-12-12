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
import "../styles/profile-extras.css";

/**
 * One crop at a time. A new picture goes wide → phone, then saves both (cancel on the phone step skips it);
 * "Reposition" / "Phone crop" re-crop one of them from the kept original.
 */
type Session = { file: File; original: File | null; step: "wide" | "phone"; wide?: File };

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
    setSession({ file, original: file, step: "wide" });
  };

  const adjust = async (step: Session["step"]) => {
    if (!isHttp(original)) {
      // Covers made before the original was kept: pick the picture again.
      say(ts("coNoOrig"));
      input.current?.click();
      return;
    }
    setBusy(true);
    try {
      setSession({ file: await fileOf(original!.trim()), original: null, step });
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

  /** A new picture: original + wide crop, and the phone crop when there is one (none clears an old one). */
  const saveNew = async (s: Session, phoneCrop: File | null) => {
    const [originalUrl, coverUrl, phoneUrl] = await Promise.all([
      uploadProjectImage(s.original!, uid, "cover-original", tier),
      upload(s.wide!, "cover"),
      phoneCrop ? upload(phoneCrop, "cover") : Promise.resolve(null),
    ]);
    const patch: StudioProfilePatch = { cover_url: coverUrl, cover_original_url: originalUrl };
    if (phoneUrl || hasPhone) patch.cover_phone_url = phoneUrl;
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

  const confirm = (cropped: File) => {
    const s = session;
    if (!s) return;
    if (s.step === "wide" && s.original) {
      // New picture: crop the phone one from the same file before saving.
      setSession({ ...s, step: "phone", wide: cropped });
      return;
    }
    setSession(null);
    if (s.step === "phone" && s.original && s.wide) void run(() => saveNew(s, cropped), ts("coUpdated"));
    else if (s.step === "phone") void run(async () => save({ cover_phone_url: await upload(cropped, "cover") }), ts("coPhoneUpdated"));
    else void run(async () => save({ cover_url: await upload(cropped, "cover") }), ts("coUpdated"));
  };

  const cancel = () => {
    const s = session;
    setSession(null);
    // Cancel on the phone step of a new picture skips only the phone crop.
    if (s?.step === "phone" && s.original && s.wide) void run(() => saveNew(s, null), ts("coUpdated"));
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
  const phoneSrc = hasPhone ? proxiedImageUrl(phone!.trim(), 256) : src;
  const wideBox = (
    <div className={src ? "sc-cov" : "sc-cov sc-cov-none"} aria-busy={busy}>
      {src ? (
        <img alt={ts("coAlt")} src={src} srcSet={proxiedImageSrcSet(cover!.trim(), [640, 828, 1200]) || undefined} sizes="(max-width: 600px) calc(100vw - 150px), 640px" decoding="async" />
      ) : (
        <span>{ts("coNone")}</span>
      )}
    </div>
  );
  return (
    <div className="ms-pfr">
      <span className="ms-pfl">{ts("coLabel")}</span>
      {src ? (
        <div className="sc-cov-pair">
          {wideBox}
          <div>
            <div className="sc-cov sc-cov-phone" aria-busy={busy}>
              <img alt={ts("coPhoneAlt")} src={phoneSrc} decoding="async" />
            </div>
            <small className="sc-cov-cap">{ts(hasPhone ? "coPhoneCap" : "coPhoneAuto")}</small>
          </div>
        </div>
      ) : (
        wideBox
      )}
      <div className="sc-cov-acts">
        <button type="button" className="ms-cpill" disabled={busy} onClick={() => input.current?.click()}>
          {ts(hasCover ? "coChange" : "coAdd")}
        </button>
        {hasCover ? (
          <>
            <button type="button" className="ms-cpill" disabled={busy} onClick={() => void adjust("wide")}>
              {ts("coAdjust")}
            </button>
            <button type="button" className="ms-cpill" disabled={busy} onClick={() => void adjust("phone")}>
              {ts("coPhone")}
            </button>
            <button type="button" className="ms-cpill" disabled={busy} onClick={() => void remove()}>
              {ts("coRemove")}
            </button>
          </>
        ) : null}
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
      </div>
      <CropBox
        key={session?.step ?? "none"}
        file={session?.file ?? null}
        aspect={session?.step === "phone" ? "coverPhone" : "coverBanner"}
        onCancel={cancel}
        onConfirm={confirm}
        title={ts(session?.step === "phone" ? "coPhoneTitle" : "coCropTitle")}
        description={ts(session?.step === "phone" ? "coPhoneDesc" : "coCropDesc")}
      />
    </div>
  );
}
