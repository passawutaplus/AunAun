import { Suspense, useCallback, useState, type ReactNode } from "react";
import type { ReauthRequest } from "@/components/legal/SensitiveActionReauthDialog";
import { isSensitiveActionVerified } from "@/lib/sensitiveActionAuth";
import { useAuth } from "@/hooks/useAuth";
import { isRedesignEnabled } from "@/redesign/flag";
import { isRedesignPath } from "@/redesign/routes";
import { lazyWithRetry as lazy } from "@/lib/lazyWithRetry";

// Loaded with the first request (the dialog and its form are not needed until then; App mounts this on every page).
const SensitiveActionReauthDialog = lazy(() => import("@/components/legal/SensitiveActionReauthDialog"));
const ReauthBox = lazy(() => import("@/redesign/shell/ReauthBox").then((m) => ({ default: m.ReauthBox })));

/**
 * ยืนยันรหัสผ่าน (หรืออีเมลสำหรับ OAuth) ก่อน consent / PDPA / รายงาน
 * ถ้าไม่ login — ข้าม (guest actions ใช้ flow ของตัวเอง)
 */
export function useSensitiveActionReauth() {
  const { user } = useAuth();
  const [request, setRequest] = useState<ReauthRequest | null>(null);
  // Mounted from the first request on (kept after it closes, so the dialog's closing animation still plays).
  const [asked, setAsked] = useState(false);
  if (request && !asked) setAsked(true);

  const ensureVerified = useCallback(
    (reason: string, opts?: { force?: boolean }): Promise<void> => {
      if (!user) return Promise.resolve();
      if (!opts?.force && isSensitiveActionVerified()) return Promise.resolve();

      return new Promise<void>((resolve, reject) => {
        setRequest({ reason, resolve, reject });
      });
    },
    [user],
  );

  const close = useCallback(() => setRequest(null), []);

  // Outside the router: the page is read when a request comes in. Pages of the new design get its box.
  const Box =
    isRedesignEnabled() && isRedesignPath(window.location.pathname) ? ReauthBox : SensitiveActionReauthDialog;
  const reauthDialog: ReactNode = asked ? (
    <Suspense fallback={null}>
      <Box request={request} onClose={close} />
    </Suspense>
  ) : null;

  return { ensureVerified, reauthDialog };
}
