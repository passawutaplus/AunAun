// Reply-from-notification tokens. A chat push to an iPhone carries one; the app sends it back with the typed
// reply to push-reply, which posts the message as that user in that conversation. Signed with
// PUSH_DISPATCH_SECRET (HMAC-SHA256), valid for 7 days, and only ever delivered to that user's own devices.

const TTL_SECONDS = 7 * 24 * 60 * 60;
const enc = new TextEncoder();

const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

const fromB64url = (s: string) =>
  Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

async function key(): Promise<CryptoKey> {
  const secret = Deno.env.get("PUSH_DISPATCH_SECRET") ?? "";
  if (!secret) throw new Error("PUSH_DISPATCH_SECRET missing");
  return crypto.subtle.importKey(
    "raw",
    enc.encode(`push-reply:${secret}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

export async function signReplyToken(conversationId: string, userId: string): Promise<string> {
  const body = b64url(
    enc.encode(
      JSON.stringify({
        c: conversationId,
        u: userId,
        e: Math.floor(Date.now() / 1000) + TTL_SECONDS,
      }),
    ),
  );
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await key(), enc.encode(body)));
  return `${body}.${b64url(sig)}`;
}

/** The conversation and user a valid, unexpired token was issued for, or null. */
export async function verifyReplyToken(
  token: string,
): Promise<{ conversationId: string; userId: string } | null> {
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  try {
    const ok = await crypto.subtle.verify("HMAC", await key(), fromB64url(sig), enc.encode(body));
    if (!ok) return null;
    const claims = JSON.parse(new TextDecoder().decode(fromB64url(body))) as {
      c?: unknown;
      u?: unknown;
      e?: unknown;
    };
    if (
      typeof claims.c !== "string" ||
      typeof claims.u !== "string" ||
      typeof claims.e !== "number"
    ) {
      return null;
    }
    if (claims.e < Math.floor(Date.now() / 1000)) return null;
    return { conversationId: claims.c, userId: claims.u };
  } catch {
    return null;
  }
}
