import { useEffect } from "react";
import { ts } from "../text/studio";
import { trackFirstWork, useFirstWorkStart } from "./firstWork";
import { PickFirstWork } from "./PickFirstWork";

/** After saving the profile with no work yet: a reminder over the bottom of My Studio. */
export default function FirstWorkCard({ category, onClose }: { category: string | null; onClose: () => void }) {
  useEffect(() => trackFirstWork("shown", "profile"), []);
  return (
    <section className="fw-card" aria-labelledby="fw-card-h">
      <h2 id="fw-card-h" role="status">
        {ts("fwCardT")}
      </h2>
      <p>{ts("fwCardSub")}</p>
      <div className="fw-card-row">
        <button
          type="button"
          className="ms-btn-line"
          onClick={() => {
            trackFirstWork("later", "profile");
            onClose();
          }}
        >
          {ts("fwLater")}
        </button>
        <PickFirstWork
          className="ms-btn-ink"
          label={ts("fwPost")}
          onPicked={(files) => {
            trackFirstWork("pick", "profile");
            useFirstWorkStart.getState().open({ files, category });
            onClose();
          }}
        />
      </div>
    </section>
  );
}
