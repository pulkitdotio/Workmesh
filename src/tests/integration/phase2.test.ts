import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { and, eq, sql, TransactionRollbackError } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AuthenticatedActor } from "@/lib/auth/actor";
import { connectionOptions, parseConnection } from "@/lib/db/connection";
import type { Database, Transaction } from "@/lib/db/client";
import * as schema from "@/lib/db/schema";
import { WorkspaceRepository } from "@/modules/workspaces/repository";
import { WorkspaceService } from "@/modules/workspaces/service";
import { InvitationService } from "@/modules/invitations/service";
import { generateInvitationToken } from "@/modules/invitations/token";

const testUrl = process.env.TEST_DATABASE_URL;
function sqlState(error: unknown): string | undefined {
  if (!error || typeof error !== "object") return;
  if ("code" in error) return String(error.code);
  return "cause" in error ? sqlState(error.cause) : undefined;
}
const actor = (): AuthenticatedActor =>
  ({ userId: randomUUID(), method: "bearer" }) as AuthenticatedActor;
let pool: Pool;
let db: Database;
const services = (tx: Database | Transaction) => {
  const repository = new WorkspaceRepository(tx);
  return {
    ws: new WorkspaceService(repository),
    invites: new InvitationService(repository),
  };
};
type Fixture = {
  tx: Transaction;
  a: AuthenticatedActor;
  b: AuthenticatedActor;
  c: AuthenticatedActor;
};
async function fixture(run: (f: Fixture) => Promise<void>) {
  try {
    await db.transaction(async (tx) => {
      const [a, b, c] = [actor(), actor(), actor()];
      for (const user of [a!, b!, c!]) {
        await tx.execute(
          sql`insert into auth.users(id) values (${user.userId})`,
        );
        await tx.insert(schema.profiles).values({ userId: user.userId });
      }
      await run({ tx, a: a!, b: b!, c: c! });
      tx.rollback();
    });
  } catch (error) {
    if (!(error instanceof TransactionRollbackError)) throw error;
  }
}
async function rawInvite(
  tx: Transaction,
  a: AuthenticatedActor,
  workspaceId: string,
  expired = false,
) {
  const { token, tokenHash } = generateInvitationToken();
  const [row] = await tx
    .insert(schema.workspaceInvitations)
    .values({
      workspaceId,
      createdBy: a.userId,
      tokenHash,
      role: "member",
      createdAt: new Date(Date.now() - 7200000),
      expiresAt: new Date(Date.now() + (expired ? -3600000 : 3600000)),
    })
    .returning();
  return { ...row!, token };
}

async function committedFixture(
  run: (
    a: AuthenticatedActor,
    b: AuthenticatedActor,
    workspaceId: string,
  ) => Promise<void>,
) {
  const a = actor(),
    b = actor();
  let workspaceId: string | undefined;
  try {
    for (const user of [a, b]) {
      await pool.query("insert into auth.users(id) values ($1)", [user.userId]);
      await db.insert(schema.profiles).values({ userId: user.userId });
    }
    workspaceId = (
      await services(db).ws.create(a, {
        name: "Phase2 concurrent administration synthetic",
      })
    ).id;
    await run(a, b, workspaceId);
  } finally {
    if (workspaceId) {
      await db
        .delete(schema.workspaceInvitations)
        .where(eq(schema.workspaceInvitations.workspaceId, workspaceId));
      await db
        .delete(schema.workspaces)
        .where(eq(schema.workspaces.id, workspaceId));
    }
    for (const user of [a, b]) {
      await db
        .delete(schema.profiles)
        .where(eq(schema.profiles.userId, user.userId));
      await pool.query("delete from auth.users where id=$1", [user.userId]);
    }
  }
}

