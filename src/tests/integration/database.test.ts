import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { TransactionRollbackError, and, eq, sql } from "drizzle-orm";
import { beforeAll, afterAll, describe, expect, it } from "vitest";
import { connectionOptions, parseConnection } from "@/lib/db/connection";
import * as schema from "@/lib/db/schema";
import type { Database, Transaction } from "@/lib/db/client";
import type { AuthenticatedActor } from "@/lib/auth/actor";
import { WorkspaceRepository } from "@/modules/workspaces/repository";
import { WorkspaceService } from "@/modules/workspaces/service";

const testUrl = process.env.TEST_DATABASE_URL;
let pool: Pool;
let db: Database;
const code = (error: unknown): string | undefined => {
  if (!error || typeof error !== "object") return;
  if ("code" in error) return String(error.code);
  return "cause" in error ? code(error.cause) : undefined;
};

describe.skipIf(!testUrl)(
  "real isolated PostgreSQL integrity and tenant isolation",
  () => {
    beforeAll(async () => {
      const parsed = parseConnection(testUrl);
      if (
        !parsed.local ||
        !/^\/[a-z0-9_]+_test$/.test(parsed.url.pathname) ||
        testUrl === process.env.DATABASE_URL
      )
        throw new Error(
          "Refusing integration tests: require a distinct local database ending in _test",
        );
      pool = new Pool(connectionOptions(testUrl!));
      pool.on("error", () => {});
      db = drizzle(pool, { schema });
      const journal = await pool.query(
        "select to_regclass('drizzle.__drizzle_migrations') as journal",
      );
      const tables = await pool.query(
        "select to_regclass('public.workspaces') as workspaces",
      );
      if (tables.rows[0]?.workspaces && !journal.rows[0]?.journal)
        throw new Error(
          "Refusing to modify existing tables without migration history",
        );
      // Minimal Auth references/roles exist ONLY in this explicitly isolated local DB.
      await pool.query(
        "create schema if not exists auth; create table if not exists auth.users (id uuid primary key)",
      );
      await pool.query(
        "do $$ begin if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if; if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if; end $$",
      );
      await migrate(db, { migrationsFolder: "drizzle" });
    });
    afterAll(async () => {
      if (pool) await pool.end();
    });

    async function fixture(
      check: (
        tx: Transaction,
        a: AuthenticatedActor,
        b: AuthenticatedActor,
      ) => Promise<void>,
    ) {
      try {
        await db.transaction(async (tx) => {
          const a = {
            userId: randomUUID(),
            method: "bearer",
          } as AuthenticatedActor;
          const b = {
            userId: randomUUID(),
            method: "bearer",
          } as AuthenticatedActor;
          await tx.execute(
            sql`insert into auth.users (id) values (${a.userId}), (${b.userId})`,
          );
          await tx
            .insert(schema.profiles)
            .values([{ userId: a.userId }, { userId: b.userId }]);
          await check(tx, a, b);
          tx.rollback();
        });
      } catch (error) {
        if (!(error instanceof TransactionRollbackError)) throw error;
      }
    }

    it("creates owner membership and audit atomically, and denies unrelated workspace access", async () =>
      fixture(async (tx, a, b) => {
        const service = new WorkspaceService(new WorkspaceRepository(tx));
        const wa = await service.create(a, { name: "Alpha" });
        const wb = await service.create(b, { name: "Beta" });
        await tx.execute(sql`set constraints all immediate`);
        expect((await service.list(a)).data.map((r) => r.id)).toEqual([wa.id]);
        expect((await service.list(b)).data.map((r) => r.id)).toEqual([wb.id]);
        await expect(service.get(b, wa.id)).rejects.toMatchObject({
          code: "NOT_FOUND",
        });
        expect(
          (
            await tx
              .select()
              .from(schema.workspaceMemberships)
              .where(eq(schema.workspaceMemberships.workspaceId, wa.id))
          )[0],
        ).toMatchObject({ userId: a.userId, role: "owner" });
        expect(
          (
            await tx
              .select()
              .from(schema.auditEvents)
              .where(eq(schema.auditEvents.workspaceId, wa.id))
          )[0],
        ).toMatchObject({ action: "workspace.created", actorUserId: a.userId });
      }));

    it("enforces duplicate memberships, role values, and foreign keys", async () =>
      fixture(async (tx, a) => {
        const workspace = await new WorkspaceService(
          new WorkspaceRepository(tx),
        ).create(a, { name: "Constraints" });
        const rejected = async (
          role: string,
          workspaceId = workspace.id,
          userId = a.userId,
        ) =>
          tx.transaction(async (sub) =>
            sub
              .insert(schema.workspaceMemberships)
              .values({ workspaceId, userId, role: role as "member" }),
          );
        await expect(rejected("member")).rejects.toSatisfy(
          (e: unknown) => code(e) === "23505",
        );
        await expect(rejected("superadmin")).rejects.toSatisfy(
          (e: unknown) => code(e) === "23514",
        );
        await expect(rejected("member", randomUUID())).rejects.toSatisfy(
          (e: unknown) => code(e) === "23503",
        );
      }));

    it("rejects an orphan workspace and owner removal/demotion at constraint time", async () =>
      fixture(async (tx, a) => {
        await expect(
          tx.transaction(async (sub) => {
            await sub
              .insert(schema.workspaces)
              .values({ name: "Orphan", createdBy: a.userId });
            await sub.execute(sql`set constraints all immediate`);
          }),
        ).rejects.toSatisfy((e: unknown) => code(e) === "23514");
        const workspace = await new WorkspaceService(
          new WorkspaceRepository(tx),
        ).create(a, { name: "Owner protected" });
        for (const remove of [true, false]) {
          await expect(
            tx.transaction(async (sub) => {
              const filter = eq(
                schema.workspaceMemberships.workspaceId,
                workspace.id,
              );
              if (remove)
                await sub.delete(schema.workspaceMemberships).where(filter);
              else
                await sub
                  .update(schema.workspaceMemberships)
                  .set({ role: "member" })
                  .where(filter);
              await sub.execute(sql`set constraints all immediate`);
            }),
          ).rejects.toSatisfy((e: unknown) => code(e) === "23514");
        }
      }));

    it("rolls back workspace, profile and membership if the audit write fails", async () =>
      fixture(async (tx) => {
        const actor = {
          userId: randomUUID(),
          method: "bearer",
        } as AuthenticatedActor;
        await tx.execute(
          sql`insert into auth.users(id) values (${actor.userId})`,
        );
        await tx.execute(
          sql`alter table public.audit_events add constraint test_audit_failure check (action <> 'workspace.created') not valid`,
        );
        const service = new WorkspaceService(new WorkspaceRepository(tx));
        await expect(
          service.create(actor, { name: "Must roll back" }),
        ).rejects.toMatchObject({ code: "CONFLICT" });
        expect(
          await tx
            .select()
            .from(schema.workspaces)
            .where(eq(schema.workspaces.createdBy, actor.userId)),
        ).toHaveLength(0);
        expect(
          await tx
            .select()
            .from(schema.profiles)
            .where(eq(schema.profiles.userId, actor.userId)),
        ).toHaveLength(0);
        expect(
          await tx
            .select()
            .from(schema.workspaceMemberships)
            .where(eq(schema.workspaceMemberships.userId, actor.userId)),
        ).toHaveLength(0);
      }));

    it("checks effective anon/authenticated privileges and actual read/elevation denial", async () =>
      fixture(async (tx, a) => {
        const workspace = await new WorkspaceService(
          new WorkspaceRepository(tx),
        ).create(a, { name: "Restricted" });
        await tx.execute(sql`set constraints all immediate`);
        for (const role of ["anon", "authenticated"]) {
          await expect(
            tx.transaction(async (sub) => {
              await sub.execute(sql.raw(`set local role ${role}`));
              await sub.execute(sql`select * from public.workspaces`);
            }),
          ).rejects.toSatisfy((e: unknown) => code(e) === "42501");
          await expect(
            tx.transaction(async (sub) => {
              await sub.execute(sql.raw(`set local role ${role}`));
              await sub.execute(
                sql`update public.workspace_memberships set role='owner' where workspace_id=${workspace.id}`,
              );
            }),
          ).rejects.toSatisfy((e: unknown) => code(e) === "42501");
        }
        // Prove RLS default-deny separately from table privilege denial, inside rollback.
        await tx.execute(
          sql`grant select on public.workspaces to authenticated`,
        );
        await tx.transaction(async (sub) => {
          await sub.execute(sql`set local role authenticated`);
          const result = await sub.execute(
            sql`select id from public.workspaces`,
          );
          expect(result.rows).toEqual([]);
          await sub.execute(sql`reset role`);
        });
      }));

    it("preserves referenced Auth identities and scopes workspace deletion cascades", async () =>
      fixture(async (tx, a, b) => {
        const service = new WorkspaceService(new WorkspaceRepository(tx));
        const wa = await service.create(a, { name: "Delete Alpha" });
        const wb = await service.create(b, { name: "Keep Beta" });
        await expect(
          tx.transaction(async (sub) =>
            sub.execute(sql`delete from auth.users where id=${a.userId}`),
          ),
        ).rejects.toSatisfy((e: unknown) => code(e) === "23503");
        await tx
          .delete(schema.workspaces)
          .where(eq(schema.workspaces.id, wa.id));
        await tx.execute(sql`set constraints all immediate`);
        expect(
          await tx
            .select()
            .from(schema.workspaceMemberships)
            .where(eq(schema.workspaceMemberships.workspaceId, wa.id)),
        ).toHaveLength(0);
        expect(
          await tx
            .select()
            .from(schema.auditEvents)
            .where(eq(schema.auditEvents.workspaceId, wa.id)),
        ).toHaveLength(0);
        expect(
          await tx
            .select()
            .from(schema.workspaces)
            .where(
              and(
                eq(schema.workspaces.id, wb.id),
                eq(schema.workspaces.createdBy, b.userId),
              ),
            ),
        ).toHaveLength(1);
      }));
  },
);
