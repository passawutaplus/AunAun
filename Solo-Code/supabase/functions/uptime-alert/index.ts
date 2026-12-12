// uptime-alert: Better Stack (Uptime) webhook -> SAMECOR admin LINE group.
// Better Stack calls  POST https://<project>.supabase.co/functions/v1/uptime-alert?key=<UPTIME_WEBHOOK_SECRET>
// when a monitor goes down / is acknowledged / recovers, or an SSL/domain expiry warning fires.
// No user data is read or sent. Secrets: UPTIME_WEBHOOK_SECRET (new) + the two LINE secrets reused from line-admin-notify.

const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });

function safeEqual(a: string, b: string) {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return d === 0;
}

const clip = (t: unknown, max: number) => {
  const s = String(t ?? "")
    // eslint-disable-next-line no-control-regex -- strip control chars on purpose
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
};

function bkk(iso?: string) {
  const d = iso ? new Date(iso) : new Date();
  if (isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

// Better Stack sends {data:{attributes:{name,url,cause,status,started_at,resolved_at,...}}} (JSON:API-like);
// older/custom payloads may be flat. Read both defensively.
// deno-lint-ignore no-explicit-any
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- untrusted webhook JSON, read defensively
function build(p: any): string {
  const a = p?.data?.attributes ?? p?.attributes ?? p ?? {};
  const name = clip(a.name ?? a.monitor_name ?? a.pronounceable_name ?? "monitor", 80);
  const url = clip(a.url ?? a.monitor_url ?? "", 120);
  const cause = clip(a.cause ?? a.reason ?? "", 160);
  const status = String(a.status ?? p?.status ?? "").toLowerCase();
  const type = String(p?.data?.type ?? p?.type ?? "").toLowerCase();
  const resolved = status.includes("resolved") || (!!a.resolved_at && status !== "started");
  const acked = status.includes("acknowledged");
  const expiry = /ssl|certificate|domain|expir/.test(`${name} ${cause} ${type}`.toLowerCase());

  let head: string;
  if (expiry && !resolved) head = "⚠️ ใบรับรอง/โดเมนใกล้หมดอายุ";
  else if (resolved) head = "✅ กลับมาใช้ได้แล้ว";
  else if (acked) head = "👀 รับทราบปัญหาแล้ว";
  else head = "🔴 เว็บล่ม / เข้าไม่ได้";

  const lines = [head, name];
  if (url && url !== name) lines.push(url);
  if (cause) lines.push(`สาเหตุ: ${cause}`);
  const when = resolved ? a.resolved_at : a.started_at;
  lines.push(`เวลา: ${bkk(when) || bkk()}`);
  return lines.join("\n");
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);

  const secret = Deno.env.get("UPTIME_WEBHOOK_SECRET");
  const key = new URL(req.url).searchParams.get("key") ?? "";
  if (!secret || !safeEqual(key, secret)) return json({ error: "unauthorized" }, 401);

  const token = Deno.env.get("LINE_SAMECOR_ADMIN_ACCESS_TOKEN");
  const groupId = Deno.env.get("LINE_SAMECOR_ADMIN_GROUP_ID");
  if (!token || !groupId) return json({ skipped: "not configured" }, 503);

  let payload: unknown = {};
  try {
    payload = await req.json();
  } catch {
    /* empty body -> generic alert */
  }

  const res = await fetch("https://api.line.me/v2/bot/message/push", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      to: groupId,
      messages: [{ type: "text", text: build(payload).slice(0, 5000) }],
    }),
  });
  if (!res.ok) {
    console.error("[uptime-alert] LINE push", res.status);
    return json({ error: "line push failed", status: res.status }, 502);
  }
  return json({ ok: true });
});
