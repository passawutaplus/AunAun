import { useEffect, useMemo, useRef, useState } from "react";
import { isAudioTool, normalizeToolKey, useToolSuggestions } from "@/hooks/useToolSuggestions";
import { AI_USE_LEVEL_META, AI_USE_LEVELS, type AiUseLevel } from "@/lib/aiDisclosure";
import { getLicensePickerOptions, isLicenseType, type LicenseType } from "@/lib/licenses";
import { resolveToolIconSlug } from "@/lib/toolIcons";
import { tu } from "../text/upload";
import { FieldInfo } from "./FieldInfo";
import { UpSelect } from "./UpSelect";
import { LICENSE_NOTE_MAX, TOOLS_MAX } from "./model";
import { TOOL_GLYPHS } from "./toolGlyphs";

/** Flat one-colour brand mark before a tool's name (owner 2026-12-11); unknown tools get a plain square. */
function ToolGlyph({ name }: { name: string }) {
  const slug = resolveToolIconSlug(name);
  const d = slug ? TOOL_GLYPHS[slug] ?? TOOL_GLYPHS[slug.replace(/-?3d$/, "")] : undefined;
  return (
    <svg className="up-tool-ic" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24">
      {d ? <path d={d} fill="currentColor" /> : <rect x="4" y="4" width="16" height="16" rx="4" fill="none" stroke="currentColor" strokeWidth="2" />}
    </svg>
  );
}

/**
 * Upload's TOOLS, LICENSE, AI and CATALOG fields: the old editor's ToolPicker, LicensePicker,
 * AiDisclosureToggle and series picker (same columns), in the Upload look. Styles: upload.css `.up-tool*`, `.up-opt*`.
 */

