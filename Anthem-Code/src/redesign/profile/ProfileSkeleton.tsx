import { tp } from "../text/profile";

/**
 * Grey shapes of the profile (picture, name, numbers, buttons, six works) while it loads.
 * QA 12 Dec 2026: on a slow connection the page stayed blank for 15+ seconds.
 */
export default function ProfileSkeleton() {
  return (
    <main className="sc-main pf-m pf-skel" aria-busy="true" aria-label={tp("pfLoading")}>
      <div className="pf-grid">
        <div className="pf-aside">
          <span className="pf-sk pf-sk-av" />
          <span className="pf-sk pf-sk-line" style={{ width: "62%", height: 22 }} />
          <span className="pf-sk pf-sk-line" style={{ width: "38%" }} />
          <span className="pf-sk pf-sk-line" style={{ width: "80%" }} />
          <span className="pf-sk-row">
            <span className="pf-sk pf-sk-pill" />
            <span className="pf-sk pf-sk-pill" />
          </span>
        </div>
        <div className="pf-card">
          <span className="pf-sk-row">
            <span className="pf-sk pf-sk-tab" />
            <span className="pf-sk pf-sk-tab" />
            <span className="pf-sk pf-sk-tab" />
          </span>
          <div className="pf-sk-tiles">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <span key={i} className="pf-sk pf-sk-tile" />
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
