import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bell, BellOff, Mail, Smartphone } from "lucide-react";
import KpiCard from "@/components/admin/KpiCard";
import { supabase } from "@/integrations/supabase/client";

type Stats = {
  days: number;
  members: number;
  devices: {
    total: number;
    people: number;
    ios: number;
    android: number;
    web: number;
    active_30d: number;
    new_in_period: number;
  };
  opt_outs: {
    all_off: number;
    paused_now: number;
    quiet_night_off: number;
    recommendations_off: number;
    by_topic: Record<string, number>;
  };
  email: { weekly_on: number; chat_unread_on: number };
  sent: {
    total: number;
    read: number;
    by_topic: { topic: string; sent: number; read: number }[];
  };
  queued_now: number;
};

/** English headings, Thai descriptions (owner rule 2026-11-29). */
const TOPIC: Record<string, { name: string; th: string }> = {
  chat: { name: "Chat", th: "แชท" },
  follow: { name: "New followers", th: "คนติดตามใหม่" },
  comment: { name: "Comments & replies", th: "คอมเมนต์และการตอบกลับ" },
  like: { name: "Likes", th: "ถูกใจ" },
  tag: { name: "Collaborator tags", th: "แท็กผู้ร่วมงาน" },
  hire: { name: "Hires & collabs", th: "งานจ้างและ collab" },
  recommended: { name: "Recommended work", th: "ผลงานแนะนำ" },
  rec: { name: "Recommended work", th: "ผลงานแนะนำ" },
  event: { name: "Events", th: "อีเวนต์" },
  news: { name: "News from SAMECOR", th: "ข่าวสารและข้อความทักสมาชิกใหม่" },
  account: { name: "Account & payments", th: "บัญชีและการเงิน (ปิดไม่ได้)" },
  other: { name: "Other", th: "อื่นๆ" },
};

const pct = (a: number, b: number) =>
  b > 0 ? `${Math.round((a / b) * 100)}%` : "–";

