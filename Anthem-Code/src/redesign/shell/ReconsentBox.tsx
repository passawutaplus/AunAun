import { Link } from "react-router-dom";
import { usePolicyReconsent } from "@/components/legal/PolicyReconsentGate";
import "../styles/shell-popups.css";

/** "Policy changed, accept again" on pages of the new design (the old PolicyReconsentGate's job). It cannot be closed. */
export function ReconsentBox() {
  const { open, needTerms, needPrivacy, terms, setTerms, privacy, setPrivacy, canSubmit, pending, submit } =
    usePolicyReconsent();

  if (!open) return null;

  return (
    <div className="sc-pop">
      <div className="sc-pop-box" role="dialog" aria-modal="true" aria-labelledby="sc-rc-h" aria-describedby="sc-rc-p">
        <h2 id="sc-rc-h">อัปเดตนโยบาย</h2>
        <p id="sc-rc-p" className="sc-pop-sub">
          เราปรับเอกสารกฎหมายนิดหน่อย อ่านแล้วกดยืนยันก่อนใช้งานต่อนะ
        </p>
        {needTerms ? (
          <label className="sc-pop-tick">
            <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} />
            <span>
              ฉันยอมรับ{" "}
              <Link to="/legal/terms" target="_blank">
                Terms ฉบับใหม่
              </Link>
            </span>
          </label>
        ) : null}
        {needPrivacy ? (
          <label className="sc-pop-tick">
            <input type="checkbox" checked={privacy} onChange={(e) => setPrivacy(e.target.checked)} />
            <span>
              ฉันรับทราบ{" "}
              <Link to="/legal/privacy" target="_blank">
                Privacy Policy ฉบับใหม่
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
            {pending ? "กำลังบันทึก…" : "ยืนยันและใช้งานต่อ"}
          </button>
        </div>
      </div>
    </div>
  );
}
