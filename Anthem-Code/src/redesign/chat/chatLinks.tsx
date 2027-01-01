import { useEffect, useId, useRef, type MouseEvent, type ReactNode } from "react";
import { evaluateExternalLinkUrl } from "@/lib/projectAssetScan";
import { openSafeExternalUrl } from "@/lib/externalUrl";
import { useT } from "@/lib/i18n";
import { CHM } from "../text/chatMore";
import "../styles/chat-tools.css";

/**
 * Links in chat messages (owner 2027-01-01): a link is tappable. samecor.com opens in the app; the sites people
 * here use every day open at once; any other site asks first ("you are leaving SAMECOR"); a link that looks
 * risky asks in red with the reason, by the same rules as the safety check on a work's links.
 */

/** Opens at once (6A). A subdomain counts (m.facebook.com, www.behance.net). */
const TRUSTED = [
  "instagram.com",
  "facebook.com",
  "line.me",
  "youtube.com",
  "youtu.be",
  "behance.net",
  "drive.google.com",
  "docs.google.com",
  "figma.com",
  "canva.com",
];
const HOME = ["samecor.com"];
/** Names a fake site borrows ("faceb00k", "samecor-login"). */
const BRANDS = ["samecor", "facebook", "instagram", "youtube", "behance", "google", "figma", "canva", "tiktok", "apple", "paypal", "shopee", "lazada", "kbank", "kasikorn", "krungthai", "scb"];

const onDomain = (host: string, d: string) => host === d || host.endsWith(`.${d}`);

export type ChatLink =
  | { kind: "home"; url: string; path: string; host: string }
  | { kind: "trusted"; url: string; host: string }
  | { kind: "external"; url: string; host: string }
  | { kind: "risky"; url: string; host: string; reasons: string[] };

/** The part of a host people read as the site's name: "login.faceb00k-th.com" → "faceb00k-th". */
function siteName(host: string): string {
  const parts = host.split(".");
  return parts.length >= 2 ? parts[parts.length - 2] : host;
}

const unLeet = (s: string) => s.replace(/0/g, "o").replace(/[1!|]/g, "l").replace(/3/g, "e").replace(/5/g, "s").replace(/4/g, "a").replace(/-/g, "");

export function classifyLink(raw: string): ChatLink | null {
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  let u: URL;
  try {
    u = new URL(withScheme);
  } catch {
    return null;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  const host = u.hostname.toLowerCase().replace(/\.$/, "");
  const url = u.toString();
  if (HOME.some((d) => onDomain(host, d)) && u.protocol === "https:" && !u.username && !u.password) {
    return { kind: "home", url, host, path: `${u.pathname}${u.search}${u.hash}` || "/" };
  }
  const reasons: string[] = [];
  const scan = evaluateExternalLinkUrl(url);
  if (scan.scan_status === "blocked" && scan.scan_reason) reasons.push(scan.scan_reason);
  if (u.protocol === "http:") reasons.push("ลิงก์นี้ไม่ใช่ https ข้อมูลที่ส่งไปอาจถูกดักอ่านได้");
  if (host.split(".").some((l) => l.startsWith("xn--"))) reasons.push("ชื่อเว็บใช้ตัวอักษรพิเศษที่หน้าตาเหมือนเว็บอื่นได้");
  const trusted = TRUSTED.some((d) => onDomain(host, d));
  if (!trusted && !HOME.some((d) => onDomain(host, d))) {
    const name = unLeet(siteName(host));
    const brand = BRANDS.find((b) => name.includes(b));
    if (brand) reasons.push(`ชื่อเว็บคล้าย ${brand} แต่ไม่ใช่เว็บจริงของ ${brand}`);
  }
  if (reasons.length) return { kind: "risky", url, host, reasons };
  return trusted ? { kind: "trusted", url, host } : { kind: "external", url, host };
}

// https://… or www.… up to a space; a closing mark at the end of a sentence is not part of the link.
const LINK_RE = /\b(?:https?:\/\/|www\.)[^\s<>"'`]+/gi;
const TRAIL = /[.,!?;:)\]}'"”’»]+$/;

/** The text with its links as buttons (nothing else in the text changes). */
export function linkifyText(text: string, onLink: (link: ChatLink, e: MouseEvent) => void): ReactNode {
  if (!/https?:\/\/|www\./i.test(text)) return text;
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(LINK_RE)) {
    const start = m.index ?? 0;
    let raw = m[0];
    const trail = raw.match(TRAIL)?.[0] ?? "";
    if (trail) raw = raw.slice(0, -trail.length);
    const link = raw ? classifyLink(raw) : null;
    if (!link) continue;
    if (start > last) out.push(text.slice(last, start));
    out.push(
      <a
        key={`${start}-${raw}`}
        href={link.url}
        className="ch-link"
        data-risky={link.kind === "risky" ? "" : undefined}
        rel="noopener noreferrer nofollow"
        target="_blank"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onLink(link, e);
        }}
      >
        {raw}
      </a>,
    );
    last = start + raw.length;
  }
  if (!out.length) return text;
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** What a tap on a link does when no box is needed. Returns true when it was handled. */
export function openLinkDirect(link: ChatLink, goInApp: (path: string) => void): boolean {
  if (link.kind === "home") {
    goInApp(link.path);
    return true;
  }
  if (link.kind === "trusted") return openSafeExternalUrl(link.url);
  return false;
}

/** "Leaving SAMECOR" box; red with the reasons for a risky link. */
export function LinkGate({ link, onClose, onReport }: { link: Extract<ChatLink, { kind: "external" | "risky" }>; onClose: () => void; onReport?: () => void }) {
  const id = useId();
  const t = useT(CHM);
  const stayRef = useRef<HTMLButtonElement>(null);
  const risky = link.kind === "risky";
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    stayRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onClose();
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      opener?.focus?.();
    };
  }, [onClose]);
  return (
    <div className="uc-veil" onClick={onClose}>
      <div className="uc-box lg-box" data-risky={risky ? "" : undefined} role="alertdialog" aria-modal="true" aria-labelledby={id} onClick={(e) => e.stopPropagation()}>
        <h2 id={id}>{t(risky ? "linkRiskyTitle" : "linkLeaveTitle")}</h2>
        <p className="lg-host">{link.host}</p>
        <p className="lg-url">{link.url}</p>
        {risky ? (
          <ul className="lg-why">
            {link.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        ) : (
          <p>{t("linkLeaveSub")}</p>
        )}
        <div className="uc-row">
          <button ref={stayRef} type="button" className="uc-keep" onClick={onClose}>
            {t("linkStay")}
          </button>
          <button
            type="button"
            className={risky ? "uc-yes" : "lg-go"}
            onClick={() => {
              openSafeExternalUrl(link.url);
              onClose();
            }}
          >
            {t(risky ? "linkOpenAnyway" : "linkOpen")}
          </button>
        </div>
        {risky && onReport ? (
          <button
            type="button"
            className="lg-report"
            onClick={() => {
              onClose();
              onReport();
            }}
          >
            {t("linkReport")}
          </button>
        ) : null}
      </div>
    </div>
  );
}
