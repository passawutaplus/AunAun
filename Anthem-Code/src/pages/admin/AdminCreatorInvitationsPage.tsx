import { useMemo, useState } from "react";
import { adminInviteBase } from "@/lib/creatorInviteAdminDemo";
import { Link, useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { th } from "date-fns/locale";
import { Mail, Plus, Send } from "lucide-react";
import { toast } from "sonner";
import SectionHeader from "@/components/admin/SectionHeader";
import DataTable, { type Column } from "@/components/admin/DataTable";
import StatusPill from "@/components/admin/StatusPill";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  useAdminInviteAction,
  useAdminInvites,
  type AdminInviteRow,
} from "@/hooks/useCreatorInvites";
import {
  INVITE_STATUS_LABEL,
  INVITE_TABS,
  inviteStatusTone,
  type InviteTab,
} from "@/lib/creatorInviteAdmin";
import { cn } from "@/lib/utils";

const SKIP_REASON: Record<string, string> = {
  no_email: "ไม่มีอีเมล (ส่งทาง DM)",
  unsubscribed: "หยุดรับอีเมลแล้ว",
  inactive: "หมดอายุ/ยกเลิก/ปิดแล้ว",
  not_waiting: "ตอบรับแล้ว ไม่ต้องเตือน",
  already_queued: "อยู่ในคิวแล้ว",
  not_found: "ไม่พบ",
};

