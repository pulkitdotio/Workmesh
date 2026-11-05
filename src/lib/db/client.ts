import "server-only";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { getDatabaseConfig } from "@/lib/env";
import { connectionOptions } from "@/lib/db/connection";
import * as schema from "@/lib/db/schema";

const state = globalThis as typeof globalThis & {
  aiWorkDb?: ReturnType<typeof createDatabase>;
};
function createDatabase() {
  const pool = new Pool(connectionOptions(getDatabaseConfig().url));
  pool.on("error", () => console.error("Database idle connection failed."));
  return drizzle(pool, { schema });
}

// Never instantiate/connect during import, build, health, or unauthenticated calls.
export function getDatabase() {
  return (state.aiWorkDb ??= createDatabase());
}
export type Database = NodePgDatabase<typeof schema>;
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
export type DatabaseSession = Database | Transaction;