async function concurrentAtWorkspace(
  workspaceId: string,
  operations: (() => Promise<unknown>)[],
) {
  const blocker = await pool.connect();
  let pending: Promise<PromiseSettledResult<unknown>[]> | undefined;
  try {
    await blocker.query("begin");
    await blocker.query(
      "select id from public.workspaces where id=$1 for update",
      [workspaceId],
    );
    pending = Promise.allSettled(operations.map((operation) => operation()));
    let waiting = 0;
    const deadline = Date.now() + 4000;
    while (waiting < operations.length && Date.now() < deadline) {
      await blocker.query("select pg_stat_clear_snapshot()");
      waiting = (
        await blocker.query(
          "select count(*)::int as count from pg_stat_activity where application_name='ai-work-os-phase2-integration' and pid<>pg_backend_pid() and wait_event_type='Lock'",
        )
      ).rows[0].count;
      if (waiting < operations.length)
        await new Promise((resolve) => setTimeout(resolve, 20));
    }
    expect(waiting).toBe(operations.length);
    await blocker.query("commit");
    return await pending;
  } finally {
    await blocker.query("rollback");
    blocker.release();
    await pending;
  }
}

describe.skipIf(!testUrl)(
  "Phase 2 real isolated PostgreSQL transactions",
  () => {
    beforeAll(async () => {
      const parsed = parseConnection(testUrl);
      if (
        !parsed.local ||
        !/^\/[a-z0-9_]+_test$/.test(parsed.url.pathname) ||
        testUrl === process.env.DATABASE_URL
      )
        throw new Error(
          "Refusing integration tests: require distinct local _test database",
        );
      pool = new Pool({
        ...connectionOptions(testUrl!),
        max: 4,
        application_name: "ai-work-os-phase2-integration",
      });
      pool.on("error", () => {});
      db = drizzle(pool, { schema });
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
    });
    afterAll(async () => {
      if (pool) await pool.end();
    });

    it("does not consume an invite or retain a bootstrapped profile when membership insertion fails", async () =>
      fixture(async ({ tx, a, b }) => {
        const { ws, invites } = services(tx);
        const w = await ws.create(a, { name: "Phase2 membership failure" });
        const invitation = await invites.create(a, w.id, { role: "member" });
        await tx
          .delete(schema.profiles)
          .where(eq(schema.profiles.userId, b.userId));
        // Validate deferred owner events before installing this test-only check.
        await tx.execute(sql`set constraints all immediate`);
        await tx.execute(
          sql`alter table public.workspace_memberships add constraint phase2_test_member_failure check (user_id <> ${sql.raw("'" + b.userId + "'::uuid")}) not valid`,
        );
        await expect(
          invites.accept(b, { token: invitation.token }),
        ).rejects.toMatchObject({ code: "CONFLICT" });
        expect(
          (await tx.select().from(schema.workspaceInvitations))[0]!.usesCount,
        ).toBe(0);
        expect(
          await tx
            .select()
            .from(schema.profiles)
            .where(eq(schema.profiles.userId, b.userId)),
        ).toHaveLength(0);
        expect(
          await new WorkspaceRepository(tx).membership(b.userId, w.id),
        ).toBeNull();
        expect(
          await tx
            .select()
            .from(schema.auditEvents)
            .where(eq(schema.auditEvents.action, "invitation.redeemed")),
        ).toHaveLength(0);
      }));

    it("serializes simultaneous role updates and duplicate removals without losing the owner", async () =>
      committedFixture(async (a, b, id) => {
        const { ws, invites } = services(db);
        const invite = await invites.create(a, id, { role: "member" });
        await invites.accept(b, { token: invite.token });
        const changes = await concurrentAtWorkspace(id, [
          () => ws.changeRole(a, id, b.userId, { role: "viewer" }),
          () => ws.changeRole(a, id, b.userId, { role: "admin" }),
        ]);
        expect(changes.every((result) => result.status === "fulfilled")).toBe(
          true,
        );
        const events = await db
          .select()
          .from(schema.auditEvents)
          .where(
            and(
              eq(schema.auditEvents.workspaceId, id),
              eq(schema.auditEvents.action, "membership.role_changed"),
            ),
          );
        expect(events).toHaveLength(2);
        const initial = events.find(
          (event) => event.metadata.previousRole === "member",
        )!;
        const terminal = events.find((event) => event !== initial)!;
        expect(terminal.metadata.previousRole).toBe(initial.metadata.role);
        expect((await ws.get(b, id)).role).toBe(terminal.metadata.role);
        const removed = await concurrentAtWorkspace(id, [
          () => ws.removeMember(a, id, b.userId),
          () => ws.removeMember(a, id, b.userId),
        ]);
        expect(
          removed.filter((result) => result.status === "fulfilled"),
        ).toHaveLength(1);
        expect(
          (
            removed.find(
              (result) => result.status === "rejected",
            ) as PromiseRejectedResult
          ).reason,
        ).toMatchObject({ code: "NOT_FOUND" });
        expect(await ws.get(a, id)).toMatchObject({ role: "owner" });
        expect(
          await db
            .select()
            .from(schema.auditEvents)
            .where(
              and(
                eq(schema.auditEvents.workspaceId, id),
                eq(schema.auditEvents.action, "membership.removed"),
              ),
            ),
        ).toHaveLength(1);
      }));

    it.each(["revoke", "deactivate"])(
      "serializes redemption racing with %s",
      async (operation) =>
        committedFixture(async (a, b, id) => {
          const { ws, invites } = services(db);
          const invite = await invites.create(a, id, { role: "member" });
          const results = await concurrentAtWorkspace(id, [
            () =>
              operation === "revoke"
                ? invites.revoke(a, id, invite.id)
                : invites.deactivate(a, id),
            () => invites.accept(b, { token: invite.token }),
          ]);
          expect(results[0]!.status).toBe("fulfilled");
          const joined = results[1]!.status === "fulfilled";
          if (!joined)
            expect((results[1] as PromiseRejectedResult).reason).toMatchObject({
              code: "INVITATION_UNAVAILABLE",
            });
          const row = (
            await db
              .select()
              .from(schema.workspaceInvitations)
              .where(eq(schema.workspaceInvitations.id, invite.id))
          )[0]!;
          expect(row.revokedAt).toBeInstanceOf(Date);
          expect(row.usesCount).toBe(joined ? 1 : 0);
          expect(
            await db
              .select()
              .from(schema.workspaceMemberships)
              .where(
                and(
                  eq(schema.workspaceMemberships.workspaceId, id),
                  eq(schema.workspaceMemberships.userId, b.userId),
                ),
              ),
          ).toHaveLength(joined ? 1 : 0);
          await expect(
            invites.accept(b, { token: invite.token }),
          ).rejects.toMatchObject({ code: "INVITATION_UNAVAILABLE" });
          if (operation === "deactivate")
            await expect(ws.get(b, id)).rejects.toMatchObject({
              code: "NOT_FOUND",
            });
        }),
    );

    it("rejects an invitation that expires while waiting for the workspace lock", async () =>
      committedFixture(async (a, b, id) => {
        const { token, tokenHash } = generateInvitationToken();
        const [invite] = await db
          .insert(schema.workspaceInvitations)
          .values({
            workspaceId: id,
            createdBy: a.userId,
            role: "member",
            tokenHash,
            expiresAt: new Date(Date.now() + 1000),
          })
          .returning();
        const blocker = await pool.connect();
        let pending: Promise<PromiseSettledResult<unknown>[]> | undefined;
        try {
          await blocker.query("begin");
          await blocker.query(
            "select id from public.workspaces where id=$1 for update",
            [id],
          );
          pending = Promise.allSettled([
            services(db).invites.accept(b, { token }),
          ]);
          // Advance real wall time only; transaction now() would still precede expiry.
          await blocker.query("select pg_sleep(1.2)");
          await blocker.query("commit");
          const results = await pending;
          expect((results[0] as PromiseRejectedResult).reason).toMatchObject({
            code: "INVITATION_UNAVAILABLE",
          });
          expect(
            (
              await db
                .select()
                .from(schema.workspaceInvitations)
                .where(eq(schema.workspaceInvitations.id, invite!.id))
            )[0]!.usesCount,
          ).toBe(0);
          expect(
            await new WorkspaceRepository(db).membership(b.userId, id),
          ).toBeNull();
        } finally {
          await blocker.query("rollback");
          blocker.release();
          await pending;
        }
      }));

    it("stores only a unique hash, safe projections, bounded roles/usage, and real foreign keys", async () =>
      fixture(async ({ tx, a }) => {
        const { ws, invites } = services(tx);
        const w = await ws.create(a, { name: "Phase2 constraints" });
        const created = await invites.create(a, w.id, { role: "viewer" });
        expect(created.token).toHaveLength(43);
        expect(created).not.toHaveProperty("tokenHash");
        const rows = await tx.select().from(schema.workspaceInvitations);
        expect(rows[0]!.tokenHash).not.toBe(created.token);
        expect(rows[0]!.tokenHash).toMatch(/^[a-f0-9]{64}$/);
        const listed = await invites.list(a, w.id);
        expect(listed.data[0]).not.toHaveProperty("tokenHash");
        expect(listed.data[0]).not.toHaveProperty("token");
        for (const change of [
          { role: "owner" },
          { usesCount: -1 },
          { usesCount: 2 },
          { maxUses: 0 },
          { maxUses: 11 },
          { tokenHash: "raw" },
          { workspaceId: randomUUID() },
          { tokenHash: rows[0]!.tokenHash },
        ]) {
          await expect(
            tx.transaction(async (sub) =>
              sub.insert(schema.workspaceInvitations).values({
                workspaceId: w.id,
                createdBy: a.userId,
                role: "member",
                tokenHash: generateInvitationToken().tokenHash,
                expiresAt: new Date(Date.now() + 3600000),
                ...change,
              } as typeof schema.workspaceInvitations.$inferInsert),
            ),
          ).rejects.toSatisfy(
            (error: unknown) =>
              sqlState(error) ===
              ("workspaceId" in change
                ? "23503"
                : change.tokenHash === rows[0]!.tokenHash
                  ? "23505"
                  : "23514"),
          );
        }
      }));

    it("redeems atomically, bootstraps the profile, and records the actual user/role audit", async () =>
      fixture(async ({ tx, a, b }) => {
        const { ws, invites } = services(tx);
        const w = await ws.create(a, { name: "Phase2 join" });
        await tx
          .delete(schema.profiles)
          .where(eq(schema.profiles.userId, b.userId));
        const invitation = await invites.create(a, w.id, { role: "member" });
        const member = await invites.accept(b, { token: invitation.token });
        expect(member).toMatchObject({
          workspaceId: w.id,
          userId: b.userId,
          role: "member",
        });
        expect(await ws.get(b, w.id)).toMatchObject({
          id: w.id,
          role: "member",
        });
        expect(
          (await tx.select().from(schema.workspaceInvitations))[0]!.usesCount,
        ).toBe(1);
        const audit = (
          await tx
            .select()
            .from(schema.auditEvents)
            .where(eq(schema.auditEvents.action, "invitation.redeemed"))
        )[0]!;
        expect(audit).toMatchObject({
          actorUserId: b.userId,
          workspaceId: w.id,
          entityId: invitation.id,
        });
        expect(JSON.stringify(audit)).not.toContain(invitation.token);
        await tx.execute(sql`set constraints all immediate`);
      }));

    it.each(["expired", "revoked", "exhausted", "unknown"])(
      "rejects %s invites using the same public error",
      async (kind) =>
        fixture(async ({ tx, a, b, c }) => {
          const { ws, invites } = services(tx);
          const w = await ws.create(a, { name: "Phase2 invalid" });
          const invitation = await rawInvite(tx, a, w.id, kind === "expired");
          if (kind === "revoked") await invites.revoke(a, w.id, invitation.id);
          if (kind === "exhausted")
            await invites.accept(c, { token: invitation.token });
          await expect(
            invites.accept(b, {
              token:
                kind === "unknown"
                  ? generateInvitationToken().token
                  : invitation.token,
            }),
          ).rejects.toMatchObject({ code: "INVITATION_UNAVAILABLE" });
          expect(
            await new WorkspaceRepository(tx).membership(b.userId, w.id),
          ).toBeNull();
        }),
    );

    it("prevents duplicate redemption/memberships and never replaces an existing role", async () =>
      fixture(async ({ tx, a, b, c }) => {
        const { ws, invites } = services(tx);
        const w = await ws.create(a, { name: "Phase2 duplicate" });
        const first = await invites.create(a, w.id, {
          role: "viewer",
          maxUses: 2,
        });
        await expect(
          invites.accept(a, { token: first.token }),
        ).rejects.toMatchObject({ code: "CONFLICT" });
        await invites.accept(b, { token: first.token });
        await expect(
          invites.accept(b, { token: first.token }),
        ).rejects.toMatchObject({ code: "CONFLICT" });
        const second = await invites.create(a, w.id, { role: "admin" });
        await expect(
          invites.accept(b, { token: second.token }),
        ).rejects.toMatchObject({ code: "CONFLICT" });
        expect(await ws.get(b, w.id)).toMatchObject({ role: "viewer" });
        await invites.accept(c, { token: first.token });
        const rows = await tx.select().from(schema.workspaceInvitations);
        expect(rows.find((r) => r.id === first.id)!.usesCount).toBe(2);
        expect(rows.find((r) => r.id === second.id)!.usesCount).toBe(0);
        await expect(
          tx.transaction(async (sub) =>
            sub.insert(schema.workspaceMemberships).values({
              workspaceId: w.id,
              userId: b.userId,
              role: "admin",
            }),
          ),
        ).rejects.toSatisfy((error: unknown) => sqlState(error) === "23505");
      }));

    it("enforces member/viewer/admin roles and protects owner at service AND SQL boundaries", async () =>
      fixture(async ({ tx, a, b }) => {
        const { ws, invites } = services(tx);
        const w = await ws.create(a, { name: "Phase2 roles" });
        const invitation = await invites.create(a, w.id, { role: "member" });
        await invites.accept(b, { token: invitation.token });
        for (const role of ["member", "viewer"] as const) {
          await ws.changeRole(a, w.id, b.userId, { role });
          await expect(
            ws.update(b, w.id, { name: "Denied" }),
          ).rejects.toMatchObject({ code: "FORBIDDEN" });
          await expect(
            invites.create(b, w.id, { role: "admin" }),
          ).rejects.toMatchObject({ code: "FORBIDDEN" });
          await expect(
            ws.removeMember(b, w.id, a.userId),
          ).rejects.toMatchObject({ code: "FORBIDDEN" });
          expect((await ws.members(b, w.id)).data).toHaveLength(2);
        }
        await ws.changeRole(a, w.id, b.userId, { role: "admin" });
        expect(
          await ws.update(b, w.id, { name: "Admin allowed" }),
        ).toMatchObject({ name: "Admin allowed" });
        await expect(invites.deactivate(b, w.id)).rejects.toMatchObject({
          code: "FORBIDDEN",
        });
        for (const acting of [a, b]) {
          await expect(
            ws.changeRole(acting, w.id, a.userId, { role: "viewer" }),
          ).rejects.toMatchObject({ code: "FORBIDDEN" });
          await expect(
            ws.removeMember(acting, w.id, a.userId),
          ).rejects.toMatchObject({ code: "FORBIDDEN" });
        }
        for (const remove of [true, false])
          await expect(
            tx.transaction(async (sub) => {
              const where = and(
                eq(schema.workspaceMemberships.workspaceId, w.id),
                eq(schema.workspaceMemberships.userId, a.userId),
              );
              if (remove)
                await sub.delete(schema.workspaceMemberships).where(where);
              else
                await sub
                  .update(schema.workspaceMemberships)
                  .set({ role: "viewer" })
                  .where(where);
              await sub.execute(sql`set constraints all immediate`);
            }),
          ).rejects.toSatisfy((error: unknown) => sqlState(error) === "23514");
        await ws.removeMember(a, w.id, b.userId);
        await expect(ws.get(b, w.id)).rejects.toMatchObject({
          code: "NOT_FOUND",
        });
        await expect(ws.removeMember(a, w.id, b.userId)).rejects.toMatchObject({
          code: "NOT_FOUND",
        });
      }));

    it("scopes every management surface and member/invitation target to its workspace", async () =>
      fixture(async ({ tx, a, b, c }) => {
        const { ws, invites } = services(tx);
        const wa = await ws.create(a, { name: "Phase2 A" });
        const wb = await ws.create(b, { name: "Phase2 B" });
        const own = await invites.create(b, wb.id, { role: "viewer" });
        await invites.accept(c, { token: own.token });
        const attempts = [
          () => ws.get(a, wb.id),
          () => ws.members(a, wb.id),
          () => ws.update(a, wb.id, { name: "No" }),
          () => ws.changeRole(a, wb.id, c.userId, { role: "admin" }),
          () => ws.removeMember(a, wb.id, c.userId),
          () => invites.create(a, wb.id, { role: "member" }),
          () => invites.list(a, wb.id),
          () => invites.revoke(a, wb.id, own.id),
          () => invites.deactivate(a, wb.id),
          () => invites.revoke(a, wa.id, own.id),
          () => ws.changeRole(a, wa.id, c.userId, { role: "viewer" }),
          () => ws.removeMember(a, wa.id, c.userId),
        ];
        for (const attempt of attempts)
          await expect(attempt()).rejects.toMatchObject({ code: "NOT_FOUND" });
        expect((await ws.list(a)).data.map((r) => r.id)).toEqual([wa.id]);
        expect(await ws.get(c, wb.id)).toMatchObject({ role: "viewer" });
      }));

    it("paginates safe member and invitation history including revoked rows", async () =>
      fixture(async ({ tx, a, b }) => {
        const { ws, invites } = services(tx);
        const w = await ws.create(a, { name: "Phase2 pages" });
        const first = await invites.create(a, w.id, { role: "member" });
        await invites.accept(b, { token: first.token });
        const second = await invites.create(a, w.id, { role: "viewer" });
        await invites.revoke(a, w.id, second.id);
        await invites.revoke(a, w.id, second.id);
        for (const list of [
          (input: object) => ws.members(b, w.id, input),
          (input: object) => invites.list(a, w.id, input),
        ]) {
          const page1 = await list({ limit: 1 });
          expect(page1.data).toHaveLength(1);
          const page2 = await list({
            limit: 1,
            cursor: page1.pagination.nextCursor,
          });
          expect(page2.data).toHaveLength(1);
          expect(page2.data[0]!.id).not.toBe(page1.data[0]!.id);
          expect(page2.pagination.nextCursor).toBeNull();
        }
        const audits = await tx
          .select()
          .from(schema.auditEvents)
          .where(eq(schema.auditEvents.action, "invitation.revoked"));
        expect(audits).toHaveLength(1);
      }));

    it("soft-deletes atomically, retains owner/audits, revokes invites and closes every access path", async () =>
      fixture(async ({ tx, a, b }) => {
        const { ws, invites } = services(tx);
        const w = await ws.create(a, { name: "Phase2 delete" });
        const keep = await ws.create(b, { name: "Phase2 retained other" });
        const invitation = await invites.create(a, w.id, { role: "member" });
        await invites.deactivate(a, w.id);
        for (const attempt of [
          () => ws.get(a, w.id),
          () => ws.update(a, w.id, { name: "No" }),
          () => ws.members(a, w.id),
          () => ws.changeRole(a, w.id, a.userId, { role: "viewer" }),
          () => ws.removeMember(a, w.id, b.userId),
          () => invites.create(a, w.id, { role: "member" }),
          () => invites.list(a, w.id),
          () => invites.revoke(a, w.id, invitation.id),
          () => invites.deactivate(a, w.id),
        ])
          await expect(attempt()).rejects.toMatchObject({ code: "NOT_FOUND" });
        await expect(
          invites.accept(b, { token: invitation.token }),
        ).rejects.toMatchObject({ code: "INVITATION_UNAVAILABLE" });
        expect((await ws.list(a)).data).toEqual([]);
        expect((await ws.me(a)).workspaces).toEqual([]);
        expect(
          await new WorkspaceRepository(tx).membership(a.userId, w.id),
        ).toBeNull();
        expect(await ws.get(b, keep.id)).toMatchObject({ id: keep.id });
        expect(
          (
            await tx
              .select()
              .from(schema.workspaceMemberships)
              .where(eq(schema.workspaceMemberships.workspaceId, w.id))
          )[0]!.role,
        ).toBe("owner");
        expect(
          (await tx.select().from(schema.workspaceInvitations))[0]!.revokedAt,
        ).toBeInstanceOf(Date);
        expect(
          (
            await tx
              .select()
              .from(schema.auditEvents)
              .where(eq(schema.auditEvents.workspaceId, w.id))
          ).map((r) => r.action),
        ).toContain("workspace.deactivated");
        await tx.execute(sql`set constraints all immediate`);
      }));

    it.each([
      "invitation.created",
      "invitation.redeemed",
      "invitation.revoked",
      "workspace.updated",
      "membership.role_changed",
      "membership.removed",
      "workspace.deactivated",
    ])(
      "rolls back the entire mutation if %s audit insertion fails",
      async (action) =>
        fixture(async ({ tx, a, b }) => {
          const { ws, invites } = services(tx);
          const w = await ws.create(a, { name: "Phase2 rollback" });
          const invite = await invites.create(a, w.id, {
            role: "member",
            maxUses: 2,
          });
          if (action.startsWith("membership."))
            await invites.accept(b, { token: invite.token });
          const before = {
            invitations: await tx.select().from(schema.workspaceInvitations),
            memberships: await tx.select().from(schema.workspaceMemberships),
            workspaces: await tx.select().from(schema.workspaces),
            audits: await tx.select().from(schema.auditEvents),
          };
          await tx.execute(
            sql`alter table public.audit_events add constraint phase2_test_audit_failure check (action <> ${sql.raw("'" + action + "'")}) not valid`,
          );
          const attempts: Record<string, () => Promise<unknown>> = {
            "invitation.created": () =>
              invites.create(a, w.id, { role: "viewer" }),
            "invitation.redeemed": () =>
              invites.accept(b, { token: invite.token }),
            "invitation.revoked": () => invites.revoke(a, w.id, invite.id),
            "workspace.updated": () =>
              ws.update(a, w.id, { name: "Must rollback" }),
            "membership.role_changed": () =>
              ws.changeRole(a, w.id, b.userId, { role: "admin" }),
            "membership.removed": () => ws.removeMember(a, w.id, b.userId),
            "workspace.deactivated": () => invites.deactivate(a, w.id),
          };
          await expect(attempts[action]!()).rejects.toMatchObject({
            code: "CONFLICT",
          });
          expect(await tx.select().from(schema.workspaceInvitations)).toEqual(
            before.invitations,
          );
          expect(await tx.select().from(schema.workspaceMemberships)).toEqual(
            before.memberships,
          );
          expect(await tx.select().from(schema.workspaces)).toEqual(
            before.workspaces,
          );
          expect(await tx.select().from(schema.auditEvents)).toEqual(
            before.audits,
          );
        }),
    );

    it("independently verifies invitation table privileges and RLS default-deny", async () =>
      fixture(async ({ tx, a }) => {
        const { ws, invites } = services(tx);
        const w = await ws.create(a, { name: "Phase2 RLS" });
        await invites.create(a, w.id, { role: "member" });
        for (const role of ["anon", "authenticated"])
          await expect(
            tx.transaction(async (sub) => {
              await sub.execute(sql.raw(`set local role ${role}`));
              await sub.execute(
                sql`select * from public.workspace_invitations`,
              );
            }),
          ).rejects.toSatisfy((error: unknown) => sqlState(error) === "42501");
        await tx.execute(
          sql`grant select on public.workspace_invitations to authenticated`,
        );
        await tx.transaction(async (sub) => {
          await sub.execute(sql`set local role authenticated`);
          expect(
            (await sub.execute(sql`select * from public.workspace_invitations`))
              .rows,
          ).toEqual([]);
          await sub.execute(sql`reset role`);
        });
      }));

    it("allows exactly one concurrent redeemer on independent connections (actual lock waits)", async () => {
      const [a, b, c] = [actor(), actor(), actor()] as const;
      let workspaceId: string | undefined;
      const { ws, invites } = services(db);
      const blocker = await pool.connect();
      let attempts: Promise<unknown>[] = [];
      try {
        for (const user of [a, b, c]) {
          await pool.query("insert into auth.users(id) values ($1)", [
            user.userId,
          ]);
          await db.insert(schema.profiles).values({ userId: user.userId });
        }
        const w = await ws.create(a, { name: "Phase2 concurrent synthetic" });
        workspaceId = w.id;
        const invitation = await invites.create(a, w.id, { role: "member" });
        await blocker.query("begin");
        await blocker.query(
          "select id from public.workspaces where id=$1 for update",
          [w.id],
        );
        attempts = [
          invites.accept(b, { token: invitation.token }),
          invites.accept(c, { token: invitation.token }),
        ];
        // Attach rejection handlers immediately while both real backends wait.
        const resultsPromise = Promise.allSettled(attempts);
        let waiting = 0;
        const deadline = Date.now() + 4000;
        while (waiting < 2 && Date.now() < deadline) {
          // PostgreSQL caches activity snapshots for a transaction; refresh before
          // observing the second backend rather than repeatedly reading the first.
          await blocker.query("select pg_stat_clear_snapshot()");
          const state = await blocker.query(
            "select count(*)::int as count from pg_stat_activity where application_name='ai-work-os-phase2-integration' and pid<>pg_backend_pid() and wait_event_type='Lock'",
          );
          waiting = state.rows[0].count;
          if (waiting < 2)
            await new Promise((resolve) => setTimeout(resolve, 20));
        }
        expect(waiting).toBe(2);
        await blocker.query("commit");
        const results = await resultsPromise;
        expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
        expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
        expect(
          (
            results.find(
              (r) => r.status === "rejected",
            ) as PromiseRejectedResult
          ).reason,
        ).toMatchObject({ code: "INVITATION_UNAVAILABLE" });
        expect(
          (
            await db
              .select()
              .from(schema.workspaceInvitations)
              .where(eq(schema.workspaceInvitations.id, invitation.id))
          )[0]!.usesCount,
        ).toBe(1);
        expect(
          await db
            .select()
            .from(schema.workspaceMemberships)
            .where(eq(schema.workspaceMemberships.workspaceId, w.id)),
        ).toHaveLength(2);
        expect(
          await db
            .select()
            .from(schema.auditEvents)
            .where(
              and(
                eq(schema.auditEvents.workspaceId, w.id),
                eq(schema.auditEvents.action, "invitation.redeemed"),
              ),
            ),
        ).toHaveLength(1);
      } finally {
        await blocker.query("rollback");
        blocker.release();
        await Promise.allSettled(attempts);
        // Only these generated IDs in an isolated loopback _test database are removed.
        if (workspaceId) {
          await db
            .delete(schema.workspaceInvitations)
            .where(eq(schema.workspaceInvitations.workspaceId, workspaceId));
          await db
            .delete(schema.workspaces)
            .where(eq(schema.workspaces.id, workspaceId));
        }
        for (const user of [a, b, c]) {
          await db
            .delete(schema.profiles)
            .where(eq(schema.profiles.userId, user.userId));
          await pool.query("delete from auth.users where id=$1", [user.userId]);
        }
      }
    });
  },
);
