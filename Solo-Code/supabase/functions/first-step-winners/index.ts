// SAMECOR Creative First Step · Open Call 2027: tells each winner they won (owner 2026-12-21), in three places:
//   1. a chat message from the team account (the winner can answer there, e.g. with their address),
//   2. an e-mail to the account's address,
//   3. a notification on the site (bell), linking to /firststep/prize.
// /firststep/prize is where the winner types where to send the prize (anthem.first_step_prize_claims, migration
// 20261221200000). Address data is wiped 30 days after the team marks the prize shipped.
//
// Hidden like the rest of First Step: does nothing unless the function secret FIRST_STEP_NOTIFY_ENABLED=true.
// Callers: an admin's own session, or public.first_step_send_winner_notices() with x-internal-secret.
// Body: { sender_id, winners: [{ work_id, prize, prize_label }], dry_run }. dry_run (the default) only lists who
// would get the notice. Each winner gets the notice once (claim.notified_at); calling again skips them.
import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@3";
import { corsHeadersForRequest } from "../_shared/cors.ts";
import { requireAdminUser } from "../_shared/admin-auth.ts";
import { supabaseSecretKey } from "../_shared/supabase-keys.ts";
import { anthemEmailFrom } from "../_shared/anthem-email-html.ts";
import { blocks, esc, layoutV2 } from "../_shared/samecor-email-v2.ts";
import { samecorSiteUrl } from "../_shared/samecor-site.ts";
import { sendResendEmail } from "../_shared/resend-send.ts";

const PRIZES = ["samecor-pick", "popular-vote", "sponsor-pick"] as const;

const BodySchema = z.object({
  sender_id: z.string().uuid(),
  winners: z
    .array(
      z.object({
        work_id: z.string().uuid(),
        prize: z.enum(PRIZES),
        prize_label: z.string().trim().min(1).max(80),
      }),
    )
    .min(1)
    .max(50),
  dry_run: z.boolean().default(true),
});

type Winner = z.infer<typeof BodySchema>["winners"][number];

const PRIZE_PATH = "/firststep/prize";

/** Chat text from the team account. Plain words: the chat shows text only. */
export function chatText(name: string, label: string, title: string, link: string): string {
  return [
    name ? `ยินดีด้วย คุณ${name}` : "ยินดีด้วย",
    `ผลงาน "${title}" ได้รางวัล ${label} ใน SAMECOR Creative First Step · Open Call 2027`,
    `ส่งชื่อผู้รับ เบอร์โทร และที่อยู่สำหรับส่งของรางวัลได้ที่ ${link} หรือพิมพ์ตอบในแชทนี้ก็ได้`,
    `ทีม SAMECOR ใช้ที่อยู่นี้ส่งของรางวัลเท่านั้น และลบทิ้ง 30 วันหลังส่งของ`,
  ].join("\n\n");
}

export function winnerEmail(
  name: string,
  label: string,
  title: string,
  link: string,
): {
  subject: string;
  html: string;
  text: string;
} {
  const subject = `ยินดีด้วย ผลงานของคุณได้รางวัล ${label} · SAMECOR First Step`;
  const bodyRows =
    blocks.overline("SAMECOR Creative First Step · Open Call 2027") +
    blocks.title(name ? `ยินดีด้วย คุณ${name}` : "ยินดีด้วย") +
    blocks.p(`ผลงาน <strong>${esc(title)}</strong> ได้รางวัล <strong>${esc(label)}</strong>`) +
    blocks.p(
      "บอกเราว่าจะให้ส่งของรางวัลไปที่ไหน กรอกชื่อผู้รับ เบอร์โทร และที่อยู่ได้ที่ลิงก์ด้านล่าง หรือตอบในแชทกับทีม SAMECOR ในแอปก็ได้",
    ) +
    blocks.button("กรอกที่อยู่รับรางวัล", link) +
    blocks.small("ทีม SAMECOR ใช้ที่อยู่นี้ส่งของรางวัลเท่านั้น และลบทิ้ง 30 วันหลังส่งของ") +
    blocks.fallback("ถ้าปุ่มกดไม่ได้ เปิดลิงก์นี้", link);
  const { html, text } = layoutV2({
    preview: `ผลงาน ${title} ได้รางวัล ${label}`,
    bodyRows,
    text:
      `${name ? `ยินดีด้วย คุณ${name}` : "ยินดีด้วย"}\n\nผลงาน "${title}" ได้รางวัล ${label} ใน SAMECOR Creative First Step · Open Call 2027\n\n` +
      `กรอกชื่อผู้รับ เบอร์โทร และที่อยู่สำหรับส่งของรางวัล: ${link}\nหรือตอบในแชทกับทีม SAMECOR ในแอปก็ได้\n\n` +
      `ทีม SAMECOR ใช้ที่อยู่นี้ส่งของรางวัลเท่านั้น และลบทิ้ง 30 วันหลังส่งของ`,
  });
  return { subject, html, text };
}

const json = (req: Request, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeadersForRequest(req), "Content-Type": "application/json" },
  });

