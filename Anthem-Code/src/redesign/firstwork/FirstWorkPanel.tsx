import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useLang } from "@/lib/i18n";
import { AuthBox } from "../auth/AuthBox";
import { ta } from "../text/auth";
import { trackFirstWork, turnOffFirstWork } from "./firstWork";
import { PickFirstWork } from "./PickFirstWork";
import type { FirstWorkAsk } from "./useFirstWorkAsk";

/** "Got a work to show?" — one question; looking around first is fine, and one tick stops it for good. */
export default function FirstWorkPanel({ uid, ask, onClose }: { uid: string; ask: FirstWorkAsk; onClose: () => void }) {
  useLang(); // re-render when the language changes (ta() reads the saved language)
  const [never, setNever] = useState(false);
  const { from, draftId } = ask;
  useEffect(() => trackFirstWork("shown", from), [from]);
  const later = () => {
    trackFirstWork(never ? "never" : "later", from);
    if (never) void turnOffFirstWork(uid);
    onClose();
  };
  return (
    <AuthBox heading={ta(draftId ? "fwDraftT" : "fwT")} sub={ta(draftId ? "fwDraftSub" : "fwSub")} onClose={later} className="fw-ask">
      <div className="lg-col">
        {draftId ? (
          <Link
            className="lg-main"
            to={`/portfolio/${draftId}/edit`}
            onClick={() => {
              trackFirstWork("resume", from);
              onClose();
            }}
          >
            {ta("fwResume")}
          </Link>
        ) : (
          <PickFirstWork className="lg-main" label={ta("fwPick")} category={ask.category} from={from} onPicked={onClose} />
        )}
        <button type="button" className="lg-main fw-later" onClick={later}>
          {ta("fwLook")}
        </button>
        <label className="fw-never">
          <input type="checkbox" checked={never} onChange={(e) => setNever(e.target.checked)} />
          {ta("fwNever")}
        </label>
      </div>
    </AuthBox>
  );
}
