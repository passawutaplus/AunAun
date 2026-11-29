import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { BellRing, Lock, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  SettingsCard,
  SettingsSwitch,
  useSaveStatus,
} from "@/components/settings/SettingsCard";
import { useAuth } from "@/hooks/useAuth";
import { useProfile, useUpdateProfile } from "@/hooks/useProfile";
import {
  disablePush,
  enablePush,
  getPushPreferences,
  getPushState,
  nextBangkokMorning,
  pushBlockedMessage,
  setEmailPreferences,
  setPushPreferences,
  setRecommendationPushes,
  type PushCategoryKey,
  type PushPreferences,
  type PushState,
} from "@/lib/pushNotifications";
import { userFacingError } from "@/lib/userFacingError";

const CARD_DISMISS_KEY = "samecor:push-card-dismissed";
const PITCH =
  "รู้ทันทีเมื่อมีคนทักแชท ติดตาม หรือถูกใจผลงาน — เด้งขึ้นบนมือถือพร้อมรูป";

type RowKey = PushCategoryKey | "rec";

/** Same order and wording as the chosen mockup (layout A). The server maps kinds in _shared/push-deliver.ts. */
type EmailKey = "hire" | "chat" | "news";

const ROWS: {
  key: RowKey;
  label: string;
  description: string;
  email?: EmailKey;
}[] = [
  {
    key: "chat",
    label: "แชท",
    description:
      "ข้อความใหม่ ตอบกลับได้จากแจ้งเตือน · อีเมลเมื่อยังไม่อ่านเกิน 24 ชม.",
    email: "chat",
  },
  {
    key: "follow",
    label: "คนติดตาม",
    description: "สรุปรวมวันละครั้ง ตอน 20:00",
  },
  {
    key: "comment",
    label: "คอมเมนต์และตอบกลับ",
    description: "บนผลงานและโพสต์ของคุณ",
  },
  {
    key: "like",
    label: "ถูกใจผลงาน",
    description: "รวมถึงยอดถูกใจครบ 10, 50, 100",
  },
  {
    key: "tag",
    label: "แท็กผู้ร่วมงาน",
    description: "มีคนใส่ชื่อคุณเป็นผู้ร่วมงาน",
  },
  {
    key: "hire",
    label: "งานจ้างและคอลแลป",
    description: "คำขอจ้าง คำชวนคอลแลป และสถานะงาน",
    email: "hire",
  },
  {
    key: "rec",
    label: "ผลงานแนะนำ",
    description: "จากคนที่ติดตามและที่คุณน่าจะชอบ ไม่เกินวันละครั้ง",
  },
  {
    key: "event",
    label: "อีเวนต์ที่สนใจ",
    description: "เตือนก่อนอีเวนต์ที่คุณกดสนใจ",
  },
  {
    key: "news",
    label: "ข่าวสารจาก SAMECOR",
    description: "ประกาศ ฟีเจอร์ใหม่ · อีเมลสรุปทุกวันจันทร์",
    email: "news",
  },
];

const PAUSES: { label: string; until: () => number }[] = [
  { label: "1 ชม.", until: () => Date.now() + 60 * 60 * 1000 },
  { label: "8 ชม.", until: () => Date.now() + 8 * 60 * 60 * 1000 },
  { label: "ถึงเช้า", until: () => nextBangkokMorning() },
];

function pausedLabel(until: number): string {
  const d = new Date(until);
  const time = d.toLocaleTimeString("th-TH", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Bangkok",
  });
  return `พักไว้ถึง ${time} น.`;
}

function usePushState() {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    void getPushState().then((s) => alive && setState(s));
    return () => {
      alive = false;
    };
  }, []);

  const set = async (on: boolean) => {
    setBusy(true);
    try {
      const next = on ? await enablePush() : await disablePush();
      setState(next);
      if (on && next === "on") toast.success("เปิดแจ้งเตือนแล้ว");
      if (on && next === "denied") toast.error(pushBlockedMessage());
    } catch (err) {
      toast.error(userFacingError(err, "เปิดแจ้งเตือนไม่สำเร็จ"));
    } finally {
      setBusy(false);
    }
  };

  return { state, busy, set };
}

