// Answers from a chat notification on the iPhone (1.1.1+) and Android (1.3.0+) apps, posted here without a
// session: the token from the push (see _shared/push-reply-token.ts) proves who it is and which chat.
// { token, text } sends the message as that user (same rules as the chat insert policy) and marks the chat read.
// { token, action: "mute" } turns pushes off for that chat (shared.conversation_prefs.muted).
import { createClient } from "npm:@supabase/supabase-js@2";
import { verifyReplyToken } from "../_shared/push-reply-token.ts";

const MAX_LENGTH = 4000;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/** Content the chat reserves for system cards (shared.is_reserved_chat_content). */
const reserved = (text: string) =>
  text.trimStart().startsWith("[context]") || text.includes("__APLUS1_");

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  let token = "";
  let text = "";
  let action = "reply";
  try {
    const body = (await req.json()) as { token?: unknown; text?: unknown; action?: unknown };
    token = typeof body.token === "string" ? body.token : "";
    text = typeof body.text === "string" ? body.text.trim() : "";
    if (body.action === "mute") action = "mute";
  } catch {
    return json({ error: "invalid_body" }, 400);
  }
  if (action === "reply" && (!text || text.length > MAX_LENGTH || reserved(text)))
    return json({ error: "invalid_text" }, 400);

  const claims = await verifyReplyToken(token);
  if (!claims) return json({ error: "invalid_token" }, 401);

  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  const shared = admin.schema("shared");

  // Still a participant (people can leave group chats).
  const { data: conv } = await shared
    .from("conversations")
    .select("id, client_id, freelancer_id, created_by")
    .eq("id", claims.conversationId)
    .maybeSingle();
  if (!conv) return json({ error: "not_found" }, 404);
  const uid = claims.userId;
  let member = [conv.client_id, conv.freelancer_id, conv.created_by].includes(uid);
  if (!member) {
    const { count } = await shared
      .from("conversation_members")
      .select("user_id", { count: "exact", head: true })
      .eq("conversation_id", conv.id)
      .eq("user_id", uid);
    member = !!count;
  }
  if (!member) return json({ error: "forbidden" }, 403);

  // "ปิดแจ้งเตือนแชทนี้" on the notification: no more pushes for this chat (switch back on in the chat).
  if (action === "mute") {
    const { error: muteError } = await shared
      .from("conversation_prefs")
      .upsert(
        {
          conversation_id: conv.id,
          user_id: uid,
          muted: true,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "conversation_id,user_id" },
      );
    if (muteError) {
      console.warn("[push-reply] mute", muteError.message);
      return json({ error: "mute_failed" }, 500);
    }
    return json({ ok: true, muted: true });
  }

  const { error } = await shared
    .from("messages")
    .insert({ conversation_id: conv.id, sender_id: uid, content: text, message_type: "text" });
  if (error) {
    console.warn("[push-reply] insert", error.message);
    return json({ error: "send_failed" }, 500);
  }

  // Replying means the person has seen the chat.
  await shared
    .from("messages")
    .update({ read_at: new Date().toISOString() })
    .eq("conversation_id", conv.id)
    .neq("sender_id", uid)
    .is("read_at", null);
  await shared
    .from("notifications")
    .update({ is_read: true })
    .eq("user_id", uid)
    .eq("kind", "chat.message")
    .eq("metadata->>conversation_id", conv.id);

  return json({ ok: true });
});
