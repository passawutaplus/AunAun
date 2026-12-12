// uptime-check: free uptime monitor for samecor.com + picker.samecor.com -> admin LINE group (Noti).
// Woken every 5 minutes by pg_cron (public.uptime_wake). Checks a fixed list of URLs; alerts only when a site
// changes state (down after 2 failed checks in a row, then up again), so it never spams while a site stays down.
// State lives in public.uptime_state (service role only). Calling it from outside does nothing harmful:
// it only re-checks the same fixed URLs.
// Secrets reused from line-admin-notify: LINE_SAMECOR_ADMIN_ACCESS_TOKEN, LINE_SAMECOR_ADMIN_GROUP_ID.
import { createClient } from "npm:@supabase/supabase-js@2";
import { type FlexMessage, bkkTime, uptimeFlex } from "../_shared/uptime-flex.ts";

const TARGETS = ["https://samecor.com/", "https://picker.samecor.com/"];
const FAILS_TO_ALERT = 2;
const TIMEOUT_MS = 15000;

type State = { url: string; is_up: boolean; fails: number; since: string };

const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });

function minutes(fromIso: string, to: Date) {
  const m = Math.max(1, Math.round((to.getTime() - new Date(fromIso).getTime()) / 60000));
  return m < 60 ? `${m} นาที` : `${Math.floor(m / 60)} ชม. ${m % 60} นาที`;
}

async function probe(url: string): Promise<{ ok: boolean; why: string }> {
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "User-Agent": "SAMECOR-uptime/1.0" },
    });
    await res.body?.cancel();
    if (res.status >= 500) return { ok: false, why: `เซิร์ฟเวอร์ตอบ ${res.status}` };
    if (res.status === 404) return { ok: false, why: "ไม่พบหน้า (404)" };
    return { ok: true, why: String(res.status) };
  } catch (e) {
    const name = e instanceof Error ? e.name : "";
    return { ok: false, why: name === "TimeoutError" ? "ไม่ตอบเกิน 15 วินาที" : "เชื่อมต่อไม่ได้" };
  }
}

async function pushLine(message: FlexMessage) {
  const token = Deno.env.get("LINE_SAMECOR_ADMIN_ACCESS_TOKEN");
  const to = Deno.env.get("LINE_SAMECOR_ADMIN_GROUP_ID");
  if (!token || !to) return false;
  const res = await fetch("https://api.line.me/v2/bot/message/push", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ to, messages: [message] }),
  });
  if (!res.ok) console.error("[uptime-check] LINE push", res.status);
  return res.ok;
}

Deno.serve(async (req) => {
  if (req.method !== "POST" && req.method !== "GET")
    return json({ error: "method not allowed" }, 405);
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) return json({ error: "server misconfiguration" }, 500);
  const db = createClient(supabaseUrl, serviceKey);

  const { data } = await db.from("uptime_state").select("url,is_up,fails,since").in("url", TARGETS);
  const prev = new Map(((data ?? []) as State[]).map((s) => [s.url, s]));
  const now = new Date();
  const results = await Promise.all(TARGETS.map(async (url) => ({ url, ...(await probe(url)) })));
  const out: unknown[] = [];

  for (const r of results) {
    const p = prev.get(r.url) ?? { url: r.url, is_up: true, fails: 0, since: now.toISOString() };
    const host = new URL(r.url).host;
    let next: State = { ...p };
    if (r.ok) {
      if (!p.is_up) {
        await pushLine(
          uptimeFlex("up", host, r.url, [
            ["ล่มไป", `ประมาณ ${minutes(p.since, now)}`],
            ["เริ่มล่ม", bkkTime(new Date(p.since))],
            ["กลับมา", bkkTime(now)],
          ]),
        );
        next = { url: r.url, is_up: true, fails: 0, since: now.toISOString() };
      } else next = { ...p, fails: 0 };
    } else {
      const fails = p.fails + 1;
      if (p.is_up && fails >= FAILS_TO_ALERT) {
        await pushLine(
          uptimeFlex("down", host, r.url, [
            ["สาเหตุ", r.why],
            ["เวลา", bkkTime(now)],
            ["เช็กซ้ำ", "ทุก 5 นาที จะแจ้งเมื่อกลับมา"],
          ]),
        );
        next = { url: r.url, is_up: false, fails, since: now.toISOString() };
      } else next = { ...p, fails };
    }
    await db
      .from("uptime_state")
      .upsert({ ...next, checked_at: now.toISOString(), last_result: r.why });
    out.push({ host, ok: r.ok, why: r.why });
  }
  return json({ checked: out });
});
