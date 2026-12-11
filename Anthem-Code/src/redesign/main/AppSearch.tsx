import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useSearchHistory, type SearchHistoryScope } from "@/hooks/useSearchHistory";
import { useSiteSearch, type SearchKind } from "../lib/useSiteSearch";
import { onEscape, useBackCloses } from "../shell/panels";
import { AppModeSwitch, type HomeMode } from "./AppHomeBar";
import ColorSearch from "./ColorSearch";
import { u, type UIKey } from "../text/ui";

const RECENT_LIMIT = 8;
const HIT_LIMIT = 6;

/** One row of filter buttons: a URL param of the home page and its choices ("" = the default). */
export type AppFilterRow = {
  key: "view" | "cat" | "type";
  label: string;
  value: string;
  options: readonly (readonly [string, string])[];
};

const scopeOf = (): Record<HomeMode, { label: string; placeholder: string; hint: string; kind: SearchKind; history?: SearchHistoryScope }> => ({
  showcase: { label: "Showcase", placeholder: u("asWorkPh"), hint: u("asWorkHint"), kind: "WORK" },
  creators: { label: u("mnCreators"), placeholder: u("asCreatorPh"), hint: u("asCreatorHint"), kind: "CREATOR", history: "creators" },
  // Same recent list as the old app's Exhibition search.
  event: { label: u("mnEvent"), placeholder: u("asEventPh"), hint: u("asEventHint"), kind: "EVENT", history: "exhibition" },
});

const KIND_LABEL: Record<SearchKind, UIKey> = { WORK: "asKindWork", CREATOR: "asKindCreator", EVENT: "asKindEvent" };

const thumb = (url: string) => (url ? { backgroundImage: `url(${JSON.stringify(url)})` } : undefined);

type Props = {
  initialMode: HomeMode;
  initialValue: string;
  /** Colours in use on Showcase (`?color=`). */
  colors: string[];
  leaving: boolean;
  onClose: () => void;
  /** Filters the home page: Showcase / Creators grid (`?find=`), Event list (`?tab=event&q=`). The screen closes itself. */
  onSubmit: (mode: HomeMode, query: string) => void;
  onColors: (colors: string[]) => void;
  /** The view / category / type buttons of a mode (they moved here from the page, owner 2026-11-28). */
  filtersFor: (mode: HomeMode) => AppFilterRow[];
  /** A filter button: applies at once to the page behind (like the old app's filter sheet). */
  onFilter: (mode: HomeMode, key: AppFilterRow["key"], value: string) => void;
};

/**
 * Store app search (owner 2026-11-28: "เหมือนแอปเก่าเป๊ะ"): the old app's full-screen phone search in the new
 * design. Title, recent searches, the mode pill and the text box sit at the bottom near the thumb; Showcase
 * also has the colour search. Typing lists matching works / creators / events of that mode; the search button
 * filters that tab of the home page and closes the screen, like the old app.
 */
export default function AppSearch({ initialMode, initialValue, colors, leaving, onClose, onSubmit, onColors, filtersFor, onFilter }: Props) {
  const [mode, setMode] = useState<HomeMode>(initialMode);
  const [value, setValue] = useState(initialValue);
  const inputRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const { user } = useAuth();
  const meta = scopeOf()[mode];
  const { queries, record, remove } = useSearchHistory(user?.id, meta.history);
  const typed = !!value.trim();
  const { hits, ready } = useSiteSearch(typed ? value : "");
  const shown = hits.filter((h) => h.kind === meta.kind).slice(0, HIT_LIMIT);
  const recent = queries.slice(0, RECENT_LIMIT);

  useEffect(() => {
    // Focus once the screen has slid up, so the keyboard does not fight the animation.
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const t = window.setTimeout(() => inputRef.current?.focus(), still ? 0 : 320);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.clearTimeout(t);
      document.body.style.overflow = prev;
    };
  }, []);

  // Esc closes the colour box first (it has its own handler), then this screen.
  useEffect(
    () =>
      onEscape(() => {
        if (!boxRef.current?.querySelector('.cs [aria-expanded="true"]')) onClose();
      }),
    [onClose],
  );

  useBackCloses(true, () => onClose());

  // Search filters the feed (old app): Showcase / Creators by `?find=`, Event by its own search (`?q=`).
  const submit = (q: string) => {
    const query = q.trim();
    if (query) record(query);
    onSubmit(mode, query);
    onClose();
  };

  return (
    <div
      ref={boxRef}
      className="as"
      role="dialog"
      aria-modal="true"
      aria-label={u("asSearchIn", { label: meta.label })}
      data-leaving={leaving ? "" : undefined}
    >
      <div className="as-in">
        {/* Headings in English, no hint line under the title (owner 2026-11-28). */}
        <h2 className="as-h">{u("asSearchIn", { label: meta.label })}</h2>
        {typed ? (
          <div className="as-hits">
            {shown.map((h) => (
              <Link key={h.key} to={h.href} className="sp-hit" onClick={() => onClose()}>
                <span aria-hidden="true" className="sp-th" data-round={h.kind === "CREATOR" ? "" : undefined} style={thumb(h.thumb)} />
                <span className="sp-name">{h.name}</span>
                <span className="sp-kind">{u(KIND_LABEL[h.kind])}</span>
              </Link>
            ))}
            {ready && !shown.length ? (
              <p className="as-p">{u("asPressSearch")}</p>
            ) : null}
          </div>
        ) : (
          <>
            {recent.length ? (
              <ul className="as-recent">
                {recent.map((q) => (
                  <li key={q}>
                    <button type="button" className="as-q" onClick={() => submit(q)}>
                      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#8A8A87" strokeWidth="1.33" strokeLinecap="round">
                        <circle cx="12" cy="12" r="8.5" />
                        <path d="M12 7.5V12l3 2" />
                      </svg>
                      <span>{q}</span>
                    </button>
                    <button type="button" className="as-rm" aria-label={u("asRemove", { q })} onClick={() => remove(q)}>
                      <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                        <path d="M6 6l12 12M18 6L6 18" />
                      </svg>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        )}

        <div className="as-filters">
          {filtersFor(mode).map((row) => (
            <div key={row.key} className="as-frow">
              <span className="as-flabel">{row.label}</span>
              <div className="as-chips" role="group" aria-label={row.label}>
                {row.options.map(([v, label]) => (
                  <button key={v || "all"} type="button" className="as-chip" aria-pressed={row.value === v} onClick={() => onFilter(mode, row.key, v)}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Owner 2026-11-28: the mode switch sits right above the search field, words only. */}
        <div className="as-modebar">
          <AppModeSwitch labels value={mode} onPick={setMode} />
        </div>

        <form
          className="as-form"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            submit(value);
          }}
        >
          <label className="as-box">
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#8A8A87" strokeWidth="1.5" strokeLinecap="round">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
            <input
              ref={inputRef}
              type="search"
              className="as-t"
              enterKeyHint="search"
              autoComplete="off"
              aria-label={meta.placeholder}
              placeholder={meta.placeholder}
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          </label>
          {mode === "showcase" ? <ColorSearch colors={colors} onApply={onColors} /> : null}
          <button type="button" className="as-x" aria-label={u("asClose")} onClick={() => onClose()}>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#282929" strokeWidth="1.5" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </form>
      </div>
    </div>
  );
}
