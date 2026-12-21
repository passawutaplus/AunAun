// Sends the alerts queued in public.admin_line_outbox to the admin LINE group (bot @samecor).
// Woken by pg_net from the triggers and by a 10-minute pg_cron sweep; safe to call at any time:
// it only ever sends rows that are still pending, to the one configured group.
//
// Secrets (Supabase → Edge Functions → Secrets), none of them in code:
//   LINE_SAMECOR_ADMIN_ACCESS_TOKEN   long-lived channel access token of the @samecor Messaging API channel
//   LINE_SAMECOR_ADMIN_GROUP_ID       id of the admin group (the bot answers "/id" in the group)
//   LINE_SAMECOR_ADMIN_IGNORE_EMAILS  optional, comma-separated extra emails to never alert on
import { createClient } from "npm:@supabase/supabase-js@2";
import {
  type CreatorInviteInfo,
  type DigestInfo,
  type DonationInfo,
  type EventInfo,
  type FeedbackInfo,
  type MemberInfo,
  type PageStatsInfo,
  type ReportInfo,
  type ShopOrderInfo,
  type SponsorInfo,
  type TrendInfo,
  type WaitlistInfo,
  type MorningInfo,
  type WeeklyInfo,
  type MonthlyInfo,
  type LineMessage,
  type MailReplyInfo,
  textMailReplies,
  flexCreatorInvite,
  flexDigest,
  flexDonation,
  flexEvent,
  flexFeedback,
  flexMembersBatch,
  flexPageStats,
  flexReport,
  flexShopOrder,
  flexSponsor,
  flexTrend,
  flexWaitlist,
  flexMorning,
  flexWeekly,
  flexMonthly,
  isIgnoredEmail,
} from "../_shared/line-admin-format.ts";

type OutboxRow = {
  id: number;
  kind:
    | "member"
    | "feedback"
    | "report"
    | "digest"
    | "event"
    | "trend"
    | "creator_invite"
    | "sponsor"
    | "shop_order"
    | "donation"
    | "waitlist"
    | "page_stats"
    | "morning"
    | "weekly"
    | "monthly"
    | "mail_reply";
  ref_id: string | null;
  attempts: number;
};

const MEMBER_BURST_AT = 4; // this many sign-ups in one run -> one summary message

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function pushToGroup(token: string, groupId: string, msgs: LineMessage[]) {
  // LINE allows up to 5 messages per push call; each at most 5000 characters.
  for (let i = 0; i < msgs.length; i += 5) {
    const res = await fetch("https://api.line.me/v2/bot/message/push", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        to: groupId,
        messages: msgs.slice(i, i + 5),
      }),
    });
    if (!res.ok) {
      let detail = res.statusText;
      try {
        detail = (await res.text()).slice(0, 300);
      } catch {
        /* ignore */
      }
      return { ok: false as const, status: res.status, error: `${res.status} ${detail}` };
    }
  }
  return { ok: true as const };
}

