import "server-only";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { attachDatabasePool } from "@vercel/functions";
import { getDatabaseConfig } from "@/lib/env";
import { connectionOptions } from "@/lib/db/connection";
import * as schema from "@/lib/db/schema";

const state = globalThis as typeof globalThis & {
  workmeshDb?: ReturnType<typeof createDatabase>;
};
function createDatabase() {
  const pool = new Pool(connectionOptions(getDatabaseConfig().url));
  // Fluid can suspend idle timers. Attach once when the lazy warm-process pool
  // is created; local Node processes retain their existing pg lifecycle.
  if (process.env.VERCEL === "1") attachDatabasePool(pool);
  pool.on("error", () => console.error("Database idle connection failed."));
  return drizzle(pool, { schema });
}

// Never instantiate/connect during import, build, health, or unauthenticated calls.
export function getDatabase() {
  return (state.workmeshDb ??= createDatabase());
}
export type Database = NodePgDatabase<typeof schema>;
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
export type DatabaseSession = Database | Transaction;
