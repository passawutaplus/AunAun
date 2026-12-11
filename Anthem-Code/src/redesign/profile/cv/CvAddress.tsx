import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useAboutEditLocale } from "@/components/profile/AboutEditLocale";
import { tr } from "@/lib/i18n";
import { PROFILE_ADDRESS_EDITOR_COPY_TH, type ProfileAddress, type ProfileAddressEditorCopy } from "@/lib/profileAddress";
import { listDistrictsForProvince, listPostalCodes, listSubdistrictsForDistrict, resolvePostalCode } from "@/lib/thaiAddressLookup";
import { normalizeThaiProvince, THAI_PROVINCES } from "@/lib/thaiProvinces";
import { PROF } from "../../text/profile";
import "../../styles/cv-sheet-fields.css";

/*
 * Address of the CV editor sheet, in the new look. Same flow as the old ProfileAddressEditor:
 * province → district → subdistrict (each list filtered by the one before), the postal code fills in
 * from the subdistrict (a select when the subdistrict has more than one).
 */

const Chev = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m6 9 6 6 6-6" />
  </svg>
);

const Check = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12.5 10 17 19 7.5" />
  </svg>
);

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, "");

type Item = { value: string; label: string; none?: boolean };

/**
 * Pick-from-a-long-list field you can type into (77 provinces, 50 Bangkok districts): the input is
 * the combobox, the list opens under it. ↑ ↓ move, Enter picks, Esc / Tab / a tap outside close
 * and put the saved value back.
 */
export function CvCombobox({
  id,
  value,
  options,
  placeholder,
  noneLabel,
  disabled,
  onValueChange,
}: {
  id: string;
  value: string;
  options: readonly string[];
  placeholder: string;
  /** Label of the empty choice; omit to hide it. Picking it sends "". */
  noneLabel?: string;
  disabled?: boolean;
  onValueChange: (value: string) => void;
}) {
  const { lang } = useAboutEditLocale();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const shown = open && !disabled;
  const lbId = `${id}-lb`;
  const optId = (i: number) => `${id}-o${i}`;

  const items = useMemo<Item[]>(() => {
    const q = norm(query ?? "");
    const hits: Item[] = (q ? options.filter((o) => norm(o).includes(q)) : options).map((o) => ({ value: o, label: o }));
    return noneLabel && !q ? [{ value: "", label: noneLabel, none: true }, ...hits] : hits;
  }, [options, query, noneLabel]);

  const close = () => {
    setOpen(false);
    setQuery(null);
  };

  const show = () => {
    if (disabled || open) return;
    const at = (noneLabel ? 1 : 0) + options.indexOf(value);
    setActive(value && at >= (noneLabel ? 1 : 0) ? at : 0);
    setOpen(true);
  };

  const pick = (it: Item | undefined) => {
    if (!it) return;
    onValueChange(it.value);
    close();
  };

  // A tap outside closes (iOS does not blur the input on a tap on plain content).
  useEffect(() => {
    if (!shown) return;
    const down = (e: PointerEvent) => {
      if (wrap.current?.contains(e.target as Node)) return;
      setOpen(false);
      setQuery(null);
    };
    document.addEventListener("pointerdown", down);
    return () => document.removeEventListener("pointerdown", down);
  }, [shown]);

  useEffect(() => {
    if (!shown) return;
    list.current?.querySelector<HTMLElement>("[data-active]")?.scrollIntoView?.({ block: "nearest" });
  }, [shown, active, items]);

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        if (!shown) show();
        else setActive((i) => Math.min(i + 1, items.length - 1));
        break;
      case "ArrowUp":
        e.preventDefault();
        if (shown) setActive((i) => Math.max(i - 1, 0));
        break;
      case "Enter":
        if (!shown) return;
        e.preventDefault();
        pick(items[active]);
        break;
      case "Escape":
        if (!shown) return;
        // keep the sheet open: only the list closes
        e.preventDefault();
        e.stopPropagation();
        close();
        break;
      case "Tab":
        if (shown) close();
        break;
    }
  };

  return (
    <div className="cvf-cb" ref={wrap}>
      <input
        id={id}
        type="text"
        role="combobox"
        className="cve-inp"
        aria-expanded={shown}
        aria-controls={lbId}
        aria-autocomplete="list"
        aria-activedescendant={shown && items[active] ? optId(active) : undefined}
        autoComplete="off"
        spellCheck={false}
        disabled={disabled}
        value={query ?? value}
        placeholder={placeholder}
        onFocus={(e) => {
          if (value) e.currentTarget.select();
        }}
        onClick={show}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onBlur={(e) => {
          if (!wrap.current?.contains(e.relatedTarget as Node | null)) close();
        }}
        onKeyDown={onKey}
      />
      <Chev />
      {shown ? (
        // mousedown would blur the input before the click lands
        <div className="cvf-pop" onMouseDown={(e) => e.preventDefault()}>
          <ul ref={list} id={lbId} role="listbox" className="cvf-lb">
            {items.map((it, i) => (
              <li
                key={it.none ? "__none" : it.value}
                id={optId(i)}
                role="option"
                aria-selected={i === active}
                data-active={i === active ? "" : undefined}
                data-current={!it.none && it.value === value ? "" : undefined}
                className={it.none ? "cvf-opt cvf-opt-none" : "cvf-opt"}
                onMouseMove={() => {
                  if (i !== active) setActive(i);
                }}
                onClick={() => pick(it)}
              >
                <Check />
                {it.label}
              </li>
            ))}
          </ul>
          {items.length === 0 ? <p className="cvf-none">{tr(PROF.ceNoMatch, undefined, lang)}</p> : null}
        </div>
      ) : null}
    </div>
  );
}