Deno.serve(async (req) => {
  if (req.method !== "POST" && req.method !== "GET")
    return json({ error: "method not allowed" }, 405);

  const token = Deno.env.get("LINE_SAMECOR_ADMIN_ACCESS_TOKEN");
  const groupId = Deno.env.get("LINE_SAMECOR_ADMIN_GROUP_ID");
  if (!token || !groupId) return json({ skipped: "not configured" });

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) return json({ error: "server misconfiguration" }, 500);
  const admin = createClient(supabaseUrl, serviceKey);
  const extraIgnore = (Deno.env.get("LINE_SAMECOR_ADMIN_IGNORE_EMAILS") ?? "").split(",");

  const { data: claimed, error: claimErr } = await admin.rpc("admin_line_claim", { _limit: 20 });
  if (claimErr) {
    console.error("[line-admin] claim", claimErr.message);
    return json({ error: claimErr.message }, 500);
  }
  const rows = (claimed ?? []) as OutboxRow[];
  if (rows.length === 0) return json({ processed: 0 });

  const texts: LineMessage[] = [];
  const sentIds: number[] = [];
  const skippedIds: number[] = [];
  // Sponsor e-mail replies claimed in this run (notified_at set); given back if the push fails.
  let mailReplyIds: number[] = [];
  let mailReplyHandled = false;

  // New members: look everyone up at once; drop test accounts; burst -> one message.
  const memberRows = rows.filter((r) => r.kind === "member" && r.ref_id);
  if (memberRows.length > 0) {
    const { data } = await admin.rpc("admin_line_member_info", {
      _ids: memberRows.map((r) => r.ref_id),
    });
    const byId = new Map(((data ?? []) as MemberInfo[]).map((m) => [m.id, m]));
    const members: MemberInfo[] = [];
    for (const r of memberRows) {
      const m = r.ref_id ? byId.get(r.ref_id) : undefined;
      if (!m || isIgnoredEmail(m.email, extraIgnore)) skippedIds.push(r.id);
      else {
        members.push(m);
        sentIds.push(r.id);
      }
    }
    if (members.length > 0) texts.push(flexMembersBatch(members));
  }

  for (const r of rows) {
    if (r.kind === "feedback" && r.ref_id) {
      const { data } = await admin.rpc("admin_line_feedback_info", { _id: r.ref_id });
      const f = ((data ?? []) as FeedbackInfo[])[0];
      if (f) {
        texts.push(flexFeedback(f));
        sentIds.push(r.id);
      } else skippedIds.push(r.id);
    } else if (r.kind === "report" && r.ref_id) {
      const { data } = await admin.rpc("admin_line_report_info", { _id: r.ref_id });
      const rep = ((data ?? []) as ReportInfo[])[0];
      if (rep) {
        texts.push(flexReport(rep));
        sentIds.push(r.id);
      } else skippedIds.push(r.id);
    } else if (r.kind === "event" && r.ref_id) {
      const { data } = await admin.rpc("admin_line_event_info", { _id: r.ref_id });
      const ev = ((data ?? []) as EventInfo[])[0];
      if (ev) {
        texts.push(flexEvent(ev));
        sentIds.push(r.id);
      } else skippedIds.push(r.id);
    } else if (r.kind === "trend" && r.ref_id) {
      const { data } = await admin
        .from("trend_reports")
        .select("title, week_of, summary, doc_url")
        .eq("id", r.ref_id)
        .maybeSingle();
      if (data) {
        texts.push(flexTrend(data as TrendInfo));
        sentIds.push(r.id);
      } else skippedIds.push(r.id);
    } else if (r.kind === "creator_invite" && r.ref_id) {
      const { data } = await admin.rpc("admin_line_creator_invite_info", { _id: r.ref_id });
      const ci = ((data ?? []) as CreatorInviteInfo[])[0];
      if (ci) {
        texts.push(flexCreatorInvite(ci));
        sentIds.push(r.id);
      } else skippedIds.push(r.id);
    } else if (r.kind === "sponsor" && r.ref_id) {
      const { data } = await admin.rpc("admin_line_sponsor_info", { _id: r.ref_id });
      const sp = ((data ?? []) as SponsorInfo[])[0];
      if (sp) {
        texts.push(flexSponsor(sp));
        sentIds.push(r.id);
      } else skippedIds.push(r.id);
    } else if (r.kind === "shop_order" && r.ref_id) {
      const { data } = await admin.rpc("admin_line_shop_order_info", { _id: r.ref_id });
      const order = ((data ?? []) as ShopOrderInfo[])[0];
      if (order) {
        texts.push(flexShopOrder(order));
        sentIds.push(r.id);
      } else skippedIds.push(r.id);
    } else if (r.kind === "donation" && r.ref_id) {
      const { data } = await admin.rpc("admin_line_donation_info", { _id: r.ref_id });
      const don = ((data ?? []) as DonationInfo[])[0];
      if (don) {
        texts.push(flexDonation(don));
        sentIds.push(r.id);
      } else skippedIds.push(r.id);
    } else if (r.kind === "waitlist" && r.ref_id) {
      const { data } = await admin.rpc("admin_line_waitlist_info", { _id: r.ref_id });
      const wl = ((data ?? []) as WaitlistInfo[])[0];
      if (wl) {
        texts.push(flexWaitlist(wl));
        sentIds.push(r.id);
      } else skippedIds.push(r.id);
    } else if (r.kind === "digest") {
      const { data } = await admin.rpc("admin_line_digest");
      if (data) {
        texts.push(flexDigest(data as DigestInfo));
        sentIds.push(r.id);
      } else skippedIds.push(r.id);
    } else if (r.kind === "morning" || r.kind === "weekly" || r.kind === "monthly") {
      // Admin reports (owner 2026-12-19): one morning card, a Monday summary, a monthly summary.
      const { data, error } = await admin.rpc(`admin_line_${r.kind}`);
      if (error) console.error(`[line-admin] ${r.kind}`, error.message);
      if (data && typeof data === "object") {
        texts.push(
          r.kind === "morning"
            ? flexMorning(data as MorningInfo)
            : r.kind === "weekly"
              ? flexWeekly(data as WeeklyInfo)
              : flexMonthly(data as MonthlyInfo),
        );
        sentIds.push(r.id);
      } else skippedIds.push(r.id);
    } else if (r.kind === "mail_reply") {
      // One plain-text message for every reply not yet sent, however many outbox rows woke this run.
      if (!mailReplyHandled) {
        mailReplyHandled = true;
        const { data, error } = await admin.rpc("admin_line_mail_replies_claim");
        if (error) console.error("[line-admin] mail_reply", error.message);
        const replies = (data ?? []) as (MailReplyInfo & { id: number })[];
        if (replies.length > 0) {
          texts.push(textMailReplies(replies));
          mailReplyIds = replies.map((m) => m.id);
          sentIds.push(r.id);
        } else skippedIds.push(r.id);
      } else if (mailReplyIds.length > 0) sentIds.push(r.id);
      else skippedIds.push(r.id);
    } else if (r.kind === "page_stats") {
      const { data } = await admin.rpc("admin_line_page_stats");
      const ps = data as PageStatsInfo | null;
      if (ps && Array.isArray(ps.pages) && ps.pages.length > 0) {
        texts.push(flexPageStats(ps));
        sentIds.push(r.id);
      } else skippedIds.push(r.id);
    }
  }

  if (skippedIds.length > 0) {
    await admin
      .from("admin_line_outbox")
      .update({ status: "skipped", last_error: "ignored or not found" })
      .in("id", skippedIds);
  }
  if (texts.length === 0) {
    if (mailReplyIds.length > 0)
      await admin.rpc("admin_line_mail_replies_release", { _ids: mailReplyIds });
    return json({ processed: rows.length, sent: 0, skipped: skippedIds.length });
  }

  const result = await pushToGroup(token, groupId, texts);
  if (result.ok) {
    await admin
      .from("admin_line_outbox")
      .update({ status: "sent", sent_at: new Date().toISOString(), last_error: null })
      .in("id", sentIds);
    return json({ processed: rows.length, sent: texts.length, skipped: skippedIds.length });
  }

  // Back to pending (admin_line_claim stops retrying after 5 attempts). Never include the token in logs.
  console.error("[line-admin] push failed", result.error);
  if (mailReplyIds.length > 0)
    await admin.rpc("admin_line_mail_replies_release", { _ids: mailReplyIds });
  const attemptsById = new Map(rows.map((r) => [r.id, r.attempts]));
  const exhausted = sentIds.filter((id) => (attemptsById.get(id) ?? 0) >= 5);
  const retry = sentIds.filter((id) => !exhausted.includes(id));
  if (retry.length > 0)
    await admin
      .from("admin_line_outbox")
      .update({ status: "pending", last_error: result.error })
      .in("id", retry);
  if (exhausted.length > 0)
    await admin
      .from("admin_line_outbox")
      .update({ status: "failed", last_error: result.error })
      .in("id", exhausted);
  return json({ error: "push failed", status: result.status }, 502);
});
