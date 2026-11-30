import { useEffect, useId, useMemo, useState, type KeyboardEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { useAboutEditLocale } from "@/components/profile/AboutEditLocale";
import lemon8WordmarkUrl from "@/assets/brands/lemon8-wordmark-transparent.png";
import { CONTACT_SOCIAL_PLATFORMS, resolveContactSocialPlatform, type ContactSocialPlatformId } from "@/lib/contactSocialPlatforms";
import { safeHttpUrl } from "@/lib/safeUrl";
import type { SocialLinkItem } from "@/lib/validators";
import { CvRow, CvRowRemove } from "./parts";
import "../../styles/cv-sheet-fields.css";

/*
 * Contact socials of the CV editor sheet, in the new look. Same rules as the old ProfileLinksEditor:
 * one row per platform (URL or @username, saved on blur / Enter), then "Other" with a name + link,
 * at most 12 links in all.
 */

const MAX_LINKS = 12;

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `link-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeUrlInput(raw: string): string {
  const t = raw.trim();
  if (!t) return "";
  if (t.startsWith("@")) return t;
  if (/^https?:\/\//i.test(t)) return t;
  if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(t) || t.includes("/")) return `https://${t}`;
  return t;
}

function toStoredUrl(raw: string, platformId?: ContactSocialPlatformId): string | null {
  const t = raw.trim();
  if (!t) return null;

  if (t.startsWith("@")) {
    const handle = t.slice(1).replace(/^@+/, "");
    if (!handle) return null;
    if (platformId === "instagram") return `https://instagram.com/${encodeURIComponent(handle)}`;
    if (platformId === "tiktok") return `https://www.tiktok.com/@${encodeURIComponent(handle)}`;
    if (platformId === "x") return `https://x.com/${encodeURIComponent(handle)}`;
    if (platformId === "lemon8") return `https://www.lemon8-app.com/@${encodeURIComponent(handle)}`;
    if (platformId === "facebook") return `https://facebook.com/${encodeURIComponent(handle)}`;
  }

  return safeHttpUrl(normalizeUrlInput(t));
}

function displayUrlValue(url: string): string {
  return url.replace(/^https?:\/\//i, "");
}

function splitLinks(value: SocialLinkItem[]) {
  const byPlatform = new Map<ContactSocialPlatformId, SocialLinkItem>();
  const rest: SocialLinkItem[] = [];
  for (const link of value) {
    const byId = CONTACT_SOCIAL_PLATFORMS.find((p) => p.id === link.id);
    const byTitle = resolveContactSocialPlatform(link.title);
    const platform = byId ?? byTitle;
    if (platform && !byPlatform.has(platform.id)) {
      byPlatform.set(platform.id, { ...link, id: platform.id, title: platform.label });
    } else {
      rest.push(link);
    }
  }
  return { presets: byPlatform, customs: rest };
}

/** Brand marks drawn as lines / solid shapes in ink (no brand colours in the form). */
const svg = (children: ReactNode, solid = false, size = 18) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill={solid ? "currentColor" : "none"}
    stroke={solid ? "none" : "currentColor"}
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
);

const PLATFORM_ICON: Record<ContactSocialPlatformId, ReactNode> = {
  facebook: svg(
    <path d="M22 12.07C22 6.48 17.52 2 11.93 2S1.86 6.48 1.86 12.07c0 5.02 3.66 9.18 8.44 9.93v-7.02H7.9v-2.91h2.4V9.84c0-2.37 1.4-3.68 3.56-3.68 1.03 0 2.11.18 2.11.18v2.33h-1.19c-1.17 0-1.54.73-1.54 1.48v1.78h2.62l-.42 2.91h-2.2V22c4.78-.75 8.44-4.91 8.44-9.93z" />,
    true,
  ),
  instagram: svg(
    <>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <path d="M17.5 6.5h.01" />
    </>,
  ),
  x: svg(
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.744l7.727-8.835L1.99 2.25H8.08l4.253 5.622L18.244 2.25zm-1.161 17.52h1.833L7.084 4.126H5.117L17.083 19.77z" />,
    true,
    16,
  ),
  tiktok: svg(
    <path d="M16.6 5.82A4.96 4.96 0 0 1 19.2 5.1V8.3a7.9 7.9 0 0 1-2.6.44v6.2a5.96 5.96 0 1 1-5.96-5.96c.2 0 .4.01.6.04v3.13a2.86 2.86 0 1 0 2.3 2.8V2.5h3.06c.2 1.2.8 2.3 1.66 3.32z" />,
    true,
  ),
  lemon8: <span className="cvf-l8" aria-hidden="true" style={{ WebkitMaskImage: `url(${lemon8WordmarkUrl})`, maskImage: `url(${lemon8WordmarkUrl})` }} />,
};

const PlusIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
    <path d="M12 5v14M5 12h14" />
  </svg>
);

type Props = {
  value: SocialLinkItem[];
  onChange: (next: SocialLinkItem[]) => void;
};

