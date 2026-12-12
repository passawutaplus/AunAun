import { useState } from "react";
import { CHAT_REPORT_REASONS, type ChatReportReason } from "@/server/mutations/chatRooms";
import { useT } from "@/lib/i18n";
import { CHM, type ChatMoreKey } from "../text/chatMore";
import ChatSheet from "./ChatSheet";

const LABEL: Record<ChatReportReason, ChatMoreKey> = {
  spam: "reportSpam",
  harassment: "reportHarassment",
  scam: "reportScam",
  nsfw: "reportNsfw",
  impersonation: "reportImpersonation",
  other: "reportOther",
};

/**
 * "Report" in a chat (Chat page, big popup, ChatDock): pick why — the reasons of the old chat's ReportDialog that fit
 * a person — then send.
 */
export default function ReportPicker({
  name,
  busy,
  onSend,
  onClose,
}: {
  name: string;
  busy: boolean;
  onSend: (reason: ChatReportReason) => void;
  onClose: () => void;
}) {
  const t = useT(CHM);
  const [reason, setReason] = useState<ChatReportReason | null>(null);
  return (
    <ChatSheet label={{ id: "cr-h" }} onClose={onClose}>
      <p id="cr-h" className="cs-h">
        {t("reportTitle", { name })}
      </p>
      <p className="cs-sub">{t("reportSub")}</p>
      <div role="radiogroup" aria-labelledby="cr-h" className="cr-opts">
        {CHAT_REPORT_REASONS.map((k) => (
          <label key={k} className="cr-opt" data-on={reason === k || undefined}>
            <input type="radio" name="cr-reason" value={k} checked={reason === k} onChange={() => setReason(k)} />
            <span>{t(LABEL[k])}</span>
          </label>
        ))}
      </div>
      <div className="cs-acts">
        <button type="button" className="cs-cancel" onClick={onClose}>
          {t("cancel")}
        </button>
        <button type="button" className="cr-send" disabled={!reason || busy} onClick={() => reason && onSend(reason)}>
          {t("reportSend")}
        </button>
      </div>
    </ChatSheet>
  );
}