export default function AdminCreatorInvitationsPage() {
  const navigate = useNavigate();
  const { data = [], isLoading } = useAdminInvites();
  const funnel = useMemo(
    () => (isLoading ? undefined : inviteFunnel(data)),
    [data, isLoading],
  );
  const action = useAdminInviteAction();
  const [tab, setTab] = useState<InviteTab>("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const counts = useMemo(() => {
    const m = new Map<InviteTab, number>();
    for (const t of INVITE_TABS)
      m.set(
        t.id,
        t.statuses
          ? data.filter((r) => t.statuses!.includes(r.status)).length
          : data.length,
      );
    return m;
  }, [data]);
  const rows = useMemo(() => {
    const def = INVITE_TABS.find((t) => t.id === tab);
    return def?.statuses
      ? data.filter((r) => def.statuses!.includes(r.status))
      : data;
  }, [data, tab]);

  const toggle = (id: string, on: boolean) =>
    setSelected((s) => {
      const n = new Set(s);
      if (on) n.add(id);
      else n.delete(id);
      return n;
    });
  const allOn = rows.length > 0 && rows.every((r) => selected.has(r.id));

  async function bulk(kind: "send" | "remind") {
    const ids = [...selected];
    if (!ids.length) return;
    const res = (await action.mutateAsync({ action: kind, ids })) as {
      queued: number;
      skipped: { id: string; reason: string }[];
      mail?: { sent: number; deferred: number } | null;
    };
    const names = new Map(data.map((r) => [r.id, r.display_name]));
    const skipped = res.skipped.map(
      (s) => `${names.get(s.id) ?? s.id}: ${SKIP_REASON[s.reason] ?? s.reason}`,
    );
    toast.success(
      `${kind === "send" ? "ส่งคำเชิญ" : "ส่งเตือน"} ${res.queued} ฉบับ${res.mail?.deferred ? ` · ${res.mail.deferred} ฉบับรอรอบถัดไป (จำกัด 50/ชม.)` : ""}`,
      skipped.length
        ? { description: `ข้าม: ${skipped.join(" · ")}` }
        : undefined,
    );
    setSelected(new Set());
  }

  const columns: Column<AdminInviteRow>[] = [
    {
      key: "sel",
      header: "",
      className: "w-10",
      render: (r) => (
        <span onClick={(e) => e.stopPropagation()}>
          <Checkbox
            checked={selected.has(r.id)}
            onCheckedChange={(v) => toggle(r.id, v === true)}
            aria-label={`เลือก ${r.display_name}`}
          />
        </span>
      ),
    },
    {
      key: "creator",
      header: "Creator",
      render: (r) => (
        <div className="min-w-0">
          <p className="font-medium text-admin-fg">{r.display_name}</p>
          <p className="text-[11px] text-admin-muted">
            {[
              r.country,
              r.language.toUpperCase(),
              r.send_mode === "manual_dm" ? "DM" : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
      ),
    },
    {
      key: "disc",
      header: "สาขา",
      render: (r) => <span className="text-xs">{r.discipline ?? "—"}</span>,
    },
    {
      key: "contact",
      header: "Email / handle",
      render: (r) => (
        <span className="break-all text-xs text-admin-muted">
          {r.contact_email ?? r.social_handle}
          {r.unsubscribed ? " · หยุดรับอีเมล" : ""}
        </span>
      ),
    },
    {
      key: "status",
      header: "สถานะ",
      render: (r) => (
        <span className="flex flex-wrap items-center gap-1">
          <StatusPill
            status={INVITE_STATUS_LABEL[r.status]}
            tone={inviteStatusTone(r.status)}
          />
          {r.status === "preparing" && r.review_sent_at ? (
            <StatusPill status="Review sent" tone="muted" />
          ) : null}
        </span>
      ),
    },
    {
      key: "updated",
      header: "อัปเดต",
      render: (r) => (
        <span className="text-xs text-admin-muted">
          {format(new Date(r.updated_at), "d MMM HH:mm", { locale: th })}
        </span>
      ),
    },
  ];

  const waiting = data.filter((r) => r.status === "submitted").length;
  const changes = data.filter((r) => r.status === "needs_changes").length;

  return (
    <div>
      <SectionHeader
        eyebrow="growth"
        title="Creator invitations"
        description={`${data.length} คำเชิญ · ${waiting} รอทีมทำ Draft · ${changes} รอแก้`}
        actions={
          <Button asChild size="sm">
            <Link to={`${adminInviteBase()}/new`}>
              <Plus className="mr-1.5 h-4 w-4" aria-hidden /> สร้างคำเชิญ
            </Link>
          </Button>
        }
      />
      <InviteFunnel funnel={funnel} />
      <div
        className="mb-3 flex flex-wrap gap-2"
        role="tablist"
        aria-label="สถานะ"
      >
        {INVITE_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              "rounded-sm border px-3 py-1.5 text-xs font-medium",
              tab === t.id
                ? "border-admin-fg bg-admin-fg text-admin-bg"
                : "border-admin-border text-admin-fg hover:bg-admin-hover",
            )}
          >
            {t.label}{" "}
            <span className="opacity-70">{counts.get(t.id) ?? 0}</span>
          </button>
        ))}
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-sm border border-admin-border bg-admin-surface px-3 py-2 text-xs">
        <label className="flex items-center gap-2">
          <Checkbox
            checked={allOn}
            onCheckedChange={(v) =>
              setSelected(
                v === true ? new Set(rows.map((r) => r.id)) : new Set(),
              )
            }
            aria-label="เลือกทั้งหมดในแท็บนี้"
          />
          {selected.size
            ? `เลือก ${selected.size} คน`
            : "เลือกหลายคนเพื่อส่งพร้อมกัน"}
        </label>
        <div className="ml-auto flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={!selected.size || action.isPending}
            onClick={() => void bulk("send")}
          >
            <Send className="mr-1.5 h-3.5 w-3.5" aria-hidden /> ส่งอีเมลคำเชิญ
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!selected.size || action.isPending}
            onClick={() => void bulk("remind")}
          >
            <Mail className="mr-1.5 h-3.5 w-3.5" aria-hidden /> ส่งเตือน
          </Button>
        </div>
      </div>
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        loading={isLoading}
        empty={
          data.length
            ? "ไม่มีคำเชิญในแท็บนี้"
            : "ยังไม่มีคำเชิญ — กด “สร้างคำเชิญ”"
        }
        onRowClick={(r) => navigate(`${adminInviteBase()}/${r.id}`)}
      />
      <p className="mt-3 text-[11px] text-admin-muted">
        อีเมลคำเชิญ/เตือนส่งไม่เกิน 50 ฉบับต่อชั่วโมง
        ที่เหลือส่งรอบถัดไปอัตโนมัติ · คนที่มีแค่ handle จะถูกข้าม (ส่งเองทาง DM
        จากหน้ารายละเอียด)
      </p>
    </div>
  );
}

