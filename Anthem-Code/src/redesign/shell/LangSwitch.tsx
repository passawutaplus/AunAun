import { getLang, setLang, tr, useLang } from "@/lib/i18n";
import { useAuth } from "@/hooks/useAuth";
import { APP_LOCALE_OPTIONS, loadLocalePrefs, type AppLocale } from "@/lib/localePrefs";
import { pushCloudPrefs } from "@/lib/settingsCloudPrefs";
import { SHELL } from "../text/shell";

/**
 * The language switch of the new design: three capsules (ไทย / English / 中文). Same store as the old site
 * (lib/i18n + localePrefs), so a choice made on either side counts on both. `menu` = inside the account menu.
 * Signed in: the choice is also saved on the account (else the older choice there would win at the next sign-in).
 * The page then reloads once, so every text of it, constants included, is read in the new language.
 */
export default function LangSwitch({ menu = false }: { menu?: boolean }) {
  const lang = useLang();
  const { user } = useAuth();
  const pick = async (next: AppLocale) => {
    if (next === getLang()) return;
    setLang(next);
    if (user?.id) {
      try {
        await Promise.race([pushCloudPrefs(user.id, loadLocalePrefs()), new Promise((r) => setTimeout(r, 1500))]);
      } catch {
        /* offline: the choice stays on this device, the page still reloads */
      }
    }
    window.location.reload();
  };
  return (
    <div className="ls-row" role="group" aria-label={tr(SHELL.language, undefined, lang)} data-in={menu ? "menu" : undefined}>
      {APP_LOCALE_OPTIONS.map((o) => (
        <button
          key={o.value}
          type="button"
          role={menu ? "menuitemradio" : undefined}
          aria-checked={menu ? lang === o.value : undefined}
          aria-pressed={menu ? undefined : lang === o.value}
          lang={o.value === "zh" ? "zh-CN" : o.value}
          className="ls-b"
          onClick={() => void pick(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
