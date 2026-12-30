import { useEffect, useState } from "react";
import { MARKET_LINKS } from "./flag";
import type { Topic } from "./guide";
import type { Row } from "./market";
import { PhotoInput, SAMPLE } from "./photos";
import { BankFields, Btn, Card, Elsewhere, Field, Icon, KV, useApp, useRows } from "./ui";
import { dayTime, tx } from "./words";

const STEPS = ["Shop", "Identity", "Bank", "Review"];
const Steps = ({ at }: { at: number }) => (
  <ol className="track">{STEPS.map((s, i) => <li key={s} className={i <= at ? "done" : ""} aria-current={i === at ? "step" : undefined}><b>{s}</b></li>)}</ol>
);
/** Same name, whatever the spaces, dots and case (the database compares the same way). */
const plain = (s: string) => s.toLowerCase().replace(/[\s.]/g, "");

/** Signed in, no shop yet (or sent back to fix). What they sent before is filled in again. */
export function Apply({ shop }: { shop?: Row }) {
  const { me } = useApp();
  const before = useRows(shop ? "kycMine" : null, [me]);
  return !shop || before ? <Form shop={shop} before={before?.[0]} /> : null;
}

/** What was typed so far, kept in this tab. Never the pictures of an ID card. */
const draftKey = (me: string | null) => `mk-apply-${me}`;
const draft = (me: string | null) => { try { return JSON.parse(sessionStorage.getItem(draftKey(me)) ?? "{}"); } catch { return {}; } };

