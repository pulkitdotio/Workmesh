import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { DatabaseSession, Transaction } from "@/lib/db/client";
import type { AuthenticatedActor } from "@/lib/auth/actor";
import {
  taskDependencies as edges,
  tasks,
  projects,
  workspaces,
  profiles,
  workspaceMemberships,
  auditEvents,
} from "@/lib/db/schema";
import { WorkspaceRepository } from "@/modules/workspaces/repository";
import { DependencyService } from "@/modules/dependency-graph/service";
import { computeRisks } from "@/modules/dependency-graph/engine";
import {
  isolatedDatabase,
  rollbackFixture,
  services,
  sqlState,
  testActor,
} from "./support";
const asOf = new Date("2026-11-06T12:00:00Z");
let state: Awaited<ReturnType<typeof isolatedDatabase>>;
const graph = (db: DatabaseSession) =>
  new DependencyService(new WorkspaceRepository(db), () => asOf);
const candidate = (a: string, b: string) => ({
  prerequisiteTaskId: a,
  dependentTaskId: b,
});
async function context(
  db: DatabaseSession,
  a: AuthenticatedActor,
  b: AuthenticatedActor,
  c: AuthenticatedActor,
) {
  const svc = services(db),
    g = graph(db);
  const wa = (await svc.ws.create(a, { name: "Phase4 isolated Alpha" })).id,
    wb = (await svc.ws.create(c, { name: "Phase4 isolated Beta" })).id;
  await db
    .insert(workspaceMemberships)
    .values({ workspaceId: wa, userId: b.userId, role: "member" });
  const pa = (await svc.projects.create(a, wa, { name: "Graph" })).id,
    pa2 = (await svc.projects.create(a, wa, { name: "Other project" })).id,
    pb = (await svc.projects.create(c, wb, { name: "Private" })).id;
  const nodes = [];
  for (const title of ["Backend API", "Frontend Integration", "QA", "Launch"])
    nodes.push((await svc.tasks.create(a, wa, pa, { title })).id);
  const foreign = (await svc.tasks.create(c, wb, pb, { title: "Foreign" })).id,
    other = (await svc.tasks.create(a, wa, pa2, { title: "Other" })).id;
  return { ...svc, g, db, a, b, c, wa, wb, pa, pa2, pb, nodes, foreign, other };
}
type Context = Awaited<ReturnType<typeof context>>;
async function fixture(
  run: (ctx: Context & { tx: Transaction }) => Promise<void>,
) {
  await rollbackFixture(state.db, async (tx, a, b, c) =>
    run({ ...(await context(tx, a, b, c)), tx }),
  );
}
async function committed(run: (ctx: Context) => Promise<void>) {
  const actors = [testActor(), testActor(), testActor()];
  let ctx: Context | undefined;
  try {
    for (const actor of actors) {
      await state.pool.query("insert into auth.users(id) values ($1)", [
        actor.userId,
      ]);
      await state.db.insert(profiles).values({ userId: actor.userId });
    }
    ctx = await context(
      state.db,
      ...(actors as [
        AuthenticatedActor,
        AuthenticatedActor,
        AuthenticatedActor,
      ]),
    );
    await run(ctx);
  } finally {
    if (ctx)
      for (const id of [ctx.wa, ctx.wb]) {
        await state.db.delete(projects).where(eq(projects.workspaceId, id));
        await state.db.delete(workspaces).where(eq(workspaces.id, id));
      }
    for (const actor of actors) {
      await state.db.delete(profiles).where(eq(profiles.userId, actor.userId));
      await state.pool.query("delete from auth.users where id=$1", [
        actor.userId,
      ]);
    }
  }
}
async function simultaneous(
  workspaceId: string,
  operations: (() => Promise<unknown>)[],
) {
  const blocker = await state.pool.connect();
  let pending: Promise<PromiseSettledResult<unknown>[]> | undefined;
  try {
    await blocker.query("begin");
    await blocker.query(
      "select id from public.workspaces where id=$1 for update",
      [workspaceId],
    );
    pending = Promise.allSettled(operations.map((op) => op()));
    let pids: number[] = [];
    const deadline = Date.now() + 4000;
    while (pids.length < operations.length && Date.now() < deadline) {
      await blocker.query("select pg_stat_clear_snapshot()");
      pids = (
        await blocker.query(
          "select pid from pg_stat_activity where application_name='ai-work-os-phase3-integration' and pid<>pg_backend_pid() and wait_event_type='Lock'",
        )
      ).rows.map((row) => row.pid);
      if (pids.length < operations.length)
        await new Promise((resolve) => setTimeout(resolve, 20));
    }
    expect(new Set(pids).size).toBe(operations.length);
    await blocker.query("commit");
    return await pending;
  } finally {
    await blocker.query("rollback");
    blocker.release();
    await pending;
  }
}
async function assertConsistent(ctx: Context) {
  const ts = await ctx.db
      .select()
      .from(tasks)
      .where(and(eq(tasks.workspaceId, ctx.wa), eq(tasks.projectId, ctx.pa))),
    es = await ctx.db
      .select()
      .from(edges)
      .where(and(eq(edges.workspaceId, ctx.wa), eq(edges.projectId, ctx.pa)));
  expect(() =>
    computeRisks(ctx.pa, { tasks: ts, edges: es }, asOf),
  ).not.toThrow();
  return { ts, es };
}
describe.skipIf(!process.env.TEST_DATABASE_URL)(
  "Phase4 real isolated PostgreSQL",
  () => {
    beforeAll(async () => {
      state = await isolatedDatabase();
    });
    afterAll(async () => {
      if (state) await state.pool.end();
    });
    it("persists directed edges, verified creator, pagination and safe atomic audits", async () =>
      fixture(async ({ g, a, b, wa, pa, nodes, tx }) => {
        const first = await g.create(
          b,
          wa,
          pa,
          candidate(nodes[0]!.toUpperCase(), nodes[1]!.toUpperCase()),
        );
        await g.create(a, wa, pa, candidate(nodes[1]!, nodes[2]!));
        expect(first).toMatchObject({
          workspaceId: wa,
          projectId: pa,
          createdBy: b.userId,
          ...candidate(nodes[0]!, nodes[1]!),
        });
        const one = await g.list(a, wa, pa, { limit: 1 }),
          two = await g.list(a, wa, pa, {
            limit: 1,
            cursor: one.pagination.nextCursor!,
          });
        expect(
          new Set([...one.data, ...two.data].map((row) => row.id)).size,
        ).toBe(2);
        expect(two.pagination.nextCursor).toBeNull();
        const audit = await tx
          .select()
          .from(auditEvents)
          .where(eq(auditEvents.entityId, first.id));
        expect(audit).toHaveLength(1);
        expect(audit[0]).toMatchObject({
          actorUserId: b.userId,
          action: "task.dependency_added",
          metadata: { projectId: pa, ...candidate(nodes[0]!, nodes[1]!) },
        });
        await g.remove(b, wa, pa, first.id);
        await expect(g.remove(b, wa, pa, first.id)).rejects.toMatchObject({
          code: "NOT_FOUND",
        });
        expect(
          await tx
            .select()
            .from(auditEvents)
            .where(eq(auditEvents.entityId, first.id)),
        ).toHaveLength(2);
      }));
    it("rejects self, duplicate and multi-hop cycles without successful mutation audits", async () =>
      fixture(async ({ g, a, wa, pa, nodes, tx }) => {
        await g.create(a, wa, pa, candidate(nodes[0]!, nodes[1]!));
        await g.create(a, wa, pa, candidate(nodes[1]!, nodes[2]!));
        const before = await tx.select().from(auditEvents);
        for (const [aId, bId, code] of [
          [nodes[0]!, nodes[0]!, "DEPENDENCY_SELF"],
          [nodes[0]!, nodes[1]!, "DEPENDENCY_EXISTS"],
          [nodes[2]!, nodes[0]!, "DEPENDENCY_CYCLE"],
        ] as const)
          await expect(
            g.create(a, wa, pa, candidate(aId, bId)),
          ).rejects.toMatchObject({ code });
        expect(await tx.select().from(auditEvents)).toEqual(before);
      }));
    it.each([
      "self",
      "duplicate",
      "missing",
      "cross_project",
      "cross_workspace",
      "scope",
    ])("enforces independent database %s constraint", async (mode) =>
      fixture(async ({ tx, a, wa, pa, nodes, other, foreign, wb }) => {
        const values = {
          workspaceId: wa,
          projectId: pa,
          createdBy: a.userId,
          ...candidate(nodes[0]!, nodes[1]!),
        };
        const expected =
          mode === "self" ? "23514" : mode === "duplicate" ? "23505" : "23503";
        if (mode === "duplicate") await tx.insert(edges).values(values);
        const invalid = {
          ...values,
          ...(mode === "self"
            ? candidate(nodes[0]!, nodes[0]!)
            : mode === "missing"
              ? candidate(nodes[0]!, randomUUID())
              : mode === "cross_project"
                ? candidate(nodes[0]!, other)
                : mode === "cross_workspace"
                  ? candidate(nodes[0]!, foreign)
                  : mode === "scope"
                    ? { workspaceId: wb }
                    : {}),
        };
        await expect(
          tx.transaction((sub) => sub.insert(edges).values(invalid)),
        ).rejects.toSatisfy((error: unknown) => sqlState(error) === expected);
      }),
    );
    it.each([
      "id",
      "workspaceId",
      "projectId",
      "prerequisiteTaskId",
      "dependentTaskId",
      "createdBy",
      "createdAt",
    ])("makes dependency %s immutable", async (field) =>
      fixture(async ({ g, a, wa, pa, nodes, tx }) => {
        const e = await g.create(a, wa, pa, candidate(nodes[0]!, nodes[1]!));
        await expect(
          tx.transaction((sub) =>
            sub
              .update(edges)
              .set({
                [field]: field === "createdAt" ? new Date(0) : randomUUID(),
              })
              .where(eq(edges.id, e.id)),
          ),
        ).rejects.toSatisfy((error: unknown) => sqlState(error) === "23514");
      }),
    );
    it("denies every graph surface across tenant and nested project scopes", async () =>
      fixture(
        async ({ g, a, c, wa, wb, pa, pa2, pb, nodes, other, foreign }) => {
          const e = await g.create(a, wa, pa, candidate(nodes[0]!, nodes[1]!));
          for (const op of [
            () => g.list(c, wa, pa),
            () => g.risks(c, wa, pa),
            () => g.create(c, wa, pa, candidate(nodes[1]!, nodes[2]!)),
            () => g.remove(c, wa, pa, e.id),
            () => g.list(a, wa, pb),
            () => g.risks(a, wa, pb),
            () => g.remove(a, wa, pa2, e.id),
            () => g.remove(a, wb, pa, e.id),
            () => g.create(a, wa, pa, candidate(nodes[0]!, other)),
            () => g.create(a, wa, pa, candidate(foreign, nodes[0]!)),
            () => g.create(a, wa, pa, candidate(foreign, foreign)),
          ])
            await expect(op()).rejects.toMatchObject({ code: "NOT_FOUND" });
          expect((await g.list(a, wa, pa)).data).toHaveLength(1);
          expect((await g.list(a, wa, pa2)).data).toEqual([]);
        },
      ));
    it("allows viewer reads, Member+ writes and immediately enforces removal", async () =>
      fixture(async ({ g, ws, a, b, wa, pa, nodes }) => {
        const e = await g.create(b, wa, pa, candidate(nodes[0]!, nodes[1]!));
        await ws.changeRole(a, wa, b.userId, { role: "viewer" });
        expect((await g.list(b, wa, pa)).data).toHaveLength(1);
        await g.risks(b, wa, pa);
        await expect(
          g.create(b, wa, pa, candidate(nodes[1]!, nodes[2]!)),
        ).rejects.toMatchObject({ code: "FORBIDDEN" });
        await expect(g.remove(b, wa, pa, e.id)).rejects.toMatchObject({
          code: "FORBIDDEN",
        });
        await ws.changeRole(a, wa, b.userId, { role: "admin" });
        await g.remove(b, wa, pa, e.id);
        await ws.removeMember(a, wa, b.userId);
        await expect(g.risks(b, wa, pa)).rejects.toMatchObject({
          code: "NOT_FOUND",
        });
      }));
    it("enforces completion/reopening while preserving timestamps, assignments and no-op audits", async () =>
      fixture(async (ctx) => {
        const { g, tasks: t, ws, a, b, wa, pa, nodes, tx } = ctx;
        await g.create(a, wa, pa, candidate(nodes[0]!, nodes[1]!));
        const before = await t.get(a, wa, pa, nodes[1]!),
          audits = await tx.select().from(auditEvents);
        await expect(
          t.update(a, wa, pa, nodes[1]!, { status: "done", title: "Rejected" }),
        ).rejects.toMatchObject({ code: "PREREQUISITE_INCOMPLETE" });
        expect(await t.get(a, wa, pa, nodes[1]!)).toEqual(before);
        expect(await tx.select().from(auditEvents)).toEqual(audits);
        await t.update(a, wa, pa, nodes[0]!, { status: "done" });
        const done = await t.update(a, wa, pa, nodes[1]!, {
          status: "done",
          assigneeId: b.userId,
        });
        await expect(
          t.update(a, wa, pa, nodes[0]!, { status: "todo" }),
        ).rejects.toMatchObject({ code: "DEPENDENT_COMPLETED" });
        const count = (await tx.select().from(auditEvents)).length;
        expect(
          (await t.update(a, wa, pa, nodes[1]!, { status: "done" }))
            .completedAt,
        ).toEqual(done.completedAt);
        expect((await tx.select().from(auditEvents)).length).toBe(count);
        await ws.removeMember(a, wa, b.userId);
        expect(await t.get(a, wa, pa, nodes[1]!)).toMatchObject({
          assigneeId: null,
          completedAt: done.completedAt,
          status: "done",
        });
        expect(
          (await t.update(a, wa, pa, nodes[1]!, { status: "in_progress" }))
            .completedAt,
        ).toBeNull();
        expect(
          (await t.update(a, wa, pa, nodes[0]!, { status: "blocked" }))
            .completedAt,
        ).toBeNull();
        await assertConsistent(ctx);
      }));
    it("rejects invalid edge to completed dependent, permits complete pair and deletion removes its requirement", async () =>
      fixture(async ({ g, tasks: t, a, wa, pa, nodes }) => {
        await t.update(a, wa, pa, nodes[1]!, { status: "done" });
        await expect(
          g.create(a, wa, pa, candidate(nodes[0]!, nodes[1]!)),
        ).rejects.toMatchObject({ code: "PREREQUISITE_INCOMPLETE" });
        await t.update(a, wa, pa, nodes[0]!, { status: "done" });
        const e = await g.create(a, wa, pa, candidate(nodes[0]!, nodes[1]!));
        await g.remove(a, wa, pa, e.id);
        await t.update(a, wa, pa, nodes[0]!, { status: "todo" });
      }));
    it("computes reproducible persisted risk evidence without mutating tasks or audits", async () =>
      fixture(async ({ g, tasks: t, a, wa, pa, nodes, tx }) => {
        for (let i = 0; i < 3; i++)
          await g.create(a, wa, pa, candidate(nodes[i]!, nodes[i + 1]!));
        await t.update(a, wa, pa, nodes[0]!, {
          status: "blocked",
          dueAt: "2026-11-06T11:59:59Z",
        });
        const ts = await tx.select().from(tasks),
          audits = await tx.select().from(auditEvents),
          result = await g.risks(a, wa, pa);
        expect(result.overdueTaskIds).toEqual([nodes[0]!]);
        expect(result.downstreamImpact).toContainEqual({
          sourceTaskId: nodes[0]!,
          affectedTaskId: nodes[3]!,
          pathTaskIds: nodes,
        });
        expect(result.blockedTasks).toHaveLength(3);
        expect(await g.risks(a, wa, pa)).toEqual(result);
        expect(await tx.select().from(tasks)).toEqual(ts);
        expect(await tx.select().from(auditEvents)).toEqual(audits);
      }));
    it("fails closed on oversized stored snapshots without disabling scoped recovery", async () =>
      fixture(async ({ g, tasks: t, a, wa, pa, nodes, tx }) => {
        await tx.execute(
          sql`insert into public.tasks(workspace_id,project_id,title,created_by) select ${wa},${pa},'Bounded graph fixture',${a.userId} from generate_series(1,1001)`,
        );
        await expect(g.risks(a, wa, pa)).rejects.toMatchObject({
          code: "GRAPH_LIMIT_EXCEEDED",
        });
        const before = await tx.select().from(auditEvents);
        await expect(
          g.create(a, wa, pa, candidate(nodes[0]!, nodes[1]!)),
        ).rejects.toMatchObject({ code: "GRAPH_LIMIT_EXCEEDED" });
        expect(await tx.select().from(auditEvents)).toEqual(before);
        expect((await g.list(a, wa, pa)).data).toEqual([]);
        await t.update(a, wa, pa, nodes[0]!, { status: "done" });
        await t.remove(a, wa, pa, nodes[1]!);
      }));
    it("cascades incoming/outgoing edges on task/project deletion and retains audit", async () =>
      fixture(
        async ({ g, tasks: t, projects: p, a, wa, pa, pa2, nodes, tx }) => {
          for (let i = 0; i < 3; i++)
            await g.create(a, wa, pa, candidate(nodes[i]!, nodes[i + 1]!));
          await t.remove(a, wa, pa, nodes[1]!);
          expect(
            (
              await tx
                .select()
                .from(auditEvents)
                .where(
                  and(
                    eq(auditEvents.entityId, nodes[1]!),
                    eq(auditEvents.action, "task.deleted"),
                  ),
                )
            )[0]!.metadata,
          ).toMatchObject({ projectId: pa, dependenciesDeleted: 2 });
          expect((await g.list(a, wa, pa)).data).toHaveLength(1);
          await t.update(a, wa, pa, nodes[2]!, { status: "done" });
          await p.remove(a, wa, pa);
          expect(
            (
              await tx
                .select()
                .from(auditEvents)
                .where(
                  and(
                    eq(auditEvents.entityId, pa),
                    eq(auditEvents.action, "project.deleted"),
                  ),
                )
            )[0]!.metadata,
          ).toMatchObject({ dependenciesDeleted: 1 });
          expect(await tx.select().from(edges)).toEqual([]);
          expect(
            await tx
              .select()
              .from(auditEvents)
              .where(eq(auditEvents.action, "task.dependency_added")),
          ).toHaveLength(3);
          await p.get(a, wa, pa2);
          await expect(g.risks(a, wa, pa)).rejects.toMatchObject({
            code: "NOT_FOUND",
          });
        },
      ));
    it("retains edges while denying every graph API for deactivated workspaces", async () =>
      fixture(async ({ g, invites, a, wa, pa, nodes, tx }) => {
        const e = await g.create(a, wa, pa, candidate(nodes[0]!, nodes[1]!));
        await invites.deactivate(a, wa);
        for (const op of [
          () => g.list(a, wa, pa),
          () => g.create(a, wa, pa, candidate(nodes[1]!, nodes[2]!)),
          () => g.remove(a, wa, pa, e.id),
          () => g.risks(a, wa, pa),
        ])
          await expect(op()).rejects.toMatchObject({ code: "NOT_FOUND" });
        expect(
          await tx.select().from(edges).where(eq(edges.id, e.id)),
        ).toHaveLength(1);
      }));
    it.each([
      "task.dependency_added",
      "task.dependency_removed",
      "task.status_changed",
      "task.deleted",
      "project.deleted",
    ])(
      "rolls back edges, tasks and audits when %s audit fails",
      async (action) =>
        fixture(async ({ g, tasks: t, projects: p, a, wa, pa, nodes, tx }) => {
          const e = await g.create(a, wa, pa, candidate(nodes[0]!, nodes[1]!));
          const snapshot = async () => ({
              edges: await tx.select().from(edges),
              tasks: await tx.select().from(tasks),
              projects: await tx.select().from(projects),
              audits: await tx.select().from(auditEvents),
            }),
            before = await snapshot();
          await tx.execute(
            sql`alter table public.audit_events add constraint phase4_audit_failure check(action <> ${sql.raw("'" + action + "'")}) not valid`,
          );
          const op =
            action === "task.dependency_added"
              ? () => g.create(a, wa, pa, candidate(nodes[1]!, nodes[2]!))
              : action === "task.dependency_removed"
                ? () => g.remove(a, wa, pa, e.id)
                : action === "task.status_changed"
                  ? () => t.update(a, wa, pa, nodes[0]!, { status: "done" })
                  : action === "task.deleted"
                    ? () => t.remove(a, wa, pa, nodes[0]!)
                    : () => p.remove(a, wa, pa);
          await expect(op()).rejects.toMatchObject({ code: "CONFLICT" });
          expect(await snapshot()).toEqual(before);
        }),
    );
    it("independently denies table privileges and RLS reads/writes for ordinary roles", async () =>
      fixture(async ({ g, a, wa, pa, nodes, tx }) => {
        await g.create(a, wa, pa, candidate(nodes[0]!, nodes[1]!));
        for (const role of ["anon", "authenticated"]) {
          await expect(
            tx.transaction(async (sub) => {
              await sub.execute(sql.raw(`set local role ${role}`));
              await sub.execute(sql`select * from public.task_dependencies`);
            }),
          ).rejects.toSatisfy((e: unknown) => sqlState(e) === "42501");
          await tx.execute(
            sql.raw(
              `grant select,insert,update,delete on public.task_dependencies to ${role}`,
            ),
          );
          await tx.transaction(async (sub) => {
            await sub.execute(sql.raw(`set local role ${role}`));
            expect(
              (await sub.execute(sql`select * from public.task_dependencies`))
                .rows,
            ).toEqual([]);
            expect(
              (
                await sub.execute(
                  sql`delete from public.task_dependencies returning id`,
                )
              ).rows,
            ).toEqual([]);
            await sub.execute(sql`reset role`);
          });
          await expect(
            tx.transaction(async (sub) => {
              await sub.execute(sql.raw(`set local role ${role}`));
              await sub.execute(
                sql`insert into public.task_dependencies(workspace_id,project_id,prerequisite_task_id,dependent_task_id,created_by) values(${wa},${pa},${nodes[1]!},${nodes[2]!},${a.userId})`,
              );
            }),
          ).rejects.toSatisfy((e: unknown) => sqlState(e) === "42501");
        }
      }));
    it.each([2, 3])(
      "serializes %i simultaneous independent cycle candidates without partial audits",
      async (size) =>
        committed(async (ctx) => {
          const { g, a, b, wa, pa, nodes, db } = ctx;
          const results = await simultaneous(
            wa,
            Array.from(
              { length: size },
              (_, i) => () =>
                g.create(
                  i % 2 ? a : b,
                  wa,
                  pa,
                  candidate(nodes[i]!, nodes[(i + 1) % size]!),
                ),
            ),
          );
          expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(
            size - 1,
          );
          expect(results.filter((r) => r.status === "rejected")).toMatchObject([
            { reason: { code: "DEPENDENCY_CYCLE" } },
          ]);
          const { es } = await assertConsistent(ctx);
          expect(es).toHaveLength(size - 1);
          expect(
            await db
              .select()
              .from(auditEvents)
              .where(
                and(
                  eq(auditEvents.workspaceId, wa),
                  eq(auditEvents.action, "task.dependency_added"),
                ),
              ),
          ).toHaveLength(size - 1);
        }),
    );
    it("serializes completion against insertion and preserves the invariant in either order", async () =>
      committed(async (ctx) => {
        const { g, tasks: t, a, b, wa, pa, nodes } = ctx;
        const results = await simultaneous(wa, [
          () => t.update(a, wa, pa, nodes[1]!, { status: "done" }),
          () => g.create(b, wa, pa, candidate(nodes[0]!, nodes[1]!)),
        ]);
        expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
        expect(results.filter((r) => r.status === "rejected")).toMatchObject([
          { reason: { code: "PREREQUISITE_INCOMPLETE" } },
        ]);
        await assertConsistent(ctx);
      }));
    it("serializes prerequisite reopening against downstream completion", async () =>
      committed(async (ctx) => {
        const { g, tasks: t, a, b, wa, pa, nodes } = ctx;
        await t.update(a, wa, pa, nodes[0]!, { status: "done" });
        await g.create(a, wa, pa, candidate(nodes[0]!, nodes[1]!));
        const results = await simultaneous(wa, [
          () => t.update(a, wa, pa, nodes[0]!, { status: "in_progress" }),
          () => t.update(b, wa, pa, nodes[1]!, { status: "done" }),
        ]);
        expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
        const failures = results.filter(
          (r) => r.status === "rejected",
        ) as PromiseRejectedResult[];
        expect(["PREREQUISITE_INCOMPLETE", "DEPENDENT_COMPLETED"]).toContain(
          failures[0]!.reason.code,
        );
        await assertConsistent(ctx);
      }));
    it("handles concurrent duplicate insertion and repeated deletion exactly once", async () =>
      committed(async (ctx) => {
        const { g, a, b, wa, pa, nodes, db } = ctx;
        const results = await simultaneous(wa, [
          () => g.create(a, wa, pa, candidate(nodes[0]!, nodes[1]!)),
          () => g.create(b, wa, pa, candidate(nodes[0]!, nodes[1]!)),
        ]);
        expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
        expect(results.filter((r) => r.status === "rejected")).toMatchObject([
          { reason: { code: "DEPENDENCY_EXISTS" } },
        ]);
        const e = (await g.list(a, wa, pa)).data[0]!;
        const removed = await simultaneous(wa, [
          () => g.remove(a, wa, pa, e.id),
          () => g.remove(b, wa, pa, e.id),
        ]);
        expect(removed.filter((r) => r.status === "fulfilled")).toHaveLength(1);
        expect(removed.filter((r) => r.status === "rejected")).toMatchObject([
          { reason: { code: "NOT_FOUND" } },
        ]);
        expect(
          await db
            .select()
            .from(auditEvents)
            .where(eq(auditEvents.entityId, e.id)),
        ).toHaveLength(2);
      }));
    it.each(["task", "project", "workspace"])(
      "coordinates insertion/risk reads with %s deletion",
      async (target) =>
        committed(async (ctx) => {
          const {
            g,
            tasks: t,
            projects: p,
            invites,
            a,
            b,
            wa,
            pa,
            nodes,
          } = ctx;
          const deletion =
            target === "task"
              ? () => t.remove(a, wa, pa, nodes[0]!)
              : target === "project"
                ? () => p.remove(a, wa, pa)
                : () => invites.deactivate(a, wa);
          const results = await simultaneous(wa, [
            () => g.create(b, wa, pa, candidate(nodes[0]!, nodes[1]!)),
            deletion,
            () => g.risks(a, wa, pa),
          ]);
          for (const result of results)
            if (result.status === "rejected")
              expect(result.reason).toMatchObject({ code: "NOT_FOUND" });
          if (target === "task") {
            expect((await g.list(a, wa, pa)).data).toEqual([]);
            await assertConsistent(ctx);
          } else
            await expect(g.risks(a, wa, pa)).rejects.toMatchObject({
              code: "NOT_FOUND",
            });
        }),
    );
  },
);
