import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import SectionHeader from "@/components/admin/SectionHeader";
import DataTable, { Column } from "@/components/admin/DataTable";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Star, Download } from "lucide-react";
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
} from "recharts";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { toCsv, downloadCsv } from "@/lib/csv";
import FeedbackKindBadge from "@/components/feedback/FeedbackKindBadge";
import FeedbackScreenshotThumb from "@/components/feedback/FeedbackScreenshotThumb";
import { FEEDBACK_KINDS, feedbackKindLabel } from "@/lib/feedbackTicket";
import AdminReleaseNotesPanel from "@/components/admin/AdminReleaseNotesPanel";
import { cn } from "@/lib/utils";

const isRatingOnly = (kind: string | null) => !kind || kind === "rating";

function FilterChips({
  options,
  value,
  onChange,
}: {
  options: { id: string; label: string; count?: number }[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          onClick={() => onChange(o.id)}
          className={cn(
            "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
            value === o.id
              ? "border-foreground bg-foreground text-background"
              : "border-admin-border bg-admin-surface text-admin-muted hover:text-foreground",
          )}
        >
          {o.label}
          {o.count != null ? <span className="ml-1 opacity-70">{o.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

export type FeedbackRow = {
  id: string;
  user_id: string;
  feature: string;
  route: string;
  rating: number | null;
  message: string;
  status: string;
  admin_note: string;
  project_id: string | null;
  user_agent: string;
  viewport: string;
  created_at: string;
  kind: string | null;
  ticket_number: string | null;
  screenshot_path: string;
  annotation_json?: unknown;
  diagnostics?: { build?: string; viewport?: string; errors?: { at: string; text: string }[] } | null;
};

type UxResearchRow = {
  id: string;
  reviewer_name: string;
  persona: string;
  devices: string[];
  tasks_done: string[];
  sections_done: string[];
  scores: Record<string, number>;
  answers: Record<string, string>;
  viewport: string | null;
  created_at: string;
};

const RANGES = [
  { key: "7d", label: "7 วัน", days: 7 },
  { key: "30d", label: "30 วัน", days: 30 },
  { key: "90d", label: "90 วัน", days: 90 },
];

const STATUSES = ["all", "new", "reviewing", "adopted", "resolved", "dismissed"] as const;
const STATUS_LABEL: Record<string, string> = {
  all: "ทุกสถานะ",
  new: "ใหม่",
  reviewing: "กำลังดู",
  adopted: "นำไปใช้",
  resolved: "แก้แล้ว",
  dismissed: "ปิด",
};

/** One ticket in full (owner 2027-01-01: on a phone the message was cut and could not be opened). */
function FeedbackDetail({
  row,
  onClose,
  onStatus,
  onNote,
  onDelete,
}: {
  row: FeedbackRow | null;
  onClose: () => void;
  onStatus: (id: string, status: string) => void;
  onNote: (id: string, note: string) => void;
  onDelete: (id: string) => void;
}) {
  const d = row?.diagnostics;
  const errors = d?.errors ?? [];
  return (
    <Sheet open={!!row} onOpenChange={(o) => (o ? null : onClose())}>
      <SheetContent side="right" className="admin-theme w-full sm:max-w-md overflow-y-auto border-admin-border bg-admin-surface">
        {row ? (
          <div className="space-y-4 pr-2">
            <SheetTitle className="flex items-center gap-2 text-base">
              <span className="font-mono">{row.ticket_number || "ฟีดแบ็ก"}</span>
              <FeedbackKindBadge kind={row.kind} />
            </SheetTitle>
            <p className="font-mono text-xs text-admin-muted">
              {row.created_at.slice(0, 16).replace("T", " ")} · {row.feature} · {row.route}
              {row.rating != null ? ` · ${row.rating}★` : ""}
            </p>
            <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{row.message || "—"}</p>
            {row.screenshot_path ? (
              <div>
                <p className="mb-1 text-xs text-admin-muted">แคปหน้าจอ</p>
                <FeedbackScreenshotThumb stored={row.screenshot_path} annotationJson={row.annotation_json} />
              </div>
            ) : null}
            <div className="rounded-md border border-admin-border p-2 font-mono text-[11px] text-admin-muted break-words">
              <p>build {d?.build ?? "—"} · {d?.viewport || row.viewport || "—"}</p>
              <p className="mt-1">{row.user_agent || "—"}</p>
              {errors.map((e) => (
                <p key={`${e.at}-${e.text}`} className="mt-1 text-red-600">
                  {e.at} {e.text}
                </p>
              ))}
            </div>
            <label className="block text-xs text-admin-muted">
              สถานะ
              <select
                value={row.status}
                onChange={(e) => onStatus(row.id, e.target.value)}
                className="mt-1 block w-full rounded border border-border bg-background px-2 py-1.5 text-sm text-foreground"
              >
                {["new", "reviewing", "adopted", "resolved", "dismissed"].map((st) => (
                  <option key={st} value={st}>{STATUS_LABEL[st] ?? st}</option>
                ))}
              </select>
            </label>
            <label className="block text-xs text-admin-muted">
              ตอบผู้ใช้ (ส่งไปพร้อมแจ้งเตือนเมื่อกดนอกช่อง)
              <textarea
                key={`${row.id}-${row.admin_note}`}
                defaultValue={row.admin_note ?? ""}
                maxLength={300}
                rows={3}
                onBlur={(e) => {
                  const next = e.target.value.trim();
                  if (next !== (row.admin_note ?? "")) onNote(row.id, next);
                }}
                className="mt-1 block w-full rounded border border-border bg-background px-2 py-1.5 text-sm text-foreground"
              />
            </label>
            <Button size="sm" variant="ghost" className="text-destructive" onClick={() => onDelete(row.id)}>
              ลบฟีดแบ็กนี้
            </Button>
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

export default function AdminFeedbackPage() {
  const qc = useQueryClient();
  const [mainTab, setMainTab] = useState("in-app");
  const [rangeKey, setRangeKey] = useState("30d");
  const [status, setStatus] = useState<(typeof STATUSES)[number]>("all");
  const [feature, setFeature] = useState<string>("all");
  const [kind, setKind] = useState<string>("all");
  const [openId, setOpenId] = useState<string | null>(null);

  const days = RANGES.find((r) => r.key === rangeKey)?.days ?? 30;

  const { data: uxRows = [], isLoading: uxLoading } = useQuery({
    queryKey: ["admin", "ux-research", rangeKey],
    enabled: mainTab === "ux-research",
    queryFn: async () => {
      const since = new Date(Date.now() - days * 86400000).toISOString();
      const { data, error } = await supabase
        .from("ux_research_submissions" as never)
        .select("id, reviewer_name, persona, devices, tasks_done, sections_done, scores, answers, viewport, created_at")
        .gte("created_at", since)
        .order("created_at", { ascending: false })
        .limit(500);
      if (error) throw error;
      return (data ?? []) as unknown as UxResearchRow[];
    },
  });

  const uxCols: Column<UxResearchRow>[] = [
    { key: "created_at", header: "วันที่", render: (r) => r.created_at.slice(0, 16).replace("T", " ") },
    { key: "reviewer_name", header: "ชื่อ", render: (r) => r.reviewer_name },
    { key: "persona", header: "Persona", render: (r) => r.persona },
    {
      key: "overall",
      header: "Overall",
      render: (r) => (r.scores?.overall != null ? String(r.scores.overall) : "—"),
    },
    {
      key: "tasks",
      header: "Tasks",
      render: (r) => r.tasks_done?.join(", ") || "—",
    },
    {
      key: "devices",
      header: "Devices",
      render: (r) => r.devices?.join(", ") || "—",
    },
  ];

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["admin", "feedback", rangeKey],
    queryFn: async () => {
      const since = new Date(Date.now() - days * 86400000).toISOString();
      const { data, error } = await supabase
        .from("app_feedback" as never)
        .select("*")
        .gte("created_at", since)
        .order("created_at", { ascending: false })
        .limit(1000);
      if (error) throw error;
      return (data ?? []) as unknown as FeedbackRow[];
    },
  });

  const filtered = useMemo(() => {
    return rows.filter(
      (r) =>
        (status === "all" || r.status === status) &&
        (feature === "all" || r.feature === feature) &&
        (kind === "all" || (kind === "rating" ? isRatingOnly(r.kind) : r.kind === kind)),
    );
  }, [rows, status, feature, kind]);

  // Chip counts: each dimension counts within the other active filters
  const kindCounts = useMemo(() => {
    const m: Record<string, number> = { all: 0 };
    for (const r of rows) {
      if ((status !== "all" && r.status !== status) || (feature !== "all" && r.feature !== feature)) continue;
      m.all += 1;
      const k = isRatingOnly(r.kind) ? "rating" : (r.kind as string);
      m[k] = (m[k] ?? 0) + 1;
    }
    return m;
  }, [rows, status, feature]);

  const statusCounts = useMemo(() => {
    const m: Record<string, number> = { all: 0 };
    for (const r of rows) {
      if (feature !== "all" && r.feature !== feature) continue;
      if (kind !== "all" && (kind === "rating" ? !isRatingOnly(r.kind) : r.kind !== kind)) continue;
      m.all += 1;
      m[r.status] = (m[r.status] ?? 0) + 1;
    }
    return m;
  }, [rows, feature, kind]);

  const features = useMemo(() => Array.from(new Set(rows.map((r) => r.feature))).sort(), [rows]);

  const dailySeries = useMemo(() => {
    const byDay = new Map<string, { day: string; count: number; sum: number; rated: number }>();
    filtered.forEach((r) => {
      const d = r.created_at.slice(0, 10);
      const cur = byDay.get(d) ?? { day: d, count: 0, sum: 0, rated: 0 };
      cur.count += 1;
      if (r.rating != null) {
        cur.sum += r.rating;
        cur.rated += 1;
      }
      byDay.set(d, cur);
    });
    return Array.from(byDay.values())
      .sort((a, b) => a.day.localeCompare(b.day))
      .map((d) => ({ day: d.day.slice(5), count: d.count, avg: d.rated ? +(d.sum / d.rated).toFixed(2) : 0 }));
  }, [filtered]);

  const stats = useMemo(() => {
    if (filtered.length === 0) return { avg: 0, responded: 0, tickets: 0 };
    const rated = filtered.filter((r) => r.rating != null);
    const sum = rated.reduce((s, r) => s + (r.rating ?? 0), 0);
    const responded = filtered.filter((r) => r.admin_note || r.status === "resolved").length;
    return {
      avg: rated.length ? sum / rated.length : 0,
      responded: (responded / filtered.length) * 100,
      tickets: filtered.filter((r) => r.kind).length,
    };
  }, [filtered]);

  const update = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Record<string, unknown> }) => {
      const { error } = await supabase.from("app_feedback" as never).update(patch as never).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "feedback"] });
      toast.success("อัปเดตแล้ว");
    },
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("app_feedback" as never).delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "feedback"] });
      toast.success("ลบแล้ว");
    },
  });

  const exportCsv = () => {
    const csv = toCsv(
      filtered.map((r) => ({
        ticket_number: r.ticket_number ?? "",
        kind: r.kind ?? "",
        created_at: r.created_at,
        rating: r.rating ?? "",
        feature: r.feature,
        route: r.route,
        status: r.status,
        message: r.message,
        screenshot_path: r.screenshot_path ?? "",
        admin_note: r.admin_note,
        project_id: r.project_id ?? "",
        user_id: r.user_id,
      }))
    );
    downloadCsv(`feedback-${rangeKey}-${new Date().toISOString().slice(0, 10)}.csv`, csv);
  };

  const cols: Column<FeedbackRow>[] = [
    {
      key: "ticket",
      header: "ตั๋ว",
      render: (r) => <span className="font-mono text-xs font-semibold">{r.ticket_number || "—"}</span>,
    },
    {
      key: "kind",
      header: "แท็ก",
      render: (r) => <FeedbackKindBadge kind={r.kind} />,
    },
    {
      key: "at",
      header: "เวลา",
      render: (r) => <span className="font-mono text-xs">{r.created_at.slice(0, 16).replace("T", " ")}</span>,
    },
    {
      key: "rating",
      header: "★",
      render: (r) =>
        r.rating != null ? (
          <span className="flex items-center gap-1 font-semibold">
            {r.rating}<Star className="w-3 h-3 fill-primary text-primary" />
          </span>
        ) : (
          <span className="text-xs text-admin-muted">—</span>
        ),
    },
    { key: "feature", header: "ฟีเจอร์", render: (r) => <span className="text-xs">{r.feature}</span> },
    { key: "route", header: "Route", render: (r) => <span className="font-mono text-[10px]">{r.route}</span> },
    { key: "msg", header: "ข้อความ", render: (r) => <span className="text-xs line-clamp-2 max-w-sm">{r.message || "—"}</span> },
    {
      key: "shot",
      header: "แคป",
      render: (r) => (
        <FeedbackScreenshotThumb stored={r.screenshot_path} annotationJson={r.annotation_json} />
      ),
    },
    {
      key: "diag",
      header: "เครื่อง",
      render: (r) => {
        const d = r.diagnostics;
        const errors = d?.errors ?? [];
        return (
          <span
            className="font-mono text-[10px] text-admin-muted"
            title={[r.user_agent, ...errors.map((e) => `${e.at}  ${e.text}`)].filter(Boolean).join("\n")}
          >
            {d?.build ?? "—"} · {d?.viewport || r.viewport || "—"}
            {errors.length ? <span className="ml-1 text-red-600">{errors.length} err</span> : null}
          </span>
        );
      },
    },
    {
      key: "note",
      header: "ตอบผู้ใช้",
      render: (r) => (
        <input
          key={`${r.id}-${r.admin_note}`}
          onClick={(e) => e.stopPropagation()}
          defaultValue={r.admin_note ?? ""}
          placeholder="โน้ตถึงผู้ส่ง (ส่งไปพร้อมแจ้งเตือน)"
          maxLength={300}
          onBlur={(e) => {
            const next = e.target.value.trim();
            if (next !== (r.admin_note ?? "")) update.mutate({ id: r.id, patch: { admin_note: next } });
          }}
          className="w-44 rounded border border-border bg-background px-1.5 py-0.5 text-xs"
        />
      ),
    },
    {
      key: "status",
      header: "สถานะ",
      render: (r) => (
        <select
          value={r.status}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => update.mutate({ id: r.id, patch: { status: e.target.value } })}
          className="text-xs bg-background border border-border rounded px-1.5 py-0.5"
        >
          {["new", "reviewing", "adopted", "resolved", "dismissed"].map((s) => (
            <option key={s} value={s}>{STATUS_LABEL[s] ?? s}</option>
          ))}
        </select>
      ),
    },
    {
      key: "actions",
      header: "",
      render: (r) => (
        <Button
          size="sm"
          variant="ghost"
          className="text-destructive"
          onClick={(e) => {
            e.stopPropagation();
            remove.mutate(r.id);
          }}
        >
          ลบ
        </Button>
      ),
    },
  ];

  return (
    <div>
      <SectionHeader
        eyebrow="voice of user"
        title="ฟีดแบ็กผู้ใช้"
        description="ตั๋วจากปุ่มฟีดแบ็ก คะแนนในแอป และ changelog — เปลี่ยนสถานะแล้วผู้ส่งได้รับแจ้งเตือน"
      />

      <Tabs value={mainTab} onValueChange={setMainTab}>
        <TabsList className="bg-admin-surface border border-admin-border mb-4">
          <TabsTrigger value="in-app">ฟีดแบ็กในแอป</TabsTrigger>
          <TabsTrigger value="ux-research">UX Research</TabsTrigger>
          <TabsTrigger value="changelog">Changelog</TabsTrigger>
        </TabsList>

        <TabsContent value="in-app" className="space-y-0">
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <Tabs value={rangeKey} onValueChange={setRangeKey}>
          <TabsList>
            {RANGES.map((r) => <TabsTrigger key={r.key} value={r.key}>{r.label}</TabsTrigger>)}
          </TabsList>
        </Tabs>
        <select
          value={feature}
          onChange={(e) => setFeature(e.target.value)}
          className="text-xs bg-background border border-border rounded px-2 py-1.5"
        >
          <option value="all">ทุกฟีเจอร์</option>
          {features.map((f) => <option key={f} value={f}>{f}</option>)}
        </select>
        <Button size="sm" variant="outline" onClick={exportCsv} className="ml-auto">
          <Download className="w-3.5 h-3.5 mr-1" /> Export CSV
        </Button>
      </div>

      <div className="mb-4 space-y-2">
        <FilterChips
          value={kind}
          onChange={setKind}
          options={[
            { id: "all", label: "ทุกแท็ก", count: kindCounts.all ?? 0 },
            ...FEEDBACK_KINDS.filter((k) => k !== "rating").map((k) => ({
              id: k,
              label: feedbackKindLabel(k),
              count: kindCounts[k] ?? 0,
            })),
            { id: "rating", label: "คะแนน", count: kindCounts.rating ?? 0 },
          ]}
        />
        <FilterChips
          value={status}
          onChange={(id) => setStatus(id as typeof status)}
          options={STATUSES.map((s) => ({ id: s, label: STATUS_LABEL[s], count: statusCounts[s] ?? 0 }))}
        />
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        <div className="rounded-lg border border-admin-border bg-admin-surface p-3">
          <p className="text-[10px] font-mono uppercase tracking-wider text-admin-muted">รวม</p>
          <p className="text-2xl font-medium mt-1">{filtered.length}</p>
        </div>
        <div className="rounded-lg border border-admin-border bg-admin-surface p-3">
          <p className="text-[10px] font-mono uppercase tracking-wider text-admin-muted">ตั๋ว</p>
          <p className="text-2xl font-medium mt-1">{stats.tickets}</p>
        </div>
        <div className="rounded-lg border border-admin-border bg-admin-surface p-3">
          <p className="text-[10px] font-mono uppercase tracking-wider text-admin-muted">เฉลี่ย</p>
          <p className="text-2xl font-medium mt-1 flex items-center gap-1">
            {stats.avg.toFixed(2)}<Star className="w-4 h-4 fill-primary text-primary" />
          </p>
        </div>
        <div className="rounded-lg border border-admin-border bg-admin-surface p-3">
          <p className="text-[10px] font-mono uppercase tracking-wider text-admin-muted">ตอบกลับ</p>
          <p className="text-2xl font-medium mt-1">{stats.responded.toFixed(0)}%</p>
        </div>
      </div>

      {/* Owner 2027-01-01: the charts were too busy. The 4 numbers stay; a computer also gets the daily line.
          By tag and by feature are the counts on the filter chips above. */}
      <div className="hidden lg:block rounded-lg border border-admin-border bg-admin-surface p-3 h-56 mb-4">
        <p className="text-xs font-mono uppercase tracking-wider text-admin-muted mb-2">รายวัน</p>
        <ResponsiveContainer width="100%" height="88%">
          <LineChart data={dailySeries}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
            <XAxis dataKey="day" stroke="hsl(var(--muted-foreground))" tick={{ fontSize: 10 }} />
            <YAxis stroke="hsl(var(--muted-foreground))" tick={{ fontSize: 10 }} allowDecimals={false} />
            <Tooltip contentStyle={{ background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))" }} />
            <Line type="monotone" dataKey="count" stroke="hsl(var(--primary))" strokeWidth={2} dot={false} name="จำนวน" />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Phones: one card per ticket; a tap opens the whole of it. */}
      <div className="md:hidden space-y-2">
        {isLoading ? (
          <p className="text-sm text-admin-muted py-6 text-center">กำลังโหลด…</p>
        ) : filtered.length === 0 ? (
          <p className="text-sm text-admin-muted py-6 text-center">ยังไม่มีฟีดแบ็กในช่วงนี้</p>
        ) : (
          filtered.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setOpenId(r.id)}
              className="w-full text-left rounded-lg border border-admin-border bg-admin-surface p-3"
            >
              <span className="flex items-center gap-2">
                <span className="font-mono text-xs font-semibold">{r.ticket_number || "—"}</span>
                <FeedbackKindBadge kind={r.kind} />
                <span className="ml-auto text-[11px] text-admin-muted">{STATUS_LABEL[r.status] ?? r.status}</span>
              </span>
              <span className="mt-1.5 block text-sm line-clamp-2">{r.message || "—"}</span>
              <span className="mt-1 block font-mono text-[10px] text-admin-muted">
                {r.created_at.slice(0, 16).replace("T", " ")} · {r.feature}
              </span>
            </button>
          ))
        )}
      </div>

      <div className="hidden md:block">
        <DataTable columns={cols} rows={filtered} loading={isLoading} rowKey={(r) => r.id} empty="ยังไม่มีฟีดแบ็กในช่วงนี้" onRowClick={(r) => setOpenId(r.id)} />
      </div>
      <FeedbackDetail
        row={filtered.find((r) => r.id === openId) ?? rows.find((r) => r.id === openId) ?? null}
        onClose={() => setOpenId(null)}
        onStatus={(id, next) => update.mutate({ id, patch: { status: next } })}
        onNote={(id, next) => update.mutate({ id, patch: { admin_note: next } })}
        onDelete={(id) => {
          remove.mutate(id);
          setOpenId(null);
        }}
      />
        </TabsContent>

        <TabsContent value="changelog">
          <AdminReleaseNotesPanel feedback={rows} />
        </TabsContent>

        <TabsContent value="ux-research">
          <div className="flex items-center justify-between mb-4">
            <p className="text-xs text-admin-muted">
              ผลจากฟอร์มสาธารณะ <code className="text-[10px]">/research/feedback</code> — {uxRows.length} รายการ ({days}d)
            </p>
            <Button
              size="sm"
              variant="outline"
              disabled={!uxRows.length}
              onClick={() => {
                const csv = toCsv(
                  uxRows.map((r) => ({
                    created_at: r.created_at,
                    reviewer_name: r.reviewer_name,
                    persona: r.persona,
                    devices: r.devices?.join("; "),
                    tasks_done: r.tasks_done?.join("; "),
                    sections_done: r.sections_done?.join("; "),
                    overall: r.scores?.overall ?? "",
                    answers: JSON.stringify(r.answers),
                  })),
                );
                downloadCsv(`ux-research-${rangeKey}.csv`, csv);
              }}
            >
              <Download className="w-3.5 h-3.5 mr-1" /> Export CSV
            </Button>
          </div>
          <DataTable
            columns={uxCols}
            rows={uxRows}
            loading={uxLoading}
            rowKey={(r) => r.id}
            empty="ยังไม่มี UX research submissions — แชร์ลิงก์ /research/feedback ให้ reviewer"
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
