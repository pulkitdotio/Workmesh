import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Transaction } from "@/lib/db/client";
import type { AuthenticatedActor } from "@/lib/auth/actor";
import {
  projects,
  tasks,
  taskComments,
  workspaceMemberships,
  auditEvents,
  workspaces,
  profiles,
} from "@/lib/db/schema";
import {
  isolatedDatabase,
  rollbackFixture,
  services,
  sqlState,
  testActor,
} from "./support";

let state: Awaited<ReturnType<typeof isolatedDatabase>>;
type Context = ReturnType<typeof services> & {
  tx: Transaction;
  a: AuthenticatedActor;
  b: AuthenticatedActor;
  c: AuthenticatedActor;
  wa: string;
  wb: string;
};
async function fixture(run: (context: Context) => Promise<void>) {
  await rollbackFixture(state.db, async (tx, a, b, c) => {
    const svc = services(tx),
      wa = (await svc.ws.create(a, { name: "Phase3 isolated Alpha" })).id,
      wb = (await svc.ws.create(c, { name: "Phase3 isolated Beta" })).id;
    await tx.insert(workspaceMemberships).values([
      { workspaceId: wa, userId: b.userId, role: "member" },
      { workspaceId: wb, userId: b.userId, role: "member" },
    ]);
    await run({ tx, a, b, c, wa, wb, ...svc });
  });
}