function withLegacy(options: string[], current: string): string[] {
  const t = current.trim();
  if (!t || options.includes(t)) return options;
  return [t, ...options];
}

function Fld({ id, label, span, children }: { id: string; label: string; span?: boolean; children: ReactNode }) {
  return (
    <div className={span ? "cve-fld cvf-span" : "cve-fld"}>
      <label className="cve-lbl" htmlFor={id}>
        {label}
      </label>
      {children}
    </div>
  );
}

type Props = {
  value: ProfileAddress;
  onChange: (next: ProfileAddress) => void;
  /** Words of the fields (the sheet passes `t.addressUi`). */
  copy?: ProfileAddressEditorCopy;
  idPrefix?: string;
};

/** House no. line, then province → district → subdistrict → postal code (no header: the sheet's block has it). */
export function CvAddressEditor({ value, onChange, copy = PROFILE_ADDRESS_EDITOR_COPY_TH, idPrefix = "cv-address" }: Props) {
  const province = normalizeThaiProvince(value.province) || value.province.trim();
  const district = value.district.trim();
  const subdistrict = value.subdistrict.trim();
  const postal = value.postalCode.trim();

  const districts = useMemo(() => withLegacy(listDistrictsForProvince(province), value.district), [province, value.district]);

  const subdistricts = useMemo(() => {
    if (!province || !value.district.trim()) return withLegacy([], value.subdistrict);
    return withLegacy(listSubdistrictsForDistrict(province, value.district), value.subdistrict);
  }, [province, value.district, value.subdistrict]);

  const postalOptions = useMemo(() => {
    if (!province || !value.district.trim() || !value.subdistrict.trim()) return withLegacy([], value.postalCode);
    return withLegacy(listPostalCodes(province, value.district, value.subdistrict), value.postalCode);
  }, [province, value.district, value.subdistrict, value.postalCode]);

  const onProvince = (p: string) => {
    if (p === province) return;
    onChange({ ...value, province: p, district: "", subdistrict: "", postalCode: "" });
  };

  const onDistrict = (d: string) => {
    if (d === district) return;
    onChange({ ...value, district: d, subdistrict: "", postalCode: "" });
  };

  const onSubdistrict = (s: string) => {
    if (s === subdistrict) {
      if (!postal && s) {
        const zip = resolvePostalCode(province, value.district, s);
        if (zip) onChange({ ...value, postalCode: zip });
      }
      return;
    }
    onChange({ ...value, subdistrict: s, postalCode: s ? resolvePostalCode(province, value.district, s) : "" });
  };

  const onPostal = (next: string) => {
    const zip = next.replace(/\D/g, "").slice(0, 5);
    if (zip === postal) return;
    onChange({ ...value, postalCode: zip });
  };

  const districtDisabled = !province;
  const subdistrictDisabled = !province || !district;
  const postalDisabled = !province || !district || !subdistrict;

  return (
    <div className="cve-two">
      <Fld id={`${idPrefix}-line1`} label={copy.line1} span>
        <input
          id={`${idPrefix}-line1`}
          type="text"
          className="cve-inp"
          value={value.line1}
          onChange={(e) => onChange({ ...value, line1: e.target.value.slice(0, 120) })}
          placeholder={copy.line1Ph}
          maxLength={120}
        />
      </Fld>

      <Fld id={`${idPrefix}-province`} label={copy.province}>
        <CvCombobox
          id={`${idPrefix}-province`}
          value={province}
          options={THAI_PROVINCES}
          placeholder={copy.selectProvince}
          noneLabel={copy.unspecified}
          onValueChange={onProvince}
        />
      </Fld>

      <Fld id={`${idPrefix}-district`} label={copy.district}>
        <CvCombobox
          id={`${idPrefix}-district`}
          value={district}
          options={districts}
          placeholder={districtDisabled ? copy.selectDistrictFirst : copy.selectDistrict}
          noneLabel={copy.unspecified}
          disabled={districtDisabled}
          onValueChange={onDistrict}
        />
      </Fld>

      <Fld id={`${idPrefix}-subdistrict`} label={copy.subdistrict}>
        <CvCombobox
          id={`${idPrefix}-subdistrict`}
          value={subdistrict}
          options={subdistricts}
          placeholder={subdistrictDisabled ? copy.selectSubdistrictFirst : copy.selectSubdistrict}
          noneLabel={copy.unspecified}
          disabled={subdistrictDisabled}
          onValueChange={onSubdistrict}
        />
      </Fld>

      <Fld id={`${idPrefix}-postal`} label={copy.postalCode}>
        {postalOptions.length > 1 ? (
          <select
            id={`${idPrefix}-postal`}
            className="cve-inp cve-sel"
            value={postal}
            data-empty={postal ? undefined : ""}
            disabled={postalDisabled}
            onChange={(e) => onPostal(e.target.value)}
          >
            <option value="">{postal ? copy.unspecified : copy.selectPostal}</option>
            {postalOptions.map((z) => (
              <option key={z} value={z}>
                {z}
              </option>
            ))}
          </select>
        ) : (
          <input
            id={`${idPrefix}-postal`}
            type="text"
            className="cve-inp cvf-ro"
            value={value.postalCode}
            readOnly
            placeholder={postalDisabled ? copy.selectPostalFirst : "—"}
          />
        )}
      </Fld>
    </div>
  );
}
