import { useRef } from "react";

const isPicture = (f: File) => f.type.startsWith("image/") || /\.(heic|heif)$/i.test(f.name);

/** A button that opens the phone's own picture picker on the first tap and hands the pictures over. */
export function PickFirstWork({ className, label, ariaLabel, onPicked }: { className: string; label: string; ariaLabel?: string; onPicked: (files: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className={className} aria-label={ariaLabel} onClick={() => input.current?.click()}>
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
          const files = Array.from(e.target.files ?? []).filter(isPicture);
          e.target.value = "";
          if (files.length) onPicked(files);
        }}
      />
    </>
  );
}
