import { isSchemaMismatchError } from "@/lib/supabaseErrors";

/**
 * Columns (table.column) the database turned out not to have yet — its migration has not run. Remembered for
 * the session, so every later read or write leaves them out at once instead of failing first and asking again
 * (owner 2026-12-12: opening a work cost two requests every time while `projects.awards` did not exist).
 * Kept in sessionStorage too, so a reload of the tab does not pay the failed request again; a new session
 * asks again, which is how a column that has since been added gets used.
 */
const STORE_KEY = "sb-missing-columns";
const missing = new Set<string>(readStored());

function readStored(): string[] {
  try {
    const raw = typeof sessionStorage !== "undefined" ? sessionStorage.getItem(STORE_KEY) : null;
    const list: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function store() {
  try {
    sessionStorage.setItem(STORE_KEY, JSON.stringify([...missing]));
  } catch {
    // storage blocked: this page load still remembers
  }
}

export const isColumnMissing = (table: string, column: string) => missing.has(`${table}.${column}`);

/**
 * When `error` says one of `candidates` does not exist ("column projects.awards does not exist", or
 * PostgREST's "Could not find the 'awards' column of 'projects'"), remember it and return the ones it names.
 * An error that names none of them changes nothing: a guess could drop a column that does exist.
 */
export function noteMissingColumns(table: string, error: { message?: string; code?: string } | null | undefined, candidates: readonly string[]): string[] {
  if (!error || String(error.code) === "22P02" || !isSchemaMismatchError(error)) return [];
  const msg = `${error.message ?? ""} ${(error as { details?: unknown }).details ?? ""}`;
  const named = candidates.filter((c) => new RegExp(`(^|[^A-Za-z0-9_])${c}([^A-Za-z0-9_]|$)`).test(msg));
  for (const c of named) missing.add(`${table}.${c}`);
  if (named.length) store();
  return named;
}

/** Tests only. */
export function resetMissingColumnsForTests() {
  missing.clear();
  store();
}
