import { toast, type ExternalToast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { recordFeedbackError } from "@/lib/feedbackDiagnostics";
import { useAuthDialog } from "@/stores/authDialogStore";
import { useFeedbackComposer } from "@/stores/feedbackComposerStore";

let installed = false;

function messageText(message: unknown): string {
  return typeof message === "string" ? message : "";
}

/** Where "แจ้งปัญหานี้" goes instead of the old dialogs: the new design sets it while its pages are open. */
let reportRoute: ((message: string) => void) | null = null;

export function setToastReportRoute(route: ((message: string) => void) | null): void {
  reportRoute = route;
}

async function reportFromToast(text: string) {
  const message = text ? `เจอข้อความ error: "${text}"\n\nตอนนั้นกำลังทำ: ` : "";
  if (reportRoute) {
    reportRoute(message);
    return;
  }
  const { data } = await supabase.auth.getSession();
  if (!data.session) {
    useAuthDialog.getState().openLogin();
    return;
  }
  useFeedbackComposer.getState().openForm({ kind: "bug", message });
}

/** Adds a "แจ้งปัญหานี้" action to every error toast and logs it for feedback diagnostics. */
export function installReportableErrorToasts(): void {
  if (installed) return;
  installed = true;
  const original = toast.error;
  toast.error = ((message: Parameters<typeof original>[0], data?: ExternalToast) => {
    const text = messageText(message).slice(0, 200);
    recordFeedbackError(`toast: ${text}`);
    const composerOpen = useFeedbackComposer.getState().phase !== "idle";
    if (composerOpen || data?.action || data?.cancel) return original(message, data);
    return original(message, {
      ...data,
      action: { label: "แจ้งปัญหานี้", onClick: () => void reportFromToast(text) },
    });
  }) as typeof toast.error;
}
