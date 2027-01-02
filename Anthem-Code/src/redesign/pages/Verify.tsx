import { useMemo } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useMyKycDocuments, useMyKycRequests, usePayoutProfile } from "@/hooks/useKyc";
import { formatDate } from "@/lib/i18n";
import { isKycExpired, resolveKycExpiresAt } from "@/lib/kycIdentity";
import { maskBankAccount } from "@/lib/kycPdpa";
import { buildKycResubmitPrefill } from "@/lib/kycPrefill";
import { isNativeApp } from "@/lib/appShell";
import GiftHead from "../gift/GiftHead";
import { useGiftAccess } from "../gift/gifts";
import { emptyForm, fromPrefill } from "../kyc/kycForm";
import KycSteps from "../kyc/KycSteps";
import { loginHref } from "../lib/loginHref";
import { usePageSeo } from "../lib/usePageSeo";
import { SC_LINKS } from "../routes";
import { tk } from "../text/kyc";
import NotFound from "./NotFound";
import "../styles/fonts.css";
import "../styles/tokens.css";
import "../styles/reset.css";
import "../styles/gift.css";
import "../styles/kyc.css";

const day = (iso: string) => formatDate(new Date(iso), { day: "numeric", month: "long", year: "numeric" });

/**
 * /verify — identity and bank account before a withdrawal (owner 2026-12-25). Opens together with gifts and is a 404 until then:
 * the privacy policy says we don't collect ID cards yet. Never in the store apps (aplus1Launch.ts).
 */
export default function VerifyPage() {
  usePageSeo({ title: "Verify identity", noindex: true });
  const { user, loading } = useAuth();
  const access = useGiftAccess();
  const requests = useMyKycRequests();
  const latest = requests.data?.[0];
  const rejected = latest?.status === "rejected" ? latest : undefined;
  const oldDocs = useMyKycDocuments(rejected?.id);
  const email = user?.email ?? "";
  const initial = useMemo(
    () =>
      rejected
        ? fromPrefill(buildKycResubmitPrefill({ ...rejected, documents: oldDocs.data ?? [] }), email)
        : { form: emptyForm(email), docs: {} },
    [rejected, oldDocs.data, email],
  );

  if (isNativeApp()) return <NotFound />;
  if (!loading && !user) return <Navigate to={loginHref()} replace />;
  if (access.isError || access.data?.allowed === false) return <NotFound />;
  if (requests.isError) {
    return (
      <main className="sc-main gf-m">
        <p className="gf-note" role="alert">{tk("loadFailed")}</p>
      </main>
    );
  }
  if (!user || !access.data || !requests.data || (rejected && oldDocs.isLoading)) {
    return (
      <main className="sc-main gf-m" aria-busy="true">
        <p className="gf-note" role="status">{tk("loading")}</p>
      </main>
    );
  }

  const until = latest?.status === "approved" ? resolveKycExpiresAt(latest) : null;
  const expired = isKycExpired(until);
  if (latest?.status === "pending") return <Status title={tk("pendingT")} note={tk("pendingNote")} small={tk("sentOn", { date: day(latest.submitted_at) })} />;
  if (latest?.status === "approved" && !expired) return <Approved until={until} />;

  const notice = rejected ? (
    <section className="gf-card ky-notice">
      <h2>{tk("rejectedT")}</h2>
      <p>{[rejected.reject_reason_label, rejected.admin_note].filter(Boolean).join(" · ")}</p>
      <p className="gf-small">{tk("rejectedNote")}</p>
    </section>
  ) : expired ? (
    <section className="gf-card ky-notice">
      <h2>{tk("expiredT")}</h2>
      <p className="gf-small">{tk("expiredNote")}</p>
    </section>
  ) : null;
  return (
    <main className="sc-main gf-m">
      <KycSteps key={latest?.id ?? "new"} userId={user.id} initial={initial} notice={notice} />
    </main>
  );
}

function Approved({ until }: { until: string | null }) {
  const bank = usePayoutProfile().data;
  return (
    <Status title={tk("okT")} note={tk("okNote")} small={until ? tk("until", { date: day(until) }) : ""} done>
      {bank ? <p className="ky-bank">{bank.bank_name} {maskBankAccount(bank.account_number)}</p> : null}
    </Status>
  );
}

function Status({ title, note, small, done, children }: { title: string; note: string; small: string; done?: boolean; children?: React.ReactNode }) {
  const navigate = useNavigate();
  return (
    <main className="sc-main gf-m">
      <GiftHead title={tk("title")} onBack={() => navigate(SC_LINKS.wallet)} />
      <section className="ky-status">
        <span className="ky-mark" data-done={done || undefined}>
          <svg aria-hidden="true" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
            <path d={done ? "M5 12.5 10 17 19 7.5" : "M12 4.5V12l5 3"} />
          </svg>
        </span>
        <h2>{title}</h2>
        {children}
        <p>{note}</p>
        {small ? <p className="gf-small">{small}</p> : null}
      </section>
      <Link className="gf-btn" to={SC_LINKS.wallet}>{tk("toWallet")}</Link>
    </main>
  );
}
