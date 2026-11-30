import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { StudioDocumentRow } from "@/lib/documents/studioDocuments";
import { DocCardError, useIssueInvoice, useRecordPayment } from "../useStudioDocuments";

const db = vi.hoisted(() => ({ inserts: [] as Record<string, unknown>[], sends: 0, failSend: true }));

vi.mock("@/integrations/supabase/db", () => {
  const builder = (row?: Record<string, unknown>) => {
    const b: Record<string, unknown> = {};
    const self = () => b;
    Object.assign(b, {
      insert: (r: Record<string, unknown>) => {
        db.inserts.push(r);
        return builder({ id: `doc-${db.inserts.length}`, created_at: "2026-11-30T00:00:00Z", ...r });
      },
      update: (patch: Record<string, unknown>) => builder({ id: "x", ...patch }),
      select: self,
      eq: self,
      single: () => Promise.resolve({ data: row ?? null, error: null }),
      maybeSingle: () => Promise.resolve({ data: null, error: null }),
    });
    return b;
  };
  return { sharedDb: { from: () => builder() } };
});

vi.mock("@/hooks/useChat", () => ({
  useSendMessage: () => ({
    mutateAsync: async () => {
      db.sends += 1;
      if (db.failSend) throw new Error("offline");
    },
  }),
}));

vi.mock("@/lib/documents/numbering", () => {
  let n = 0;
  return { allocateDocNumber: async (kind: string) => `${kind}-${++n}` };
});

vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "me" } }) }));

const quote = {
  id: "q1",
  kind: "quotation",
  status: "accepted",
  conversation_id: "room-1",
  client_user_id: "them",
  title: "Poster",
  client_name: "Client",
  doc_number: "quotation-0",
  offer: { v: 4, title: "Poster", amount: 1000, currency: "THB", deliverables: "", paymentMode: "full", depositPercent: 100 },
} as unknown as StudioDocumentRow;

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}>{children}</QueryClientProvider>
);

beforeEach(() => {
  db.inserts.length = 0;
  db.sends = 0;
  db.failSend = true;
});

describe("invoice / receipt retry after the chat card failed", () => {
  it("invoice: the retry posts the card of the saved invoice, no second invoice", async () => {
    const { result } = renderHook(() => useIssueInvoice(), { wrapper });
    let saved: StudioDocumentRow | null = null;
    await act(async () => {
      await result.current.mutateAsync({ quote, installmentNo: 1, dueDate: "2026-12-07" }).catch((e: unknown) => {
        expect(e).toBeInstanceOf(DocCardError);
        saved = (e as DocCardError).doc;
      });
    });
    expect(db.inserts).toHaveLength(1);
    expect(saved).not.toBeNull();

    db.failSend = false;
    let again: StudioDocumentRow | null = null;
    await act(async () => {
      again = await result.current.mutateAsync({ quote, installmentNo: 1, dueDate: "2026-12-07", reuse: saved });
    });
    expect(db.inserts).toHaveLength(1);
    expect(db.sends).toBe(2);
    expect(again).toBe(saved);
  });

  it("receipt: same, and a saved doc of another installment is not reused", async () => {
    const { result } = renderHook(() => useRecordPayment(), { wrapper });
    let saved: StudioDocumentRow | null = null;
    await act(async () => {
      await result.current
        .mutateAsync({ quote, installmentNo: 1, invoice: null, paidDate: "2026-11-30", method: "bank_transfer" })
        .catch((e: unknown) => {
          saved = (e as DocCardError).doc;
        });
    });
    expect(db.inserts).toHaveLength(1);

    db.failSend = false;
    await act(async () => {
      await result.current.mutateAsync({ quote, installmentNo: 1, invoice: null, paidDate: "2026-11-30", method: "bank_transfer", reuse: saved });
    });
    expect(db.inserts).toHaveLength(1);

    // An invoice row is never taken as this receipt.
    await act(async () => {
      await result.current.mutateAsync({
        quote,
        installmentNo: 1,
        invoice: null,
        paidDate: "2026-11-30",
        method: "bank_transfer",
        reuse: { ...(saved as unknown as StudioDocumentRow), kind: "invoice" },
      });
    });
    expect(db.inserts).toHaveLength(2);
  });
});
