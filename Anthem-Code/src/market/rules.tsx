import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { GuideBody, guideTitle, type Topic } from "./guide";
import { SELLS_FILES } from "./sells.js";
import { Back, Btn, Card, useApp } from "./ui";
import { tx } from "./words";

/** Topic and the short word on its tab. */
const BUYING: [Topic, string][] = [["protection", "Protection"], ["pay", "Paying"], ["qr", "PromptPay"], ["shipping", "Shipping"], ["receiving", "Receiving"], ...(SELLS_FILES ? [["files", "Files"] as [Topic, string]] : []), ["gift", "Gifts"], ["text", "Your text"], ["back", "Notify me"], ["returns", "Returns"], ["part", "Part refund"], ["refunds", "Refunds"], ["certificate", "Certificate"], ["chat", "Chat"]];
const SELLING: [Topic, string][] = [["sell", "Start"], ["commission", "What you get"], ["cards", "Cards"], ["shipPrice", "Shipping price"], ["ship", "Shipping"], ["reported", "Reports"], ["part", "Part refund"], ["discounts", "Discounts"], ["numbers", "Numbers"], ["wallet", "Wallet"], ["bank", "Bank"], ["vacation", "Vacation"], ["post", "Posts"], ["shopChat", "Chat"]];

/** Every rule with its picture: the same words the i buttons show. The main site's Terms do not cover the marketplace yet. */
export function Rules() {
  const { go, path } = useApp();
  const selling = path[1] === "selling";
  return <Side key={String(selling)} selling={selling} go={go} />;
}

function Side({ selling, go }: { selling: boolean; go: (p: string) => void }) {
  const list = selling ? SELLING : BUYING;
  const [on, setOn] = useState<Topic>(list[0][0]);
  const strip = useRef<HTMLDivElement>(null);
  // The strip is wider than a phone: keep the open one in view, with a bit of the one before it.
  useEffect(() => {
    const tab = strip.current?.querySelector<HTMLElement>("[aria-selected=true]");
    if (tab) strip.current!.scrollTo({ left: tab.offsetLeft - 60, behavior: "smooth" });
  }, [on]);
  const move = (e: KeyboardEvent) => {
    const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!by) return;
    const next = list[(list.findIndex(([t]) => t === on) + by + list.length) % list.length][0];
    setOn(next);
    document.getElementById(`rule-${next}`)?.focus({ preventScroll: true });
  };
  return (
    <>
      <Back to="" label="Shop" />
      <div className="rules">
        <header><h1>How it works</h1>
          <div className="chips">{([["rules", "Buying"], ["rules/selling", "Selling"]]).map(([p, l]) => <button type="button" key={p} aria-pressed={selling === p.endsWith("selling")} onClick={() => go(p)}>{l}</button>)}</div></header>
        <div className="rules-tabs" role="tablist" aria-label={selling ? "Selling" : "Buying"} ref={strip} onKeyDown={move}>
          {list.map(([t, name]) => <button type="button" role="tab" key={t} id={`rule-${t}`} aria-controls="rule" aria-selected={on === t} tabIndex={on === t ? 0 : -1} onClick={() => setOn(t)}>{name}</button>)}
        </div>
        <div role="tabpanel" id="rule" aria-labelledby={`rule-${on}`} key={on}><Card title={guideTitle(on)}><GuideBody about={on} /></Card></div>
        <Card title="Ask us"><div className="acts start"><a className="btn ghost" href="mailto:support@samecor.com">support@samecor.com</a><a className="btn ghost" href="https://lin.ee/SsLcqdK" target="_blank" rel="noreferrer">LINE @samecor</a><Btn kind="line" onClick={() => go("certificate")}>Check a certificate</Btn></div></Card>
        <p className="th">{tx("กติกาฉบับร่างสำหรับพรีวิว", "Draft rules for the preview")}</p>
      </div>
    </>
  );
}
