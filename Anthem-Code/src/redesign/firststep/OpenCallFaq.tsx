import { tr, useLang } from "@/lib/i18n";
import { OPEN_CALL_FAQ, OPEN_CALL_FAQ_TITLE } from "../text/openCallFaq";
import "../styles/first-step.css";

/** FAQ section of the SAMECOR Open Call event page (Event.tsx shows it only on that event). */
export default function OpenCallFaq() {
  const lang = useLang();
  return (
    <section aria-labelledby="ev-faq" className="ev-sec fsc-faq">
      <h2 id="ev-faq">{tr(OPEN_CALL_FAQ_TITLE, undefined, lang)}</h2>
      <div className="ev-sec-body">
        {OPEN_CALL_FAQ.map((item) => (
          <details key={item.q.en} className="fsc-faq-item">
            <summary>
              <span>{tr(item.q, undefined, lang)}</span>
              <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#282929" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 9.5l6 6 6-6" />
              </svg>
            </summary>
            <div className="fsc-faq-a">
              {item.a.map((p) => (
                <p key={p.en}>{tr(p, undefined, lang)}</p>
              ))}
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
