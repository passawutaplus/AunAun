import { useRef, type MouseEvent } from "react";
import { tr, useLang } from "@/lib/i18n";
import { heightNow, slideHeight } from "../lib/slideHeight";
import { OPEN_CALL_FAQ, OPEN_CALL_FAQ_TITLE } from "../text/openCallFaq";
import "../styles/first-step.css";

/** One question: a plain <details> (find in page still opens it) whose answer slides open and shut. */
function FaqItem({ question, answer }: { question: string; answer: string[] }) {
  const item = useRef<HTMLDetailsElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const toggle = (e: MouseEvent) => {
    const d = item.current;
    const b = body.current;
    if (!d || !b) return;
    e.preventDefault();
    const open = !d.open || d.dataset.closing !== undefined;
    const from = d.open ? heightNow(b) : 0;
    if (open) {
      delete d.dataset.closing;
      d.open = true;
      slideHeight(b, from);
      return;
    }
    d.dataset.closing = "";
    slideHeight(b, from, 0, () => {
      d.open = false;
      delete d.dataset.closing;
    });
  };
  return (
    <details ref={item} className="fsc-faq-item">
      <summary onClick={toggle}>
        <span>{question}</span>
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#282929" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 9.5l6 6 6-6" />
        </svg>
      </summary>
      <div ref={body}>
        <div className="fsc-faq-a">
          {answer.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </div>
      </div>
    </details>
  );
}

/** FAQ section of the SAMECOR Open Call event page (Event.tsx shows it only on that event). */
export default function OpenCallFaq() {
  const lang = useLang();
  return (
    <section aria-labelledby="ev-faq" className="ev-sec fsc-faq">
      <h2 id="ev-faq">{tr(OPEN_CALL_FAQ_TITLE, undefined, lang)}</h2>
      <div className="ev-sec-body">
        {OPEN_CALL_FAQ.map((item) => (
          <FaqItem key={item.q.en} question={tr(item.q, undefined, lang)} answer={item.a.map((p) => tr(p, undefined, lang))} />
        ))}
      </div>
    </section>
  );
}
