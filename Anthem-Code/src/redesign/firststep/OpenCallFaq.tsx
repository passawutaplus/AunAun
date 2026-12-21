import { FIRST_STEP_FAQ } from "./openCallFaq";
import "../styles/first-step.css";

/** FAQ section of the SAMECOR Open Call event page (Event.tsx shows it only on that event, flag on). */
export default function OpenCallFaq() {
  return (
    <section aria-labelledby="ev-faq" className="ev-sec fsc-faq">
      <h2 id="ev-faq">คำถามที่พบบ่อย</h2>
      <div className="ev-sec-body">
        {FIRST_STEP_FAQ.map((item) => (
          <details key={item.q} className="fsc-faq-item">
            <summary>
              <span>{item.q}</span>
              <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#282929" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 9.5l6 6 6-6" />
              </svg>
            </summary>
            <div className="fsc-faq-a">
              {item.a.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