/** Contact social rows (FB / IG / X / TikTok / Lemon8) + custom “Other”. */
export function CvLinksEditor({ value, onChange }: Props) {
  const { t } = useAboutEditLocale();
  const uid = useId();
  const { presets, customs } = useMemo(() => splitLinks(value), [value]);

  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [otherTitle, setOtherTitle] = useState("");
  const [otherUrl, setOtherUrl] = useState("");

  // Sync input drafts when saved links change (load / blur commit). Mid-edit is local until blur.
  const presetKey = CONTACT_SOCIAL_PLATFORMS.map((p) => `${p.id}:${presets.get(p.id)?.url ?? ""}`).join("|");

  useEffect(() => {
    const next: Record<string, string> = {};
    for (const platform of CONTACT_SOCIAL_PLATFORMS) {
      const existing = presets.get(platform.id);
      next[platform.id] = existing ? displayUrlValue(existing.url) : "";
    }
    setDrafts(next);
    // presets is derived from value; presetKey is the stable sync signal
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: sync on committed URLs only
  }, [presetKey]);

  const commitPreset = (platformId: ContactSocialPlatformId, raw: string) => {
    const platform = CONTACT_SOCIAL_PLATFORMS.find((p) => p.id === platformId)!;
    const without = value.filter((l) => {
      if (l.id === platformId) return false;
      const match = resolveContactSocialPlatform(l.title);
      return !(match?.id === platformId);
    });
    const trimmed = raw.trim();
    if (!trimmed) {
      onChange(without);
      return;
    }
    const href = toStoredUrl(trimmed, platformId);
    if (!href) {
      toast.error(t.invalidLink);
      return;
    }
    onChange([...without, { id: platformId, title: platform.label, url: href.slice(0, 255) }]);
  };

  const addOther = () => {
    const title = otherTitle.trim();
    const href = toStoredUrl(otherUrl);
    if (!title) {
      toast.error(t.enterChannel);
      return;
    }
    if (!href) {
      toast.error(t.enterLink);
      return;
    }
    if (resolveContactSocialPlatform(title)) {
      toast.error(t.channelExists);
      return;
    }
    if (value.length >= MAX_LINKS) {
      toast.error(t.maxLinks(MAX_LINKS));
      return;
    }
    onChange([...value, { id: newId(), title: title.slice(0, 60), url: href }]);
    setOtherTitle("");
    setOtherUrl("");
  };

  const onOtherKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      addOther();
    }
  };

  return (
    <div className="cvf-links">
      <p className="cve-hint">{t.socialHint}</p>

      {CONTACT_SOCIAL_PLATFORMS.map((platform) => {
        const id = `${uid}-${platform.id}`;
        const draft = drafts[platform.id] ?? "";
        return (
          <div key={platform.id} className="cvf-link">
            <span className="cvf-ico" aria-hidden="true">
              {PLATFORM_ICON[platform.id]}
            </span>
            <div className="cve-fld">
              <label className="cve-lbl" htmlFor={id}>
                {platform.label}
              </label>
              <input
                id={id}
                type="text"
                className="cve-inp"
                value={draft}
                onChange={(e) => setDrafts((d) => ({ ...d, [platform.id]: e.target.value }))}
                onBlur={() => commitPreset(platform.id, draft)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    e.currentTarget.blur();
                  }
                }}
                placeholder={platform.placeholder}
                maxLength={255}
                autoComplete="off"
                spellCheck={false}
              />
            </div>
          </div>
        );
      })}

      <div className="cvf-other">
        <h4>{t.other}</h4>
        <div className="cve-draft">
          <div className="cve-two">
            <div className="cve-fld">
              <label className="cve-lbl" htmlFor={`${uid}-other-title`}>
                {t.channelName}
              </label>
              <input
                id={`${uid}-other-title`}
                type="text"
                className="cve-inp"
                value={otherTitle}
                onChange={(e) => setOtherTitle(e.target.value)}
                onKeyDown={onOtherKey}
                maxLength={60}
                placeholder={t.channelPh}
              />
            </div>
            <div className="cve-fld">
              <label className="cve-lbl" htmlFor={`${uid}-other-url`}>
                {t.link}
              </label>
              <input
                id={`${uid}-other-url`}
                type="text"
                className="cve-inp"
                value={otherUrl}
                onChange={(e) => setOtherUrl(e.target.value)}
                onKeyDown={onOtherKey}
                maxLength={255}
                placeholder={t.linkPh}
                autoComplete="off"
                spellCheck={false}
              />
            </div>
          </div>
          <div className="cve-acts">
            <button type="button" className="cve-btn-ink cve-btn-s" onClick={addOther}>
              <PlusIcon />
              {t.add}
            </button>
          </div>
        </div>

        {customs.length > 0 ? (
          <ul className="cve-rows">
            {customs.map((link) => (
              <CvRow
                key={link.id}
                title={link.title}
                sub={displayUrlValue(link.url)}
                actions={<CvRowRemove label={`${t.remove} ${link.title}`} onClick={() => onChange(value.filter((l) => l.id !== link.id))} />}
              />
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}
