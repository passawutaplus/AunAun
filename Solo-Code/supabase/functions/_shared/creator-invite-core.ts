/**
 * Creator Invitation V1 — shared server logic for the creator-invite, creator-invite-admin and
 * creator-invite-mail edge functions: tokens, emails (TH/EN), the throttled outbox, audit events.
 */
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { samecorSiteUrl as anthemSiteUrl } from "./samecor-site.ts";
import { blocks, esc as escapeHtml, layoutV2, V2 } from "./samecor-email-v2.ts";
import { sendResendEmail } from "./resend-send.ts";
import { supabaseSecretKey } from "./supabase-keys.ts";

export const INVITE_BUCKET = "creator-invite-media";
export const BULK_EMAILS_PER_HOUR = 50;
export const REMINDER_AFTER_DAYS = 5;
export const REVIEW_LINK_DAYS = 14;
export const TEMP_PASSWORD_DAYS = 7;
export const DECLINE_PURGE_DAYS = 30;
export const CONSENT_TEXT_VERSION = "creator-invite-2026-11-04";

export type Lang = "th" | "en";
export type InviteRow = {
  id: string;
  token_cipher: string;
  review_token_cipher: string | null;
  display_name: string;
  discipline: string | null;
  country: string | null;
  contact_email: string | null;
  social_handle: string | null;
  language: Lang;
  personal_note: string | null;
  status: string;
  send_mode: string;
  auto_reminder: boolean;
  reminder_sent_at: string | null;
  sent_at: string | null;
  expires_at: string | null;
  revoked_at: string | null;
  unsubscribed_at: string | null;
  review_expires_at: string | null;
  user_id: string | null;
};

// ---------------------------------------------------------------------------
// Tokens: 32 random bytes (base64url). Lookup by sha256 hex; AES-GCM copy so links can be rebuilt.
// ---------------------------------------------------------------------------
function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fromB64url(s: string): Uint8Array {
  const pad = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = atob(pad);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export function newToken(): string {
  return b64url(crypto.getRandomValues(new Uint8Array(32)));
}

export function isTokenShape(t: unknown): t is string {
  return typeof t === "string" && /^[A-Za-z0-9_-]{43}$/.test(t);
}

export async function hashToken(token: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)));
  return Array.from(d, (b) => b.toString(16).padStart(2, "0")).join("");
}

let cachedKey: Promise<CryptoKey> | null = null;
function cipherKey(): Promise<CryptoKey> {
  if (!cachedKey) {
    const material = Deno.env.get("CREATOR_INVITE_TOKEN_KEY") || supabaseSecretKey();
    if (!material) throw new Error("no token key material");
    cachedKey = (async () => {
      const base = await crypto.subtle.importKey(
        "raw",
        new TextEncoder().encode(material),
        "HKDF",
        false,
        ["deriveKey"],
      );
      return crypto.subtle.deriveKey(
        {
          name: "HKDF",
          hash: "SHA-256",
          salt: new TextEncoder().encode("samecor-creator-invite"),
          info: new TextEncoder().encode("token-v1"),
        },
        base,
        { name: "AES-GCM", length: 256 },
        false,
        ["encrypt", "decrypt"],
      );
    })();
  }
  return cachedKey;
}

export async function encryptToken(token: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      await cipherKey(),
      new TextEncoder().encode(token),
    ),
  );
  return `v1.${b64url(iv)}.${b64url(ct)}`;
}

export async function decryptToken(cipher: string | null | undefined): Promise<string | null> {
  if (!cipher) return null;
  const [v, iv, ct] = cipher.split(".");
  if (v !== "v1" || !iv || !ct) return null;
  try {
    const pt = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: fromB64url(iv) as BufferSource },
      await cipherKey(),
      fromB64url(ct) as BufferSource,
    );
    return new TextDecoder().decode(pt);
  } catch {
    return null;
  }
}

