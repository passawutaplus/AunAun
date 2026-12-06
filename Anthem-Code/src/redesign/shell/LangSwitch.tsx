import { setLang, useLang } from "@/lib/i18n";
import { APP_LOCALE_OPTIONS } from "@/lib/localePrefs";
import { SHELL } from "../text/shell";
import { tr } from "@/lib/i18n";

/**
 * The language switch of the new design: three capsules (ไทย / English / 中文). Same store as the old site
 * (lib/i18n + localePrefs), so a choice made on either side counts on both. `menu` = inside the account menu.
 */
export default function LangSwitch({ menu = false }: { menu?: boolean }) {
  const lang = useLang();
  return (
    <div className="ls-row" role={menu ? "group" : "group"} aria-label={tr(SHELL.language, undefined, lang)} data-in={menu ? "menu" : undefined}>
      {APP_LOCALE_OPTIONS.map((o) => (
        <button
          key={o.value}
          type="button"
          role={menu ? "menuitemradio" : undefined}
          aria-checked={menu ? lang === o.value : undefined}
          aria-pressed={menu ? undefined : lang === o.value}
          lang={o.value === "zh" ? "zh-CN" : o.value}
          className="ls-b"
          onClick={() => setLang(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
