// Server only (reads DATABASE_URL). Import only from `+api` files and other src/server modules.
// Neon serverless driver 1.x: `sql()` is HTTP for single statements (tagged templates only);
// `withTransaction` opens a WebSocket Pool inside the request and always closes it, because
// connections can't outlive a request on Workers (EAS Hosting).

import { neon, Pool, type PoolClient } from "@neondatabase/serverless";

function databaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("[booking] DATABASE_URL isn't set");
    throw Response.json({ error: "Server misconfigured" }, { status: 500 });
  }
  return url;
}

/** HTTP query function for one-shot statements. */
export const sql = () => neon(databaseUrl());

/** Runs `fn` once more if the first attempt failed before Postgres answered (no SQLSTATE). */
export async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (sqlState(error)) throw error;
    return fn();
  }
}

/** BEGIN … COMMIT on one connection; ROLLBACK on any error. The pool is closed either way. */
export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const pool = new Pool({ connectionString: databaseUrl() });
  const client = await pool.connect();
  try {
    await client.query("begin");
    const result = await fn(client);
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback").catch(() => undefined);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

export const sqlState = (error: unknown): string | undefined =>
  typeof (error as { code?: unknown })?.code === "string" ? (error as { code: string }).code : undefined;

/** The `bookings_no_overlap` exclusion constraint fired: those nights are taken. */
export const isOverlap = (error: unknown) => sqlState(error) === "23P01";
