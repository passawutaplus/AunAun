import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import KpiCard from "@/components/admin/KpiCard";
import SectionHeader from "@/components/admin/SectionHeader";
import StatusPill from "@/components/admin/StatusPill";
import { formatThaiDateTime } from "@/lib/format";
import { actOnPayout, baht, getAdminGifts, giftName, type AdminPayout, type PayoutStatus } from "@/redesign/gift/gifts";

const STATUS: Record<PayoutStatus, string> = {
  requested: "รอโอน",
  transferring: "กำลังโอน",
  transferred: "โอนแล้ว",
  rejected: "ปฏิเสธ",
  cancelled: "ศิลปินยกเลิก",
};

const ERRORS: Record<string, string> = {
  ref_required: "ใส่เลขอ้างอิงจากสลิปก่อน",
  ref_used: "เลขอ้างอิงนี้ใช้ปิดคำขออื่นไปแล้ว เช็กสลิปอีกครั้ง",
  note_required: "บอกเหตุผลให้ศิลปินทราบก่อนปฏิเสธ",
  wrong_status: "สถานะเปลี่ยนไปแล้ว โหลดข้อมูลใหม่ให้แล้ว",
};

/** Gifts in baht: money we hold for artists, and the withdrawals to transfer by hand (owner 2026-12-25). */
export default function AdminGiftPayoutsPage() {
  const qc = useQueryClient();
  const { data, error, isPending } = useQuery({ queryKey: ["admin-money-gifts"], queryFn: getAdminGifts });
  const act = useMutation({
    mutationFn: (a: { id: string; action: "start" | "done" | "reject"; ref?: string; note?: string }) => actOnPayout(a.id, a.action, a.ref, a.note),
    onSuccess: () => toast.success("บันทึกแล้ว"),
    onError: (e: Error) => toast.error(ERRORS[e.message] ?? "ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง"),
    onSettled: () => qc.invalidateQueries({ queryKey: ["admin-money-gifts"] }),
  });

  if (error) return <p className="text-sm text-admin-muted">โหลดข้อมูลของขวัญไม่สำเร็จ</p>;
  if (isPending) return <p className="text-sm text-admin-muted">กำลังโหลด…</p>;

  const todo = data.payouts.filter((p) => p.status === "requested" || p.status === "transferring");
  const past = data.payouts.filter((p) => !todo.includes(p));
  const testMode = data.settings.mode === "test";
  return (
    <div className="space-y-8">
      <SectionHeader
        title="ของขวัญ (เงินบาท)"
        description={testMode ? "โหมดทดสอบ: เห็นเฉพาะแอดมิน ไม่ใช่เงินจริง ห้ามโอนเงินจริงตามรายการนี้" : data.settings.is_open ? "เปิดให้ทุกคนใช้แล้ว" : "โหมดเงินจริง แต่ยังไม่เปิดให้คนทั่วไปส่ง"}
        actions={<StatusPill status={testMode ? "TEST" : "LIVE"} tone={testMode ? "muted" : "accent"} />}
      />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard label="เงินของศิลปินที่เราถืออยู่" value={baht(data.owed_satang)} accent />
        <KpiCard label="ในนั้น ถอนได้แล้ว" value={baht(data.cleared_satang)} />
        <KpiCard label="ค่าแพลตฟอร์มที่ได้" value={baht(data.fees_satang)} />
        <KpiCard label="ค่าธรรมเนียม Stripe" value={baht(data.stripe_fees_satang)} />
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-medium text-admin-fg">ต้องโอน ({todo.length})</h2>
        {todo.length ? todo.map((p) => <PayoutCard key={p.id} p={p} busy={act.isPending} onAct={(a) => act.mutate({ id: p.id, ...a })} />) : <p className="text-sm text-admin-muted">ไม่มีคำขอค้าง</p>}
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-medium text-admin-fg">ประวัติการถอน</h2>
        <ul className="divide-y divide-admin-border text-sm">
          {past.map((p) => (
            <li key={p.id} className="py-2 flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="font-mono tabular-nums w-24">{baht(p.amount_satang)}</span>
              <span className="flex-1 min-w-40">{p.display_name || p.username} · {p.bank_name} ลงท้าย {p.account_number.slice(-4)}</span>
              <span className="text-admin-muted">{p.transfer_ref ?? p.note}</span>
              <StatusPill status={STATUS[p.status]} tone="muted" />
              <span className="text-xs text-admin-muted">{formatThaiDateTime(p.created_at)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-medium text-admin-fg">ของขวัญล่าสุด</h2>
        <ul className="divide-y divide-admin-border text-sm">
          {data.gifts.map((g) => (
            <li key={g.id} className="py-2 flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="font-mono tabular-nums w-24">{baht(g.amount_satang)}</span>
              <span className="flex-1 min-w-40">{giftName(g.gift_key)} · {g.sender ?? "–"} → {g.recipient ?? "–"}</span>
              <span className="font-mono text-xs text-admin-muted break-all">{g.stripe_payment_intent}</span>
              <StatusPill status={g.status} tone={g.status === "paid" ? "default" : "muted"} />
              <span className="text-xs text-admin-muted">{formatThaiDateTime(g.created_at)}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function PayoutCard({ p, busy, onAct }: { p: AdminPayout; busy: boolean; onAct: (a: { action: "start" | "done" | "reject"; ref?: string; note?: string }) => void }) {
  const [ref, setRef] = useState("");
  const [note, setNote] = useState("");
  const field = "h-11 px-3 rounded-sm border border-admin-border bg-transparent text-sm text-admin-fg w-full";
  const button = "h-11 px-4 rounded-sm border text-sm disabled:opacity-50";
  return (
    <article className="border border-admin-border bg-admin-surface rounded-sm p-4 space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-mono text-2xl tabular-nums text-admin-fg">{baht(p.amount_satang)}</p>
        <StatusPill status={STATUS[p.status]} tone="accent" />
      </div>
      <dl className="text-sm grid sm:grid-cols-2 gap-x-6 gap-y-1">
        <div>ศิลปิน: <Link className="underline" to={`/u/${p.user_id}`}>{p.display_name || p.username}</Link></div>
        <div>ชื่อบัญชี: <b className="font-medium">{p.account_name}</b></div>
        <div>ธนาคาร: {p.bank_name}</div>
        <div>เลขบัญชี: <b className="font-mono font-medium select-all">{p.account_number}</b></div>
        <div className="text-admin-muted">ขอเมื่อ {formatThaiDateTime(p.created_at)}</div>
      </dl>
      {p.status === "requested" ? (
        <button type="button" disabled={busy} className={`${button} border-admin-fg text-admin-fg`} onClick={() => onAct({ action: "start" })}>
          เริ่มโอน (ศิลปินจะยกเลิกไม่ได้)
        </button>
      ) : (
        <div className="flex flex-col sm:flex-row gap-2">
          <input className={field} aria-label="เลขอ้างอิงจากสลิป" placeholder="เลขอ้างอิงจากสลิป" value={ref} onChange={(e) => setRef(e.target.value)} />
          <button type="button" disabled={busy || !ref.trim()} className={`${button} border-admin-fg text-admin-fg shrink-0`} onClick={() => onAct({ action: "done", ref })}>
            โอนแล้ว
          </button>
        </div>
      )}
      <details className="text-sm">
        <summary className="cursor-pointer text-admin-muted py-2">โอนไม่ได้</summary>
        <div className="flex flex-col sm:flex-row gap-2 mt-1">
          <input className={field} aria-label="เหตุผลที่ศิลปินจะเห็น" placeholder="เหตุผล (ศิลปินจะเห็นข้อความนี้)" value={note} onChange={(e) => setNote(e.target.value)} />
          <button type="button" disabled={busy || !note.trim()} className={`${button} border-destructive text-destructive shrink-0`} onClick={() => onAct({ action: "reject", note })}>
            ปฏิเสธ คืนเข้ากระเป๋า
          </button>
        </div>
      </details>
    </article>
  );
}
