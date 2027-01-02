// Autopilot of the marketplace preview: sends what waits in mkt_preview.outbox (LINE to the admin group, receipts and notices by mail)
// translates chat messages that wait in mkt_preview.translations, and asks the database what the day brings (reminders, reports, tax dates). Woken by the database itself and every
// ten minutes by pg_cron. Safe to call at any time: it takes no input and each thing goes out once.
// Buttons, words and slips from LINE come in through line-admin-webhook.
import { lineFor, type Msg } from "../_shared/market-line.ts";
import { withMarket } from "../_shared/market-db.ts";
import {
  documentMail,
  type MarketDoc,
  type MarketNotice,
  noticeMail,
} from "../_shared/market-mail.ts";
import { translateWaiting } from "../_shared/market-translate.ts";
import { sendResendEmail } from "../_shared/resend-send.ts";

const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
type Job = { id: string; kind: string; data: Record<string, unknown> };

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ ok: true });
  try {
    const sent = await withMarket(async (ask) => {
      // First, because somebody is looking at the conversation right now.
      const translated = await translateWaiting(ask);
      // While a payment is open the website asks Stripe first, so nothing paid in time runs out here.
      const [{ open }] = await ask(
        "select exists (select 1 from checkouts where intent_open) as open",
      );
      if (!open) await ask("select tick()");
      await ask("select remind()");
      const done = (ids: string[], error = "") =>
        ids.length
          ? ask("select outbox_done($1::text::bigint[], $2::text)", [`{${ids}}`, error])
          : null;
      const count = { line: 0, mail: 0, translated };

      const token = Deno.env.get("LINE_SAMECOR_ADMIN_ACCESS_TOKEN");
      const group = Deno.env.get("LINE_SAMECOR_ADMIN_GROUP_ID");
      if (token && group) {
        const jobs = (await ask(
          "select id::text, kind, data from outbox_take('line', 5) order by id",
        )) as Job[];
        const cards: Msg[] = [];
        const ids: string[] = [];
        for (const j of jobs) {
          const c = await lineFor(ask, j.kind, j.data);
          if (c) {
            cards.push(c);
            ids.push(j.id);
          } else await done([j.id]);
        }
        if (cards.length) {
          const res = await fetch("https://api.line.me/v2/bot/message/push", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
            body: JSON.stringify({ to: group, messages: cards }),
          });
          const error = res.ok ? "" : `LINE ${res.status} ${(await res.text()).slice(0, 200)}`;
          if (error) console.error("[market-bot]", error);
          else count.line = cards.length;
          await done(ids, error);
        }
      }

      const [{ mail_to, site }] = await ask("select mail_to, site from platform");
      for (const j of (await ask(
        "select id::text, kind, data from outbox_take('mail', 5) order by id",
      )) as Job[]) {
        const id = String(j.data.id);
        const [d] =
          j.kind === "notice"
            ? await ask(
                "select n.*, p.name, p.lang, o.status order_status, o.digital from notices n join people p on p.id = n.user_id left join orders o on o.id = n.order_id where n.id = $1::text::bigint",
                [id],
              )
            : await ask("select * from documents where id = $1::text::uuid", [id]);
        // Gone since, or a message that was read in the meantime.
        if (!d || (j.kind === "notice" && d.topic === "chat" && d.read)) {
          await done([j.id]);
          continue;
        }
        const m =
          j.kind === "notice"
            ? noticeMail(d as unknown as MarketNotice, site)
            : documentMail(d as unknown as MarketDoc, site);
        const r = await sendResendEmail({
          to: mail_to,
          from: "SAMECOR <noreply@samecor.com>",
          ...m,
          idempotencyKey: `market-${j.kind === "notice" ? `job-${j.id}` : `doc-${d.id}`}`,
        });
        if (r.ok) count.mail++;
        else console.error("[market-bot] mail", r.message);
        await done([j.id], r.ok ? "" : r.message);
      }
      return count;
    });
    return json({ ok: true, ...sent });
  } catch (e) {
    console.error("[market-bot]", e instanceof Error ? e.message : e);
    return json({ error: "failed" }, 500);
  }
});
