import { useRef, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { isNativeApp } from "@/lib/appShell";
import GiftArt from "../gift/GiftArt";
import GiftHead from "../gift/GiftHead";
import { BAHT, baht, cancelWithdraw, giftName, parseBaht, requestWithdraw, useWallet, type PayoutStatus, type Wallet } from "../gift/gifts";
import { loginHref } from "../lib/loginHref";
import { usePageSeo } from "../lib/usePageSeo";
import { SC_LINKS } from "../routes";
import { giftError, tg, type GiftTextKey } from "../text/gift";
import NotFound from "./NotFound";
import "../styles/fonts.css";
import "../styles/tokens.css";
import "../styles/reset.css";
import "../styles/gift.css";

const STATUS: Record<PayoutStatus, GiftTextKey> = {
  requested: "stRequested",
  transferring: "stTransferring",
  transferred: "stTransferred",
  rejected: "stRejected",
  cancelled: "stCancelled",
};

/** /wallet — money from gifts, and asking for it to be transferred (owner 2026-12-25). 404 while gifts are closed. */
export default function WalletPage() {
  usePageSeo({ title: "Wallet", noindex: true });
  const { user, loading } = useAuth();
  const wallet = useWallet(user?.id);
  const [taking, setTaking] = useState(false);
  const navigate = useNavigate();
  if (!loading && !user) return <Navigate to={loginHref()} replace />;
  if (wallet.isError) {
    // Closed, or the database part is not there yet: the page does not exist for this person.
    if (/gifts_closed|could not find|does not exist/i.test(wallet.error.message)) return <NotFound />;
    return (
      <main className="sc-main gf-m">
        <p className="gf-note" role="alert">{tg("loadFailed")}</p>
      </main>
    );
  }
  if (!wallet.data) {
    return (
      <main className="sc-main gf-m" aria-busy="true">
        <p className="gf-note" role="status">{tg("loading")}</p>
      </main>
    );
  }
  const w = wallet.data;
  return (
    <main className="sc-main gf-m">
      {taking ? (
        <Withdraw w={w} onClose={() => setTaking(false)} />
      ) : (
        <>
          <GiftHead title={tg("wallet")} onBack={() => (((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0 ? navigate(-1) : navigate(SC_LINKS.myStudio))} />
          <Overview w={w} onWithdraw={() => setTaking(true)} />
        </>
      )}
      {w.mode === "test" ? <p className="gf-test">{tg("testTag")}</p> : null}
    </main>
  );
}

function Overview({ w, onWithdraw }: { w: Wallet; onWithdraw: () => void }) {
  const qc = useQueryClient();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const open = w.payouts.some((p) => p.status === "requested" || p.status === "transferring");
  const canTake = !open && w.available_satang >= w.min_withdraw_satang;

  const cancel = async (id: string) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await cancelWithdraw(id);
    } catch (e) {
      setError(giftError(e));
    }
    await qc.invalidateQueries({ queryKey: ["money-wallet"] });
    setBusy(false);
  };

  return (
    <>
      <section className="gf-balance">
        <h2>{tg("available")}</h2>
        <p className="gf-sum">{baht(w.available_satang)}</p>
        <p>{tg("availableNote")}</p>
        <button type="button" className="gf-btn gf-btn-w" disabled={!canTake} onClick={onWithdraw}>
          {tg("withdraw")}
        </button>
        {canTake ? null : <p>{open ? tg("eOpen") : tg("limits", { max: baht(Math.max(0, w.available_satang)), min: baht(w.min_withdraw_satang) })}</p>}
      </section>
      {w.bank ? null : (
        <section className="gf-card">
          <h2>{tg("bank")}</h2>
          <NoBank />
        </section>
      )}
      <div className="gf-two">
        <section className="gf-card">
          <h2>{tg("pending")}</h2>
          <p className="gf-mid">{baht(w.pending_satang)}</p>
          <p className="gf-small">{tg("pendingNote")}</p>
        </section>
        <section className="gf-card">
          <h2>{tg("withdrawn")}</h2>
          <p className="gf-mid">{baht(w.withdrawn_satang)}</p>
          <p className="gf-small">{tg("withdrawnNote")}</p>
        </section>
      </div>
      {w.payouts.length ? (
        <section className="gf-card">
          <h2>{tg("withdrawals")}</h2>
          <ul className="gf-list">
            {w.payouts.map((p) => (
              <li key={p.id}>
                <div className="gf-who">
                  <b>{tg("bankLine", { name: p.bank_name, last4: p.last4 })}</b>
                  <span>{tg(STATUS[p.status])}</span>
                  {p.status === "rejected" && p.note ? <span>{p.note}</span> : null}
                </div>
                <div className="gf-amt">
                  <b>{baht(p.amount_satang)}</b>
                  {p.status === "requested" ? (
                    <button type="button" className="gf-link" disabled={busy} onClick={() => void cancel(p.id)}>{tg("cancel")}</button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
          {error ? <p className="gf-err" role="alert">{error}</p> : null}
        </section>
      ) : null}
      <section className="gf-card">
        <h2>{tg("received")}</h2>
        {w.gifts.length ? (
          <ul className="gf-list">
            {w.gifts.map((g) => (
              <li key={g.id}>
                <span className="gf-ico"><GiftArt gift={g.gift_key} size={32} /></span>
                <div className="gf-who">
                  <b>{giftName(g.gift_key)} · {g.sender}</b>
                  {g.message ? <span>{g.message}</span> : null}
                </div>
                <div className="gf-amt">
                  <b>{baht(g.net_satang)}</b>
                  {g.status === "refunded" ? <span>{tg("refunded")}</span> : null}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="gf-note">{tg("noGifts")}</p>
        )}
      </section>
    </>
  );
}

/** The store apps never ask for an ID card: there it only says where to do it. */
function NoBank() {
  if (isNativeApp()) return <p className="gf-note">{tg("noBankApp")}</p>;
  return (
    <>
      <p className="gf-note">{tg("noBank")}</p>
      <Link className="gf-line gf-line-s" to={SC_LINKS.verify}>{tg("verify")}</Link>
    </>
  );
}

function Withdraw({ w, onClose }: { w: Wallet; onClose: () => void }) {
  const qc = useQueryClient();
  const [text, setText] = useState(() => (w.available_satang / 100).toString());
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // One id per opened form: a second tap, or a retry after a lost answer, is the same request.
  const requestId = useRef(crypto.randomUUID());
  const satang = parseBaht(text);
  const problem = satang === null || satang < w.min_withdraw_satang ? "eMin" : satang > w.available_satang ? "eEnough" : null;

  const send = async () => {
    if (busy || problem || satang === null || !w.bank) return;
    setBusy(true);
    setError("");
    try {
      await requestWithdraw(satang, requestId.current);
      await qc.invalidateQueries({ queryKey: ["money-wallet"] });
      onClose();
    } catch (e) {
      setError(giftError(e));
      setBusy(false);
    }
  };

  return (
    <>
      <GiftHead title={tg("withdraw")} onBack={onClose} />
      <section className="gf-card">
        <label className="gf-label" htmlFor="gf-amt">{tg("amount")}</label>
        <div className="gf-field">
          <span aria-hidden="true">{BAHT}</span>
          <input id="gf-amt" inputMode="decimal" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} aria-invalid={!!problem} aria-describedby="gf-limits" />
          <button type="button" onClick={() => setText((w.available_satang / 100).toString())}>{tg("all")}</button>
        </div>
        <p id="gf-limits" className="gf-note">{tg("limits", { max: baht(w.available_satang), min: baht(w.min_withdraw_satang) })}</p>
      </section>
      <section className="gf-card">
        <h2>{tg("bank")}</h2>
        {w.bank ? <p className="gf-note">{tg("bankLine", { name: w.bank.name, last4: w.bank.last4 })}</p> : <NoBank />}
      </section>
      <button type="button" className="gf-btn" disabled={!!problem || !w.bank} aria-busy={busy || undefined} onClick={() => void send()}>
        {tg("confirm", { amount: satang === null ? "" : baht(satang) })}
      </button>
      {problem ? <p className="gf-err">{tg(problem)}</p> : null}
      {error ? <p className="gf-err" role="alert">{error}</p> : null}
      <p className="gf-small">{tg("byHand")}</p>
    </>
  );
}
