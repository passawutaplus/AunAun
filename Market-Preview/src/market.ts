import type { PGlite } from "@electric-sql/pglite";

/** null = nobody signed in, "service" = our own server (webhook, timer). */
export type Actor = string | null | "service";
export type Row = Record<string, any>;

/** Every read and write goes through here, with the same database roles Supabase would use. */
export class Market {
  constructor(readonly db: PGlite) {}

  async q<T = Row>(actor: Actor, sql: string, params: unknown[] = []): Promise<T[]> {
    return this.db.transaction(async (tx) => {
      const signedIn = actor && actor !== "service";
      await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [signedIn ? actor : ""]);
      await tx.exec(`set local role ${actor === "service" ? "service_role" : signedIn ? "authenticated" : "anon"}; set local search_path = mkt_preview`);
      return (await tx.query<T>(sql, params)).rows;
    });
  }

  /** Call one database function and return its value. */
  async call<T = any>(actor: Actor, fn: string, ...args: unknown[]): Promise<T> {
    if (!/^[a-z_]+$/.test(fn)) throw new Error("bad function name");
    const [row] = await this.q<{ v: T }>(actor, `select ${fn}(${args.map((_, i) => `$${i + 1}`).join(", ")}) as v`, args);
    return row?.v;
  }

  /** What Stripe's webhook will do later. PromptPay fee 1.65 % + VAT, cleared after 7 days. */
  async pay(checkoutId: string, event = `evt_sim_${crypto.randomUUID()}`, ref = `pi_sim_${checkoutId}`) {
    const [c] = await this.q("service", "select total_satang from checkouts where id = $1", [checkoutId]);
    const fee = Math.round(c.total_satang * 0.0165 * 1.07);
    const [r] = await this.q<{ v: string }>(
      "service",
      "select payment_succeeded($1, $2, $3, $4, 'thb', $5, clock() + interval '7 days') as v",
      [event, checkoutId, ref, c.total_satang, fee],
    );
    return r.v;
  }

  async skip(hours: number) {
    await this.call("service", "clock_skip", hours);
    await this.call("service", "tick");
  }
}
