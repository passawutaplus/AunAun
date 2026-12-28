import type { QUERIES } from "../../api/_market/queries.js";

export type Row = Record<string, any>;
export type Query = Extract<keyof typeof QUERIES, string>;

/** What Stripe gives to show: the code itself, a picture of it, and in test mode a page to pay on. */
export type PayCode = { data: string | null; qr: string | null; testUrl: string | null };

/** The page's side of api/market.js. */
export class Remote {
  stripe = false;

  private async post<T>(body: Row): Promise<T> {
    const res = await fetch("/api/market", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({ error: "server_error" }));
    if (!res.ok) throw new Error(data.error);
    return data.v;
  }
  async start() {
    this.stripe = (await this.post<{ stripe: boolean }>({ op: "start" })).stripe;
    return this;
  }
  q = (actor: string | null, name: Query, args: unknown[] = []) => this.post<Row[]>({ op: "read", actor, name, args });
  call = <T = any>(actor: string | null, name: string, ...args: unknown[]) => this.post<T>({ op: "call", actor, name, args });
  /** With Stripe: the QR to show. Without: paid, simulated. */
  pay = (actor: string | null, id: string) => this.post<PayCode | null>({ op: "pay", actor, id });
  sync = (actor: string | null, id: string) => this.post<null>({ op: "sync", actor, id });
  tick = () => this.post<null>({ op: "tick" });
  skip = (hours: number) => this.post<null>({ op: "skip", hours });
  reset = () => this.post<null>({ op: "reset" });
}
