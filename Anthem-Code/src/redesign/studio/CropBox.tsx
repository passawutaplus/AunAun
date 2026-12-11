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
};

const MAX_ZOOM = 3;

/**
 * Crop a picture to a fixed ratio, in the new look (the old CommunityImageCropDialog's job):
 * the My Studio box on a frosted veil, drag + zoom, ยกเลิก / ใช้รูปนี้.
 */
export function CropBox({ file, aspect, title, description, onCancel, onConfirm }: Props) {
  const meta = communityMediaAspectMeta(normalizeCommunityMediaAspect(aspect));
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
      const next = communityCropMinZoom(media.naturalWidth, media.naturalHeight, meta.ratio);
      setMinZoom(next);
      setZoom((z) => Math.max(next, Math.min(MAX_ZOOM, z)));
    },
    [meta.ratio],
  );

  const onCropComplete = useCallback((_: Area, pixels: Area) => setArea(pixels), []);

  if (!file) return null;

  const confirm = async () => {
    if (!src || !area) return;
    setSaving(true);
    try {
      const mime = file.type === "image/png" ? "image/png" : "image/webp";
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
        <div className="crp-stage">
          {src ? (
            <Cropper
              image={src}
              crop={crop}
              zoom={zoom}
              minZoom={minZoom}
              maxZoom={MAX_ZOOM}
              aspect={meta.ratio}
              cropShape="rect"
              showGrid
              restrictPosition={zoom >= minZoom + 0.01}
              onMediaLoaded={onMediaLoaded}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onCropComplete={onCropComplete}
            />
          ) : null}
        </div>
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
