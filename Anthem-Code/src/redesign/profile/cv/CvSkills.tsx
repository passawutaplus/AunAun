import { useMemo, useState, type KeyboardEvent } from "react";
import { useAboutEditLocale } from "@/components/profile/AboutEditLocale";
import { SKILL_CHIP_CATALOG, SKILL_CHIP_SUGGESTIONS_EN, canonicalizeSkillChip, isCatalogSkillSelected } from "@/data/skillChipOptions";
import { isAudioTool, normalizeToolKey } from "@/hooks/useToolSuggestions";
import { CATALOG_TOOL_LABELS, COMMON_TOOLS, resolveToolIconSlug, toolIconSources } from "@/lib/toolIcons";
import "../../styles/cv-sheet-fields.css";

/*
 * Skills and design software of the CV editor sheet, in the new look. Same rules as the old
 * SkillsEditor / CvToolsEditor: picked chips on top (tap to remove), a search field (Enter or "," adds,
 * Backspace on an empty field drops the last one), then the suggestion pills.
 */

const SearchIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);

const PlusIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
    <path d="M12 5v14M5 12h14" />
  </svg>
);

const XIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);

/** Program logo (local file first, then the CDN); the first letter when there is none. */
function CvToolIcon({ name }: { name: string }) {
  const slug = resolveToolIconSlug(name);
  const sources = slug ? toolIconSources(slug) : [];
  const [at, setAt] = useState(0);
  const src = sources[at];
  if (!src) {
    return (
      <span className="cvf-ti cvf-ti-l" aria-hidden="true">
        {name[0]?.toUpperCase()}
      </span>
    );
  }
  return (
    <img
      key={src}
      src={src}
      alt=""
      aria-hidden="true"
      loading="lazy"
      className={src.startsWith("/tool-icons/") ? "cvf-ti cvf-ti-app" : "cvf-ti"}
      onError={() => setAt((i) => i + 1)}
    />
  );
}

function SearchAdd({
  query,
  setQuery,
  onAdd,
  onBackspace,
  canAdd,
  full,
  placeholder,
  label,
}: {
  query: string;
  setQuery: (q: string) => void;
  onAdd: () => void;
  onBackspace: () => void;
  canAdd: boolean;
  full: boolean;
  placeholder: string;
  label: string;
}) {
  const { t } = useAboutEditLocale();
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      onAdd();
    } else if (e.key === "Backspace" && !query) {
      onBackspace();
    }
  };
  return (
    <div className="cvf-q">
      <SearchIcon />
      <input
        type="text"
        className="cve-inp"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={onKey}
        placeholder={placeholder}
        disabled={full}
        aria-label={label}
      />
      <button type="button" className="cvf-add" onClick={onAdd} disabled={!canAdd || full} aria-label={t.add}>
        <PlusIcon />
      </button>
    </div>
  );
}

/** Picked items as ink chips; tapping one removes it. */
function PickedChips({
  items,
  onRemove,
  show = (s) => s,
  icons,
}: {
  items: string[];
  onRemove: (s: string) => void;
  show?: (s: string) => string;
  icons?: boolean;
}) {
  const { t } = useAboutEditLocale();
  if (!items.length) return null;
  return (
    <div className="cvf-chips">
      {items.map((s) => {
        const label = show(s);
        return (
          <button key={s} type="button" className="cvf-chip cvf-chip-on" aria-label={`${t.remove} ${label}`} onClick={() => onRemove(s)}>
            {icons ? <CvToolIcon name={label} /> : null}
            <span>{label}</span>
            <XIcon />
          </button>
        );
      })}
    </div>
  );
}