export default function NotificationStatsPanel() {
  const [days, setDays] = useState(30);
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-notification-stats", days],
    queryFn: async () => {
      const { data: s, error: e } = await (
        supabase.rpc as unknown as (
          fn: string,
          args: Record<string, unknown>,
        ) => Promise<{ data: unknown; error: Error | null }>
      )("admin_notification_stats", { _days: days });
      if (e) throw e;
      return s as Stats;
    },
  });

  return (
    <section className="mb-8 space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-medium text-admin-fg">
            Notification stats
          </h2>
          <p className="text-xs text-admin-muted">
            จำนวนเครื่องที่เปิด push คนที่ปิดแจ้งเตือน
            และอัตราการเปิดอ่านแยกตามหัวข้อ
          </p>
        </div>
        <div className="flex gap-1">
          {[7, 30, 90].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDays(d)}
              className={`rounded-sm border px-3 py-1 font-mono text-xs ${
                days === d
                  ? "border-admin-fg text-admin-fg"
                  : "border-admin-border text-admin-muted hover:text-admin-fg"
              }`}
            >
              {d}d
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <p className="text-sm text-admin-muted">
          โหลดสถิติไม่สำเร็จ: {(error as Error).message}
        </p>
      ) : isLoading || !data ? (
        <p className="text-sm text-admin-muted">กำลังโหลด…</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <KpiCard
              label="Push devices"
              value={data.devices.total}
              delta={`${data.devices.people} คน · ${pct(data.devices.people, data.members)} ของสมาชิก`}
              icon={Smartphone}
              accent
            />
            <KpiCard
              label="iPhone / Android / Web"
              value={`${data.devices.ios} / ${data.devices.android} / ${data.devices.web}`}
              delta={`ใหม่ ${data.devices.new_in_period} เครื่องใน ${data.days} วัน`}
            />
            <KpiCard
              label="Read rate"
              value={pct(data.sent.read, data.sent.total)}
              delta={`อ่านแล้ว ${data.sent.read} จาก ${data.sent.total} รายการ`}
              icon={Bell}
            />
            <KpiCard
              label="Turned off all push"
              value={data.opt_outs.all_off}
              delta={`พักไว้ตอนนี้ ${data.opt_outs.paused_now} · รออยู่ในคิว ${data.queued_now}`}
              icon={BellOff}
            />
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-sm border border-admin-border bg-admin-surface p-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-admin-muted">
                Sent & read by topic
              </p>
              <p className="mb-3 text-xs text-admin-muted">
                แจ้งเตือนที่ส่งและถูกเปิดอ่าน ใน {data.days} วัน
              </p>
              {data.sent.by_topic.length === 0 ? (
                <p className="text-sm text-admin-muted">
                  ยังไม่มีแจ้งเตือนในช่วงนี้
                </p>
              ) : (
                <table className="w-full text-sm">
                  <tbody>
                    {data.sent.by_topic.map((t) => (
                      <tr
                        key={t.topic}
                        className="border-t border-admin-border"
                      >
                        <td className="py-1.5">
                          <span className="text-admin-fg">
                            {TOPIC[t.topic]?.name ?? t.topic}
                          </span>
                          <span className="block text-[11px] text-admin-muted">
                            {TOPIC[t.topic]?.th}
                          </span>
                        </td>
                        <td className="py-1.5 text-right font-mono tabular-nums">
                          {t.sent}
                        </td>
                        <td className="w-16 py-1.5 text-right font-mono tabular-nums text-admin-muted">
                          {pct(t.read, t.sent)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="rounded-sm border border-admin-border bg-admin-surface p-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-admin-muted">
                Opt-outs
              </p>
              <p className="mb-3 text-xs text-admin-muted">
                จำนวนคนที่ปิด push แต่ละหัวข้อ และการตั้งค่าอีเมล
              </p>
              <table className="w-full text-sm">
                <tbody>
                  {Object.entries(data.opt_outs.by_topic).map(([k, v]) => (
                    <tr key={k} className="border-t border-admin-border">
                      <td className="py-1.5">
                        <span className="text-admin-fg">
                          {TOPIC[k]?.name ?? k}
                        </span>
                        <span className="block text-[11px] text-admin-muted">
                          ปิด push หัวข้อนี้
                        </span>
                      </td>
                      <td className="py-1.5 text-right font-mono tabular-nums">
                        {v}
                      </td>
                    </tr>
                  ))}
                  <tr className="border-t border-admin-border">
                    <td className="py-1.5">
                      <span className="text-admin-fg">
                        Recommended work off
                      </span>
                      <span className="block text-[11px] text-admin-muted">
                        ปิดผลงานแนะนำ
                      </span>
                    </td>
                    <td className="py-1.5 text-right font-mono tabular-nums">
                      {data.opt_outs.recommendations_off}
                    </td>
                  </tr>
                  <tr className="border-t border-admin-border">
                    <td className="py-1.5">
                      <span className="text-admin-fg">Quiet night off</span>
                      <span className="block text-[11px] text-admin-muted">
                        ให้เด้งตอนกลางคืนได้
                      </span>
                    </td>
                    <td className="py-1.5 text-right font-mono tabular-nums">
                      {data.opt_outs.quiet_night_off}
                    </td>
                  </tr>
                  <tr className="border-t border-admin-border">
                    <td className="py-1.5">
                      <span className="inline-flex items-center gap-1.5 text-admin-fg">
                        <Mail className="h-3.5 w-3.5" aria-hidden /> Weekly
                        email on
                      </span>
                      <span className="block text-[11px] text-admin-muted">
                        รับอีเมลสรุปรายสัปดาห์
                      </span>
                    </td>
                    <td className="py-1.5 text-right font-mono tabular-nums">
                      {data.email.weekly_on}{" "}
                      <span className="text-admin-muted">/ {data.members}</span>
                    </td>
                  </tr>
                  <tr className="border-t border-admin-border">
                    <td className="py-1.5">
                      <span className="text-admin-fg">
                        Unread chat email on
                      </span>
                      <span className="block text-[11px] text-admin-muted">
                        รับอีเมลเมื่อแชทค้างอ่าน 24 ชม.
                      </span>
                    </td>
                    <td className="py-1.5 text-right font-mono tabular-nums">
                      {data.email.chat_unread_on}{" "}
                      <span className="text-admin-muted">/ {data.members}</span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
