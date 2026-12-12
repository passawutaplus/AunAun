import { lazy, Suspense, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { useIssueQuotation } from "@/hooks/useStudioDocuments";
import {
  emptyParty,
  encodeChatOffer,
  offerInstallmentAmounts,
  offerItemsSubtotal,
  offerWhtAmount,
  PAYMENT_PLAN_PRESETS,
  planFromPreset,
  summarizeOfferItems,
  type ChatOfferLineItem,
  type ChatOfferPayload,
  type PaymentPlanPresetId,
} from "@/lib/chatOffer";
import { allocateDocNumber } from "@/lib/documents/numbering";
import { offerToQuotationDocument } from "@/lib/documents/offerToDocument";
import { todayBangkok, type StudioDocumentRow } from "@/lib/documents/studioDocuments";
import { getChatPeople } from "@/server/queries/chatRooms";
import ChatSheet from "./ChatSheet";
import { baht } from "./chatFormat";
import { useChatActions, type ChatRoom } from "./useChatStore";
import { useT } from "@/lib/i18n";
import { CHS } from "../text/chatSheets";
import "../styles/chat-tools.css";

const Paper = lazy(() => import("@/components/documents/DocumentPaper").then((m) => ({ default: m.PrintableDocumentPaper })));

type Preset = Exclude<PaymentPlanPresetId, "custom">;
type Item = { id: string; name: string; qty: string; price: string };

const newItem = (): Item => ({ id: `li-${Math.random().toString(36).slice(2, 9)}`, name: "", qty: "1", price: "" });
const num = (v: string) => {
  const n = Number(v.replace(/,/g, ""));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/**
 * ทำใบเสนอราคา in a chat (the old offer dialog, short): what the work is, the price lines, who the client is (name,
 * address, tax ID), how it is paid; grouped with dividers (owner 2026-11-29). Sending records the quotation (studio_documents) and posts the quotation card; the two people pay each
 * other directly (free launch, no platform payment).
 */
export default function QuoteSheet({ room, onClose, say }: { room: Pick<ChatRoom, "id" | "other">; onClose: () => void; say: (t: string) => void }) {
  const tx = useT(CHS);
  const { user } = useAuth();
  const uid = user?.id;
  const actions = useChatActions();
  const issue = useIssueQuotation();
  const me = useQuery({ queryKey: ["sc-chat-me", uid], enabled: !!uid, staleTime: 5 * 60_000, queryFn: () => getChatPeople([uid!]) });

  const [title, setTitle] = useState("");
  const [items, setItems] = useState<Item[]>(() => [newItem()]);
  const [preset, setPreset] = useState<Preset>("once");
  const [endDate, setEndDate] = useState("");
  const [client, setClient] = useState(room.other.name);
  const [address, setAddress] = useState("");
  const [taxId, setTaxId] = useState("");
  const [corp, setCorp] = useState(false);
  const [notes, setNotes] = useState("");
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  /** The row of a send whose chat card failed: a retry posts the card again instead of a second quotation. */
  const [made, setMade] = useState<StudioDocumentRow | null>(null);
  /** One number per sheet: when a save went through but its answer was lost, the retry finds that row by number. */
  const numberRef = useRef<string | null>(null);

  const plan = useMemo(() => planFromPreset(preset), [preset]);
  const lines: ChatOfferLineItem[] = items
    .filter((it) => it.name.trim() && num(it.price) > 0)
    .map((it) => ({ id: it.id, name: it.name.trim().slice(0, 120), description: "", quantity: num(it.qty) || 1, unitPrice: Math.round(num(it.price)) }));
  const amount = Math.round(offerItemsSubtotal(lines));
  const wht = corp ? offerWhtAmount(amount, 3) : 0;
  const issuerRow = uid ? me.data?.[uid] : undefined;
  const issuerName = (issuerRow?.display_name || issuerRow?.username || "").trim();
  const clientName = client.trim().slice(0, 120);
  const clientAddress = address.trim().slice(0, 300) || null;
  const clientTaxId = taxId.replace(/\D/g, "").slice(0, 13) || null;
  const clientParty = { address: clientAddress, taxId: clientTaxId };

  const payload: ChatOfferPayload = {
    v: 4,
    title: title.trim().slice(0, 120),
    amount,
    currency: "THB",
    deliverables: summarizeOfferItems(lines),
    items: lines,
    // No "valid until" (owner 2026-11-29): a quotation holds until it is answered.
    validUntil: null,
    endDate: endDate || null,
    dueDate: endDate || null,
    clientName: clientName || null,
    clientAddress,
    clientTaxId,
    issuerName: issuerName || null,
    party: {
      issuer: { ...emptyParty("individual"), name: issuerName || null },
      client: corp ? { ...emptyParty("corporate"), companyName: clientName || null, name: clientName || null, ...clientParty } : { ...emptyParty("individual"), name: clientName || null, ...clientParty },
    },
    paymentMode: plan.length > 1 ? "deposit" : "full",
    depositPercent: plan[0]?.percent ?? 100,
    paymentPlan: plan,
    whtEnabled: corp,
    whtApplicable: corp,
    whtRate: 3,
    clientNotes: notes.trim().slice(0, 800) || null,
  };
  // One formula for every installment (also used by the invoice and receipt later).
  const rows = offerInstallmentAmounts(payload);
  const missing = !payload.title ? tx("needTitle") : !lines.length ? tx("needLine") : !clientName ? tx("needClient") : "";

  const setItem = (id: string, patch: Partial<Item>) => setItems((list) => list.map((it) => (it.id === id ? { ...it, ...patch } : it)));

  const send = async () => {
    if (busy) return;
    if (missing) {
      setErr(missing);
      return;
    }
    setBusy(true);
    setErr("");
    try {
      let doc = made;
      if (!doc) {
        const number = (numberRef.current ??= await allocateDocNumber("quotation"));
        doc = await issue.mutateAsync({ offer: { ...payload, number }, conversationId: room.id });
        setMade(doc);
      }
      await actions.sendCard(room.id, encodeChatOffer({ ...(doc.offer ?? payload), number: doc.doc_number, docId: doc.id }));
      say(tx("quoteSent"));
      onClose();
    } catch (e) {
      setErr(e instanceof Error && e.message ? e.message : tx("sendFailed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ChatSheet label={{ id: "ct-q-h" }} onClose={onClose} wide>
      <div className="cs-doc-hd">
        <div>
          <p id="ct-q-h" className="cs-h">
            {tx("makeQuote")}
          </p>
          <p className="cs-sub">{tx("quoteSub", { name: room.other.name })}</p>
        </div>
        <button type="button" className="cs-x" aria-label={tx("close")} title={tx("close")} onClick={onClose}>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>

      {preview ? (
        <div className="ct-preview">
          <Suspense fallback={<p className="cs-state">{tx("opening")}</p>}>
            <Paper doc={offerToQuotationDocument({ ...payload, number: made?.doc_number }, { draft: !made })} />
          </Suspense>
        </div>
      ) : (
        <div className="ct-form">
          <section className="ct-grp" aria-labelledby="ct-q-g1">
          <p id="ct-q-g1" className="ct-grp-h">Work</p>
          <label className="ct-f">
            <span>{tx("jobTitle")}</span>
            <input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder={tx("jobTitlePh")} />
          </label>

          <fieldset className="ct-f ct-items">
            <legend>{tx("items")}</legend>
            {items.map((it, k) => (
              <div key={it.id} className="ct-item">
                <label className="ct-item-name">
                  <span className="sc-sr">{tx("itemNo", { n: k + 1 })}</span>
                  <input value={it.name} maxLength={120} onChange={(e) => setItem(it.id, { name: e.target.value })} placeholder={tx("itemPh")} />
                </label>
                <label className="ct-item-qty">
                  <span className="sc-sr">{tx("qty")}</span>
                  <input inputMode="decimal" value={it.qty} onChange={(e) => setItem(it.id, { qty: e.target.value })} aria-label={tx("qtyOf", { n: k + 1 })} />
                </label>
                <label className="ct-item-price">
                  <span className="sc-sr">{tx("unitPrice")}</span>
                  <input inputMode="decimal" value={it.price} onChange={(e) => setItem(it.id, { price: e.target.value })} placeholder={tx("pricePh")} aria-label={tx("priceOf", { n: k + 1 })} />
                </label>
                {items.length > 1 ? (
                  <button type="button" className="ct-ib" aria-label={tx("removeItemNo", { n: k + 1 })} title={tx("removeItem")} onClick={() => setItems((list) => list.filter((x) => x.id !== it.id))}>
                    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                      <path d="M6 6l12 12M18 6L6 18" />
                    </svg>
                  </button>
                ) : null}
              </div>
            ))}
            {items.length < 20 ? (
              <button type="button" className="ct-add" onClick={() => setItems((list) => [...list, newItem()])}>
                {tx("addItem")}
              </button>
            ) : null}
          </fieldset>
          <label className="ct-f">
            <span>{tx("deliverBy")}</span>
            <input type="date" value={endDate} min={todayBangkok()} onChange={(e) => setEndDate(e.target.value)} />
          </label>
          </section>

          <section className="ct-grp" aria-labelledby="ct-q-g2">
          <p id="ct-q-g2" className="ct-grp-h">Client</p>
          <label className="ct-f">
            <span>{tx("clientName")}</span>
            <input value={client} maxLength={120} onChange={(e) => setClient(e.target.value)} />
          </label>
          <label className="ct-f">
            <span>{tx("addressOpt")}</span>
            <textarea rows={2} maxLength={300} value={address} onChange={(e) => setAddress(e.target.value)} placeholder={tx("addressPh")} />
          </label>
          <label className="ct-f">
            <span>{tx("taxIdOpt")}</span>
            <input inputMode="numeric" maxLength={17} value={taxId} onChange={(e) => setTaxId(e.target.value)} placeholder={tx("taxIdPh")} />
          </label>
          <label className="ct-check">
            <input type="checkbox" checked={corp} onChange={(e) => setCorp(e.target.checked)} />
            <span>{tx("companyWht")}</span>
          </label>
          </section>

          <section className="ct-grp" aria-labelledby="ct-q-g3">
          <p id="ct-q-g3" className="ct-grp-h">Payment</p>
          <fieldset className="ct-f">
            <legend>{tx("payInParts")}</legend>
            <div className="ct-chips">
              {PAYMENT_PLAN_PRESETS.map((p) => (
                <button key={p.id} type="button" className="ct-chip" aria-pressed={preset === p.id} onClick={() => setPreset(p.id)}>
                  {p.label}
                </button>
              ))}
            </div>
          </fieldset>
          </section>

          <section className="ct-grp" aria-labelledby="ct-q-g4">
          <p id="ct-q-g4" className="ct-grp-h">Note</p>
          <label className="ct-f">
            <span>{tx("clientNoteOpt")}</span>
            <textarea rows={2} maxLength={800} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
          </section>
        </div>
      )}

      <div className="ct-sum" aria-live="polite">
        <div className="ct-sum-row">
          <span>{tx("total")}</span>
          <span>{baht(amount)}</span>
        </div>
        {wht ? (
          <div className="ct-sum-row ct-sum-sub">
            <span>{tx("wht")}</span>
            <span>−{baht(wht)}</span>
          </div>
        ) : null}
        {rows.length > 1
          ? rows.map((r) => (
              <div key={r.no} className="ct-sum-row ct-sum-sub">
                <span>
                  {tx("part", { n: r.no })} · {r.installment.label} ({r.installment.percent}%)
                </span>
                <span>{baht(r.net)}</span>
              </div>
            ))
          : null}
        <p className="ct-note">{tx("directPay")}</p>
      </div>

      {err ? (
        <p role="alert" className="ct-err">
          {err}
        </p>
      ) : null}
      <div className="cs-acts ct-acts">
        <button type="button" className="cs-cancel" onClick={() => setPreview((v) => !v)} aria-pressed={preview}>
          {preview ? tx("backToEdit") : tx("preview")}
        </button>
        <button type="button" className="ct-go" disabled={busy} onClick={() => void send()}>
          {busy ? tx("sending") : tx("sendQuote")}
        </button>
      </div>
    </ChatSheet>
  );
}
