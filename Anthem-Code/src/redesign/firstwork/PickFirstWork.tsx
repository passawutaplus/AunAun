import { useRef } from "react";
import { useNavigate } from "react-router-dom";
import { isVideoFile } from "@/lib/videoAccept";
import { FIRST_WORK_HREF, handFirstWork, trackFirstWork, type FirstWorkFrom } from "./firstWork";

type Props = { className: string; label: string; category: string | null; from: FirstWorkFrom; onPicked?: () => void };

const isMedia = (f: File) => f.type.startsWith("image/") || /\.(heic|heif)$/i.test(f.name) || isVideoFile(f);

/** "Choose a picture": the phone's own picker opens on the first tap, then the short form opens with the pictures in it. */
export function PickFirstWork({ className, label, category, from, onPicked }: Props) {
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className={className} onClick={() => input.current?.click()}>
        {label}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        tabIndex={-1}
        aria-hidden="true"
        data-testid="first-work-file"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []).filter(isMedia);
          e.target.value = "";
          if (!files.length) return;
          trackFirstWork("pick", from);
          handFirstWork({ files, category });
          onPicked?.();
          navigate(FIRST_WORK_HREF);
        }}
      />
    </>
  );
}
