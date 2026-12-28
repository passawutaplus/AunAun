// The marketplace's schema (mkt_preview) is not in the Data API, so its bot talks to Postgres directly.
// Every statement runs as mkt_service, which can open that schema and none of samecor.com's tables.
import postgres from "npm:postgres@3.4.7";
import type { AskDb } from "./market-line.ts";

/** One transaction per statement, one connection per run. */
export async function withMarket<T>(work: (ask: AskDb) => Promise<T>): Promise<T> {
  const url = Deno.env.get("SUPABASE_DB_URL");
  if (!url) throw new Error("SUPABASE_DB_URL missing");
  const db = postgres(url, { prepare: false, max: 1, idle_timeout: 5, connect_timeout: 8 });
  try {
    return await work(
      async (sql, params = []) =>
        (await db.begin(async (tx) => {
          await tx`select set_config('search_path', 'mkt_preview', true), set_config('statement_timeout', '15000', true), set_config('role', 'mkt_service', true)`;
          return await tx.unsafe(sql, params);
        })) as unknown as Record<string, unknown>[],
    );
  } finally {
    await db.end({ timeout: 2 });
  }
}
