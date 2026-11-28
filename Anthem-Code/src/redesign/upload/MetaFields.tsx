import { useEffect, useMemo, useRef, useState } from "react";
import { isAudioTool, normalizeToolKey, useToolSuggestions } from "@/hooks/useToolSuggestions";
import { AI_USE_LEVEL_META, AI_USE_LEVELS, type AiUseLevel } from "@/lib/aiDisclosure";
import { getLicensePickerOptions, isLicenseType, type LicenseType } from "@/lib/licenses";
import { FieldInfo } from "./FieldInfo";
import { LICENSE_NOTE_MAX, TOOLS_MAX } from "./model";

/**
 * Upload's TOOLS, LICENSE, AI and CATALOG fields: the old editor's ToolPicker, LicensePicker,
 * AiDisclosureToggle and series picker (same columns), in the Upload look. Styles: upload.css `.up-tool*`, `.up-opt*`.
 */

export function ToolsField({ uid, tools, onChange }: { uid: string; tools: string[]; onChange: (tools: string[]) => void }) {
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
    <div className="up-f">
      <label htmlFor="up-tools" className="up-lab">
        TOOLS
      </label>
      {tools.length ? (
        <ul className="up-tools" aria-label="เครื่องมือที่ใช้">
          {tools.map((t, i) => (
            <li key={`${t}-${i}`} className="up-tool">
              {t}
              <button type="button" className="up-tool-x" aria-label={`เอา ${t} ออก`} onClick={() => onChange(tools.filter((_, k) => k !== i))}>
                <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <input
        id="up-tools"
        className="up-fld"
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
        placeholder={full ? `ครบ ${TOOLS_MAX} อย่างแล้ว` : "Procreate, Figma…"}
      />
      {shown.length && !full ? (
        <div className="up-tool-sug" aria-label="เลือกจากที่ใช้บ่อย">
          {shown.map((s) => (
            // mousedown: pick before the field's blur adds what was typed
            <button key={s} type="button" className="up-tool-s" onMouseDown={(e) => e.preventDefault()} onClick={() => add(s)}>
              + {s}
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
        <label htmlFor="up-license" className={missing ? "up-lab up-lab-miss" : "up-lab"}>
          LICENSE
        </label>
        <FieldInfo title="License">
          <p>บอกคนดูว่าเอางานนี้ไปใช้ได้แค่ไหน</p>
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
      <select
        id="up-license"
        className="up-fld up-sel"
        value={value}
        onChange={(e) => {
          if (isLicenseType(e.target.value)) onChange(e.target.value);
        }}
      >
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.shortLabel}
          </option>
        ))}
      </select>
      {value === "custom" ? (
        <textarea
          id="up-license-note"
          className={missing ? "up-ta up-fld-miss" : "up-ta"}
          rows={2}
          maxLength={LICENSE_NOTE_MAX}
          value={note}
          aria-label="เงื่อนไขการใช้งาน"
          aria-required="true"
          aria-invalid={missing || undefined}
          onChange={(e) => onNote(e.target.value)}
          placeholder="ใช้ในโซเชียลได้ แต่ห้ามพิมพ์ขายนะ"
        />
      ) : null}
    </div>
  );
}

export function AiField({ value, onChange }: { value: AiUseLevel | null; onChange: (v: AiUseLevel | null) => void }) {
  const opts: ReadonlyArray<readonly [AiUseLevel | null, string]> = [[null, "ไม่ใช้"], ...AI_USE_LEVELS.map((l) => [l, AI_USE_LEVEL_META[l].shortLabel] as const)];
  return (
    <div className="up-f" role="radiogroup" aria-labelledby="up-ai-l">
      <div className="up-labrow">
        <span id="up-ai-l" className="up-lab">
          AI
        </span>
        <FieldInfo title="AI">
          <p>ใช้ AI ช่วยทำไหม บอกไว้ให้คนดูรู้นะ ป้ายนี้จะขึ้นในงาน</p>
          <dl className="up-info-dl">
            <div>
              <dt>ไม่ใช้</dt>
              <dd>ทำเองทั้งหมด</dd>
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
      setErr("สร้างไม่สำเร็จ ลองอีกครั้งนะ");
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
              + New
            </button>
            {adding ? (
              <div className="up-catpop" role="dialog" aria-label="Catalog ใหม่">
                <input
                  className="up-fld"
                  autoFocus
                  maxLength={80}
                  value={name}
                  placeholder="ชื่อ Catalog"
                  aria-label="ชื่อ Catalog"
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
                  <span className="up-fhint">เริ่มเป็นส่วนตัว เปิดได้ที่ My Profile</span>
                  <button type="button" className="up-catpop-go" disabled={!name.trim() || busy} onClick={() => void create()}>
                    {busy ? "กำลังสร้าง…" : "สร้าง"}
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
      {!list.length && !onCreate ? <p className="up-fhint">ยังไม่มี Catalog สร้างได้ที่ My Studio นะ</p> : null}
    </div>
  );
}
