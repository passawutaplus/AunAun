import { useRef, useState } from "react";
import { toast } from "sonner";
import { useAboutEditLocale } from "@/components/profile/AboutEditLocale";
import { useSubscription } from "@/core/subscription";
import { useUploadStageReporter } from "@/hooks/useUploadStageReporter";
import { displayInitials } from "@/lib/avatarPool";
import { isAllowedPortfolioStillImage, PORTFOLIO_STILL_IMAGE_ACCEPT } from "@/lib/normalizeImageUpload";
import { cvPortraitUrl } from "@/lib/profileCv";
import { assertImageWithinUploadLimit, IMAGE_UPLOAD_MAX_INPUT_MB, uploadProjectImage } from "@/lib/uploadImage";
import { UPLOAD_STAGE } from "@/lib/uploadProgress";
import { CropBox } from "../../studio/CropBox";

/**
 * The CV's own photo (old CvPhotoEditor): pick → square crop (CropBox) → upload; the URL goes into
 * the form and is saved with it. Without one the CV uses the profile picture.
 */
export function CvPhoto({
  userId,
  cvPhotoUrl,
  avatarUrl,
  displayName,
  username,
  onChange,
}: {
  userId: string;
  cvPhotoUrl?: string | null;
  avatarUrl?: string | null;
  displayName?: string | null;
  username?: string | null;
  onChange: (url: string) => void;
}) {
  const { t } = useAboutEditLocale();
  const { tier } = useSubscription();
  const input = useRef<HTMLInputElement>(null);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const { stage, reporter, resetStage } = useUploadStageReporter();
  const busy = !!stage;
  const own = !!cvPhotoUrl?.trim();
  const preview = cvPortraitUrl(cvPhotoUrl, avatarUrl);

  const upload = async (file: File) => {
    setCropFile(null);
    reporter.onStage?.(UPLOAD_STAGE.compressingImage);
    try {
      assertImageWithinUploadLimit(file);
      onChange(await uploadProjectImage(file, userId, "cv-photo", tier, { reporter }));
      toast.success(t.photoAdded);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t.uploadFailed);
    } finally {
      resetStage();
    }
  };

  const pick = (file: File | undefined) => {
    if (!file) return;
    if (!isAllowedPortfolioStillImage(file)) {
      toast.error(t.photoWrongType);
      return;
    }
    try {
      assertImageWithinUploadLimit(file);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t.fileTooLarge(IMAGE_UPLOAD_MAX_INPUT_MB));
      return;
    }
    setCropFile(file);
  };

  const pct = stage?.percent;
  return (
    <div className="cve-ph">
      <div className="cve-ph-pic" aria-busy={busy || undefined}>
        {preview ? <img src={preview} alt="" decoding="async" /> : <span aria-hidden="true">{displayInitials(username || displayName, 2)}</span>}
      </div>
      <div className="cve-ph-r">
        <div className="cve-acts">
          <button type="button" className="cve-btn-line cve-btn-s" disabled={busy} onClick={() => input.current?.click()}>
            {own ? t.photoChange : t.photoUpload}
          </button>
          {own ? (
            <button type="button" className="cve-btn-line cve-btn-s" disabled={busy} onClick={() => onChange("")}>
              {t.photoUseAvatar}
            </button>
          ) : null}
        </div>
        {busy ? (
          <div className="cve-ph-load" role="status">
            <span>{stage?.label ?? t.photoUpload}</span>
            <span className="cve-bar-track" aria-hidden="true">
              <i style={{ width: `${typeof pct === "number" ? Math.max(4, Math.min(100, pct)) : 30}%` }} data-wait={typeof pct === "number" ? undefined : ""} />
            </span>
          </div>
        ) : (
          <p className="cve-hint">{t.photoFormatHint}</p>
        )}
        <input
          ref={input}
          type="file"
          accept={PORTFOLIO_STILL_IMAGE_ACCEPT}
          className="cve-file"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            pick(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>
      <CropBox
        file={cropFile}
        aspect="square"
        title={t.cropTitle}
        description={t.cropHint}
        onCancel={() => setCropFile(null)}
        onConfirm={(file) => void upload(file)}
      />
    </div>
  );
}