/** What selling means, then the application with KYC. */
function Form({ shop, before }: { shop?: Row; before?: Row }) {
  const { m, me, act, explain, go } = useApp();
  const [step, setStep] = useState(-1);
  const [tried, setTried] = useState(false);
  const [taken, setTaken] = useState(false);
  const [f, setF] = useState({ name: shop?.name ?? "", bio: shop?.bio ?? "", legal: before?.legal_name ?? "", bank: before?.bank_name ?? "KBank", holder: before?.account_name ?? "", account: before?.account_no ?? "", ...draft(me),
    card: before ? [before.card] : [] as string[], face: before ? [before.face] : [] as string[], agree: false });
  useEffect(() => { const { card, face, agree, ...rest } = f; sessionStorage.setItem(draftKey(me), JSON.stringify(rest)); }, [f, me]);
  const next = (n: number) => { setStep(n); setTried(false); window.scrollTo(0, 0); };
  const buttons = (ok: boolean, label: string, onOk: () => unknown) => (
    <div className="acts"><Btn kind="line" onClick={() => next(step - 1)}>Back</Btn><Btn onClick={async () => { if (ok) await onOk(); else setTried(true); }}>{label}</Btn></div>
  );
  if (step < 0) {
    const facts: [string, string, string, Topic][] = [["badge", "Verified shops only", tx("สมัครด้วยบัตรและบัญชี", "With your ID and bank"), "kyc"], ["wallet", "You keep 90%", tx("ค่าส่งเป็นของคุณทั้งหมด", "And all of the shipping"), "commission"], ["clock", "Paid in 3 days", tx("นับจากวันที่กดถอน", "After you withdraw"), "wallet"]];
    return (
      <div className="stack">
        <Card title={shop ? "Fix and send again" : "Sell on SAMECOR"} info="sell">
          {shop?.review_note && <p className="box">{tx("ทีมงานขอให้แก้", "Please fix")}: {shop.review_note}</p>}
          <div className="facts-3">{facts.map(([icon, a, b, about]) => <button type="button" key={a} onClick={() => explain(about)}><Icon name={icon} /><b>{a}</b><small>{b}</small></button>)}</div>
          <div className="acts start"><Btn onClick={() => next(0)}>{shop ? "Edit application" : "Apply to sell"}</Btn><Btn kind="line" onClick={() => go(`${MARKET_LINKS.shop}/rules/selling`)}>Selling rules</Btn></div>
        </Card>
        <Elsewhere />
      </div>
    );
  }
  const same = !!f.holder.trim() && plain(f.holder) === plain(f.legal);
  const digits = f.account.replace(/\D/g, "");
  const send = async () => {
    if (await act(() => m.call(me, "shop_apply", { name: f.name, bio: f.bio, legal_name: f.legal, card: f.card[0], face: f.face[0], bank: f.bank, account_name: f.holder, account_no: digits }), tx("ส่งให้ทีมตรวจแล้ว", "Sent for review"))) { sessionStorage.removeItem(draftKey(me)); window.scrollTo(0, 0); }
  };
  return (
    <div className="narrow">
      <Card title={["Your shop", "Verify your identity", "Bank account", "Check and send"][step]} info={([undefined, "kyc", "bank", "sell"] as const)[step]}>
        <Steps at={step} />
        {step === 0 && <>
          <Field label="Shop name" bad={taken ? tx("ชื่อนี้มีคนใช้แล้ว ลองชื่ออื่น", "That name is taken. Try another") : tried && f.name.trim().length < 2 && tx("ตั้งชื่อร้าน", "Give your shop a name")}><input value={f.name} maxLength={60} onChange={(e) => { setTaken(false); setF({ ...f, name: e.target.value }); }} /></Field>
          <Field label="About"><textarea rows={3} value={f.bio} maxLength={300} onChange={(e) => setF({ ...f, bio: e.target.value })} placeholder={tx("ทำงานแนวไหน ใช้เทคนิคอะไร", "What you make, and how")} /></Field>
          {buttons(f.name.trim().length > 1, "Next", () => act(async () => { if (await m.call(me, "name_free", f.name)) next(1); else setTaken(true); }))}
        </>}
        {step === 1 && <>
          <Field label="Full name on ID card" bad={tried && f.legal.trim().length < 2 && tx("ใส่ชื่อตามบัตร", "As on your ID")} hint={tx("พรีวิว: ใช้ชื่อสมมติ", "Preview: make up a name")}><input value={f.legal} onChange={(e) => setF({ ...f, legal: e.target.value })} autoComplete="off" /></Field>
          <div className="two-up">
            <PhotoInput label="ID card" max={1} value={f.card} onChange={(card) => setF({ ...f, card })} sample={SAMPLE.id} sampleOnly={!!m.you} />
            <PhotoInput label="Selfie with ID" max={1} value={f.face} onChange={(face) => setF({ ...f, face })} sample={SAMPLE.face} sampleOnly={!!m.you} />
          </div>
          {tried && !(f.card.length && f.face.length) && <p className="warn">{tx("ใส่รูปให้ครบ 2 รูป", "Add both pictures")}</p>}
          {buttons(f.legal.trim().length > 1 && !!f.card.length && !!f.face.length, "Next", () => { setF({ ...f, holder: f.holder || f.legal }); next(2); })}
        </>}
        {step === 2 && <>
          <BankFields f={f} setF={setF} />
          {f.holder && !same && <p className="warn">{tx("ชื่อบัญชีต้องตรงกับชื่อบนบัตร", "It must match the name on your ID")} ({f.legal})</p>}
          {tried && digits.length < 10 && <p className="warn">{tx("เลขบัญชีต้องมี 10–15 หลัก", "An account number has 10 to 15 digits")}</p>}
          {buttons(same && digits.length > 9, "Next", () => next(3))}
        </>}
        {step === 3 && <>
          <KV rows={[["Shop", f.name], ["Full name", f.legal], ["Bank", `${f.bank} ${digits}`]]} />
          <div className="thumbs">{[...f.card, ...f.face].map((src) => <span key={src}><img src={src} alt="" /></span>)}</div>
          <label className="check"><input type="checkbox" checked={f.agree} onChange={(e) => setF({ ...f, agree: e.target.checked })} />{tx("ผลงานเป็นของฉันเอง และยอมรับกติกาการขาย", "The works are my own, and I accept the selling rules")}</label>
          <a className="link" href={`${MARKET_LINKS.shop}/rules/selling`} target="_blank" rel="noreferrer">Read the selling rules</a>
          {tried && !f.agree && <p className="warn">{tx("ติ๊กยอมรับก่อนส่ง", "Tick the box first")}</p>}
          {buttons(f.agree, "Send for review", send)}
        </>}
      </Card>
    </div>
  );
}

export const InReview = ({ shop }: { shop: Row }) => (
  <div className="stack">
    <Card title="We are reviewing your shop" info="sell" side={<span className="tag">In review</span>}>
      <ol className="track"><li className="done"><b>Applied</b><small>{shop.applied_at ? dayTime(shop.applied_at) : ""}</small></li><li className="done"><b>In review</b></li><li><b>Shop opens</b></li></ol>
      <KV rows={[["Shop", shop.name], ["About", shop.bio || "–"]]} />
      <p className="th">{tx("รู้ผลภายใน 2 วันทำการ ทางกระดิ่งและเมล ระหว่างนี้ซื้องานได้ตามปกติ", "You hear from us within 2 business days, in the bell and by mail. You can buy meanwhile.")}</p>
    </Card>
    <Elsewhere />
  </div>
);
