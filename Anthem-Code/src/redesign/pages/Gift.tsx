import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { isNativeApp } from "@/lib/appShell";
import { proxiedImageUrl } from "@/lib/imageProxy";
import GiftArt from "../gift/GiftArt";
import GiftHead from "../gift/GiftHead";
import { baht, GIFTS, giftName, splitGift, startGift, syncGift, useGiftAccess, type Checkout, type GiftKey } from "../gift/gifts";
import { loginHref } from "../lib/loginHref";
import { usePageSeo } from "../lib/usePageSeo";
import { profileHref } from "../main/useCreators";
import { useProfilePage } from "../profile/useProfilePage";
import { giftError, tg } from "../text/gift";
import NotFound from "./NotFound";
import "../styles/fonts.css";
import "../styles/tokens.css";
import "../styles/reset.css";
import "../styles/gift.css";

const MESSAGE_MAX = 140;
const CHECK_EVERY_MS = 4000;

/** /gift/:userId — choose a gift, pay by PromptPay, thank you (owner 2026-12-25). 404 while gifts are closed for this person. */
export default function GiftPage() {
  usePageSeo({ title: "Send a gift", noindex: true });
  const { userId } = useParams();
  const { user, loading } = useAuth();
  const access = useGiftAccess();
  const artist = useProfilePage(userId);
  if (isNativeApp()) return <NotFound />;
  if (!loading && !user) return <Navigate to={loginHref()} replace />;
  if (loading || access.isPending || artist.isPending) return <main className="sc-main gf-m" aria-busy="true" />;
  if (!access.data?.allowed || !artist.data || (access.data.mode === "live" && artist.data.user_id === user?.id)) return <NotFound />;
  const p = artist.data;
  return (
    <GiftFlow
      artist={{ id: p.user_id, name: p.display_name?.trim() || p.username || "", avatar: p.avatar_url, href: profileHref({ user_id: p.user_id, username: p.username }) }}
      feeBps={access.data.fee_bps}
      test={access.data.mode === "test"}
    />
  );
}

type Artist = { id: string; name: string; avatar: string | null; href: string };

