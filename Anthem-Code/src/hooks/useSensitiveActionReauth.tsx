import { useCallback, useState, type ReactNode } from "react";
import SensitiveActionReauthDialog, {
  type ReauthRequest,
} from "@/components/legal/SensitiveActionReauthDialog";
import { isSensitiveActionVerified } from "@/lib/sensitiveActionAuth";
import { useAuth } from "@/hooks/useAuth";
import { isRedesignEnabled } from "@/redesign/flag";
import { isRedesignPath } from "@/redesign/routes";
import { ReauthBox } from "@/redesign/shell/ReauthBox";

/**
 * ยืนยันรหัสผ่าน (หรืออีเมลสำหรับ OAuth) ก่อน consent / PDPA / รายงาน
 * ถ้าไม่ login — ข้าม (guest actions ใช้ flow ของตัวเอง)
 */
export function useSensitiveActionReauth() {
  const { user } = useAuth();
  const [request, setRequest] = useState<ReauthRequest | null>(null);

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
  const reauthDialog: ReactNode = <Box request={request} onClose={close} />;

  return { ensureVerified, reauthDialog };
}