export function ToolsField({
  uid,
  tools,
  onChange,
  id = "up-tools",
  label,
  wrapClass = "up-f",
  labelClass = "up-lab",
  fieldClass = "up-fld",
}: {
  uid: string;
  tools: string[];
  onChange: (tools: string[]) => void;
  /** My Studio › Profile reuses this picker with its own label and field look (owner 2026-12-13). */
  id?: string;
  label?: string;
  wrapClass?: string;
  labelClass?: string;
  fieldClass?: string;
}) {
  const [input, setInput] = useState("");
  const suggestions = useToolSuggestions(uid);
  const chosen = useMemo(() => new Set(tools.map(normalizeToolKey)), [tools]);
  const full = tools.length >= TOOLS_MAX;

  const add = (raw: string) => {
    const label = raw.trim().replace(/,+$/, "").trim();
    const key = normalizeToolKey(label);
    setInput("");
    if (!key || chosen.has(key) || full) return;
    onChange([...tools, label]);
  };

  const q = normalizeToolKey(input);
  const shown = useMemo(() => {
    // As the old picker: audio apps only show up once you search.
    const pool = suggestions.filter((s) => !chosen.has(normalizeToolKey(s)) && (q || !isAudioTool(s)));
    if (!q) return pool.slice(0, 5);
    return pool.filter((s) => normalizeToolKey(s).includes(q) || q.includes(normalizeToolKey(s))).slice(0, 8);
  }, [suggestions, chosen, q]);

  return (
    <div className={`${wrapClass} up-tools-f`}>
      <label htmlFor={id} className={labelClass}>
        {label ?? tu("mfTools")}
      </label>
      {tools.length ? (
        <ul className="up-tools" aria-label={tu("mfToolsList")}>
          {tools.map((t, i) => (
            <li key={`${t}-${i}`} className="up-tool">
              <ToolGlyph name={t} />
              {t}
              <button type="button" className="up-tool-x" aria-label={tu("mfRemove", { name: t })} onClick={() => onChange(tools.filter((_, k) => k !== i))}>
                <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <input
        id={id}
        className={fieldClass}
        type="text"
        value={input}
        maxLength={60}
        disabled={full}
        onChange={(e) => {
          const v = e.target.value;
          if (v.endsWith(",")) add(v);
          else setInput(v);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            add(input);
          } else if (e.key === "Backspace" && !input && tools.length) {
            onChange(tools.slice(0, -1));
          }
        }}
        onBlur={() => {
          if (input.trim()) add(input);
        }}
        placeholder={full ? tu("mfToolsFull", { n: TOOLS_MAX }) : "Procreate, Figma…"}
      />
      {shown.length && !full ? (
        <div className="up-tool-sug" aria-label={tu("mfSuggest")}>
          {shown.map((s) => (
            // mousedown: pick before the field's blur adds what was typed
            <button key={s} type="button" className="up-tool-s" onMouseDown={(e) => e.preventDefault()} onClick={() => add(s)}>
              + <ToolGlyph name={s} />
              {s}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function LicenseField({
  value,
  note,
  missing,
  onChange,
  onNote,
}: {
  value: LicenseType;
  note: string;
  missing: boolean;
  onChange: (v: LicenseType) => void;
  onNote: (v: string) => void;
}) {
  const options = getLicensePickerOptions(value);
  return (
    <div className="up-f">
      <div className="up-labrow">
        <span id="up-license-l" className={missing ? "up-lab up-lab-miss" : "up-lab"}>
          {tu("mfLicense")}
        </span>
        <FieldInfo title={tu("mfLicenseTitle")}>
          <p>{tu("mfLicenseInfo")}</p>
          <dl className="up-info-dl">
            {options.map((o) => (
              <div key={o.id}>
                <dt>{o.shortLabel}</dt>
                <dd>{o.description}</dd>
              </div>
            ))}
          </dl>
        </FieldInfo>
      </div>
      <UpSelect
        id="up-license"
        labelledBy="up-license-l"
        value={value}
        options={options.map((o) => ({ value: o.id, label: o.shortLabel }))}
        onChange={(v) => {
          if (isLicenseType(v)) onChange(v);
        }}
      />
      {value === "custom" ? (
        <textarea
          id="up-license-note"
          className={missing ? "up-ta up-fld-miss" : "up-ta"}
          rows={2}
          maxLength={LICENSE_NOTE_MAX}
          value={note}
          aria-label={tu("mfTerms")}
          aria-required="true"
          aria-invalid={missing || undefined}
          onChange={(e) => onNote(e.target.value)}
          placeholder={tu("mfTermsPh")}
        />
      ) : null}
    </div>
  );
}

export function AiField({ value, onChange }: { value: AiUseLevel | null; onChange: (v: AiUseLevel | null) => void }) {
  const opts: ReadonlyArray<readonly [AiUseLevel | null, string]> = [[null, tu("mfAiNone")], ...AI_USE_LEVELS.map((l) => [l, AI_USE_LEVEL_META[l].shortLabel] as const)];
  return (
    <div className="up-f" role="radiogroup" aria-labelledby="up-ai-l">
      <div className="up-labrow">
        <span id="up-ai-l" className="up-lab">
          AI
        </span>
        <FieldInfo title="AI">
          <p>{tu("mfAiInfo")}</p>
          <dl className="up-info-dl">
            <div>
              <dt>{tu("mfAiNone")}</dt>
              <dd>{tu("mfAiNoneDesc")}</dd>
            </div>
            {AI_USE_LEVELS.map((l) => (
              <div key={l}>
                <dt>{AI_USE_LEVEL_META[l].shortLabel}</dt>
                <dd>{AI_USE_LEVEL_META[l].hint}</dd>
              </div>
            ))}
          </dl>
        </FieldInfo>
      </div>
      <div className="up-opts">
        {opts.map(([v, label]) => (
          <button key={label} type="button" role="radio" aria-checked={value === v} className={value === v ? "up-opt up-opt-on" : "up-opt"} onClick={() => onChange(v)}>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function CatalogField({
  catalogs,
  value,
  onChange,
  onCreate,
}: {
  catalogs: ReadonlyArray<{ id: string; title: string }>;
  value: readonly string[];
  onChange: (ids: string[]) => void;
  /** "+ New" (owner 2026-11-29): make a catalog with just a name, right here; resolves to its id once it is listed. */
  onCreate?: (title: string) => Promise<string>;
}) {
  const list = catalogs.filter((c) => c.title);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!adding) return;
    const out = (e: PointerEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setAdding(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setAdding(false);
    };
    document.addEventListener("pointerdown", out);
    document.addEventListener("keydown", esc, true);
    return () => {
      document.removeEventListener("pointerdown", out);
      document.removeEventListener("keydown", esc, true);
    };
  }, [adding]);

  const create = async () => {
    const title = name.trim().slice(0, 80);
    if (!title || busy || !onCreate) return;
    setBusy(true);
    setErr("");
    try {
      const id = await onCreate(title);
      onChange([...value.filter((x) => x !== id), id]);
      setName("");
      setAdding(false);
    } catch {
      setErr(tu("mfCreateFail"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="up-f" role="group" aria-labelledby="up-cat-l">
      <span id="up-cat-l" className="up-lab">
        CATALOG
      </span>
      <div className="up-opts">
        {list.map((c) => {
          const on = value.includes(c.id);
          return (
            <button
              key={c.id}
              type="button"
              data-id={c.id}
              aria-pressed={on}
              className={on ? "up-opt up-cat up-opt-on" : "up-opt up-cat"}
              onClick={() => onChange(on ? value.filter((x) => x !== c.id) : [...value, c.id])}
            >
              {c.title}
            </button>
          );
        })}
        {onCreate ? (
          <div ref={boxRef} className="up-catnew">
            <button type="button" className="up-opt up-opt-add" aria-expanded={adding} aria-haspopup="dialog" onClick={() => setAdding((v) => !v)}>
              {tu("mfNew")}
            </button>
            {adding ? (
              <div className="up-catpop" role="dialog" aria-label={tu("mfNewCatalog")}>
                <input
                  className="up-fld"
                  autoFocus
                  maxLength={80}
                  value={name}
                  placeholder={tu("mfCatalogName")}
                  aria-label={tu("mfCatalogName")}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void create();
                    }
                  }}
                />
                {err ? (
                  <p role="alert" className="up-fhint up-catpop-err">
                    {err}
                  </p>
                ) : null}
                <div className="up-catpop-row">
                  <span className="up-fhint">{tu("mfPrivateFirst")}</span>
                  <button type="button" className="up-catpop-go" disabled={!name.trim() || busy} onClick={() => void create()}>
                    {busy ? tu("mfCreating") : tu("mfCreate")}
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
      {!list.length && !onCreate ? <p className="up-fhint">{tu("mfNoCatalog")}</p> : null}
    </div>
  );
}
