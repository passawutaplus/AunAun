/**
 * Email design preview — sends sample renders of the creator-invitation emails (layout v2) to one inbox.
 * Internal only: POST with header x-internal-secret = PUSH_DISPATCH_SECRET (call it from SQL with the
 * vault secret `push_dispatch_secret` via net.http_post).
 *   { to: "someone@example.com", kinds?: ["invite","reminder","received","review","account"], lang?: "th"|"en" }
 * Nothing is written to the database; subjects start with "[ทดสอบ]".
 */
import { renderInviteEmail, inviteEmailFrom, type InviteEmailKind } from "../_shared/creator-invite-core.ts";
import { anthemSiteUrl } from "../_shared/anthem-email-html.ts";
import { sendResendEmail } from "../_shared/resend-send.ts";

const KINDS: InviteEmailKind[] = ["invite", "reminder", "received", "review", "account"];
const EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const expected = Deno.env.get("PUSH_DISPATCH_SECRET") ?? "";
  if (!expected || req.headers.get("x-internal-secret")?.trim() !== expected) {
    return json({ error: "unauthorized" }, 401);
  }
  const body = await req.json().catch(() => ({}));
  const to = typeof body?.to === "string" ? body.to.trim() : "";
  if (!EMAIL_RE.test(to)) return json({ error: "bad_to" }, 400);
  const lang = body?.lang === "en" ? "en" : "th";
  const kinds = (Array.isArray(body?.kinds) ? body.kinds : ["invite"]).filter((k: unknown) =>
    KINDS.includes(k as InviteEmailKind),
  ) as InviteEmailKind[];

  const site = anthemSiteUrl();
  const { from, replyTo } = inviteEmailFrom();
  const results: Record<string, unknown> = {};
  for (const kind of kinds.slice(0, 5)) {
    const mail = renderInviteEmail(kind, {
      lang,
      name: lang === "en" ? "Mind" : "มายด์",
      note: kind === "invite" ? (lang === "en" ? "We love your blue print series." : "ชอบซีรีส์ภาพพิมพ์สีน้ำเงินมากครับ") : null,
      link: `${site}/invite/creator/preview`,
      unsubscribe: `${site}/invite/creator/preview?unsubscribe=1`,
      email: "mind@example.com",
      password: "Xy7-kq2-Lm9",
      profileUrl: `${site}/`,
    });
    results[kind] = await sendResendEmail({
      to,
      from,
      replyTo,
      subject: `[ทดสอบ] ${mail.subject}`,
      html: mail.html,
      text: mail.text,
    });
  }
  return json({ from, results });
});