export async function mintToken(): Promise<{ token: string; hash: string; cipher: string }> {
  const token = newToken();
  return { token, hash: await hashToken(token), cipher: await encryptToken(token) };
}

/** One-time password: 20 chars, no look-alike characters. */
export function randomPassword(length = 20): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%*-_";
  const out: string[] = [];
  const buf = new Uint8Array(length * 2);
  while (out.length < length) {
    crypto.getRandomValues(buf);
    for (const b of buf) {
      // rejection sampling keeps the distribution uniform
      if (b < Math.floor(256 / alphabet.length) * alphabet.length)
        out.push(alphabet[b % alphabet.length]);
      if (out.length === length) break;
    }
  }
  return out.join("");
}

export const inviteLink = (token: string) => `${anthemSiteUrl()}/invite/creator/${token}`;
export const reviewLink = (token: string) => `${anthemSiteUrl()}/invite/review/${token}`;
export const unsubscribeLink = (token: string) => `${inviteLink(token)}?unsubscribe=1`;

export function isActive(inv: Pick<InviteRow, "revoked_at" | "expires_at" | "status">): boolean {
  return (
    !inv.revoked_at &&
    (!inv.expires_at || new Date(inv.expires_at).getTime() > Date.now()) &&
    !["declined", "expired", "published"].includes(inv.status)
  );
}

export async function logEvent(
  admin: SupabaseClient,
  invitationId: string,
  kind: string,
  actorType: "admin" | "artist" | "system",
  actorId: string | null = null,
  detail: Record<string, unknown> = {},
) {
  const { error } = await admin.schema("anthem").from("invite_events").insert({
    invitation_id: invitationId,
    kind,
    actor_type: actorType,
    actor_id: actorId,
    detail,
  });
  if (error) console.error("[creator-invite] event", kind, error.message);
}

// ---------------------------------------------------------------------------
// Emails
// ---------------------------------------------------------------------------
export type InviteEmailKind = "invite" | "reminder" | "received" | "review" | "account";

export function inviteEmailFrom(): { from: string; replyTo: string } {
  return {
    from: Deno.env.get("CREATOR_INVITE_EMAIL_FROM") ?? "Aun · SAMECOR <invite@samecor.com>",
    replyTo: Deno.env.get("CREATOR_INVITE_REPLY_TO") ?? "info@samecor.com",
  };
}

/**
 * Creator invitation emails, layout v2 (2026-11-29, "SAMECOR Email Wireframes" E1–E5).
 * Thai copy for the invitation was written by the founder; English mirrors it.
 */