interface InviteFunnelCounts {
  sent: number;
  clicked: number;
  started: number;
  submitted: number;
  published: number;
  declined: number;
  unsubscribed: number;
}

const AFTER_SUBMIT = [
  "submitted",
  "preparing",
  "needs_changes",
  "approved",
  "published",
];

/** Each sent invitation counts at every stage its status has reached. */
function inviteFunnel(rows: AdminInviteRow[]): InviteFunnelCounts {
  const sent = rows.filter((r) => r.sent_at);
  const reached = (statuses: string[]) =>
    sent.filter((r) => statuses.includes(r.status)).length;
  return {
    sent: sent.length,
    clicked: reached(["opened", "started", ...AFTER_SUBMIT]),
    started: reached(["started", ...AFTER_SUBMIT]),
    submitted: reached(AFTER_SUBMIT),
    published: reached(["published"]),
    declined: reached(["declined"]),
    unsubscribed: sent.filter((r) => r.unsubscribed).length,
  };
}

const FUNNEL_STEPS: {
  key: keyof InviteFunnelCounts;
  label: string;
  hint: string;
}[] = [
  { key: "sent", label: "ส่งแล้ว", hint: "อีเมลหรือ DM" },
  { key: "clicked", label: "กดลิงก์", hint: "เปิดหน้าคำเชิญ" },
  { key: "started", label: "เริ่มกรอก", hint: "เลือกทางและเริ่มกรอก" },
  { key: "submitted", label: "ส่งงาน", hint: "ส่งผลงานเข้ามา" },
  { key: "published", label: "เผยแพร่", hint: "โปรไฟล์ออนไลน์" },
];

const pct = (n: number, of: number) =>
  of > 0 ? `${Math.round((n / of) * 100)}%` : "—";

/** Step-by-step conversion: share of all sent, and share of the step before. */
function InviteFunnel({ funnel }: { funnel: InviteFunnelCounts | undefined }) {
  const sent = funnel?.sent ?? 0;
  return (
    <div className="mb-5 rounded-sm border border-admin-border bg-admin-surface p-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {FUNNEL_STEPS.map((step, i) => {
          const n = funnel?.[step.key] ?? 0;
          const prev = i > 0 ? (funnel?.[FUNNEL_STEPS[i - 1].key] ?? 0) : sent;
          return (
            <div key={step.key} className="min-w-0">
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-admin-muted">
                {step.label}
              </p>
              <p className="mt-1 text-2xl font-semibold text-admin-fg">
                {funnel ? n : "…"}
                {i > 0 ? (
                  <span className="ml-2 text-sm font-normal text-admin-muted">
                    {pct(n, sent)}
                  </span>
                ) : null}
              </p>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-admin-border">
                <div
                  className="h-full bg-admin-fg"
                  style={{
                    width: sent ? `${Math.max(2, (n / sent) * 100)}%` : "0%",
                  }}
                />
              </div>
              <p className="mt-1.5 text-[11px] text-admin-muted">
                {i > 0 ? `${pct(n, prev)} จากขั้นก่อน · ` : ""}
                {step.hint}
              </p>
            </div>
          );
        })}
      </div>
      {funnel && (funnel.declined || funnel.unsubscribed) ? (
        <p className="mt-3 border-t border-admin-border pt-2 text-[11px] text-admin-muted">
          ปฏิเสธ {funnel.declined} · หยุดรับอีเมล {funnel.unsubscribed}
        </p>
      ) : null}
    </div>
  );
}