function Suggestions({ title, items, onPick, icons }: { title: string; items: string[]; onPick: (s: string) => void; icons?: boolean }) {
  if (!items.length) return null;
  return (
    <div className="cvf-pick">
      <p className="cve-hint">{title}</p>
      <div className="cvf-chips">
        {items.map((s) => (
          <button key={s} type="button" className="cvf-chip" aria-pressed={false} onClick={() => onPick(s)}>
            {icons ? <CvToolIcon name={s} /> : null}
            <span>{s}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

type SkillsProps = {
  value: string[];
  onChange: (v: string[]) => void;
  /** When false, show freeform only (languages). Default true. */
  withSuggestions?: boolean;
  max?: number;
};

/** Skills: catalog suggestions (TH / EN search) plus free text; catalog names are stored in English. */
export function CvSkillsEditor({ value, onChange, withSuggestions = true, max = 30 }: SkillsProps) {
  const { t } = useAboutEditLocale();
  const [query, setQuery] = useState("");
  const full = value.length >= max;

  const add = (raw: string) => {
    const label = raw.trim();
    if (!label || value.length >= max) return;
    if (isCatalogSkillSelected(value, label)) {
      setQuery("");
      return;
    }
    onChange([...value, canonicalizeSkillChip(label)]);
    setQuery("");
  };

  const remove = (skill: string) => onChange(value.filter((s) => s !== skill));

  const toggle = (skill: string) => {
    if (isCatalogSkillSelected(value, skill)) {
      const want = canonicalizeSkillChip(skill).toLowerCase();
      onChange(value.filter((s) => canonicalizeSkillChip(s).toLowerCase() !== want));
      return;
    }
    add(skill);
  };

  const filteredPresets = useMemo(() => {
    const q = normalizeToolKey(query);
    const pool = SKILL_CHIP_SUGGESTIONS_EN.filter((s) => !isCatalogSkillSelected(value, s));
    if (!q) return pool;
    return pool
      .filter((s) => {
        const th = SKILL_CHIP_CATALOG.find((item) => item.en === s)?.th ?? "";
        const hay = normalizeToolKey(`${s} ${th}`);
        return hay.includes(q) || q.includes(normalizeToolKey(s));
      })
      .slice(0, 24);
  }, [query, value]);

  const typed = query.trim();

  return (
    <div className="cvf-tags">
      <PickedChips items={value} onRemove={remove} show={canonicalizeSkillChip} />
      <SearchAdd
        query={query}
        setQuery={setQuery}
        onAdd={() => add(query)}
        onBackspace={() => {
          if (value.length) remove(value[value.length - 1]!);
        }}
        canAdd={!!typed}
        full={full}
        placeholder={t.skillsSearch}
        label={t.skillsSearchAria}
      />
      {withSuggestions ? <Suggestions title={typed ? t.searchResults : t.pickList} items={filteredPresets} onPick={toggle} /> : null}
      {withSuggestions && typed && filteredPresets.length === 0 && !isCatalogSkillSelected(value, query) ? (
        <p className="cve-hint">{t.notInList(typed)}</p>
      ) : null}
    </div>
  );
}

function findCatalogLabel(raw: string): string | undefined {
  const key = normalizeToolKey(raw);
  if (!key) return undefined;
  return CATALOG_TOOL_LABELS.find((label) => normalizeToolKey(label) === key);
}

type ToolsProps = {
  value: string[];
  onChange: (v: string[]) => void;
  max?: number;
};

/** Design software: logo catalog only (no free text); the quick picks leave out audio tools. */
export function CvToolsEditor({ value, onChange, max = 12 }: ToolsProps) {
  const { t } = useAboutEditLocale();
  const [query, setQuery] = useState("");
  const selectedKeys = useMemo(() => new Set(value.map(normalizeToolKey)), [value]);
  const full = value.length >= max;

  const add = (raw: string) => {
    const preset = findCatalogLabel(raw);
    if (!preset || value.length >= max) return;
    if (selectedKeys.has(normalizeToolKey(preset))) {
      setQuery("");
      return;
    }
    onChange([...value, preset]);
    setQuery("");
  };

  const remove = (label: string) => onChange(value.filter((s) => s !== label));

  const toggle = (label: string) => {
    const key = normalizeToolKey(label);
    if (selectedKeys.has(key)) {
      onChange(value.filter((s) => normalizeToolKey(s) !== key));
      return;
    }
    add(label);
  };

  const filteredCatalog = useMemo(() => {
    const q = normalizeToolKey(query);
    if (!q) return COMMON_TOOLS.filter((s) => !selectedKeys.has(normalizeToolKey(s)) && !isAudioTool(s));
    return CATALOG_TOOL_LABELS.filter((s) => !selectedKeys.has(normalizeToolKey(s)))
      .filter((s) => normalizeToolKey(s).includes(q) || q.includes(normalizeToolKey(s)))
      .slice(0, 24);
  }, [query, selectedKeys]);

  const typed = query.trim();
  const unmatched = !!typed && !findCatalogLabel(query) && filteredCatalog.length === 0;

  return (
    <div className="cvf-tags">
      <PickedChips items={value} onRemove={remove} icons />
      <SearchAdd
        query={query}
        setQuery={setQuery}
        onAdd={() => add(query)}
        onBackspace={() => {
          if (value.length) remove(value[value.length - 1]!);
        }}
        canAdd={!!findCatalogLabel(query)}
        full={full}
        placeholder={t.softwareSearch}
        label={t.softwareSearchAria}
      />
      <Suggestions title={typed ? t.searchResults : t.pickCatalog} items={filteredCatalog} onPick={toggle} icons />
      {unmatched ? <p className="cve-hint">{t.notInCatalog}</p> : null}
    </div>
  );
}
