import { useEffect, useId, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { firstStepPhase } from "../firststep/firstStep";
import { addressOk, getMyPrizeClaims, submitPrizeAddress, type PrizeClaim } from "../firststep/prizeClaims";
import { SC_LINKS } from "../routes";
import { usePageSeo } from "../lib/usePageSeo";
import { fsp } from "../text/firstStepPrize";
import NotFound from "./NotFound";
import "../styles/feedback.css";
import "../styles/first-step-prize.css";

/**
 * /firststep/prize (owner 2026-12-21): a First Step winner says where to send the prize. The winner reaches it from
 * the chat message, e-mail or notification the team sends after results day. Hidden (404) while First Step is off.
 */
export default function FirstStepPrize() {
  usePageSeo({ title: "First Step prize", path: "/firststep/prize", noindex: true });
  const { user, loading } = useAuth();
  const { pathname } = useLocation();
  const [claims, setClaims] = useState<PrizeClaim[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!user) return;
    let live = true;
    getMyPrizeClaims(user.id)
      .then((rows) => live && setClaims(rows))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [user]);

  if (firstStepPhase() === "hidden") return <NotFound />;

  return (
    <main className="sc-main fb-main">
      <div className="fb-card fsp-card">
        <h1>{fsp("title")}</h1>
        {loading || (user && !claims && !failed) ? (
          <p className="fsp-note" role="status">{fsp("loading")}</p>
        ) : !user ? (
          <>
            <p className="fsp-note">{fsp("intro")}</p>
            <Link className="fb-send fsp-signin" to={`${SC_LINKS.login}?redirect=${encodeURIComponent(pathname)}`}>
              {fsp("signIn")}
            </Link>
          </>
        ) : failed ? (
          <p className="fb-err" role="alert">{fsp("failed")}</p>
        ) : !claims?.length ? (
          <p className="fsp-note">{fsp("none")}</p>
        ) : (
          <>
            <p className="fsp-note">{fsp("intro")}</p>
            {claims.map((c) => (
              <ClaimForm key={c.id} claim={c} onSaved={(next) => setClaims((all) => all?.map((x) => (x.id === next.id ? next : x)) ?? null)} />
            ))}
            <p className="fsp-small">{fsp("privacy")}</p>
          </>
        )}
      </div>
    </main>
  );
}

function ClaimForm({ claim, onSaved }: { claim: PrizeClaim; onSaved: (c: PrizeClaim) => void }) {
  const [name, setName] = useState(claim.recipient_name ?? "");
  const [phone, setPhone] = useState(claim.phone ?? "");
  const [address, setAddress] = useState(claim.address ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [justSaved, setJustSaved] = useState(false);
  const id = useId();
  const input = { name, phone, address };
  const shipped = !!claim.shipped_at;

  const save = async () => {
    if (busy || shipped) return;
    if (!addressOk(input)) {
      setError(fsp("invalid"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      await submitPrizeAddress(claim.id, input);
      setJustSaved(true);
      onSaved({ ...claim, recipient_name: name.trim(), phone: phone.trim(), address: address.trim(), submitted_at: new Date().toISOString() });
    } catch {
      setError(fsp("failed"));
    } finally {
      setBusy(false);
    }
  };

  const edit = (set: (v: string) => void) => (e: { target: { value: string } }) => {
    set(e.target.value);
    setError("");
    setJustSaved(false);
  };

  return (
    <section className="fsp-claim" aria-labelledby={`${id}-h`}>
      <div className="fsp-head">
        <span className="fsp-badge">{claim.prize_label}</span>
        <h2 id={`${id}-h`}>
          <Link to={`/showcase/${claim.work_id}`}>{fsp("ofWork", { title: claim.workTitle || "–" })}</Link>
        </h2>
      </div>
      {shipped ? (
        <p className="fsp-note" role="status">{fsp("shipped")}</p>
      ) : (
        <>
          <label htmlFor={`${id}-n`} className="fsp-label">{fsp("name")}</label>
          <input id={`${id}-n`} className="fsp-input" autoComplete="name" maxLength={120} value={name} onChange={edit(setName)} />
          <label htmlFor={`${id}-p`} className="fsp-label">{fsp("phone")}</label>
          <input id={`${id}-p`} className="fsp-input" type="tel" inputMode="tel" autoComplete="tel" maxLength={30} value={phone} onChange={edit(setPhone)} />
          <label htmlFor={`${id}-a`} className="fsp-label">{fsp("address")}</label>
          <textarea id={`${id}-a`} className="fb-text fsp-address" rows={4} autoComplete="street-address" maxLength={600} value={address} onChange={edit(setAddress)} />
          <div className="fb-row">
            {justSaved || (claim.submitted_at && !error) ? <p className="fsp-ok" role="status">{fsp("saved")}</p> : <span />}
            <button type="button" className="fb-send" aria-busy={busy || undefined} onClick={() => void save()}>
              {claim.submitted_at ? fsp("update") : fsp("save")}
            </button>
          </div>
          {error ? <p role="alert" className="fb-err">{error}</p> : null}
        </>
      )}
    </section>
  );
}