export function renderInviteEmail(
  kind: InviteEmailKind,
  d: {
    lang: Lang;
    name: string;
    note?: string | null;
    link: string;
    unsubscribe?: string;
    email?: string;
    password?: string;
    profileUrl?: string;
    /** Invitation expiry (ISO), shown in the closing line as on the wireframe. */
    expiresAt?: string | null;
  },
): { subject: string; html: string; text: string } {
  const en = d.lang === "en";
  const site = anthemSiteUrl();
  const name = escapeHtml(d.name);
  const B = blocks;
  const pic = (n: string) => `${site}/email/invite/${n}.jpg`;
  const reason = en
    ? "You received this because the SAMECOR team personally invited you."
    : "คุณได้รับอีเมลนี้เพราะทีม SAMECOR เชิญคุณเป็นการส่วนตัว";
  const footerLinks = d.unsubscribe
    ? [{ label: en ? "Stop invitation emails" : "หยุดรับอีเมลคำเชิญ", href: d.unsubscribe }]
    : [];
  const fallbackLabel = en
    ? "Button not working? Copy this link into your browser"
    : "ปุ่มกดไม่ได้? คัดลอกลิงก์นี้ไปเปิดในเบราว์เซอร์";

  let subject: string;
  let preview: string;
  let rows: string;
  let text: string;
  let ctaUrl = d.link;

  switch (kind) {
    case "invite":
    case "reminder": {
      const reminder = kind === "reminder";
      subject = en
        ? reminder
          ? `A gentle reminder: your SAMECOR invitation`
          : `${d.name}, your work deserves more new opportunities`
        : reminder
          ? `เตือนความจำ: คำเชิญจาก SAMECOR ยังรอคุณอยู่`
          : `คุณ${d.name} ผลงานของคุณควรได้เจอโอกาสใหม่ๆ มากกว่านี้`;
      preview = en
        ? "We'll set up your profile for you, and you check it before anything goes live."
        : "เราจัดหน้าโปรไฟล์ให้ทั้งหมด และส่งให้คุณตรวจก่อนลงแพลตฟอร์มจริง";
      const hello = en
        ? reminder
          ? `Hi ${name}, a short note in case our invitation got buried. All of us at SAMECOR are genuinely interested in your work, and we'd love you to join our platform.`
          : `Hi ${name}, all of us at SAMECOR are genuinely interested in your work, so we're sending this invitation to join and share your work on our platform.`
        : reminder
          ? `สวัสดีคุณ${name} ขอส่งคำเชิญนี้อีกครั้ง เผื่ออีเมลก่อนหน้าหลุดไป พวกเราชาว SAMECOR สนใจผลงานของคุณเป็นอย่างมาก และยังอยากชวนคุณมาร่วมลงผลงานในแพลตฟอร์มของเราด้วยกัน`
          : `สวัสดีคุณ${name} พวกเราชาว SAMECOR สนใจผลงานของคุณเป็นอย่างมาก จึงขอส่งคำเชิญนี้ชวนคุณมาร่วมลงผลงานในแพลตฟอร์มของเราด้วยกัน`;
      const how = en
        ? "Send us your work and a few basic details for your profile. We'll set up the whole page for you, and send it to you to check before it goes live on the platform."
        : "โดยทางศิลปินและนักออกแบบ ส่งข้อมูลผลงานและรายละเอียดส่วนตัวเบื้องต้นสำหรับสร้างโปรไฟล์ ทางเราจะช่วยจัดหน้าให้ทั้งหมด และส่งให้ทางคุณตรวจสอบก่อนลงแพลตฟอร์มจริง";
      const benefits = en
        ? [
            { img: pic("gallery"), title: "A space to show what you can do", copy: "One link instead of a whole portfolio, laid out like a gallery." },
            { img: pic("open-call"), title: "Opportunities picked for you", copy: "Competitions, booths and exhibitions that match your field, every week." },
            { img: pic("contact"), title: "A good profile, many connections", copy: "Brands, clients and fellow creators can ask about work or a collab from your page." },
            { img: pic("journal"), title: "Creative companions", copy: "Follow people you like, swap ideas, and maybe get featured in the Journal." },
          ]
        : [
            { img: pic("gallery"), title: "พื้นที่แสดงศักยภาพของคุณ", copy: "ลิงก์เดียวแทนพอร์ตทั้งเล่ม จัดวางแบบแกลเลอรี ส่งให้ใครก็ดูดี" },
            { img: pic("open-call"), title: "โอกาสที่คัดมาให้", copy: "ประกวด เปิดบูธ นิทรรศการ เลือกให้ตรงสายคุณทุกสัปดาห์" },
            { img: pic("contact"), title: "โปรไฟล์ที่ดีสู่คอนเนกชันมากมาย", copy: "แบรนด์ ลูกค้า และเพื่อนครีเอเตอร์ ทักชวนงานหรือ collab ได้จากหน้าคุณ" },
            { img: pic("journal"), title: "เพื่อนร่วมทางสายสร้างสรรค์", copy: "ติดตามคนที่ชอบ แลกมุมมอง และมีโอกาสถูกเล่าเรื่องใน Journal" },
          ];
      const steps = en
        ? [
            { title: "Accept the invitation", copy: "Confirm your name and add links to the work you want to show." },
            { title: "We set up your page", copy: "Our team lays out your work, usually within 3 working days." },
            { title: "Check it, then open your room", copy: "Edit anything. It's free." },
          ]
        : [
            { title: "รับคำเชิญ", copy: "ยืนยันชื่อ แล้วแนบลิงก์ผลงานที่อยากโชว์" },
            { title: "เราจัดหน้าให้", copy: "ทีมงานจัดวางผลงานให้ภายในประมาณ 3 วันทำการ" },
            { title: "ตรวจแล้วเปิดห้อง", copy: "ปรับแก้ได้ทุกส่วน ไม่มีค่าใช้จ่าย" },
          ];
            const aboutCopy = en
        ? "SAMECOR is a home for designers and artists, bringing together work, open calls, events and the people looking for creators in one place, so your work can lead to new opportunities."
        : "SAMECOR คือพื้นที่ของนักออกแบบและศิลปิน รวมผลงาน Open call อีเวนต์ และผู้คนที่กำลังมองหาครีเอเตอร์ไว้ในที่เดียว เพื่อให้ผลงานของคุณนำไปสู่โอกาสใหม่ๆ";
      const cta = en ? "Accept invitation" : "รับคำเชิญ";
      const until = d.expiresAt
        ? new Date(d.expiresAt).toLocaleDateString(en ? "en-GB" : "th-TH", {
            day: "numeric",
            month: "long",
            year: "numeric",
            timeZone: "Asia/Bangkok",
          })
        : "";
      const openUntil = until ? (en ? `This invitation is open until ${until}. ` : `คำเชิญนี้เปิดไว้ถึง ${until} `) : "";
      const closing = reminder
        ? reason
        : en
          ? `${openUntil}Not ready yet? No need to reply. We'll only check in once more.`
          : `${openUntil}ถ้ายังไม่พร้อม ไม่ต้องตอบก็ได้ เราจะทักอีกเพียงครั้งเดียว`;
      rows =
        B.overline(reminder ? "Reminder" : "Invitation") +
        B.title(en ? "Your work deserves more new opportunities" : "ผลงานของคุณ ควรได้เจอโอกาสใหม่ๆ มากกว่านี้") +
        B.p(hello) +
        B.p(escapeHtml(how)) +
        (d.note ? B.quote(d.note) : "") +
        B.image(
          pic("profile"),
          488,
          280,
          en ? "Example of a creator profile on SAMECOR" : "ตัวอย่างหน้าโปรไฟล์ครีเอเตอร์บน SAMECOR",
          en ? "An example of your page, laid out from work you have already published" : "ตัวอย่างหน้าของคุณ จัดจากผลงานที่เผยแพร่อยู่แล้ว",
        ) +
        B.about("Who we are", "", aboutCopy) +
        B.section(en ? "What's waiting for you" : "สิ่งที่รอคุณอยู่") +
        B.benefits(benefits) +
        B.divider() +
        B.section(en ? "Three easy steps" : "เริ่มได้ใน 3 ขั้น") +
        B.steps(steps) +
        B.button(cta, ctaUrl) +
        B.link(en ? "See creators already on SAMECOR" : "ดูห้องแสดงงานของครีเอเตอร์คนอื่น", `${site}/`) +
        B.small(escapeHtml(closing)) +
        B.fallback(fallbackLabel, ctaUrl);
      text = [
        en ? "Your work deserves more new opportunities" : "ผลงานของคุณ ควรได้เจอโอกาสใหม่ๆ มากกว่านี้",
        hello.replace(/&[^;]+;/g, (m) => (m === "&amp;" ? "&" : m)),
        how,
        d.note ? `“${d.note}”` : "",
        aboutCopy,
        benefits.map((b, i) => `0${i + 1} ${b.title}: ${b.copy}`).join("\n"),
        steps.map((s, i) => `${i + 1}. ${s.title}: ${s.copy}`).join("\n"),
        `${cta}: ${ctaUrl}`,
        closing,
      ]
        .filter(Boolean)
        .join("\n\n");
      break;
    }
    case "received": {
      subject = en ? "We've received your details — SAMECOR" : "เราได้รับข้อมูลของคุณแล้ว — SAMECOR";
      preview = en
        ? "We'll prepare a private draft and send it for your approval."
        : "ทีมจะเตรียมโปรไฟล์ร่างแบบส่วนตัว แล้วส่งให้คุณตรวจก่อนเผยแพร่";
      const a = en
        ? `Thank you, ${name}. Our team will prepare a private draft of your profile and email you a review link, usually within 3 working days.`
        : `ขอบคุณ คุณ${name} ทีมจะเตรียมโปรไฟล์ร่างแบบส่วนตัว แล้วส่งลิงก์ให้ตรวจทางอีเมลภายในประมาณ 3 วันทำการ`;
      const b = en
        ? "Nothing is published until you approve it. You can still edit what you sent until we start preparing the draft."
        : "ไม่มีอะไรเผยแพร่จนกว่าคุณกดอนุมัติ และยังกลับไปแก้ข้อมูลที่ส่งได้จนกว่าทีมจะเริ่มทำ Draft";
      const cta = en ? "View or edit what I sent" : "ดูหรือแก้ข้อมูลที่ส่ง";
      rows =
        B.overline("Received") +
        B.title(en ? "Thank you, we've got it" : "ขอบคุณ เราได้รับข้อมูลแล้ว") +
        B.p(a) +
        B.p(escapeHtml(b)) +
        B.button(cta, ctaUrl) +
        B.fallback(fallbackLabel, ctaUrl);
      text = `${a.replace(/&amp;/g, "&")}\n\n${b}\n\n${cta}: ${ctaUrl}`;
      break;
    }
    case "review": {
      subject = en
        ? "Your SAMECOR profile draft is ready for review"
        : "โปรไฟล์ร่าง SAMECOR ของคุณพร้อมให้ตรวจแล้ว";
      preview = en
        ? "Approve, request changes, or decline. It's your call."
        : "อนุมัติ ขอแก้ไข หรือปฏิเสธ คุณเป็นคนตัดสินใจ";
      const a = en
        ? `Hi ${name}, we've prepared a draft of your profile. The link shows exactly what visitors will see: text, images and links.`
        : `สวัสดีคุณ${name} ทีมเตรียมโปรไฟล์ร่างให้แล้ว ลิงก์นี้แสดงทุกอย่างที่จะเห็นบนหน้าสาธารณะ ทั้งข้อความ รูป และลิงก์`;
      const b = en ? "Approve it, ask for changes, or decline." : "กดอนุมัติ ขอแก้ไข หรือปฏิเสธได้เลย";
      const cta = en ? "Review my profile" : "ตรวจโปรไฟล์ของฉัน";
      rows =
        B.overline("Review") +
        B.title(en ? "Review your profile before it goes live" : "ตรวจโปรไฟล์ก่อนเผยแพร่") +
        B.p(a) +
        B.p(escapeHtml(b)) +
        B.button(cta, ctaUrl) +
        B.fallback(fallbackLabel, ctaUrl);
      text = `${a.replace(/&amp;/g, "&")}\n\n${b}\n\n${cta}: ${ctaUrl}`;
      break;
    }
    case "account": {
      subject = en ? "Your SAMECOR profile is live" : "โปรไฟล์ SAMECOR ของคุณออนไลน์แล้ว";
      preview = en
        ? "Sign in details for your new SAMECOR account inside."
        : "ข้อมูลเข้าใช้บัญชี SAMECOR ของคุณอยู่ในอีเมลนี้";
      ctaUrl = d.profileUrl ?? d.link;
      const cta = en ? "Sign in to SAMECOR" : "เข้าสู่ระบบ SAMECOR";
      const welcome = en
        ? `Welcome to SAMECOR, ${name}. Your approved profile is now public.`
        : `ยินดีต้อนรับสู่ SAMECOR คุณ${name} โปรไฟล์ที่คุณอนุมัติเผยแพร่แล้ว`;
      let extra = "";
      let extraText = "";
      if (d.password) {
        const lines = en
          ? [
              "We created your account with this email address. Sign in with the one-time password below, and you'll be asked to set your own password straight away.",
              `The one-time password works for ${TEMP_PASSWORD_DAYS} days. After that, use “Forgot password” on the sign-in page.`,
              "Prefer Google or Apple sign-in? Reply to this email and we'll link it for you (the email must match).",
            ]
          : [
              "เราสร้างบัญชีให้ด้วยอีเมลนี้แล้ว เข้าสู่ระบบด้วยรหัสผ่านชั่วคราวด้านล่าง แล้วระบบจะให้ตั้งรหัสใหม่ทันที",
              `รหัสชั่วคราวใช้ได้ ${TEMP_PASSWORD_DAYS} วัน หลังจากนั้นใช้ “ลืมรหัสผ่าน” ที่หน้าเข้าสู่ระบบ`,
              "อยากเข้าด้วย Google หรือ Apple? ตอบกลับอีเมลนี้ ทีมจะเชื่อมบัญชีให้ (อีเมลต้องตรงกัน)",
            ];
        const creds = B.raw(
          `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td bgcolor="${V2.soft}" style="background-color:${V2.soft};border-radius:20px;padding:18px 20px">` +
            `<p style="margin:0 0 4px;font-size:12px;color:${V2.mute}">${en ? "Sign-in email" : "อีเมลเข้าใช้"}</p>` +
            `<p style="margin:0 0 12px;font-size:15px;font-weight:500;color:${V2.ink}">${escapeHtml(d.email ?? "")}</p>` +
            `<p style="margin:0 0 4px;font-size:12px;color:${V2.mute}">${en ? "One-time password" : "รหัสผ่านชั่วคราว (ใช้ครั้งเดียว)"}</p>` +
            `<p style="margin:0;font-size:17px;font-weight:600;color:${V2.ink};font-family:Menlo,Consolas,monospace;letter-spacing:.5px">${escapeHtml(d.password)}</p>` +
            `</td></tr></table>`,
        );
        extra = B.p(escapeHtml(lines[0])) + creds + B.p(escapeHtml(lines[1])) + B.p(escapeHtml(lines[2]));
        extraText = `\n\n${lines[0]}\n${en ? "Sign-in email" : "อีเมลเข้าใช้"}: ${d.email}\n${en ? "One-time password" : "รหัสผ่านชั่วคราว"}: ${d.password}\n${lines[1]}\n${lines[2]}`;
      } else {
        const l = en
          ? "It's linked to the account you created with your invitation."
          : "โปรไฟล์ผูกกับบัญชีที่คุณสมัครผ่านคำเชิญแล้ว";
        extra = B.p(escapeHtml(l));
        extraText = `\n\n${l}`;
      }
      rows =
        B.overline("Live") +
        B.title(en ? "Your profile is live" : "โปรไฟล์ของคุณออนไลน์แล้ว") +
        B.p(welcome) +
        extra +
        B.button(cta, ctaUrl) +
        B.fallback(fallbackLabel, ctaUrl);
      text = `${welcome.replace(/&amp;/g, "&")}${extraText}\n\n${cta}: ${ctaUrl}`;
      break;
    }
  }

  const { html, text: fullText } = layoutV2({
    lang: d.lang,
    preview,
    bodyRows: rows,
    footerLinks,
    text,
  });
  return { subject, html, text: fullText };
}