function GiftFlow({ artist, feeBps, test }: { artist: Artist; feeBps: number; test: boolean }) {
  const navigate = useNavigate();
  const [gift, setGift] = useState<GiftKey>("coffee");
  const [message, setMessage] = useState("");
  const [pay, setPay] = useState<Checkout | null>(null);
  const [status, setStatus] = useState("pending");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // The same id while a request is retried, so a lost answer never makes a second gift.
  const request = useRef<{ id: string; of: string } | null>(null);
  const satang = GIFTS.find((g) => g.key === gift)!.satang;
  const { fee, net } = splitGift(satang, feeBps);

  const start = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    const of = `${gift}\n${message}`;
    if (request.current?.of !== of) request.current = { id: crypto.randomUUID(), of };
    try {
      const next = await startGift({ recipientId: artist.id, gift, message: message.trim(), requestId: request.current.id });
      request.current = null;
      setStatus(next.status);
      setPay(next);
    } catch (e) {
      setError(giftError(e));
    } finally {
      setBusy(false);
    }
  };

  const giftId = pay?.giftId;
  useEffect(() => {
    if (!giftId || status !== "pending") return;
    let live = true;
    let timer = 0;
    const check = async () => {
      // Not while the person is in the bank app: the page checks again as soon as they are back.
      if (!document.hidden) {
        const next = await syncGift(giftId).catch(() => null);
        if (!live) return;
        if (next && next.status !== "pending") {
          setStatus(next.status);
          return;
        }
      }
      timer = window.setTimeout(check, CHECK_EVERY_MS);
    };
    const back = () => {
      if (document.hidden) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(check, 300);
    };
    timer = window.setTimeout(check, CHECK_EVERY_MS);
    document.addEventListener("visibilitychange", back);
    return () => {
      live = false;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", back);
    };
  }, [giftId, status]);

  const testTag = test ? <p className="gf-test">{tg("testTag")}</p> : null;
  const face = artist.avatar ? <img className="gf-face" src={proxiedImageUrl(artist.avatar, 160)} alt="" /> : null;

  if (pay && status === "paid") {
    return (
      <main className="sc-main gf-m gf-sent">
        <div className="gf-disc">
          <GiftArt gift={gift} size={132} />
          {face}
        </div>
        <h1 role="status">
          {tg("sent")}
          <br />
          <b>{tg("thanks")}</b>
        </h1>
        <p className="gf-note">{tg("sentNote", { name: artist.name, gift: giftName(gift) })}</p>
        {message.trim() ? <p className="gf-quote">“{message.trim()}”</p> : null}
        {testTag}
        <Link className="gf-btn" to={artist.href}>
          {tg("toProfile")}
        </Link>
      </main>
    );
  }

  const sums = (
    <dl className="gf-sums">
      <div>
        <dt>{tg("artistGets")}</dt>
        <dd>{baht(net)}</dd>
      </div>
      <div>
        <dt>{tg("fee", { n: feeBps / 100 })}</dt>
        <dd>{baht(fee)}</dd>
      </div>
      <div className="gf-total">
        <dt>{tg("youPay")}</dt>
        <dd>{baht(satang)}</dd>
      </div>
    </dl>
  );

  if (pay) {
    const dead = status !== "pending" || !pay.qr;
    return (
      <main className="sc-main gf-m">
        <GiftHead title={tg("scan")} onBack={() => setPay(null)} />
        <section className="gf-card gf-pay">
          <p className="gf-big">{baht(pay.amountSatang)}</p>
          {dead ? (
            <>
              <p className="gf-note" role="alert">{tg("expired")}</p>
              <button type="button" className="gf-btn" aria-busy={busy || undefined} onClick={() => void start()}>
                {tg("newQr")}
              </button>
              {error ? <p className="gf-err" role="alert">{error}</p> : null}
            </>
          ) : (
            <>
              <img className="gf-qr sc-keep-colour" src={pay.qr!} alt={tg("qrAlt", { amount: baht(pay.amountSatang) })} />
              <p className="gf-note">{tg("scanNote")}</p>
              <p className="gf-wait" role="status">{tg("waiting")}</p>
              <a className="gf-line" href={pay.testUrl ?? pay.qr!} target="_blank" rel="noopener noreferrer">
                {pay.testUrl ? tg("testPay") : tg("saveQr")}
              </a>
            </>
          )}
        </section>
        {sums}
        {dead ? null : <p className="gf-small">{tg("payee")}</p>}
        {testTag}
      </main>
    );
  }

  return (
    <main className="sc-main gf-m">
      <GiftHead
        title={tg("send")}
        onBack={() => (((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0 ? navigate(-1) : navigate(artist.href))}
      />
      <div className="gf-to">
        {face}
        <div>
          <h2>{tg("forName", { name: artist.name })}</h2>
          <p className="gf-note">{tg("chooseNote")}</p>
        </div>
      </div>
      <div className="gf-grid" role="group" aria-label={tg("send")}>
        {GIFTS.map((g) => (
          <button key={g.key} type="button" aria-pressed={g.key === gift} className="gf-pick" onClick={() => setGift(g.key)}>
            <GiftArt gift={g.key} size={56} />
            <span>{g.name}</span>
            <b>{baht(g.satang)}</b>
          </button>
        ))}
      </div>
      <label className="gf-label" htmlFor="gf-msg">{tg("message")}</label>
      <textarea id="gf-msg" className="gf-msg" rows={2} maxLength={MESSAGE_MAX} placeholder={tg("messageHint")} value={message} onChange={(e) => setMessage(e.target.value)} />
      {sums}
      <button type="button" className="gf-btn" aria-busy={busy || undefined} onClick={() => void start()}>
        {busy ? tg("preparing") : tg("payBtn", { amount: baht(satang) })}
      </button>
      {error ? <p className="gf-err" role="alert">{error}</p> : null}
      {testTag}
    </main>
  );
}
