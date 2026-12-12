import { tr, type Entry } from "@/lib/i18n";
import { LOCALE_CHANGE_EVENT } from "@/lib/localePrefs";

export type ChatEntrySource = "project" | "profile" | "service";

export type HireContextInput = {
  source: ChatEntrySource;
  projectTitle?: string | null;
  profileName?: string | null;
  serviceTitle?: string | null;
  servicePriceThb?: number | null;
};

export type CollabContextInput = {
  source: ChatEntrySource;
  projectTitle?: string | null;
  profileName?: string | null;
};

export function buildHireContextMessage(input: HireContextInput): string {
  const title = input.projectTitle?.trim();
  const serviceTitle = input.serviceTitle?.trim();
  if (input.source === "service" && serviceTitle) {
    const price =
      typeof input.servicePriceThb === "number"
        ? ` — ฿${input.servicePriceThb.toLocaleString("th-TH")}`
        : "";
    const fromProject = title ? ` · จากผลงาน «${title}»` : "";
    return `คุยจากบริการ «${serviceTitle}»${price}${fromProject} · สนใจใช้แพ็กนี้ อยากคุยรายละเอียด`;
  }
  if (input.source === "project" && title) {
    return `คุยโอกาสจากผลงาน «${title}» — สนใจงานที่เกี่ยวข้องกับผลงานนี้`;
  }
  if (input.source === "profile") {
    const name = input.profileName?.trim();
    return name
      ? `ดูโปรไฟล์ ${name} แล้วสนใจคุยโอกาส — อยากคุยรายละเอียด`
      : "ดูโปรไฟล์แล้วสนใจคุยโอกาส — อยากคุยรายละเอียด";
  }
  return title
    ? `คุยโอกาสจากผลงาน «${title}» — สนใจงานที่เกี่ยวข้อง`
    : "สนใจคุยโอกาส — อยากคุยรายละเอียด";
}

export function buildCollabContextMessage(input: CollabContextInput): string {
  const title = input.projectTitle?.trim();
  const lines = ["🤝 คำชวนคอลแลป"];
  if (input.source === "project" && title) {
    lines.push(`อ้างอิง: ${title}`);
  } else if (input.source === "profile") {
    const name = input.profileName?.trim();
    if (name) lines.push(`จากโปรไฟล์: ${name}`);
  } else if (title) {
    lines.push(`อ้างอิง: ${title}`);
  }
  lines.push("", "สนใจร่วมงาน — อยากคุยรายละเอียดเพิ่ม");
  return lines.join("\n");
}

const COLLAB_DEFAULT: Entry = {
  th: "สนใจร่วมงาน — อยากคุยรายละเอียดเพิ่ม",
  en: "Keen to collaborate. Let's talk about the details.",
  zh: "有兴趣合作，想进一步聊聊细节",
};

/** Thai default collab message (fixed): for text that is stored or matched. */
export const DEFAULT_COLLAB_MESSAGE_TH = COLLAB_DEFAULT.th;

/**
 * Default collab message when user skips the form (DB requires non-empty message), in the UI language.
 * A live binding: re-set when the language changes, so importers reading it at render time get the current language.
 */
export let DEFAULT_COLLAB_MESSAGE = tr(COLLAB_DEFAULT);
if (typeof window !== "undefined") {
  const sync = () => {
    DEFAULT_COLLAB_MESSAGE = tr(COLLAB_DEFAULT);
  };
  window.addEventListener(LOCALE_CHANGE_EVENT, sync);
  window.addEventListener("storage", sync);
}

/** A stored default collab message (any language) shown in the reader's language; other text unchanged. */
export function localizeDefaultCollabMessage<T extends string | null | undefined>(text: T): T | string {
  const t = text?.trim();
  return t && (Object.values(COLLAB_DEFAULT) as string[]).includes(t) ? tr(COLLAB_DEFAULT) : text;
}

/** Default hire message for instant chat when the brief form is empty. */
export const DEFAULT_HIRE_MESSAGE = "สนใจจ้าง — อยากคุยรายละเอียดในแชท";

/** Prefix stored in text messages when system type is unavailable (pre-migration fallback). */
export const SYSTEM_MESSAGE_PREFIX = "[context]";

export function isSystemFallbackContent(content: string | null | undefined): boolean {
  return !!content?.startsWith(SYSTEM_MESSAGE_PREFIX);
}

export function stripSystemFallbackPrefix(content: string): string {
  return content.startsWith(SYSTEM_MESSAGE_PREFIX)
    ? content.slice(SYSTEM_MESSAGE_PREFIX.length).trimStart()
    : content;
}