async function authorized(
  req: Request,
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const expected = Deno.env.get("PUSH_DISPATCH_SECRET") ?? "";
  const given = req.headers.get("x-internal-secret")?.trim() ?? "";
  if (expected && given && given === expected) return { ok: true };
  const admin = await requireAdminUser(req, "first-step-winners");
  return admin.ok ? { ok: true } : admin;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeadersForRequest(req) });
  if (req.method !== "POST") return json(req, { error: "method_not_allowed" }, 405);

  const auth = await authorized(req);
  if (!auth.ok) return json(req, { error: auth.error }, auth.status);

  if (Deno.env.get("FIRST_STEP_NOTIFY_ENABLED") !== "true") {
    return json(
      req,
      { error: "disabled", hint: "set the function secret FIRST_STEP_NOTIFY_ENABLED=true" },
      403,
    );
  }

  let body: z.infer<typeof BodySchema>;
  try {
    body = BodySchema.parse(await req.json());
  } catch (e) {
    return json(req, { error: "invalid_body", detail: String(e) }, 400);
  }

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, supabaseSecretKey());
  const anthem = admin.schema("anthem");
  const shared = admin.schema("shared");
  const site = samecorSiteUrl();
  const link = `${site}${PRIZE_PATH}`;

  // The sender must be a team (admin) account: the winner sees its name in the chat.
  const { data: senderIsAdmin } = await admin.rpc("has_role", {
    _user_id: body.sender_id,
    _role: "admin",
  });
  if (!senderIsAdmin) return json(req, { error: "sender_not_admin" }, 400);

  const results: Record<string, unknown>[] = [];
  for (const w of body.winners as Winner[]) {
    const out: Record<string, unknown> = { work_id: w.work_id, prize_label: w.prize_label };
    results.push(out);

    const { data: work } = await anthem
      .from("projects")
      .select("id, title, owner_id, status")
      .eq("id", w.work_id)
      .maybeSingle();
    if (!work?.owner_id) {
      out.skipped = "work_not_found";
      continue;
    }
    const ownerId = work.owner_id as string;
    const title = (work.title as string | null)?.trim() || "ไม่มีชื่อ";
    const { data: profile } = await admin
      .from("profiles")
      .select("display_name, username")
      .eq("user_id", ownerId)
      .maybeSingle();
    const name =
      (profile?.display_name as string | null)?.trim() ||
      (profile?.username as string | null) ||
      "";
    out.owner_id = ownerId;
    out.name = name;
    out.title = title;

    const { data: existing } = await anthem
      .from("first_step_prize_claims")
      .select("id, notified_at")
      .eq("work_id", w.work_id)
      .eq("prize_label", w.prize_label)
      .maybeSingle();
    if (existing?.notified_at) {
      out.skipped = "already_notified";
      continue;
    }
    if (body.dry_run) {
      out.would_send = ["chat", "email", "notification"];
      continue;
    }

    let claimId = existing?.id as string | undefined;
    if (!claimId) {
      const { data: inserted, error } = await anthem
        .from("first_step_prize_claims")
        .insert({
          work_id: w.work_id,
          user_id: ownerId,
          prize: w.prize,
          prize_label: w.prize_label,
        })
        .select("id")
        .single();
      if (error || !inserted) {
        out.error = `claim: ${error?.message ?? "insert failed"}`;
        continue;
      }
      claimId = inserted.id as string;
    }

    // 1. Chat from the team account (reuse a plain chat between the two if there is one).
    try {
      const { data: conv } = await shared
        .from("conversations")
        .select("id")
        .eq("kind", "connect")
        .or(
          `and(client_id.eq.${body.sender_id},freelancer_id.eq.${ownerId}),and(client_id.eq.${ownerId},freelancer_id.eq.${body.sender_id})`,
        )
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      let convId = conv?.id as string | undefined;
      if (!convId) {
        const { data: created, error } = await shared
          .from("conversations")
          .insert({
            kind: "connect",
            conversation_type: "direct",
            client_id: body.sender_id,
            freelancer_id: ownerId,
            project_title: "First Step 2027",
            created_by: body.sender_id,
          })
          .select("id")
          .single();
        if (error) throw new Error(error.message);
        convId = created.id as string;
      }
      const { error: msgErr } = await shared.from("messages").insert({
        conversation_id: convId,
        sender_id: body.sender_id,
        content: chatText(name, w.prize_label, title, link),
        message_type: "text",
      });
      if (msgErr) throw new Error(msgErr.message);
      out.chat = "sent";
    } catch (e) {
      // CONNECT_DAILY_LIMIT: the team account may open 20 new chats a day. Run again tomorrow for the rest.
      out.chat = `failed: ${e instanceof Error ? e.message : String(e)}`;
    }

    // 2. E-mail (a prize notice: sent even when marketing e-mails are off).
    const { data: authUser } = await admin.auth.admin.getUserById(ownerId);
    const email = authUser?.user?.email?.trim().toLowerCase();
    if (email) {
      const mail = winnerEmail(name, w.prize_label, title, link);
      const sent = await sendResendEmail({
        to: email,
        from: anthemEmailFrom().from,
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
        idempotencyKey: `first-step-win-${claimId}`,
      });
      out.email = sent.ok ? "sent" : `failed: ${sent.message}`;
    } else {
      out.email = "no_email";
    }

    // 3. Notification on the site (the bell).
    const { error: nErr } = await shared.from("notifications").insert({
      user_id: ownerId,
      app: "anthem",
      kind: "first_step.win",
      title: `ผลงานของคุณได้รางวัล ${w.prize_label}`,
      body: `"${title}" · SAMECOR First Step 2027 · กรอกที่อยู่รับรางวัล`,
      link: PRIZE_PATH,
      metadata: { work_id: w.work_id, claim_id: claimId, prize: w.prize },
      is_read: false,
      is_dismissed: false,
    });
    out.notification = nErr ? `failed: ${nErr.message}` : "sent";

    // Counted as told when at least one channel reached them; a rerun then skips this winner.
    if (out.chat === "sent" || out.email === "sent" || out.notification === "sent") {
      await anthem
        .from("first_step_prize_claims")
        .update({ notified_at: new Date().toISOString() })
        .eq("id", claimId);
    }
  }

  return json(req, { ok: true, dry_run: body.dry_run, results });
});
