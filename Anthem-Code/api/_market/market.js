/** null = nobody signed in, "service" = our own server (Stripe, timer). @typedef {string | null} Actor */
/** @typedef {{ query: (sql: string, params?: any[]) => Promise<{ rows: any[] }> }} Tx */
/** @typedef {{ transaction: (work: (tx: Tx) => Promise<any>) => Promise<any> }} Db PGlite in tests, Supabase on the server. */

/** Every read and write goes through here, under the database role of whoever asks. */
export class Market {
  /** @param {Db} db */
  constructor(db) {
    this.db = db;
  }

  /** @param {Actor} actor @param {string} sql @param {unknown[]} [params] @returns {Promise<any[]>} */
  q(actor, sql, params = []) {
    const signedIn = actor && actor !== "service";
    return this.db.transaction(async (tx) => {
      await tx.query("select set_config('mkt.user', $1, true), set_config('search_path', 'mkt_preview', true), set_config('role', $2, true)", [
        signedIn ? actor : "",
        actor === "service" ? "mkt_service" : signedIn ? "mkt_user" : "mkt_anon",
      ]);
      return (await tx.query(sql, params)).rows;
    });
  }

  /** Call one database function and return its value. @param {Actor} actor @param {string} fn @param {unknown[]} args @returns {Promise<any>} */
  async call(actor, fn, ...args) {
    if (!/^[a-z_]+$/.test(fn)) throw new Error("bad function name");
    const [row] = await this.q(actor, `select mkt_preview.${fn}(${args.map((_, i) => `$${i + 1}`).join(", ")}) as v`, args);
    return row?.v;
  }

  /** Pay without Stripe, at Stripe's prices + VAT (PromptPay 1.65 %, Thai card 3.65 % + ฿10), cleared after 7 days. @param {string} checkoutId @returns {Promise<string>} */
  async pay(checkoutId, event = `evt_sim_${crypto.randomUUID()}`, ref = `pi_sim_${checkoutId}`) {
    const [c] = await this.q("service", "select total_satang, method from checkouts where id = $1", [checkoutId]);
    if (!c) throw new Error("not_found");
    const fee = Math.round((c.method === "card" ? c.total_satang * 0.0365 + 1000 : c.total_satang * 0.0165) * 1.07);
    const [r] = await this.q("service", "select payment_succeeded($1, $2, $3, $4, 'thb', $5, clock() + interval '7 days') as v", [event, checkoutId, ref, c.total_satang, fee]);
    return r.v;
  }

  /** @param {number} hours */
  async skip(hours) {
    await this.call("service", "clock_skip", hours);
    await this.call("service", "tick");
  }
}
