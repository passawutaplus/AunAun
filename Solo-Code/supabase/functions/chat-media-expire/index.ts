// Chat pictures are deleted 30 days after they were sent (new design: "รูปในแชทจะถูกลบอัตโนมัติหลัง 30 วัน"; the
// app already shows them as "รูปนี้หมดอายุแล้ว" then — Anthem-Code/src/redesign/chat/chatFormat.ts IMAGE_DAYS).
// Daily cron 03:30 Bangkok (supabase/manual/setup-chat-media-expire-cron.sql → anthem.run_chat_media_expire()).
//
// Image messages older than 30 days that still point at a chat file get their file removed (Storage API — SQL
// cannot delete storage objects), then attachment_url = NULL. Chat files live in the private bucket
// private-media (attachment_url "private-media/chat/<room>/<file>", since 2026-11-30); older ones are still in the
// public bucket project-media (attachment_url "anthem/chat/<room>/<file>"). Both are cleaned.
// File attachments (message_type 'file') and auto-reply pictures (anthem/chat-auto-reply/, shared by many
// messages) are never touched. A path that is not the message's own folder (…/chat/<its conversation>/<file>)
// is only cleared, its file is left alone ("skipped").
//
// POST + header x-internal-secret (= PUSH_DISPATCH_SECRET; Vault push_dispatch_secret):
//   {}                 remove + clear, at most 1000 pictures a run (the rest the next day)
//   { dry_run: true }  removes nothing; returns the counts
// Answer: { found, removed, cleared, skipped, dry_run } (+ failed when a batch failed; those rows retry tomorrow)
//
// Deploy (owner, like weekly-digest): Supabase Dashboard → Edge Functions → Deploy a new function → Via Editor ·
//   name chat-media-expire · turn OFF "Verify JWT" (the cron sends no user token; the secret guards it) ·
//   paste this whole file as index.ts (it imports nothing from _shared) · Deploy.
//   CLI instead: supabase functions deploy chat-media-expire (config.toml sets verify_jwt = false).
//   No new secret: PUSH_DISPATCH_SECRET is already set for send-push / weekly-digest.
import { createClient } from "npm:@supabase/supabase-js@2";

/** Where chat files went before 2026-11-30 (public bucket; attachment_url = the path in it). */
const LEGACY_BUCKET = "project-media";
const LEGACY_PREFIX = "anthem/chat/";
/** Where they go now (private bucket; attachment_url = "private-media/" + the path in it). */
const PRIVATE_BUCKET = "private-media";
const PRIVATE_PREFIX = `${PRIVATE_BUCKET}/chat/`;
const IMAGE_DAYS = 30;
const DAY_MS = 86_400_000;
/** Storage remove: at most this many paths per call. */
const REMOVE_CHUNK = 100;
/** Pictures handled per run; older ones wait for the next day. */
const RUN_CAP = 1000;

const SECRET = Deno.env.get("PUSH_DISPATCH_SECRET")?.trim() ?? "";

type Row = { id: string; conversation_id: string; attachment_url: string | null };

/** Same as _shared/supabase-keys.ts supabaseSecretKey(), inlined so the Dashboard editor takes this one file. */
function secretKey(): string {
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "") as Record<
      string,
      unknown
    > | null;
    if (typeof keys?.default === "string" && keys.default) return keys.default;
  } catch {
    /* not set or not JSON — fall back */
  }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
}

function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

type StoredFile = { bucket: string; path: string };

