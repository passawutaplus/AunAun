import { GuideBody, guideTitle, type Topic } from "./guide";
import { SELLS_FILES } from "./sells.js";
import { Back, Btn, Card, useApp } from "./ui";
import { tx } from "./words";

const BUYING: Topic[] = ["protection", "pay", "qr", "shipping", "receiving", ...(SELLS_FILES ? (["files"] as const) : []), "returns", "part", "refunds", "certificate", "chat"];
const SELLING: Topic[] = ["sell", "commission", "cards", "shipPrice", "ship", "reported", "part", "wallet", "bank", "vacation", "post", "shopChat"];

/** Every rule with its picture: the same words the i buttons show. The main site's Terms do not cover the marketplace yet. */
export function Rules() {
  const { go, path } = useApp();
  const selling = path[1] === "selling";
  return (
    <>
      <Back to="" label="Shop" />
      <div className="rules">
        <header><h1>How it works</h1>
          <div className="chips">{([["rules", "Buying"], ["rules/selling", "Selling"]]).map(([p, l]) => <button type="button" key={p} aria-pressed={selling === p.endsWith("selling")} onClick={() => go(p)}>{l}</button>)}</div></header>
        <div className="rules-grid">{(selling ? SELLING : BUYING).map((t) => <Card key={t} title={guideTitle(t)}><GuideBody about={t} /></Card>)}</div>
        <Card title="Ask us"><div className="acts start"><a className="btn ghost" href="mailto:support@samecor.com">support@samecor.com</a><a className="btn ghost" href="https://lin.ee/SsLcqdK" target="_blank" rel="noreferrer">LINE @samecor</a><Btn kind="line" onClick={() => go("certificate")}>Check a certificate</Btn></div></Card>
        <p className="th">{tx("กติกาฉบับร่างสำหรับพรีวิว", "Draft rules for the preview")}</p>
      </div>
    </>
  );
}