// ---------------------------------------------------------------------------
// Outbox
// ---------------------------------------------------------------------------
export async function enqueueEmail(
  admin: SupabaseClient,
  invitationId: string,
  kind: "invite" | "reminder" | "received" | "review",
  notBefore?: string | null,
) {
  const { error } = await admin
    .schema("anthem")
    .from("invite_email_outbox")
    .insert({
      invitation_id: invitationId,
      kind,
      not_before: notBefore ?? new Date().toISOString(),
    });
  if (error) throw new Error(`enqueue ${kind}: ${error.message}`);
}

const INVITE_COLS =
  "id, token_cipher, review_token_cipher, display_name, discipline, country, contact_email, social_handle, language, personal_note, status, send_mode, auto_reminder, reminder_sent_at, sent_at, expires_at, revoked_at, unsubscribed_at, review_expires_at, user_id";
export { INVITE_COLS };

/** Sends due outbox rows. Invitations and reminders share a 50/hour budget; transactional mail is not throttled. */
export async function processOutbox(
  admin: SupabaseClient,
  max = 25,
): Promise<{ sent: number; failed: number; skipped: number; deferred: number }> {
  const anthem = admin.schema("anthem");
  const res = { sent: 0, failed: 0, skipped: 0, deferred: 0 };
  const hourAgo = new Date(Date.now() - 3600_000).toISOString();
  const { count: bulkSent } = await anthem
    .from("invite_email_outbox")
    .select("id", { count: "exact", head: true })
    .in("kind", ["invite", "reminder"])
    .eq("status", "sent")
    .gte("sent_at", hourAgo);
  let bulkBudget = Math.max(0, BULK_EMAILS_PER_HOUR - (bulkSent ?? 0));

  // Stuck "sending" rows (function died mid-send) go back to pending after 15 minutes.
  await anthem
    .from("invite_email_outbox")
    .update({ status: "pending" })
    .eq("status", "sending")
    .lt("not_before", new Date(Date.now() - 15 * 60_000).toISOString());

  const { data: due } = await anthem
    .from("invite_email_outbox")
    .select("id, invitation_id, kind, attempts")
    .eq("status", "pending")
    .lte("not_before", new Date().toISOString())
    .order("id")
    .limit(max);

  const { from, replyTo } = inviteEmailFrom();
  for (const row of due ?? []) {
    const bulk = row.kind === "invite" || row.kind === "reminder";
    if (bulk && bulkBudget <= 0) {
      res.deferred++;
      continue;
    }
    const { data: claimed } = await anthem
      .from("invite_email_outbox")
      .update({
        status: "sending",
        attempts: row.attempts + 1,
        not_before: new Date().toISOString(),
      })
      .eq("id", row.id)
      .eq("status", "pending")
      .select("id")
      .maybeSingle();
    if (!claimed) continue;

    const { data: inv } = await anthem
      .from("creator_invitations")
      .select(INVITE_COLS)
      .eq("id", row.invitation_id)
      .maybeSingle<InviteRow>();
    const skip = async (reason: string) => {
      await anthem
        .from("invite_email_outbox")
        .update({ status: "skipped", last_error: reason })
        .eq("id", row.id);
      if (inv)
        await logEvent(admin, inv.id, `email_${row.kind}_skipped`, "system", null, { reason });
      res.skipped++;
    };
    if (!inv) {
      await anthem
        .from("invite_email_outbox")
        .update({ status: "skipped", last_error: "invitation gone" })
        .eq("id", row.id);
      res.skipped++;
      continue;
    }
    if (!inv.contact_email) {
      await skip("no_email");
      continue;
    }
    if (bulk && inv.unsubscribed_at) {
      await skip("unsubscribed");
      continue;
    }
    if (bulk && !isActive(inv)) {
      await skip("inactive");
      continue;
    }
    if (row.kind === "reminder" && !["sent", "opened"].includes(inv.status)) {
      await skip("already_responded");
      continue;
    }

    const token = await decryptToken(
      row.kind === "review" ? inv.review_token_cipher : inv.token_cipher,
    );
    if (!token) {
      await skip("token_unreadable");
      continue;
    }
    const link = row.kind === "review" ? reviewLink(token) : inviteLink(token);
    const inviteToken = row.kind === "review" ? await decryptToken(inv.token_cipher) : token;
    const mail = renderInviteEmail(row.kind, {
      lang: inv.language,
      name: inv.display_name,
      note: row.kind === "invite" || row.kind === "reminder" ? inv.personal_note : null,
      link,
      unsubscribe: bulk && inviteToken ? unsubscribeLink(inviteToken) : undefined,
      expiresAt: inv.expires_at,
    });
    const r = await sendResendEmail({
      to: inv.contact_email,
      from,
      replyTo,
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
      idempotencyKey: `creator-invite-${row.id}`,
      headers:
        bulk && inviteToken
          ? { "List-Unsubscribe": `<${unsubscribeLink(inviteToken)}>` }
          : undefined,
    });
    if (r.ok) {
      await anthem
        .from("invite_email_outbox")
        .update({
          status: "sent",
          sent_at: new Date().toISOString(),
          provider_id: r.id ?? null,
          last_error: null,
        })
        .eq("id", row.id);
      if (row.kind === "invite") {
        const patch: Record<string, unknown> = {
          sent_at: new Date().toISOString(),
          sent_channel: "email",
        };
        if (inv.status === "draft") patch.status = "sent";
        await anthem.from("creator_invitations").update(patch).eq("id", inv.id);
      }
      if (row.kind === "reminder")
        await anthem
          .from("creator_invitations")
          .update({ reminder_sent_at: new Date().toISOString() })
          .eq("id", inv.id);
      await logEvent(admin, inv.id, `email_${row.kind}_sent`, "system", null, {
        provider_id: r.id ?? null,
      });
      if (bulk) bulkBudget--;
      res.sent++;
    } else {
      const giveUp = !r.retryable || row.attempts + 1 >= 5;
      await anthem
        .from("invite_email_outbox")
        .update({
          status: giveUp ? "failed" : "pending",
          last_error: r.message.slice(0, 300),
          not_before: new Date(Date.now() + 10 * 60_000 * (row.attempts + 1)).toISOString(),
        })
        .eq("id", row.id);
      await logEvent(
        admin,
        inv.id,
        `email_${row.kind}_${giveUp ? "failed" : "retry"}`,
        "system",
        null,
        { error: r.message.slice(0, 200), status: r.status ?? null },
      );
      res.failed++;
    }
  }
  return res;
}

