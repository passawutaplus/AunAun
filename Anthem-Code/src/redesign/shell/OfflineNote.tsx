import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import "../styles/shell-popups.css";
import { useT } from "@/lib/i18n";
import { SHELL } from "../text/shell";

/** Offline notice on pages of the new design (the old OfflineBanner's job): the pages' dark pill at the top. */
export function OfflineNote() {
  const online = useOnlineStatus();
  const t = useT(SHELL);
  if (online) return null;
  return (
    <div className="sc-offline" role="status" aria-live="polite">
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2 8.5a15 15 0 0 1 20 0M5.5 12a10 10 0 0 1 13 0M9 15.5a5 5 0 0 1 6 0" />
        <path d="M3 3l18 18" />
        <circle cx="12" cy="19" r=".6" fill="currentColor" />
      </svg>
      <span>{t("offline")}</span>
    </div>
  );
}
