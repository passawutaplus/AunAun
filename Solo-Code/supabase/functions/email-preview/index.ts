/**
 * Email design preview — sends one pre-rendered email to one inbox, for design review.
 * Internal only: POST with header x-internal-secret = PUSH_DISPATCH_SECRET (call it from SQL with the
 * vault secret `push_dispatch_secret` via net.http_post).
 *   { to: "someone@example.com", subject: "…", html: "<!DOCTYPE html>…", text?: "…" }
 * Render the HTML locally with the shared templates (e.g. renderInviteEmail) first.
 * Nothing is written to the database; the subject always starts with "[ทดสอบ]".
 */
const EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
const FROM = "SAMECOR <noreply@samecor.com>";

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
  const subject = typeof body?.subject === "string" ? body.subject.slice(0, 200) : "";
  const html = typeof body?.html === "string" ? body.html : "";
  if (!EMAIL_RE.test(to) || !subject || !html || html.length > 200_000) {
    return json({ error: "bad_request" }, 400);
  }
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return json({ error: "no_resend_key" }, 500);
  const from = Deno.env.get("EMAIL_PREVIEW_FROM") ?? FROM;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: [to],
      subject: `[ทดสอบ] ${subject}`,
      html,
      ...(typeof body?.text === "string" ? { text: body.text } : {}),
    }),
  });
  const out = await res.json().catch(() => ({}));
  return json({ ok: res.ok, status: res.status, id: out?.id ?? null, error: res.ok ? null : out?.message ?? null });
});
