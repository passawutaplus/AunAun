import type { QUERIES } from "../../api/_market/queries.js";

export type Row = Record<string, any>;
export type Query = Extract<keyof typeof QUERIES, string>;

/** What Stripe gives to show: the code itself, a picture of it, and in test mode a page to pay on. */
export type PayCode = { data: string | null; qr: string | null; testUrl: string | null; cardUrl?: string; state?: PayState };
/** What Stripe says: booked, on its way, still to pay, or closed. */
export type PayState = "paid" | "wait" | "open" | "closed";

/** Not an answer but no answer: the network, or a server that failed. */
export const broken = (e: unknown) => !(e instanceof Error) || e instanceof TypeError || e.message === "server_error" || e.message === "undefined";

/** The page's side of api/market.js. */
export class Remote {
  stripe = false;
  /** One payment can change between QR and card (needs 022_pay_popup.sql). */
  turns = false;
  /** Goes into the trial app's address, see manifest() in api/market.js. */
  app = "";
  /** A tester: their own buyer and artist. null = us, who may be anyone. */
  you: { buyer: string; artist: string; name: string; shop: string } | null = null;

  private async post<T>(body: Row): Promise<T> {
    const res = await fetch("/api/market", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({ error: "server_error" }));
    if (!res.ok) throw new Error(data.error);
    return data.v;
  }
  async start() {
    Object.assign(this, await this.post<Pick<Remote, "stripe" | "turns" | "app" | "you">>({ op: "start" }));
    return this;
  }
  /** By the owner's or the testers' link. */
  enter = (by: { key?: string; pass?: string; name?: string }) => this.post<null>({ op: "enter", ...by });
  /** Reading is safe to repeat, so a hiccup is tried again twice before anyone hears about it. */
  async q(actor: string | null, name: Query, args: unknown[] = []): Promise<Row[]> {
    for (let left = 2; ; left--) {
      try {
        return await this.post<Row[]>({ op: "read", actor, name, args });
      } catch (e) {
        if (!left || !broken(e)) throw e;
        await new Promise((ok) => setTimeout(ok, 700));
      }
    }
  }
  call = <T = any>(actor: string | null, name: string, ...args: unknown[]) => this.post<T>({ op: "call", actor, name, args });
  /** Is this post on samecor.com, and is it this shop's? Throws when not. */
  checkPost = (actor: string | null, post: string) => this.post<null>({ op: "post_check", actor, post });
  /** This shop's own posts on samecor.com. */
  posts = (actor: string | null) => this.post<{ id: string; title: string; image: string }[]>({ op: "posts", actor });
  /** With Stripe: the QR to show. Without: paid, simulated. */
  pay = (actor: string | null, id: string) => this.post<PayCode | null>({ op: "pay", actor, id });
  sync = (actor: string | null, id: string) => this.post<PayState>({ op: "sync", actor, id });
  /** Closes what is open at Stripe, then opens the other way to pay. "paid" = too late, the money is here. */
  change = (actor: string | null, id: string, method: "qr" | "card") => this.post<"paid" | null>({ op: "switch", actor, id, method });
  cancel = (actor: string | null, id: string) => this.post<"paid" | null>({ op: "cancel", actor, id });
  /** The same cart as a payment that ran out. Answers with the payment to show: an old one, when that turns out to be paid. */
  again = (actor: string | null, id: string, request: string) => this.post<string>({ op: "again", actor, id, request });
  tick = () => this.post<null>({ op: "tick" });
  skip = (hours: number) => this.post<null>({ op: "skip", hours });
  reset = () => this.post<null>({ op: "reset" });
  /** Fills the shop with made-up works of every kind. Pressing again adds only what is missing. */
  mock = async () => {
    let added = 0;
    for (let round = 0, left = 1; left > 0; round++) {
      const r = await this.post<{ added: number; left: number }>({ op: "mock", round });
      added += r.added;
      left = r.left;
    }
    return added;
  };
}