/** The picture's own file (…/chat/<its conversation>/<one file name>) and its bucket, else null. */
function ownFile(r: Row): StoredFile | null {
  const p = r.attachment_url ?? "";
  for (const [bucket, prefix, strip] of [
    [PRIVATE_BUCKET, PRIVATE_PREFIX, `${PRIVATE_BUCKET}/`],
    [LEGACY_BUCKET, LEGACY_PREFIX, ""],
  ] as const) {
    const dir = `${prefix}${r.conversation_id}/`;
    if (!p.startsWith(dir)) continue;
    const name = p.slice(dir.length);
    return name && !name.includes("/") && !name.includes("..")
      ? { bucket, path: p.slice(strip.length) }
      : null;
  }
  return null;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (!SECRET) {
    console.error("[chat-media-expire] PUSH_DISPATCH_SECRET not configured");
    return json({ error: "not_configured" }, 500);
  }
  const header = req.headers.get("x-internal-secret")?.trim() ?? "";
  if (!header || !sameText(header, SECRET)) return json({ error: "unauthorized" }, 401);

  let dryRun = false;
  try {
    const raw = await req.text();
    const body = raw.trim() ? (JSON.parse(raw) as { dry_run?: unknown } | null) : null;
    dryRun = body?.dry_run === true;
  } catch {
    return json({ error: "invalid_body" }, 400);
  }

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, secretKey(), {
    auth: { persistSession: false },
  });
  // A fresh builder per call: supabase-js builders keep their URL and must not be reused.
  const messages = () => admin.schema("shared").from("messages");
  const cutoff = new Date(Date.now() - IMAGE_DAYS * DAY_MS).toISOString();

  const { data, error } = await messages()
    .select("id, conversation_id, attachment_url, content")
    .eq("message_type", "image")
    .or(`attachment_url.like.${LEGACY_PREFIX}*,attachment_url.like.${PRIVATE_PREFIX}*`)
    .lt("created_at", cutoff)
    .order("created_at", { ascending: true })
    .limit(RUN_CAP);
  if (error) {
    console.error("[chat-media-expire] load", error.message);
    return json({ error: "load_failed" }, 500);
  }
  // Only pictures of 1:1 chats (the new design's rule). Studio rooms keep theirs: payment slips of studio
  // documents are sent there as pictures ("สลิปโอนเงิน …") and are business records.
  const loaded = (data ?? []) as Array<Row & { content: string | null }>;
  const convIds = [...new Set(loaded.map((r) => r.conversation_id))];
  const kinds = new Map<string, boolean>();
  if (convIds.length) {
    const { data: convs, error: convErr } = await admin
      .schema("shared")
      .from("conversations")
      .select("id, kind, conversation_type")
      .in("id", convIds);
    if (convErr) {
      console.error("[chat-media-expire] rooms", convErr.message);
      return json({ error: "load_failed" }, 500);
    }
    for (const c of (convs ?? []) as Array<{
      id: string;
      kind: string | null;
      conversation_type: string | null;
    }>) {
      kinds.set(
        c.id,
        (c.conversation_type ?? "direct") === "direct" &&
          !["studio", "group"].includes(c.kind ?? ""),
      );
    }
  }
  const rows: Row[] = loaded.filter(
    (r) => kinds.get(r.conversation_id) && !(r.content ?? "").startsWith("สลิปโอนเงิน"),
  );
  const skipped = rows.filter((r) => !ownFile(r)).length;
  if (dryRun)
    return json({
      found: rows.length,
      removed: 0,
      cleared: 0,
      skipped,
      kept: loaded.length - rows.length,
      dry_run: true,
    });

  let removed = 0;
  let cleared = 0;
  let failed = 0;
  for (let i = 0; i < rows.length; i += REMOVE_CHUNK) {
    const chunk = rows.slice(i, i + REMOVE_CHUNK);
    const byBucket = new Map<string, Set<string>>();
    for (const f of chunk.map(ownFile)) {
      if (f) byBucket.set(f.bucket, (byBucket.get(f.bucket) ?? new Set()).add(f.path));
    }
    let rmFailed = false;
    for (const [bucket, paths] of byBucket) {
      // Files already gone are not an error; they just are not in the answer.
      const { data: gone, error: rmErr } = await admin.storage.from(bucket).remove([...paths]);
      if (rmErr) {
        console.error("[chat-media-expire] remove", bucket, rmErr.message);
        rmFailed = true;
        break;
      }
      removed += gone?.length ?? 0;
    }
    if (rmFailed) {
      // Rows keep their path, so tomorrow's run tries them again.
      failed += chunk.length;
      continue;
    }
    const { data: done, error: upErr } = await messages()
      .update({ attachment_url: null })
      .in(
        "id",
        chunk.map((r) => r.id),
      )
      .eq("message_type", "image")
      .select("id");
    if (upErr) {
      console.error("[chat-media-expire] clear", upErr.message);
      failed += chunk.length;
      continue;
    }
    cleared += done?.length ?? 0;
  }

  const result = {
    found: rows.length,
    removed,
    cleared,
    skipped,
    dry_run: false,
    ...(failed ? { failed } : {}),
  };
  console.log("[chat-media-expire]", JSON.stringify(result));
  return json(result);
});
