import { tg } from "../text/gift";

/** Top of the gift and wallet pages: back arrow, title in the middle. */
export default function GiftHead({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <div className="gf-head">
      <button type="button" className="gf-back" aria-label={tg("back")} onClick={onBack}>
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M19 12H5M11 6l-6 6 6 6" />
        </svg>
      </button>
      <h1>{title}</h1>
    </div>
  );
}
