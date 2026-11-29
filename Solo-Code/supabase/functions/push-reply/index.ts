// Reply typed into an iPhone chat notification (the "ตอบ" field). The app posts { token, text } here without
// a session: the token from the push (see _shared/push-reply-token.ts) proves who is replying and where.
// Sends the message as that user, with the same rules as the chat's insert policy, and marks the chat read.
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
  try {
    const body = (await req.json()) as { token?: unknown; text?: unknown };
    token = typeof body.token === "string" ? body.token : "";
    text = typeof body.text === "string" ? body.text.trim() : "";
  } catch {
    return json({ error: "invalid_body" }, 400);
  }
  if (!text || text.length > MAX_LENGTH || reserved(text))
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