async function committed(
  run: (
    a: AuthenticatedActor,
    b: AuthenticatedActor,
    workspaceId: string,
    projectId: string,
    taskId: string,
  ) => Promise<void>,
) {
  const a = testActor(),
    b = testActor(),
    db = state.db;
  let workspaceId: string | undefined;
  try {
    for (const user of [a, b]) {
      await state.pool.query("insert into auth.users(id) values ($1)", [
        user.userId,
      ]);
      await db.insert(profiles).values({ userId: user.userId });
    }
    const svc = services(db);
    workspaceId = (
      await svc.ws.create(a, { name: "Phase3 committed race fixture" })
    ).id;
    await db
      .insert(workspaceMemberships)
      .values({ workspaceId, userId: b.userId, role: "member" });
    const project = await svc.projects.create(a, workspaceId, {
      name: "Concurrent",
    });
    const task = await svc.tasks.create(a, workspaceId, project.id, {
      title: "Original",
    });
    await run(a, b, workspaceId, project.id, task.id);
  } finally {
    if (workspaceId) {
      await db.delete(projects).where(eq(projects.workspaceId, workspaceId));
      await db.delete(workspaces).where(eq(workspaces.id, workspaceId));
    }
    for (const user of [a, b]) {
      await db.delete(profiles).where(eq(profiles.userId, user.userId));
      await state.pool.query("delete from auth.users where id=$1", [
        user.userId,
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
    pending = Promise.allSettled(operations.map((operation) => operation()));
    let waiting = 0;
    const deadline = Date.now() + 4000;
    while (waiting < operations.length && Date.now() < deadline) {
      await blocker.query("select pg_stat_clear_snapshot()");
      waiting = (
        await blocker.query(
          "select count(*)::int as count from pg_stat_activity where application_name='ai-work-os-phase3-integration' and pid<>pg_backend_pid() and wait_event_type='Lock'",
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

describe.skipIf(!process.env.TEST_DATABASE_URL)(
  "Phase 3 real isolated PostgreSQL",
  () => {
    beforeAll(async () => {
      state = await isolatedDatabase();
    });
    afterAll(async () => {
      if (state) await state.pool.end();
    });

    it("preserves independent concurrent patches and sets completion only once", async () =>
      committed(async (a, b, wa, pa, ta) => {
        const svc = services(state.db);
        const results = await simultaneous(wa, [
          () =>
            svc.tasks.update(a, wa, pa, ta, {
              title: "Concurrent title",
              status: "done",
            }),
          () =>
            svc.tasks.update(b, wa, pa, ta, {
              priority: "urgent",
              status: "done",
            }),
        ]);
        expect(results.every((result) => result.status === "fulfilled")).toBe(
          true,
        );
        const current = await svc.tasks.get(a, wa, pa, ta);
        expect(current).toMatchObject({
          title: "Concurrent title",
          priority: "urgent",
          status: "done",
        });
        expect(current.completedAt).toBeInstanceOf(Date);
        const completed = results.map(
          (result) =>
            (result as PromiseFulfilledResult<{ completedAt: Date }>).value
              .completedAt,
        );
        expect(completed[0]).toEqual(completed[1]);
        expect(
          await state.db
            .select()
            .from(auditEvents)
            .where(
              and(
                eq(auditEvents.workspaceId, wa),
                eq(auditEvents.action, "task.status_changed"),
              ),
            ),
        ).toHaveLength(1);
      }));

    it("serializes assignment racing with membership removal, leaving no inactive assignee", async () =>
      committed(async (a, b, wa, pa, ta) => {
        const svc = services(state.db);
        const results = await simultaneous(wa, [
          () => svc.ws.removeMember(a, wa, b.userId),
          () => svc.tasks.update(a, wa, pa, ta, { assigneeId: b.userId }),
        ]);
        expect(results[0]!.status).toBe("fulfilled");
        const assigned = results[1]!;
        if (assigned.status === "rejected")
          expect(assigned.reason).toMatchObject({ code: "INVALID_ASSIGNEE" });
        expect((await svc.tasks.get(a, wa, pa, ta)).assigneeId).toBeNull();
        await expect(svc.tasks.get(b, wa, pa, ta)).rejects.toMatchObject({
          code: "NOT_FOUND",
        });
      }));

    it("serializes task mutations racing with project deletion and workspace deactivation", async () =>
      committed(async (a, b, wa, pa, ta) => {
        const svc = services(state.db);
        const deleted = await simultaneous(wa, [
          () => svc.projects.remove(a, wa, pa),
          () => svc.comments.create(b, wa, pa, ta, { body: "Race" }),
        ]);
        expect(deleted[0]!.status).toBe("fulfilled");
        const commented = deleted[1]!;
        if (commented.status === "rejected")
          expect(commented.reason).toMatchObject({ code: "NOT_FOUND" });
        expect(
          await state.db
            .select()
            .from(taskComments)
            .where(eq(taskComments.taskId, ta)),
        ).toHaveLength(0);
        const next = await svc.projects.create(a, wa, {
          name: "Inactive race",
        });
        const stopped = await simultaneous(wa, [
          () => svc.invites.deactivate(a, wa),
          () => svc.tasks.create(b, wa, next.id, { title: "Race" }),
        ]);
        expect(stopped[0]!.status).toBe("fulfilled");
        const created = stopped[1]!;
        if (created.status === "rejected")
          expect(created.reason).toMatchObject({ code: "NOT_FOUND" });
        await expect(svc.tasks.list(b, wa, next.id)).rejects.toMatchObject({
          code: "NOT_FOUND",
        });
      }));

    it("persists project CRUD, creator attribution, partial updates and retained deletion audit", async () =>
      fixture(async ({ projects: p, tasks: t, ws, audit, a, b, wa }) => {
        const project = await p.create(b, wa, {
          name: " P ",
          description: "keep",
          status: "active",
        });
        expect(project).toMatchObject({
          name: "P",
          createdBy: b.userId,
          workspaceId: wa,
        });
        expect(await p.get(a, wa, project.id)).toEqual(project);
        const updated = await p.update(b, wa, project.id, { name: "Renamed" });
        expect(updated.description).toBe("keep");
        expect(updated.status).toBe("active");
        expect(updated.updatedAt.getTime()).toBeGreaterThanOrEqual(
          project.updatedAt.getTime(),
        );
        expect(
          (await p.update(b, wa, project.id, { description: null }))
            .description,
        ).toBeNull();
        await t.create(b, wa, project.id, { title: "Cascade" });
        await expect(p.remove(b, wa, project.id)).rejects.toMatchObject({
          code: "FORBIDDEN",
        });
        await p.remove(a, wa, project.id);
        await expect(p.get(a, wa, project.id)).rejects.toMatchObject({
          code: "NOT_FOUND",
        });
        expect(
          (await audit.list(a, wa)).data.some(
            (event) =>
              event.action === "project.deleted" &&
              event.entityId === project.id,
          ),
        ).toBe(true);
        expect((await ws.get(a, wa)).id).toBe(wa);
      }));

    it("persists task defaults, precise due instants, completion/reopening and omission/null semantics", async () =>
      fixture(async ({ projects: p, tasks: t, a, b, wa }) => {
        const project = await p.create(a, wa, { name: "Lifecycle" });
        const task = await t.create(b, wa, project.id, {
          title: "Task",
          description: "retain",
          dueAt: "2026-12-15T17:30:00+05:30",
          assigneeId: b.userId,
        });
        expect(task).toMatchObject({
          createdBy: b.userId,
          status: "todo",
          priority: "medium",
          completedAt: null,
        });
        expect(task.dueAt!.toISOString()).toBe("2026-12-15T12:00:00.000Z");
        for (const status of ["in_progress", "blocked", "done"] as const)
          await t.update(b, wa, project.id, task.id, { status });
        const completed = await t.get(a, wa, project.id, task.id);
        expect(completed.completedAt).toBeInstanceOf(Date);
        const edited = await t.update(b, wa, project.id, task.id, {
          title: "Edited",
          status: "done",
          priority: "urgent",
        });
        expect(edited.completedAt).toEqual(completed.completedAt);
        expect(edited.description).toBe("retain");
        expect(edited.dueAt).toEqual(task.dueAt);
        expect(edited.assigneeId).toBe(b.userId);
        const reopened = await t.update(b, wa, project.id, task.id, {
          status: "todo",
          description: null,
          dueAt: null,
          assigneeId: null,
        });
        expect(reopened).toMatchObject({
          completedAt: null,
          description: null,
          dueAt: null,
          assigneeId: null,
        });
        expect(
          (
            await t.create(a, wa, project.id, {
              title: "Already done",
              status: "done",
            })
          ).completedAt,
        ).toBeInstanceOf(Date);
      }));

    it("validates workspace assignments in services and composite SQL constraints", async () =>
      fixture(async ({ tx, projects: p, tasks: t, ws, a, b, c, wa }) => {
        const project = await p.create(a, wa, { name: "Assignments" });
        for (const id of [c.userId, randomUUID()])
          await expect(
            t.create(a, wa, project.id, { title: "Denied", assigneeId: id }),
          ).rejects.toMatchObject({ code: "INVALID_ASSIGNEE" });
        await ws.changeRole(a, wa, b.userId, { role: "viewer" });
        const task = await t.create(a, wa, project.id, {
          title: "Viewer assignment",
          assigneeId: b.userId,
        });
        await expect(
          t.update(a, wa, project.id, task.id, { assigneeId: c.userId }),
        ).rejects.toMatchObject({ code: "INVALID_ASSIGNEE" });
        await expect(
          tx.transaction(async (sub) =>
            sub.insert(tasks).values({
              workspaceId: wa,
              projectId: project.id,
              title: "SQL denied",
              createdBy: a.userId,
              assigneeId: c.userId,
            }),
          ),
        ).rejects.toSatisfy((e: unknown) => sqlState(e) === "23503");
        expect((await t.get(a, wa, project.id, task.id)).assigneeId).toBe(
          b.userId,
        );
      }));

    it("unassigns scoped tasks and audits each assignment atomically on member removal", async () =>
      fixture(
        async ({ tx, projects: p, tasks: t, ws, audit, a, b, c, wa, wb }) => {
          const pa = await p.create(a, wa, { name: "A" }),
            pb = await p.create(c, wb, { name: "B" });
          const ta = await t.create(a, wa, pa.id, {
            title: "Assigned done",
            status: "done",
            assigneeId: b.userId,
          });
          const tb = await t.create(c, wb, pb.id, {
            title: "Other workspace",
            assigneeId: b.userId,
          });
          await expect(
            tx.transaction(async (sub) =>
              sub
                .delete(workspaceMemberships)
                .where(
                  and(
                    eq(workspaceMemberships.workspaceId, wa),
                    eq(workspaceMemberships.userId, b.userId),
                  ),
                ),
            ),
          ).rejects.toSatisfy((e: unknown) => sqlState(e) === "23503");
          await ws.removeMember(a, wa, b.userId);
          expect(await t.get(a, wa, pa.id, ta.id)).toMatchObject({
            assigneeId: null,
            completedAt: ta.completedAt,
            status: "done",
          });
          expect((await t.get(c, wb, pb.id, tb.id)).assigneeId).toBe(b.userId);
          await expect(t.get(b, wa, pa.id, ta.id)).rejects.toMatchObject({
            code: "NOT_FOUND",
          });
          const events = (await audit.list(a, wa)).data;
          expect(
            events.find((event) => event.action === "task.assigned")!.metadata,
          ).toMatchObject({
            previousAssigneeId: b.userId,
            assigneeId: null,
            reason: "membership_removed",
          });
          expect(
            events.find((event) => event.action === "membership.removed")!
              .metadata.unassignedTasks,
          ).toBe(1);
        },
      ));

    it.each(["viewer", "member", "admin"] as const)(
      "enforces all work-item/audit permissions for %s",
      async (role) =>
        fixture(
          async ({ projects: p, tasks: t, comments, audit, ws, a, b, wa }) => {
            const project = await p.create(a, wa, { name: "Roles" }),
              task = await t.create(a, wa, project.id, { title: "Read" });
            await ws.changeRole(a, wa, b.userId, { role });
            await p.get(b, wa, project.id);
            await t.get(b, wa, project.id, task.id);
            await comments.list(b, wa, project.id, task.id);
            const writes = [
              () => p.create(b, wa, { name: "Write" }),
              () => p.update(b, wa, project.id, { name: "Write" }),
              () => t.create(b, wa, project.id, { title: "Write" }),
              () => t.update(b, wa, project.id, task.id, { priority: "high" }),
              () =>
                comments.create(b, wa, project.id, task.id, { body: "Write" }),
            ];
            for (const operation of writes)
              if (role === "viewer")
                await expect(operation()).rejects.toMatchObject({
                  code: "FORBIDDEN",
                });
              else await operation();
            if (role === "admin") {
              await audit.list(b, wa);
              await p.remove(b, wa, project.id);
            } else {
              await expect(audit.list(b, wa)).rejects.toMatchObject({
                code: "FORBIDDEN",
              });
              await expect(p.remove(b, wa, project.id)).rejects.toMatchObject({
                code: "FORBIDDEN",
              });
            }
            if (role === "viewer")
              await expect(
                t.remove(b, wa, project.id, task.id),
              ).rejects.toMatchObject({ code: "FORBIDDEN" });
            else if (role === "member")
              await t.remove(b, wa, project.id, task.id);
          },
        ),
    );

    it("denies all nested workspace/project/task mismatches and unrelated audit reads", async () =>
      fixture(
        async ({ projects: p, tasks: t, comments, audit, a, c, wa, wb }) => {
          const pa = await p.create(a, wa, { name: "A" }),
            pa2 = await p.create(a, wa, { name: "A2" }),
            pb = await p.create(c, wb, { name: "B" });
          const ta = await t.create(a, wa, pa.id, { title: "A task" });
          const operations = [
            () => p.get(a, wa, pb.id),
            () => p.update(a, wa, pb.id, { name: "No" }),
            () => p.remove(a, wa, pb.id),
            () => t.list(a, wa, pb.id),
            () => t.create(a, wa, pb.id, { title: "No" }),
            () => t.get(a, wa, pa2.id, ta.id),
            () => t.update(a, wa, pa2.id, ta.id, { title: "No" }),
            () => t.remove(a, wa, pa2.id, ta.id),
            () => comments.list(a, wa, pa2.id, ta.id),
            () => comments.create(a, wa, pa2.id, ta.id, { body: "No" }),
            () => p.get(c, wa, pa.id),
            () => t.get(c, wa, pa.id, ta.id),
            () => audit.list(c, wa),
          ];
          for (const operation of operations)
            await expect(operation()).rejects.toMatchObject({
              code: "NOT_FOUND",
            });
        },
      ));

    it("rejects invalid SQL enums/lengths/completion and scope mutations independently", async () =>
      fixture(async ({ tx, projects: p, tasks: t, a, c, wa, wb }) => {
        const pa = await p.create(a, wa, { name: "A" }),
          pb = await p.create(c, wb, { name: "B" });
        for (const change of [
          { status: "invalid" },
          { title: " " },
          { priority: "invalid" },
          { status: "done" },
          { description: "x".repeat(4001) },
        ])
          await expect(
            tx.transaction(async (sub) =>
              sub.insert(tasks).values({
                workspaceId: wa,
                projectId: pa.id,
                title: "T",
                createdBy: a.userId,
                ...change,
              } as typeof tasks.$inferInsert),
            ),
          ).rejects.toSatisfy((e: unknown) => sqlState(e) === "23514");
        await expect(
          tx.transaction(async (sub) =>
            sub.insert(tasks).values({
              workspaceId: wa,
              projectId: pb.id,
              title: "Wrong scope",
              createdBy: a.userId,
            }),
          ),
        ).rejects.toSatisfy((e: unknown) => sqlState(e) === "23503");
        for (const change of [
          { name: " " },
          { status: "invalid" },
          { description: "x".repeat(4001) },
        ])
          await expect(
            tx.transaction(async (sub) =>
              sub.insert(projects).values({
                workspaceId: wa,
                createdBy: a.userId,
                name: "P",
                ...change,
              } as typeof projects.$inferInsert),
            ),
          ).rejects.toSatisfy((e: unknown) => sqlState(e) === "23514");
        const task = await t.create(a, wa, pa.id, { title: "Immutable" });
        for (const change of [
          { projectId: pb.id },
          { workspaceId: wb },
          { createdBy: c.userId },
        ])
          await expect(
            tx.transaction(async (sub) =>
              sub.update(tasks).set(change).where(eq(tasks.id, task.id)),
            ),
          ).rejects.toSatisfy((e: unknown) => sqlState(e) === "23514");
        await expect(
          tx.transaction(async (sub) =>
            sub
              .update(projects)
              .set({ workspaceId: wb })
              .where(eq(projects.id, pa.id)),
          ),
        ).rejects.toSatisfy((e: unknown) => sqlState(e) === "23514");
        await expect(
          tx.transaction(async (sub) =>
            sub.insert(tasks).values({
              id: task.id,
              workspaceId: wa,
              projectId: pa.id,
              title: "Duplicate",
              createdBy: a.userId,
            }),
          ),
        ).rejects.toSatisfy((e: unknown) => sqlState(e) === "23505");
      }));

    it("persists comments with verified authors and composite referential integrity", async () =>
      fixture(async ({ tx, projects: p, tasks: t, comments, a, b, wa }) => {
        const pa = await p.create(a, wa, { name: "Comments" }),
          pb = await p.create(a, wa, { name: "Wrong project" });
        const task = await t.create(a, wa, pa.id, { title: "Commented" });
        const comment = await comments.create(b, wa, pa.id, task.id, {
          body: " hello ",
        });
        expect(comment).toMatchObject({
          workspaceId: wa,
          projectId: pa.id,
          taskId: task.id,
          authorId: b.userId,
          body: "hello",
        });
        expect((await comments.list(a, wa, pa.id, task.id)).data).toHaveLength(
          1,
        );
        await expect(
          tx.transaction(async (sub) =>
            sub.insert(taskComments).values({
              workspaceId: wa,
              projectId: pb.id,
              taskId: task.id,
              authorId: a.userId,
              body: "Wrong",
            }),
          ),
        ).rejects.toSatisfy((e: unknown) => sqlState(e) === "23503");
        await expect(
          tx.transaction(async (sub) =>
            sub.insert(taskComments).values({
              workspaceId: wa,
              projectId: pa.id,
              taskId: task.id,
              authorId: a.userId,
              body: " ",
            }),
          ),
        ).rejects.toSatisfy((e: unknown) => sqlState(e) === "23514");
        await expect(
          tx.transaction(async (sub) =>
            sub
              .update(taskComments)
              .set({ projectId: pb.id })
              .where(eq(taskComments.id, comment.id)),
          ),
        ).rejects.toSatisfy((e: unknown) => sqlState(e) === "23514");
      }));

    it("cascades only targeted projects/tasks/comments while retaining workspace audits", async () =>
      fixture(async ({ tx, projects: p, tasks: t, comments, a, wa }) => {
        const pa = await p.create(a, wa, { name: "Delete project" }),
          pb = await p.create(a, wa, { name: "Keep project" });
        const ta = await t.create(a, wa, pa.id, { title: "Delete task" }),
          ta2 = await t.create(a, wa, pa.id, { title: "Cascade task" }),
          tb = await t.create(a, wa, pb.id, { title: "Keep task" });
        for (const [projectId, taskId] of [
          [pa.id, ta.id],
          [pa.id, ta2.id],
          [pb.id, tb.id],
        ])
          await comments.create(a, wa, projectId!, taskId!, {
            body: "Comment",
          });
        await t.remove(a, wa, pa.id, ta.id);
        expect(
          await tx
            .select()
            .from(taskComments)
            .where(eq(taskComments.taskId, ta.id)),
        ).toHaveLength(0);
        await expect(t.get(a, wa, pa.id, ta.id)).rejects.toMatchObject({
          code: "NOT_FOUND",
        });
        await p.remove(a, wa, pa.id);
        expect(
          await tx.select().from(tasks).where(eq(tasks.projectId, pa.id)),
        ).toHaveLength(0);
        expect(
          await tx
            .select()
            .from(taskComments)
            .where(eq(taskComments.projectId, pa.id)),
        ).toHaveLength(0);
        expect((await comments.list(a, wa, pb.id, tb.id)).data).toHaveLength(1);
        expect(
          (
            await tx
              .select()
              .from(auditEvents)
              .where(eq(auditEvents.workspaceId, wa))
          ).filter(
            (event) =>
              event.action === "project.deleted" ||
              event.action === "task.deleted",
          ),
        ).toHaveLength(2);
      }));

    it("paginates and combines project/task status, priority and assignee filters", async () =>
      fixture(async ({ projects: p, tasks: t, a, b, wa }) => {
        const pa = await p.create(a, wa, { name: "P" });
        await p.create(a, wa, { name: "P2", status: "active" });
        expect((await p.list(a, wa, { status: "active" })).data).toHaveLength(
          1,
        );
        const first = await p.list(a, wa, { limit: 1 });
        expect(
          (
            await p.list(a, wa, {
              limit: 1,
              cursor: first.pagination.nextCursor,
            })
          ).data[0]!.id,
        ).not.toBe(first.data[0]!.id);
        const target = await t.create(a, wa, pa.id, {
          title: "Filter",
          status: "blocked",
          priority: "high",
          assigneeId: b.userId,
        });
        await t.create(a, wa, pa.id, { title: "Unassigned", priority: "high" });
        await t.create(a, wa, pa.id, {
          title: "Low",
          priority: "low",
          assigneeId: b.userId,
        });
        expect(
          (
            await t.list(a, wa, pa.id, {
              status: "blocked",
              priority: "high",
              assigneeId: b.userId,
            })
          ).data.map((row) => row.id),
        ).toEqual([target.id]);
        expect(
          (await t.list(a, wa, pa.id, { assigneeId: "unassigned" })).data,
        ).toHaveLength(1);
        const seen: string[] = [];
        let cursor: string | undefined;
        do {
          const page = await t.list(a, wa, pa.id, {
            limit: 1,
            ...(cursor ? { cursor } : {}),
          });
          seen.push(...page.data.map((row) => row.id));
          cursor = page.pagination.nextCursor ?? undefined;
        } while (cursor && seen.length < 10);
        expect(seen).toHaveLength(3);
        expect(new Set(seen).size).toBe(3);
      }));

    it("paginates chronological comments and newest-first audits without microsecond loss", async () =>
      fixture(async ({ tx, projects: p, tasks: t, comments, audit, a, wa }) => {
        const pa = await p.create(a, wa, { name: "Precision" }),
          task = await t.create(a, wa, pa.id, { title: "Precision" });
        for (const fraction of ["123001", "123002", "123002"]) {
          await tx.execute(
            sql`insert into public.task_comments(workspace_id, project_id, task_id, author_id, body, created_at) values (${wa}, ${pa.id}, ${task.id}, ${a.userId}, 'Precision', ${"2026-11-06T00:00:00." + fraction + "Z"}::timestamptz)`,
          );
          await tx.execute(
            sql`insert into public.audit_events(workspace_id, actor_user_id, actor_type, action, entity_type, entity_id, metadata, created_at) values (${wa}, ${a.userId}, 'user', 'test.precision', 'task', ${task.id}, '{}', ${"2026-11-06T00:00:00." + fraction + "Z"}::timestamptz)`,
          );
        }
        for (const [list, expectedCount] of [
          [(input: object) => comments.list(a, wa, pa.id, task.id, input), 3],
          [(input: object) => audit.list(a, wa, input), 6],
        ] as const) {
          const seen: string[] = [];
          let cursor: string | undefined;
          do {
            const page = await list({
              limit: 1,
              ...(cursor ? { cursor } : {}),
            });
            seen.push(...page.data.map((row) => row.id));
            cursor = page.pagination.nextCursor ?? undefined;
          } while (cursor && seen.length < 15);
          expect(new Set(seen).size).toBe(seen.length);
          expect(seen.length).toBe(expectedCount);
          expect(cursor).toBeUndefined();
          expect(seen.length).toBeGreaterThanOrEqual(3);
        }
        expect((await comments.list(a, wa, pa.id, task.id)).data).toHaveLength(
          3,
        );
        expect(
          (await audit.list(a, wa)).data.filter(
            (event) => event.action === "test.precision",
          ),
        ).toHaveLength(3);
      }));

    it("rejects every new access path after workspace deactivation without deleting history", async () =>
      fixture(
        async ({
          tx,
          projects: p,
          tasks: t,
          comments,
          audit,
          invites,
          a,
          wa,
        }) => {
          const pa = await p.create(a, wa, { name: "Inactive" }),
            task = await t.create(a, wa, pa.id, { title: "Inactive" });
          await comments.create(a, wa, pa.id, task.id, { body: "Retained" });
          await invites.deactivate(a, wa);
          for (const operation of [
            () => p.list(a, wa),
            () => p.create(a, wa, { name: "No" }),
            () => p.get(a, wa, pa.id),
            () => p.update(a, wa, pa.id, { name: "No" }),
            () => p.remove(a, wa, pa.id),
            () => t.list(a, wa, pa.id),
            () => t.create(a, wa, pa.id, { title: "No" }),
            () => t.get(a, wa, pa.id, task.id),
            () => t.update(a, wa, pa.id, task.id, { title: "No" }),
            () => t.remove(a, wa, pa.id, task.id),
            () => comments.list(a, wa, pa.id, task.id),
            () => comments.create(a, wa, pa.id, task.id, { body: "No" }),
            () => audit.list(a, wa),
          ])
            await expect(operation()).rejects.toMatchObject({
              code: "NOT_FOUND",
            });
          expect(
            await tx.select().from(tasks).where(eq(tasks.id, task.id)),
          ).toHaveLength(1);
          expect(
            await tx
              .select()
              .from(taskComments)
              .where(eq(taskComments.taskId, task.id)),
          ).toHaveLength(1);
        },
      ));

    it.each([
      "project.created",
      "project.updated",
      "project.deleted",
      "task.created",
      "task.updated",
      "task.status_changed",
      "task.assigned",
      "task.deleted",
      "task.comment_created",
      "membership.removed",
    ])(
      "rolls back all domain changes when %s audit insertion fails",
      async (action) =>
        fixture(
          async ({ tx, projects: p, tasks: t, comments, ws, a, b, wa }) => {
            const pa = await p.create(a, wa, { name: "Audit rollback" }),
              task = await t.create(a, wa, pa.id, {
                title: "Before",
                assigneeId: b.userId,
              });
            await comments.create(a, wa, pa.id, task.id, { body: "Keep" });
            const snapshot = async () => ({
              projects: await tx.select().from(projects),
              tasks: await tx.select().from(tasks),
              comments: await tx.select().from(taskComments),
              memberships: await tx.select().from(workspaceMemberships),
              audits: await tx.select().from(auditEvents),
            });
            const before = await snapshot();
            await tx.execute(
              sql`alter table public.audit_events add constraint phase3_audit_failure check (action <> ${sql.raw("'" + action + "'")}) not valid`,
            );
            const operations: Record<string, () => Promise<unknown>> = {
              "project.created": () => p.create(a, wa, { name: "Rollback" }),
              "project.updated": () =>
                p.update(a, wa, pa.id, { name: "Rollback" }),
              "project.deleted": () => p.remove(a, wa, pa.id),
              "task.created": () =>
                t.create(a, wa, pa.id, { title: "Rollback" }),
              "task.updated": () =>
                t.update(a, wa, pa.id, task.id, { title: "Rollback" }),
              "task.status_changed": () =>
                t.update(a, wa, pa.id, task.id, { status: "done" }),
              "task.assigned": () => ws.removeMember(a, wa, b.userId),
              "task.deleted": () => t.remove(a, wa, pa.id, task.id),
              "task.comment_created": () =>
                comments.create(a, wa, pa.id, task.id, { body: "Rollback" }),
              "membership.removed": () => ws.removeMember(a, wa, b.userId),
            };
            await expect(operations[action]!()).rejects.toMatchObject({
              code: "CONFLICT",
            });
            expect(await snapshot()).toEqual(before);
          },
        ),
    );

    it("enforces both ordinary table privileges and independent RLS default-deny on all new tables", async () =>
      fixture(async ({ tx, projects: p, tasks: t, comments, a, wa }) => {
        const pa = await p.create(a, wa, { name: "RLS" }),
          task = await t.create(a, wa, pa.id, { title: "RLS" });
        await comments.create(a, wa, pa.id, task.id, { body: "RLS" });
        for (const table of ["projects", "tasks", "task_comments"]) {
          for (const role of ["anon", "authenticated"])
            await expect(
              tx.transaction(async (sub) => {
                await sub.execute(sql.raw(`set local role ${role}`));
                await sub.execute(sql.raw(`select * from public.${table}`));
              }),
            ).rejects.toSatisfy((e: unknown) => sqlState(e) === "42501");
          await tx.execute(
            sql.raw(`grant select on public.${table} to authenticated`),
          );
          await tx.transaction(async (sub) => {
            await sub.execute(sql`set local role authenticated`);
            expect(
              (await sub.execute(sql.raw(`select * from public.${table}`)))
                .rows,
            ).toEqual([]);
            await sub.execute(sql`reset role`);
          });
        }
      }));
  },
);
