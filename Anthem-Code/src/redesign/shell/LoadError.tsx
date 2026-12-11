import { useT } from "@/lib/i18n";
import { SHELL } from "../text/shell";
/**
 * Shown when a page or a list could not load (network down, server error) — never a blank
 * page and never the 404, so the person can try again. Styles: shell.css `.sc-load-error`.
 */
export default function LoadError({ onRetry, label }: { onRetry: () => void; label?: string }) {
  const t = useT(SHELL);
  return (
    <div className="sc-load-error" role="alert">
      <p>{label ?? t("loadFailed")}</p>
      <button type="button" className="sc-load-error-btn" onClick={onRetry}>
        {t("retry")}
      </button>
    </div>
  );
}