/** Account-wide push settings; `?mute=recommendations` (the button on a recommendation push) turns those off. */
function usePushPreferences() {
  const [params, setParams] = useSearchParams();
  const [prefs, setPrefs] = useState<PushPreferences | null>(null);
  const { status, track } = useSaveStatus();

  const save = (
    optimistic: PushPreferences,
    run: () => Promise<PushPreferences | void>,
  ) => {
    const prev = prefs;
    setPrefs(optimistic);
    void track(
      run()
        .then((next) => {
          if (next) setPrefs(next);
        })
        .catch((err) => {
          setPrefs(prev);
          toast.error(userFacingError(err, "บันทึกไม่สำเร็จ"));
          throw err;
        }),
    );
  };

  useEffect(() => {
    let alive = true;
    void getPushPreferences().then((value) => {
      if (!alive || !value) return;
      setPrefs(value);
      if (params.get("mute") === "recommendations") {
        const next = new URLSearchParams(params);
        next.delete("mute");
        setParams(next, { replace: true });
        if (value.recommendations) {
          setPrefs({ ...value, recommendations: false });
          void setRecommendationPushes(false).then(() =>
            toast.success("ปิดแจ้งเตือนผลงานแนะนำแล้ว"),
          );
        }
      }
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read once on open
  }, []);

  const setRow = (key: RowKey, on: boolean) => {
    if (!prefs) return;
    if (key === "rec") {
      save({ ...prefs, recommendations: on }, () =>
        setRecommendationPushes(on),
      );
      return;
    }
    const off = { ...prefs.off };
    if (on) delete off[key];
    else off[key] = true;
    save({ ...prefs, off }, () => setPushPreferences({ off }));
  };

  const setAllOff = (allOff: boolean) =>
    prefs && save({ ...prefs, allOff }, () => setPushPreferences({ allOff }));
  const setPause = (pausedUntil: number | null) =>
    prefs &&
    save({ ...prefs, pausedUntil }, () => setPushPreferences({ pausedUntil }));
  const setQuietNight = (quietNight: boolean) =>
    prefs &&
    save({ ...prefs, quietNight }, () => setPushPreferences({ quietNight }));

  const setEmail = (key: "weekly" | "chatUnread", on: boolean) =>
    prefs &&
    save(
      key === "weekly"
        ? { ...prefs, emailWeekly: on }
        : { ...prefs, emailChatUnread: on },
      () => setEmailPreferences({ [key]: on }),
    );

  return {
    prefs,
    status,
    setRow,
    setAllOff,
    setPause,
    setQuietNight,
    setEmail,
  };
}

/** Email for hiring / collab requests (profile flags the mailer honours, see _shared/enqueue-anthem-email.ts). */
function useHireEmail() {
  const { user } = useAuth();
  const { data: profile } = useProfile(user?.id);
  const updateMut = useUpdateProfile(user?.id);
  const p = (profile ?? {}) as {
    notify_email?: boolean;
    notify_hire?: boolean;
    notify_collab?: boolean;
  };
  const master = p.notify_email ?? true;
  const on = (p.notify_hire ?? true) && (p.notify_collab ?? true);
  const set = (next: boolean) =>
    updateMut
      .mutateAsync({ notifyHire: next, notifyCollab: next })
      .catch((err) => {
        toast.error(userFacingError(err, "บันทึกไม่สำเร็จ"));
      });
  return {
    available: !!profile,
    master,
    on: on && master,
    set,
    busy: updateMut.isPending,
  };
}

/** Settings → การแจ้งเตือน (layout A): this device, stop all / pause / quiet night, then one row per topic. */
export function PushNotificationSection() {
  const device = usePushState();
  const {
    prefs,
    status,
    setRow,
    setAllOff,
    setPause,
    setQuietNight,
    setEmail,
  } = usePushPreferences();
  const email = useHireEmail();

  const deviceSupported =
    device.state !== null &&
    device.state !== "unsupported" &&
    device.state !== "unconfigured";
  if (!deviceSupported && !prefs) return null;

  const paused = !!prefs?.pausedUntil && prefs.pausedUntil > Date.now();
  const silenced = !!prefs?.allOff || paused;

  return (
    <SettingsCard
      icon={BellRing}
      title="แจ้งเตือนบนมือถือ"
      status={status}
      description={device.state === "denied" ? pushBlockedMessage() : PITCH}
    >
      {deviceSupported ? (
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-foreground">อุปกรณ์นี้</p>
            <p className="text-xs text-muted-foreground">
              {device.state === "on" ? "เปิดอยู่" : "ปิดอยู่"}
            </p>
          </div>
          <SettingsSwitch
            checked={device.state === "on"}
            label="แจ้งเตือนบนอุปกรณ์นี้"
            disabled={device.busy || device.state === "denied"}
            onChange={(next) => void device.set(next)}
          />
        </div>
      ) : null}

      {prefs ? (
        <>
          <div className="mt-3 space-y-2 rounded-xl bg-secondary/50 p-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">
                  ปิดการแจ้งเตือนทั้งหมด
                </p>
                <p className="text-xs text-muted-foreground">
                  ทุกอุปกรณ์ของบัญชีนี้ ยกเว้นเรื่องบัญชี ความปลอดภัย และเงิน
                </p>
              </div>
              <SettingsSwitch
                checked={prefs.allOff}
                label="ปิดการแจ้งเตือนทั้งหมด"
                onChange={setAllOff}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2">
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">
                  พักชั่วคราว
                </p>
                <p className="text-xs text-muted-foreground">
                  {paused
                    ? pausedLabel(prefs.pausedUntil!)
                    : "เงียบไว้ก่อน แล้วกลับมาเองอัตโนมัติ"}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {paused ? (
                  <button
                    type="button"
                    onClick={() => setPause(null)}
                    className="rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-medium text-primary"
                  >
                    เปิดต่อเลย
                  </button>
                ) : (
                  PAUSES.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      disabled={prefs.allOff}
                      onClick={() => setPause(p.until())}
                      className="rounded-full border border-border bg-background px-3 py-1 text-xs text-muted-foreground hover:border-primary/40 hover:text-foreground disabled:opacity-40"
                    >
                      {p.label}
                    </button>
                  ))
                )}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-border/60 pt-2">
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">
                  เงียบตอนกลางคืน
                </p>
                <p className="text-xs text-muted-foreground">
                  22:00–08:00 เก็บไว้ส่งรวมตอนเช้า ยกเว้นแชท งานจ้าง
                  และเรื่องเงิน
                </p>
              </div>
              <SettingsSwitch
                checked={prefs.quietNight}
                label="เงียบตอนกลางคืน"
                onChange={setQuietNight}
              />
            </div>
          </div>

          <table className="mt-3 w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] text-muted-foreground">
                <th className="py-2 pr-3 font-medium">เรื่อง</th>
                <th className="w-16 py-2 text-center font-medium">Push</th>
                <th className="w-16 py-2 text-center font-medium">อีเมล</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((row) => {
                const on =
                  row.key === "rec"
                    ? prefs.recommendations
                    : prefs.off[row.key] !== true;
                return (
                  <tr key={row.key} className="border-t border-border/50">
                    <td className="py-2.5 pr-3">
                      <p className="font-medium text-foreground">{row.label}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {row.description}
                      </p>
                    </td>
                    <td className="text-center">
                      <div className="flex justify-center">
                        <SettingsSwitch
                          size="sm"
                          checked={on}
                          disabled={silenced}
                          label={`${row.label} Push`}
                          onChange={(v) => setRow(row.key, v)}
                        />
                      </div>
                    </td>
                    <td className="text-center">
                      {row.email && email.available ? (
                        <div className="flex justify-center">
                          <SettingsSwitch
                            size="sm"
                            checked={
                              email.master &&
                              (row.email === "hire"
                                ? email.on
                                : row.email === "chat"
                                  ? prefs.emailChatUnread
                                  : prefs.emailWeekly)
                            }
                            disabled={
                              !email.master ||
                              (row.email === "hire" && email.busy)
                            }
                            label={`${row.label} อีเมล`}
                            onChange={(v) =>
                              row.email === "hire"
                                ? void email.set(v)
                                : setEmail(
                                    row.email === "chat"
                                      ? "chatUnread"
                                      : "weekly",
                                    v,
                                  )
                            }
                          />
                        </div>
                      ) : (
                        <span
                          className="text-xs text-muted-foreground"
                          aria-label="ไม่มีอีเมล"
                        >
                          —
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
              <tr className="border-t border-border/50">
                <td className="py-2.5 pr-3">
                  <p className="flex items-center gap-1.5 font-medium text-foreground">
                    <Lock
                      className="h-3.5 w-3.5 text-muted-foreground"
                      aria-hidden
                    />
                    บัญชี ความปลอดภัย และเงิน
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    เข้าสู่ระบบจากเครื่องใหม่ ยืนยันตัวตน รับเงิน — ส่งถึงเสมอ
                  </p>
                </td>
                <td className="text-center text-xs text-muted-foreground">
                  เปิดเสมอ
                </td>
                <td className="text-center text-xs text-muted-foreground">
                  เปิดเสมอ
                </td>
              </tr>
            </tbody>
          </table>
        </>
      ) : null}
    </SettingsCard>
  );
}

/** Top of /notifications: a one-tap opt-in until the user turns it on or dismisses it. */
export function PushOptInCard() {
  const { state, busy, set } = usePushState();
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(CARD_DISMISS_KEY) === "1";
    } catch {
      return false;
    }
  });

  if (dismissed || state !== "off") return null;

  const dismiss = () => {
    try {
      localStorage.setItem(CARD_DISMISS_KEY, "1");
    } catch {
      /* storage blocked */
    }
    setDismissed(true);
  };

  return (
    <div className="mb-4 flex items-start gap-3 rounded-2xl border border-border bg-card p-4">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
        <BellRing className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-foreground">
          เปิดแจ้งเตือนบนมือถือ
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">{PITCH}</p>
        <Button
          size="sm"
          className="mt-3 rounded-full"
          disabled={busy}
          onClick={() => void set(true)}
        >
          เปิดแจ้งเตือน
        </Button>
      </div>
      <button
        type="button"
        onClick={dismiss}
        aria-label="ไม่ใช่ตอนนี้"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
