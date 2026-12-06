import { Link } from "react-router-dom";
import { usePolicyReconsent } from "@/components/legal/PolicyReconsentGate";
import "../styles/shell-popups.css";
import { useT } from "@/lib/i18n";
import { SHELL } from "../text/shell";

/** "Policy changed, accept again" on pages of the new design (the old PolicyReconsentGate's job). It cannot be closed. */
export function ReconsentBox() {
  const t = useT(SHELL);
  const { open, needTerms, needPrivacy, terms, setTerms, privacy, setPrivacy, canSubmit, pending, submit } =
    usePolicyReconsent();

  if (!open) return null;

  return (
    <div className="sc-pop">
      <div className="sc-pop-box" role="dialog" aria-modal="true" aria-labelledby="sc-rc-h" aria-describedby="sc-rc-p">
        <h2 id="sc-rc-h">{t("rcTitle")}</h2>
        <p id="sc-rc-p" className="sc-pop-sub">
          {t("rcText")}
        </p>
        {needTerms ? (
          <label className="sc-pop-tick">
            <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} />
            <span>
              {t("rcAcceptTerms")}{" "}
              <Link to="/legal/terms" target="_blank">
                {t("rcNewTerms")}
              </Link>
            </span>
          </label>
        ) : null}
        {needPrivacy ? (
          <label className="sc-pop-tick">
            <input type="checkbox" checked={privacy} onChange={(e) => setPrivacy(e.target.checked)} />
            <span>
              {t("rcAckPrivacy")}{" "}
              <Link to="/legal/privacy" target="_blank">
                {t("rcNewPrivacy")}
              </Link>
            </span>
          </label>
        ) : null}
        <div className="sc-pop-row">
          <button
            type="button"
            className="sc-pop-ink"
            disabled={!canSubmit || pending}
            aria-busy={pending || undefined}
            onClick={() => void submit()}
          >
            {pending ? t("rcSaving") : t("rcConfirm")}
          </button>
        </div>
      </div>
    </div>
  );
}
