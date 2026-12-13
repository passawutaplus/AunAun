import { tr, useLang } from "@/lib/i18n";
import { setScTheme, useScTheme, type ScTheme } from "../lib/scTheme";
import { SHELL } from "../text/shell";

const Sun = () => (
  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4" />
  </svg>
);
const Moon = () => (
  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
  </svg>
);

const System = () => (
  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="4.5" width="18" height="12" rx="1.5" />
    <path d="M9 20h6M12 16.5V20" />
  </svg>
);

/** Light / dark / system, next to the language switch; same capsule look (shell.css .ls-row). */
export default function ThemeSwitch({ menu = false }: { menu?: boolean }) {
  const lang = useLang();
  const theme = useScTheme();
  const opts: Array<[ScTheme, "themeLight" | "themeDark" | "themeSystem", JSX.Element]> = [
    ["light", "themeLight", <Sun key="s" />],
    ["dark", "themeDark", <Moon key="m" />],
    ["system", "themeSystem", <System key="y" />],
  ];
  return (
    <div className="ls-row th-row" role="group" aria-label={tr(SHELL.theme, undefined, lang)} data-in={menu ? "menu" : undefined}>
      {opts.map(([v, label, icon]) => (
        <button
          key={v}
          type="button"
          role={menu ? "menuitemradio" : undefined}
          aria-checked={menu ? theme === v : undefined}
          aria-pressed={menu ? undefined : theme === v}
          aria-label={tr(SHELL[label], undefined, lang)}
          title={tr(SHELL[label], undefined, lang)}
          className="ls-b th-b"
          onClick={() => setScTheme(v)}
        >
          {icon}
        </button>
      ))}
    </div>
  );
}
