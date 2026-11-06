import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { sql, TransactionRollbackError } from "drizzle-orm";
import type { AuthenticatedActor } from "@/lib/auth/actor";
import { connectionOptions, parseConnection } from "@/lib/db/connection";
import type { Database, Transaction } from "@/lib/db/client";
import * as schema from "@/lib/db/schema";
import { WorkspaceRepository } from "@/modules/workspaces/repository";
import { WorkspaceService } from "@/modules/workspaces/service";
import { ProjectService } from "@/modules/projects/service";
import { TaskService } from "@/modules/tasks/service";
import { CommentService } from "@/modules/comments/service";
import { AuditService } from "@/modules/audit/service";
import { InvitationService } from "@/modules/invitations/service";

export function services(db: Database | Transaction) {
  const repository = new WorkspaceRepository(db);
  return {
    ws: new WorkspaceService(repository),
    projects: new ProjectService(repository),
    tasks: new TaskService(repository),
    comments: new CommentService(repository),
    audit: new AuditService(repository),
    invites: new InvitationService(repository),
  };
}
export const testActor = (): AuthenticatedActor =>
  ({ userId: randomUUID(), method: "bearer" }) as AuthenticatedActor;
export async function isolatedDatabase() {
  const url = process.env.TEST_DATABASE_URL!,
    parsed = parseConnection(url);
  if (
    !parsed.local ||
    !/^\/[a-z0-9_]+_test$/.test(parsed.url.pathname) ||
    url === process.env.DATABASE_URL
  )
    throw new Error("Require distinct isolated local _test database");
  const pool = new Pool({
    ...connectionOptions(url),
    max: 4,
    application_name: "ai-work-os-phase3-integration",
  });
  pool.on("error", () => {});
  const db = drizzle(pool, { schema });
  const state = await pool.query(
    "select to_regclass('public.workspaces') as tables, to_regclass('drizzle.__drizzle_migrations') as journal",
  );
  if (state.rows[0]?.tables && !state.rows[0]?.journal)
    throw new Error("Refusing unmanaged test tables");
  await pool.query(
    "create schema if not exists auth; create table if not exists auth.users (id uuid primary key)",
  );
  await pool.query(
    "do $$ begin if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if; if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if; end $$",
  );
  await migrate(db, { migrationsFolder: "drizzle" });
  return { pool, db };
}
export async function rollbackFixture(
  db: Database,
  run: (
    tx: Transaction,
    a: AuthenticatedActor,
    b: AuthenticatedActor,
    c: AuthenticatedActor,
  ) => Promise<void>,
) {
  try {
    await db.transaction(async (tx) => {
      const a = testActor(),
        b = testActor(),
        c = testActor();
      for (const user of [a, b, c]) {
        await tx.execute(
          sql`insert into auth.users(id) values (${user.userId})`,
        );
        await tx.insert(schema.profiles).values({ userId: user.userId });
      }
      await run(tx, a, b, c);
      tx.rollback();
    });
  } catch (error) {
    if (!(error instanceof TransactionRollbackError)) throw error;
  }
}
export function sqlState(error: unknown): string | undefined {
  if (!error || typeof error !== "object") return;
  if ("code" in error) return String(error.code);
  return "cause" in error ? sqlState(error.cause) : undefined;
}
