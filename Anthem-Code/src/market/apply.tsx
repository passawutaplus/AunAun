import { useState } from "react";
import type { Row } from "./market";
import { BankFields, Btn, Card, Field, KV, useApp } from "./ui";
import { dayTime } from "./words";

const STEPS = ["Shop", "Identity", "Bank", "Review"];
const Steps = ({ at }: { at: number }) => (
  <ol className="track">{STEPS.map((s, i) => <li key={s} className={i <= at ? "done" : ""} aria-current={i === at ? "step" : undefined}><b>{s}</b></li>)}</ol>
);

/** Signed in, no shop yet (or sent back to fix): what selling means, then the application with KYC. */
export function Apply({ shop }: { shop?: Row }) {
  const { m, me, act } = useApp();
  const [step, setStep] = useState(-1);
  const [f, setF] = useState({ name: shop?.name ?? "", bio: shop?.bio ?? "", legal: "", card: false, face: false, bank: "KBank", holder: "", last4: "", agree: false });
  const next = (n: number) => { setStep(n); window.scrollTo(0, 0); };
  const buttons = (ok: boolean, label: string, onOk: () => unknown) => (
    <div className="acts"><Btn kind="line" onClick={() => next(step - 1)}>Back</Btn><Btn disabled={!ok} onClick={onOk}>{label}</Btn></div>
  );
  if (step < 0)
    return (
      <div className="narrow">
        <Card title={shop ? "Fix and send again" : "Sell on SAMECOR"} sub={shop ? undefined : "ตอนนี้คุณซื้องานได้แล้ว ถ้าอยากขายด้วย สมัครเปิดร้านก่อน"}>
          {shop?.review_note && <p className="box">ทีมงานขอให้แก้: {shop.review_note}</p>}
          <ul className="plain">
            <li><b>1. Apply</b><br /><small>ข้อมูลร้าน ยืนยันตัวตน และบัญชีรับเงิน</small></li>
            <li><b>2. We review</b><br /><small>ทีมงานตรวจ แล้วแจ้งผลในแอป</small></li>
            <li><b>3. Shop opens</b><br /><small>ลงขาย รับออเดอร์ และถอนเงินได้ใน My Shop</small></li>
          </ul>
          <KV rows={[["Commission", "10% ของราคางาน"], ["Shipping", "ค่าส่งเป็นของคุณทั้งหมด"], ["Payout", "โอนภายใน 3 วันหลังกดถอน"]]} />
          <div className="acts"><Btn onClick={() => next(0)}>{shop ? "Edit application" : "Apply to sell"}</Btn></div>
        </Card>
      </div>
    );
  const same = f.holder.trim() !== "" && f.holder.trim() === f.legal.trim();
  return (
    <div className="narrow">
      <Card title={["Your shop", "Verify your identity", "Bank account", "Check and send"][step]} sub={["ชื่อและคำแนะนำที่ลูกค้าจะเห็น", "พรีวิวใช้รูปตัวอย่าง อย่าใช้บัตรจริง", "เราโอนรายได้เข้าบัญชีนี้", "ตรวจอีกครั้งก่อนส่งให้ทีมงาน"][step]}>
        <Steps at={step} />
        {step === 0 && <>
          <Field label="Shop name"><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="About"><textarea rows={3} value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} placeholder="ทำงานแนวไหน ใช้เทคนิคอะไร" /></Field>
          {buttons(f.name.trim().length > 1, "Next", () => next(1))}
        </>}
        {step === 1 && <>
          <Field label="Full name on ID card"><input value={f.legal} onChange={(e) => setF({ ...f, legal: e.target.value })} autoComplete="off" placeholder="ชื่อสมมติ" /></Field>
          <div className="two-up">
            {([["card", "ID card"], ["face", "Selfie with ID"]] as const).map(([k, l]) => (
              <button type="button" key={k} className="slot" aria-pressed={f[k]} onClick={() => setF({ ...f, [k]: !f[k] })}><b>{l}</b><small>{f[k] ? "ใส่รูปตัวอย่างแล้ว" : "กดเพื่อใส่รูปตัวอย่าง"}</small></button>
            ))}
          </div>
          {buttons(f.legal.trim().length > 1 && f.card && f.face, "Next", () => { setF({ ...f, holder: f.holder || f.legal }); next(2); })}
        </>}
        {step === 2 && <>
          <BankFields f={f} setF={setF} />
          {f.holder && !same && <p className="box warn">ชื่อบัญชีต้องตรงกับชื่อบนบัตร ({f.legal})</p>}
          {buttons(same && f.last4.length === 4, "Next", () => next(3))}
        </>}
        {step === 3 && <>
          <KV rows={[["Shop", f.name], ["Full name", f.legal], ["Documents", "บัตรและรูปคู่บัตร (ตัวอย่าง)"], ["Bank", `${f.bank} ••${f.last4}`]]} />
          <label className="check"><input type="checkbox" checked={f.agree} onChange={(e) => setF({ ...f, agree: e.target.checked })} />ผลงานเป็นของฉันเอง และยอมรับกติกาการขาย</label>
          {buttons(f.agree, "Send for review", () => act(() => m.call(me, "shop_apply", f.name, f.bio, f.bank, f.holder, f.last4), "ส่งให้ทีมตรวจแล้ว"))}
        </>}
      </Card>
    </div>
  );
}

export const InReview = ({ shop }: { shop: Row }) => (
  <div className="narrow">
    <Card title="We are reviewing your shop" sub="ผลจะแจ้งในกระดิ่งด้านบน ระหว่างนี้ซื้องานได้ตามปกติ" side={<span className="tag">In review</span>}>
      <ol className="track"><li className="done"><b>Applied</b><small>{shop.applied_at ? dayTime(shop.applied_at) : ""}</small></li><li className="done"><b>In review</b></li><li><b>Shop opens</b></li></ol>
      <KV rows={[["Shop", shop.name], ["About", shop.bio || "–"]]} />
      <p className="th">พรีวิว: สลับเป็น Admin เพื่อกดอนุมัติ</p>
    </Card>
  </div>
);
