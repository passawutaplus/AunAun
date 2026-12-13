import { useCallback, useEffect, useState } from "react";
import Cropper, { type Area, type MediaSize, type Point } from "react-easy-crop";
import { getCroppedImageFile } from "@/lib/cropImage";
import {
  type CommunityMediaAspect,
  communityCropMinZoom,
  communityMediaAspectMeta,
  normalizeCommunityMediaAspect,
} from "@/lib/communityMediaAspect";
import { ts } from "../text/studio";
import "../styles/crop-box.css";

type Props = {
  /** Picture to crop; null keeps the box closed. */
  file: File | null;
  aspect: CommunityMediaAspect;
  title: string;
  description?: string;
  onCancel: () => void;
  onConfirm: (file: File) => void;
  /** Profile cover (owner 2026-12-13): one crop that shows the computer (32:9) and phone (4:3) frames together. */
  dual?: { onConfirm: (wide: File, phone: File) => void };
  /** Round mask (profile photo). */
  round?: boolean;
};

/**
 * Dual cover frame: an 8:3 stage. Computer = full width, middle 75% of the height (32:9);
 * phone = middle half of the width, full height (4:3). Both come from the same position and zoom.
 */
const DUAL_RATIO = 8 / 3;
const WIDE = { x: 0, y: 0.125, w: 1, h: 0.75 };
const PHONE = { x: 0.25, y: 0, w: 0.5, h: 1 };
const part = (a: Area, f: typeof WIDE): Area => ({ x: a.x + a.width * f.x, y: a.y + a.height * f.y, width: a.width * f.w, height: a.height * f.h });

const MAX_ZOOM = 3;

/**
 * Crop a picture to a fixed ratio, in the new look (the old CommunityImageCropDialog's job):
 * the My Studio box on a frosted veil, drag + zoom, ยกเลิก / ใช้รูปนี้.
 */
export function CropBox({ file, aspect, title, description, onCancel, onConfirm, dual, round }: Props) {
  const meta0 = communityMediaAspectMeta(normalizeCommunityMediaAspect(aspect));
  const meta = dual ? { ...meta0, ratio: DUAL_RATIO } : meta0;
  const [src, setSrc] = useState<string | null>(null);
  const [crop, setCrop] = useState<Point>({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [minZoom, setMinZoom] = useState(1);
  const [area, setArea] = useState<Area | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!file) {
      setSrc(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setSrc(url);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setMinZoom(1);
    setArea(null);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    if (!file) return;
    const k = (ev: KeyboardEvent) => {
      if (ev.key === "Escape" && !saving) onCancel();
    };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [file, saving, onCancel]);

  const onMediaLoaded = useCallback(
    (media: MediaSize) => {
      // Dual: the picture covers the 8:3 stage, so the frame is the whole stage and zoom 1 already fills it.
      const next = dual ? 1 : communityCropMinZoom(media.naturalWidth, media.naturalHeight, meta.ratio);
      setMinZoom(next);
      setZoom((z) => Math.max(next, Math.min(MAX_ZOOM, z)));
    },
    [meta.ratio, dual],
  );

  const onCropComplete = useCallback((_: Area, pixels: Area) => setArea(pixels), []);

  if (!file) return null;

  const confirm = async () => {
    if (!src || !area) return;
    setSaving(true);
    try {
      const mime = file.type === "image/png" ? "image/png" : "image/webp";
      if (dual) {
        const wm = communityMediaAspectMeta("coverBanner");
        const pm = communityMediaAspectMeta("coverPhone");
        const [wide, phone] = await Promise.all([
          getCroppedImageFile(src, part(area, WIDE), file.name, mime, { width: wm.exportW, height: wm.exportH }),
          getCroppedImageFile(src, part(area, PHONE), file.name, mime, { width: pm.exportW, height: pm.exportH }),
        ]);
        dual.onConfirm(wide, phone);
        return;
      }
      onConfirm(await getCroppedImageFile(src, area, file.name, mime, { width: meta.exportW, height: meta.exportH }));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="crp-veil">
      <div aria-hidden="true" className="crp-veil-hit" onClick={saving ? undefined : onCancel} />
      <div className="crp-box" role="dialog" aria-modal="true" aria-labelledby="crp-h">
        <h2 id="crp-h">{title}</h2>
        {description ? <p className="crp-sub">{description}</p> : null}
        <div className={dual ? "crp-stage crp-stage-dual" : "crp-stage"}>
          {src ? (
            <Cropper
              image={src}
              crop={crop}
              zoom={zoom}
              minZoom={minZoom}
              maxZoom={MAX_ZOOM}
              aspect={meta.ratio}
              objectFit={dual ? "cover" : undefined}
              cropShape={round ? "round" : "rect"}
              showGrid={!dual && !round}
              restrictPosition={zoom >= minZoom + 0.01}
              onMediaLoaded={onMediaLoaded}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onCropComplete={onCropComplete}
            />
          ) : null}
          {dual ? (
            <>
              <span aria-hidden="true" className="crp-fr crp-fr-pc">
                <i>{ts("cbComputer")}</i>
              </span>
              <span aria-hidden="true" className="crp-fr crp-fr-ph">
                <i>{ts("cbPhone")}</i>
              </span>
            </>
          ) : null}
        </div>
        {dual ? (
          <p className="crp-legend">
            <span className="crp-key crp-key-pc" />
            {ts("cbComputer")}
            <span className="crp-key crp-key-ph" />
            {ts("cbPhone")}
          </p>
        ) : null}
        <label className="crp-zoom">
          <span>{ts("cbZoom")}</span>
          <input
            type="range"
            min={minZoom}
            max={MAX_ZOOM}
            step={0.01}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
          />
        </label>
        <div className="crp-row">
          <button type="button" className="crp-btn-line" onClick={onCancel} disabled={saving}>
            {ts("stCancel")}
          </button>
          <button
            type="button"
            className="crp-btn-ink"
            onClick={() => void confirm()}
            disabled={!area}
            aria-busy={saving || undefined}
          >
            {ts(saving ? "cbCropping" : "cbUse")}
          </button>
        </div>
      </div>
    </div>
  );
}
