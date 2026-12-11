import PrivacyContent from "@/components/legal/PrivacyContent";
import LegalCard from "../text/LegalCard";
import { SC_LINKS } from "../routes";
import { usePageSeo } from "../lib/usePageSeo";
import { tg } from "../text/pages";

/** The full Privacy text users agreed to (old /legal/privacy), in the new card (owner 2026-11-28). */
const SECTIONS = <PrivacyContent />;

export default function Privacy() {
  usePageSeo({ title: "นโยบายความเป็นส่วนตัว", description: "นโยบายความเป็นส่วนตัวของ SAMECOR", path: SC_LINKS.privacy }); // i18n-ok: SEO meta stays as is (owner decides SEO language)
  return <LegalCard current="privacy" heading={tg("lgPrivacyH")} sections={SECTIONS} />;
}
