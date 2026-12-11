import { Link } from "react-router-dom";
import { BRAND_SUPPORT_EMAIL } from "@/lib/brandConfig";
import { SC_LINKS } from "../routes";
import { tg } from "./pages";

/** "Still need help?" at the end of the Help card (mock: pages/Help.dc.html). */
export function HelpMore() {
  return (
    <div className="hp-more">
      <span>{tg("hpMore")}</span>
      <div>
        <a href={`mailto:${BRAND_SUPPORT_EMAIL}`} className="hp-mail">{BRAND_SUPPORT_EMAIL}</a>
        <Link to={SC_LINKS.feedback} className="hp-fb">{tg("hpFeedback")}</Link>
      </div>
    </div>
  );
}

/** Way up from a help topic or article (to Help, or to the article's topic). */
export function HelpBack({ to, label }: { to: string; label: string }) {
  return (
    <Link to={to} className="hp-back">
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M19 12H5M11 6l-6 6 6 6" />
      </svg>
      {label}
    </Link>
  );
}

/** Chevron at the end of a row that opens a page. */
export function RowArrow() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#666666" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9.5 6l6 6-6 6" />
    </svg>
  );
}
