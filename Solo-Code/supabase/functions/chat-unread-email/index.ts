// One e-mail per 1:1 chat when a message is still unread after 24 hours (owner 2026-11-29: chat e-mail only
// for messages left unread, on by default). Hourly cron samecor-chat-unread-email → shared.run_chat_unread_email()
// (migration 20261129160000_email_defaults_and_chat_reminder.sql) with header x-internal-secret = PUSH_DISPATCH_SECRET.
// shared.chat_unread_email_due() picks who is due and already honours the "แชท" e-mail switch; the account-wide
// "รับอีเมลแจ้งเตือน" switch (profiles.notify_email) is checked here. Each send is remembered in
// shared.chat_email_reminders, so a conversation gets another reminder only after a newer unread message.
import { createClient } from "npm:@supabase/supabase-js@2";
import { anthemSiteUrl } from "../_shared/anthem-email-html.ts";
import { chatMessagePreview } from "../_shared/chat-protocol-preview.ts";
import {
  enqueueAnthemNotificationEmail,
  shouldSendAnthemEmail,
} from "../_shared/enqueue-anthem-email.ts";

type Due = {
  user_id: string;
  conversation_id: string;
  message_id: string;
  sender_id: string;
  content: string | null;
  created_at: string;
  unread: number;
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const expected = Deno.env.get("PUSH_DISPATCH_SECRET") ?? "";
  if (!expected || req.headers.get("x-internal-secret")?.trim() !== expected) {
    return json({ error: "unauthorized" }, 401);
  }

  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  const shared = admin.schema("shared");

  const { data, error } = await shared.rpc("chat_unread_email_due", { _limit: 100 });
  if (error) return json({ error: error.message }, 500);
  const due = (data ?? []) as Due[];
  if (!due.length) return json({ due: 0, sent: 0 });

  const senderIds = [...new Set(due.map((d) => d.sender_id))];
  const convIds = [...new Set(due.map((d) => d.conversation_id))];
  const [{ data: senders }, { data: convs }] = await Promise.all([
    admin.from("profiles").select("user_id, display_name, username").in("user_id", senderIds),
    shared.from("conversations").select("id, project_title, title").in("id", convIds),
  ]);
  const senderName = new Map(
    (
      (senders ?? []) as { user_id: string; display_name: string | null; username: string | null }[]
    ).map((p) => [p.user_id, p.display_name?.trim() || p.username || "สมาชิก SAMECOR"]),
  );
  const convTitle = new Map(
    ((convs ?? []) as { id: string; project_title: string | null; title: string | null }[]).map(
      (c) => [c.id, c.project_title?.trim() || c.title?.trim() || "แชท SAMECOR"],
    ),
  );

  const site = anthemSiteUrl();
  let sent = 0;
  let skipped = 0;
  for (const d of due) {
    // Remember first, so an overlapping run cannot e-mail the same conversation twice.
    await shared
      .from("chat_email_reminders")
      .upsert(
        {
          user_id: d.user_id,
          conversation_id: d.conversation_id,
          message_id: d.message_id,
          sent_at: new Date().toISOString(),
        },
        { onConflict: "user_id,conversation_id" },
      );
    const notify = await shouldSendAnthemEmail(admin, d.user_id, { kind: "chat" });
    if (!notify.send || !notify.email) {
      skipped += 1;
      continue;
    }
    const res = await enqueueAnthemNotificationEmail(admin, {
      template: "chat-message",
      templateName: "anthem-chat-unread",
      recipientEmail: notify.email,
      idempotencyKey: `chat-unread-${d.message_id}-${d.user_id}`,
      label: "anthem-chat-unread",
      templateData: {
        recipientName: notify.displayName ?? "คุณ",
        senderName: senderName.get(d.sender_id) ?? "สมาชิก SAMECOR",
        conversationTitle: convTitle.get(d.conversation_id) ?? "แชท SAMECOR",
        preview: chatMessagePreview(d.content ?? ""),
        actionUrl: `${site}/chat/${d.conversation_id}`,
        unread: d.unread,
      },
    });
    if (res.ok && !res.duplicate) sent += 1;
    // Resend allows 2 requests a second per account.
    await sleep(600);
  }
  return json({ due: due.length, sent, skipped });
});