/** Signed view URLs (1 hour) for media rows. */
export async function signedMediaUrls(
  admin: SupabaseClient,
  rows: { id: string; storage_path: string }[],
): Promise<Record<string, string>> {
  if (rows.length === 0) return {};
  const { data } = await admin.storage.from(INVITE_BUCKET).createSignedUrls(
    rows.map((r) => r.storage_path),
    3600,
  );
  const out: Record<string, string> = {};
  rows.forEach((r, i) => {
    const u = data?.[i]?.signedUrl;
    if (u) out[r.id] = u;
  });
  return out;
}

/** Delete an invitation and all its private data (storage objects first). */
export async function purgeInvitation(admin: SupabaseClient, invitationId: string): Promise<void> {
  const anthem = admin.schema("anthem");
  const { data: media } = await anthem
    .from("invite_media")
    .select("storage_path")
    .eq("invitation_id", invitationId);
  const paths = (media ?? []).map((m: { storage_path: string }) => m.storage_path);
  for (let i = 0; i < paths.length; i += 100) {
    await admin.storage.from(INVITE_BUCKET).remove(paths.slice(i, i + 100));
  }
  await anthem.from("creator_invitations").delete().eq("id", invitationId);
}

export function clientIp(req: Request): string {
  return (
    (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() ||
    req.headers.get("cf-connecting-ip") ||
    "unknown"
  );
}

export async function ipHash(req: Request): Promise<string> {
  return (await hashToken(`ip:${clientIp(req)}`)).slice(0, 32);
}
