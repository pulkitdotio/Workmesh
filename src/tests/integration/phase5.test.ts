import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { DatabaseSession, Transaction } from "@/lib/db/client";
import type { AuthenticatedActor } from "@/lib/auth/actor";
import { ApiError } from "@/lib/api/errors";
import {
  planProposals as proposals,
  aiGenerationAttempts as attempts,
  projects,
  tasks,
  taskDependencies as edges,
  auditEvents,
  profiles,
  workspaces,
  workspaceMemberships,
} from "@/lib/db/schema";
import { WorkspaceRepository } from "@/modules/workspaces/repository";
import { ProposalService } from "@/modules/ai/service";
import { ProposalRepository } from "@/modules/ai/repository";
import { MockProvider, mockPlan } from "@/modules/ai/mock";
import { GeminiProvider } from "@/modules/ai/gemini";
import { PLAN_SCHEMA_VERSION, resourceMapSchema } from "@/modules/ai/schemas";
import { PLAN_PROMPT_VERSION } from "@/modules/ai/prompt";
import { GENERATION_LIMITS, type AIProvider } from "@/modules/ai/provider";
import { DependencyService } from "@/modules/dependency-graph/service";
import {
  isolatedDatabase,
  rollbackFixture,
  services,
  testActor,
  sqlState,
} from "./support";
let state: Awaited<ReturnType<typeof isolatedDatabase>>;
const ai = (
  db: DatabaseSession,
  factory: () => AIProvider = () => new MockProvider(),
) => new ProposalService(new WorkspaceRepository(db), factory);
async function context(
  db: DatabaseSession,
  a: AuthenticatedActor,
  b: AuthenticatedActor,
  c: AuthenticatedActor,
) {
  const svc = services(db),
    wa = (await svc.ws.create(a, { name: "Phase5 isolated Alpha" })).id,
    wb = (await svc.ws.create(c, { name: "Phase5 isolated Beta" })).id;
  await db
    .insert(workspaceMemberships)
    .values({ workspaceId: wa, userId: b.userId, role: "admin" });
  return { ...svc, ai: ai(db), db, a, b, c, wa, wb };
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
  const actors = [testActor(), testActor(), testActor()] as const;
  let ctx: Context | undefined;
  try {
    for (const actor of actors) {
      await state.pool.query("insert into auth.users(id) values ($1)", [
        actor.userId,
      ]);
      await state.db.insert(profiles).values({ userId: actor.userId });
    }
    ctx = await context(state.db, ...actors);
    await run(ctx);
  } finally {
    if (ctx)
      for (const id of [ctx.wa, ctx.wb]) {
        await state.db.delete(proposals).where(eq(proposals.workspaceId, id));
        await state.db.delete(attempts).where(eq(attempts.workspaceId, id));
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
async function snapshot(ctx: Context) {
  return {
    projects: await ctx.db
      .select()
      .from(projects)
      .where(eq(projects.workspaceId, ctx.wa)),
    tasks: await ctx.db
      .select()
      .from(tasks)
      .where(eq(tasks.workspaceId, ctx.wa)),
    edges: await ctx.db
      .select()
      .from(edges)
      .where(eq(edges.workspaceId, ctx.wa)),
    audits: await ctx.db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.workspaceId, ctx.wa)),
    proposals: await ctx.db
      .select()
      .from(proposals)
      .where(eq(proposals.workspaceId, ctx.wa)),
  };
}
async function rawProposal(
  ctx: Context,
  plan: unknown = mockPlan,
  versions = {
    schemaVersion: PLAN_SCHEMA_VERSION,
    promptVersion: PLAN_PROMPT_VERSION,
  },
) {
  const [row] = await ctx.db
    .insert(proposals)
    .values({
      workspaceId: ctx.wa,
      createdBy: ctx.a.userId,
      brief: "Synthetic stored validation fixture",
      proposedPlan: plan,
      provider: "mock",
      model: "mock-plan-v1",
      ...versions,
    })
    .returning();
  return row!;
}
async function simultaneous(
  ctx: Context,
  operations: (() => Promise<unknown>)[],
  actorBarrier = false,
) {
  const blocker = await state.pool.connect();
  let pending: Promise<PromiseSettledResult<unknown>[]> | undefined;
  try {
    await blocker.query("begin");
    if (actorBarrier)
      await blocker.query(
        "select pg_advisory_xact_lock(hashtextextended($1,0))",
        ["ai-generation-user:" + ctx.a.userId],
      );
    else
      await blocker.query(
        "select id from public.workspaces where id=$1 for update",
        [ctx.wa],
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
describe.skipIf(!process.env.TEST_DATABASE_URL)(
  "Phase5 real PostgreSQL proposals (deterministic/test-double providers, no Gemini network)",
  () => {
    beforeAll(async () => {
      state = await isolatedDatabase();
    });
    afterAll(async () => {
      if (state) await state.pool.end();
    });
    it("reserves sufficient database time beyond the provider and HTTP deadlines", async () =>
      fixture(async (ctx) => {
        const reservation = await new WorkspaceRepository(ctx.tx).withWorkspace(
          ctx.a,
          ctx.wa,
          "approve_ai",
          (repository, scope) =>
            new ProposalRepository(repository.db).reserve(
              scope,
              new MockProvider(),
            ),
        );
        const leaseMs =
          reservation.expiresAt.getTime() - reservation.createdAt.getTime();
        expect(leaseMs).toBeGreaterThanOrEqual(
          GENERATION_LIMITS.leaseSeconds * 1000 - 1000,
        );
        expect(leaseMs).toBeLessThanOrEqual(
          GENERATION_LIMITS.leaseSeconds * 1000 + 1000,
        );
        expect(leaseMs).toBeGreaterThan(GENERATION_LIMITS.liveHttpTimeoutMs);
        expect(GENERATION_LIMITS.liveHttpTimeoutMs).toBeGreaterThan(
          GENERATION_LIMITS.timeoutMs,
        );
      }));
    it("stores pending mock output, creator/version metadata and zero work items", async () =>
      fixture(async (ctx) => {
        const row = await ctx.ai.generate(ctx.b, ctx.wa, {
          brief: "Synthetic onboarding fixture",
        });
        expect(row).toMatchObject({
          status: "pending",
          createdBy: ctx.b.userId,
          provider: "mock",
          model: "mock-plan-v1",
          schemaVersion: PLAN_SCHEMA_VERSION,
          promptVersion: PLAN_PROMPT_VERSION,
          approvedAt: null,
          createdResourceMap: null,
          proposedPlan: mockPlan,
        });
        const snap = await snapshot(ctx);
        expect(snap.projects).toHaveLength(0);
        expect(snap.tasks).toHaveLength(0);
        expect(snap.edges).toHaveLength(0);
        expect(
          snap.audits.filter((e) => e.action === "ai.proposal_created"),
        ).toHaveLength(1);
        expect(
          (
            await ctx.db
              .select()
              .from(attempts)
              .where(eq(attempts.workspaceId, ctx.wa))
          )[0],
        ).toMatchObject({ status: "succeeded", errorCode: null });
        expect(await ctx.ai.get(ctx.a, ctx.wa, row.id)).toMatchObject({
          proposedPlan: mockPlan,
        });
      }));
    it("atomically materializes a valid mapped todo DAG and repeats approval without changes", async () =>
      fixture(async (ctx) => {
        const row = await ctx.ai.generate(ctx.a, ctx.wa, {
            brief: "Synthetic approval",
          }),
          result = await ctx.ai.approve(ctx.b, ctx.wa, row.id);
        expect(result.alreadyApplied).toBe(false);
        expect(resourceMapSchema.safeParse(result.resources).success).toBe(
          true,
        );
        const snap = await snapshot(ctx);
        expect(snap.projects).toHaveLength(1);
        expect(snap.tasks).toHaveLength(4);
        expect(snap.edges).toHaveLength(3);
        expect(
          snap.tasks.every(
            (t) =>
              t.status === "todo" &&
              t.completedAt === null &&
              t.assigneeId === null &&
              t.createdBy === ctx.b.userId &&
              t.projectId === result.resources.projectId,
          ),
        ).toBe(true);
        for (const e of mockPlan.dependencies)
          expect(snap.edges).toContainEqual(
            expect.objectContaining({
              prerequisiteTaskId:
                result.resources.taskIds[e.prerequisiteTempId],
              dependentTaskId: result.resources.taskIds[e.dependentTempId],
              createdBy: ctx.b.userId,
            }),
          );
        const repeated = await ctx.ai.approve(ctx.a, ctx.wa, row.id);
        expect(repeated).toEqual({ ...result, alreadyApplied: true });
        expect(await snapshot(ctx)).toEqual(snap);
        const risks = await new DependencyService(
          new WorkspaceRepository(ctx.db),
        ).risks(ctx.a, ctx.wa, result.resources.projectId);
        expect(risks.blockedTasks).toHaveLength(3);
        expect(snap.proposals[0]).toMatchObject({
          status: "approved",
          approvedBy: ctx.b.userId,
          createdResourceMap: result.resources,
        });
        expect(
          snap.audits.filter((e) => e.action === "ai.proposal_approved"),
        ).toHaveLength(1);
      }));
    it("keeps exactly-once mapping after the applied project is deleted", async () =>
      fixture(async (ctx) => {
        const row = await ctx.ai.generate(ctx.a, ctx.wa, {
            brief: "Deletion history",
          }),
          result = await ctx.ai.approve(ctx.a, ctx.wa, row.id);
        await ctx.projects.remove(ctx.a, ctx.wa, result.resources.projectId);
        expect((await ctx.ai.approve(ctx.a, ctx.wa, row.id)).resources).toEqual(
          result.resources,
        );
        expect((await snapshot(ctx)).projects).toHaveLength(0);
      }));
    it("rejects pending only, repeats rejection without changes and forbids later approval", async () =>
      fixture(async (ctx) => {
        const row = await ctx.ai.generate(ctx.a, ctx.wa, {
          brief: "Reject fixture",
        });
        expect(await ctx.ai.reject(ctx.b, ctx.wa, row.id)).toMatchObject({
          alreadyRejected: false,
        });
        const before = await snapshot(ctx);
        expect(await ctx.ai.reject(ctx.a, ctx.wa, row.id)).toMatchObject({
          alreadyRejected: true,
        });
        expect(await snapshot(ctx)).toEqual(before);
        await expect(
          ctx.ai.approve(ctx.a, ctx.wa, row.id),
        ).rejects.toMatchObject({ code: "PROPOSAL_NOT_PENDING" });
        expect(before.projects).toEqual([]);
      }));
    it("rejects rejection of approved proposals", async () =>
      fixture(async (ctx) => {
        const row = await ctx.ai.generate(ctx.a, ctx.wa, {
          brief: "Approved terminal",
        });
        await ctx.ai.approve(ctx.a, ctx.wa, row.id);
        await expect(
          ctx.ai.reject(ctx.a, ctx.wa, row.id),
        ).rejects.toMatchObject({ code: "PROPOSAL_NOT_PENDING" });
      }));
    it("paginates safe metadata with status filters and no brief/plan exposure", async () =>
      fixture(async (ctx) => {
        for (let i = 0; i < 3; i++)
          await ctx.ai.generate(ctx.a, ctx.wa, { brief: "Safe list fixture" });
        const page = await ctx.ai.list(ctx.a, ctx.wa, { limit: 1 }),
          next = await ctx.ai.list(ctx.a, ctx.wa, {
            limit: 1,
            cursor: page.pagination.nextCursor!,
          });
        expect(page.data[0]!.id).not.toBe(next.data[0]!.id);
        expect(page.data[0]).toMatchObject({
          taskCount: 4,
          dependencyCount: 3,
        });
        expect(page.data[0]).not.toHaveProperty("brief");
        expect(page.data[0]).not.toHaveProperty("proposedPlan");
        await ctx.ai.reject(ctx.a, ctx.wa, page.data[0]!.id);
        expect(
          (await ctx.ai.list(ctx.a, ctx.wa, { status: "rejected" })).data,
        ).toHaveLength(1);
      }));
    it.each(["member", "viewer"] as const)(
      "denies %s on every proposal operation without calling a provider",
      async (role) =>
        fixture(async (ctx) => {
          const row = await ctx.ai.generate(ctx.a, ctx.wa, {
            brief: "Role fixture",
          });
          await ctx.ws.changeRole(ctx.a, ctx.wa, ctx.b.userId, { role });
          const provider = vi.fn(() => new MockProvider()),
            svc = ai(ctx.db, provider);
          for (const op of [
            () => svc.generate(ctx.b, ctx.wa, { brief: "Denied" }),
            () => svc.list(ctx.b, ctx.wa),
            () => svc.get(ctx.b, ctx.wa, row.id),
            () => svc.approve(ctx.b, ctx.wa, row.id),
            () => svc.reject(ctx.b, ctx.wa, row.id),
          ])
            await expect(op()).rejects.toMatchObject({ code: "FORBIDDEN" });
          expect(provider).not.toHaveBeenCalled();
        }),
    );
    it("denies foreign proposal IDs, foreign workspaces and removed administrators", async () =>
      fixture(async (ctx) => {
        const row = await ctx.ai.generate(ctx.a, ctx.wa, {
          brief: "Tenant fixture",
        });
        for (const op of [
          () => ctx.ai.get(ctx.c, ctx.wa, row.id),
          () => ctx.ai.list(ctx.c, ctx.wa),
          () => ctx.ai.generate(ctx.c, ctx.wa, { brief: "Denied" }),
          () => ctx.ai.approve(ctx.c, ctx.wb, row.id),
          () => ctx.ai.reject(ctx.c, ctx.wb, row.id),
          () => ctx.ai.get(ctx.a, ctx.wb, row.id),
        ])
          await expect(op()).rejects.toMatchObject({ code: "NOT_FOUND" });
        await ctx.ws.removeMember(ctx.a, ctx.wa, ctx.b.userId);
        await expect(
          ctx.ai.approve(ctx.b, ctx.wa, row.id),
        ).rejects.toMatchObject({ code: "NOT_FOUND" });
      }));
    it("explicitly rejects same-workspace targets and hides foreign targets before provider calls", async () =>
      fixture(async (ctx) => {
        const pa = await ctx.projects.create(ctx.a, ctx.wa, {
            name: "Unsupported target",
          }),
          pb = await ctx.projects.create(ctx.c, ctx.wb, {
            name: "Foreign target",
          });
        const factory = vi.fn(() => new MockProvider()),
          svc = ai(ctx.db, factory);
        await expect(
          svc.generate(ctx.a, ctx.wa, {
            brief: "Append",
            targetProjectId: pa.id,
          }),
        ).rejects.toMatchObject({ code: "TARGET_PROJECT_UNSUPPORTED" });
        await expect(
          svc.generate(ctx.a, ctx.wa, {
            brief: "Append",
            targetProjectId: pb.id,
          }),
        ).rejects.toMatchObject({ code: "NOT_FOUND" });
        expect(factory).not.toHaveBeenCalled();
        expect(await ctx.db.select().from(attempts)).toHaveLength(0);
      }));
    it.each(["invalid", "cyclic", "version"])(
      "revalidates %s stored plan before any approval writes",
      async (mode) =>
        fixture(async (ctx) => {
          const plan = structuredClone(mockPlan);
          if (mode === "cyclic")
            plan.dependencies.push({
              prerequisiteTempId: "t4",
              dependentTempId: "t1",
            });
          const row = await rawProposal(
              ctx,
              mode === "invalid" ? { tasks: [] } : plan,
              mode === "version"
                ? {
                    schemaVersion: "future-v2",
                    promptVersion: PLAN_PROMPT_VERSION,
                  }
                : undefined,
            ),
            before = await snapshot(ctx);
          await expect(
            ctx.ai.approve(ctx.a, ctx.wa, row.id),
          ).rejects.toMatchObject({ code: "PROPOSAL_INVALID" });
          expect(await snapshot(ctx)).toEqual(before);
        }),
    );
    it.each([
      "workspaceId",
      "createdBy",
      "brief",
      "proposedPlan",
      "provider",
      "model",
      "schemaVersion",
      "promptVersion",
      "createdAt",
    ])("makes proposal %s immutable", async (field) =>
      fixture(async (ctx) => {
        const row = await rawProposal(ctx),
          value =
            field === "createdAt"
              ? new Date(0)
              : field === "proposedPlan"
                ? {}
                : field === "workspaceId"
                  ? ctx.wb
                  : field === "createdBy"
                    ? ctx.b.userId
                    : "changed";
        await expect(
          ctx.tx.transaction((tx) =>
            tx
              .update(proposals)
              .set({ [field]: value })
              .where(eq(proposals.id, row.id)),
          ),
        ).rejects.toSatisfy((e: unknown) => sqlState(e) === "23514");
      }),
    );
    it("enforces SQL terminal states, decision shape and composite target scope", async () =>
      fixture(async (ctx) => {
        const row = await ctx.ai.generate(ctx.a, ctx.wa, {
          brief: "DB checks",
        });
        await expect(
          ctx.tx.transaction((tx) =>
            tx
              .update(proposals)
              .set({ status: "approved" })
              .where(eq(proposals.id, row.id)),
          ),
        ).rejects.toSatisfy((e: unknown) => sqlState(e) === "23514");
        await ctx.ai.reject(ctx.a, ctx.wa, row.id);
        await expect(
          ctx.tx.transaction((tx) =>
            tx
              .update(proposals)
              .set({ status: "pending", rejectedBy: null, rejectedAt: null })
              .where(eq(proposals.id, row.id)),
          ),
        ).rejects.toSatisfy((e: unknown) => sqlState(e) === "23514");
        const target = await ctx.projects.create(ctx.c, ctx.wb, {
          name: "Foreign FK target",
        });
        await ctx.tx.execute(
          sql`alter table public.plan_proposals drop constraint proposals_new_project_only`,
        );
        await expect(
          ctx.tx.transaction((tx) =>
            tx.insert(proposals).values({
              workspaceId: ctx.wa,
              targetProjectId: target.id,
              createdBy: ctx.a.userId,
              brief: "FK proof",
              proposedPlan: mockPlan,
              provider: "mock",
              model: "mock-plan-v1",
              schemaVersion: PLAN_SCHEMA_VERSION,
              promptVersion: PLAN_PROMPT_VERSION,
            }),
          ),
        ).rejects.toSatisfy((e: unknown) => sqlState(e) === "23503");
      }));
    it.each([
      "project",
      "task",
      "edge",
      "proposal_status",
      "project_audit",
      "task_audit",
      "edge_audit",
      "approval_audit",
    ])("rolls back the entire materialization on %s failure", async (failure) =>
      fixture(async (ctx) => {
        const row = await ctx.ai.generate(ctx.a, ctx.wa, {
            brief: "Rollback fixture",
          }),
          before = await snapshot(ctx);
        const constraints: Record<string, string> = {
          project:
            "alter table public.projects add constraint phase5_injected_failure check(name <> 'Synthetic onboarding launch') not valid",
          task: "alter table public.tasks add constraint phase5_injected_failure check(title <> 'Add profile setup') not valid",
          edge: "alter table public.task_dependencies add constraint phase5_injected_failure check(false) not valid",
          proposal_status:
            "alter table public.plan_proposals add constraint phase5_injected_failure check(status <> 'approved') not valid",
        };
        const action: Record<string, string> = {
          project_audit: "project.created",
          task_audit: "task.created",
          edge_audit: "task.dependency_added",
          approval_audit: "ai.proposal_approved",
        };
        await ctx.tx.execute(
          sql.raw(
            constraints[failure] ??
              `alter table public.audit_events add constraint phase5_injected_failure check(action <> '${action[failure]}') not valid`,
          ),
        );
        await expect(
          ctx.ai.approve(ctx.a, ctx.wa, row.id),
        ).rejects.toMatchObject({ code: "CONFLICT" });
        expect(await snapshot(ctx)).toEqual(before);
      }),
    );
    it.each(["created", "rejected"])(
      "rolls back proposal %s audit failure",
      async (mode) =>
        fixture(async (ctx) => {
          const row =
              mode === "rejected"
                ? await ctx.ai.generate(ctx.a, ctx.wa, {
                    brief: "Rejection rollback",
                  })
                : undefined,
            before = await snapshot(ctx);
          await ctx.tx.execute(
            sql.raw(
              `alter table public.audit_events add constraint phase5_injected_failure check(action <> 'ai.proposal_${mode}') not valid`,
            ),
          );
          await expect(
            mode === "created"
              ? ctx.ai.generate(ctx.a, ctx.wa, { brief: "Creation rollback" })
              : ctx.ai.reject(ctx.a, ctx.wa, row!.id),
          ).rejects.toMatchObject({ code: "CONFLICT" });
          expect(await snapshot(ctx)).toEqual(before);
          if (mode === "created")
            expect((await ctx.db.select().from(attempts))[0]).toMatchObject({
              status: "failed",
              errorCode: "CONFLICT",
            });
        }),
    );
    it.each([
      "json",
      "schema",
      "cycle",
      "empty",
      "timeout",
      "quota",
      "unavailable",
      "requestRejected",
    ])(
      "persists only a safe failed attempt for %s provider failure",
      async (mode) =>
        fixture(async (ctx) => {
          const invalid = structuredClone(mockPlan);
          invalid.dependencies.push({
            prerequisiteTempId: "t4",
            dependentTempId: "t1",
          });
          const code =
            mode === "timeout"
              ? "AI_TIMEOUT"
              : mode === "quota"
                ? "AI_QUOTA_EXCEEDED"
                : mode === "unavailable"
                  ? "AI_UNAVAILABLE"
                  : mode === "requestRejected"
                    ? "AI_PROVIDER_REQUEST_REJECTED"
                    : "AI_INVALID_RESPONSE";
          const svc = ai(ctx.db, () => ({
            name: "mock",
            model: "failed-fixture",
            generate: async () => {
              if (
                ["timeout", "quota", "unavailable", "requestRejected"].includes(
                  mode,
                )
              )
                throw new ApiError(code);
              return mode === "json"
                ? "private invalid json"
                : mode === "schema"
                  ? "{}"
                  : mode === "empty"
                    ? ""
                    : JSON.stringify(invalid);
            },
          }));
          await expect(
            svc.generate(ctx.a, ctx.wa, { brief: "Synthetic failure fixture" }),
          ).rejects.toMatchObject({ code });
          const snap = await snapshot(ctx);
          expect(snap.proposals).toHaveLength(0);
          expect(snap.projects).toHaveLength(0);
          expect(snap.tasks).toHaveLength(0);
          expect(snap.edges).toHaveLength(0);
          expect((await ctx.db.select().from(attempts))[0]).toMatchObject({
            status: "failed",
            errorCode: code,
          });
          await ctx.projects.create(ctx.a, ctx.wa, { name: "CRUD unaffected" });
        }),
    );
    it.each(["valid", "cycle", "unauthorized"])(
      "keeps strict validation and SQL authorization with the real SDK over mocked HTTP: %s",
      async (mode) =>
        fixture(async (ctx) => {
          const plan = structuredClone(mockPlan);
          if (mode === "cycle")
            plan.dependencies.push({
              prerequisiteTempId: "t4",
              dependentTempId: "t1",
            });
          const fetch = vi.fn().mockResolvedValue(
            new Response(
              JSON.stringify({
                candidates: [
                  {
                    finishReason: "STOP",
                    content: { parts: [{ text: JSON.stringify(plan) }] },
                  },
                ],
              }),
            ),
          );
          vi.stubGlobal("fetch", fetch);
          try {
            const svc = ai(
              ctx.db,
              () =>
                new GeminiProvider(
                  "synthetic-integration-key",
                  "gemini-3.5-flash-lite",
                ),
            );
            if (mode === "valid") {
              const proposal = await svc.generate(ctx.a, ctx.wa, {
                brief: "Synthetic SDK validation fixture",
              });
              expect(proposal).toMatchObject({
                status: "pending",
                provider: "gemini",
                model: "gemini-3.5-flash-lite",
                proposedPlan: mockPlan,
              });
            } else
              await expect(
                svc.generate(mode === "unauthorized" ? ctx.c : ctx.a, ctx.wa, {
                  brief: "Synthetic SDK validation fixture",
                }),
              ).rejects.toMatchObject({
                code: mode === "cycle" ? "AI_INVALID_RESPONSE" : "NOT_FOUND",
              });
            const snap = await snapshot(ctx);
            expect(snap.proposals).toHaveLength(mode === "valid" ? 1 : 0);
            expect(snap.projects).toHaveLength(0);
            expect(snap.tasks).toHaveLength(0);
            expect(snap.edges).toHaveLength(0);
            expect(fetch).toHaveBeenCalledTimes(
              mode === "unauthorized" ? 0 : 1,
            );
            const rows = await ctx.db.select().from(attempts);
            if (mode === "unauthorized") expect(rows).toHaveLength(0);
            else
              expect(rows[0]).toMatchObject({
                provider: "gemini",
                status: mode === "valid" ? "succeeded" : "failed",
                errorCode: mode === "valid" ? null : "AI_INVALID_RESPONSE",
              });
          } finally {
            vi.unstubAllGlobals();
          }
        }),
    );
    it("recovers expired reservations without allowing stale persistence", async () =>
      fixture(async (ctx) => {
        const [expired] = await ctx.db
          .insert(attempts)
          .values({
            workspaceId: ctx.wa,
            actorUserId: ctx.a.userId,
            provider: "mock",
            model: "mock-plan-v1",
            status: "reserved",
            createdAt: sql`clock_timestamp() - interval '100 seconds'`,
            expiresAt: sql`clock_timestamp() - interval '10 seconds'`,
          })
          .returning();
        await expect(
          new WorkspaceRepository(ctx.db).withWorkspace(
            ctx.a,
            ctx.wa,
            "approve_ai",
            (repo, scope) =>
              new ProposalRepository(repo.db).requireReservation(
                scope,
                expired!.id,
              ),
          ),
        ).rejects.toMatchObject({ code: "AI_TIMEOUT" });
        await ctx.ai.generate(ctx.a, ctx.wa, { brief: "Lease recovery" });
        expect(
          (
            await ctx.db
              .select()
              .from(attempts)
              .where(eq(attempts.id, expired!.id))
          )[0],
        ).toMatchObject({ status: "failed", errorCode: "AI_TIMEOUT" });
      }));
    it("enforces the workspace daily budget across administrators without provider calls", async () =>
      fixture(async (ctx) => {
        await ctx.db.insert(attempts).values(
          Array.from({ length: 10 }, () => ({
            workspaceId: ctx.wa,
            actorUserId: ctx.b.userId,
            provider: "gemini" as const,
            model: "free-fixture",
            status: "failed" as const,
            createdAt: sql`clock_timestamp() - interval '2 hours'`,
            expiresAt: sql`clock_timestamp() - interval '2 hours' + interval '90 seconds'`,
            finishedAt: sql`clock_timestamp()`,
            errorCode: "AI_UNAVAILABLE",
          })),
        );
        const generate = vi.fn(),
          svc = ai(ctx.db, () => ({
            name: "gemini",
            model: "free-fixture",
            generate,
          }));
        await expect(
          svc.generate(ctx.a, ctx.wa, { brief: "Budget proof" }),
        ).rejects.toMatchObject({ code: "AI_RATE_LIMITED" });
        expect(generate).not.toHaveBeenCalled();
      }));
    it("retains proposals while denying every operation after workspace deactivation", async () =>
      fixture(async (ctx) => {
        const row = await ctx.ai.generate(ctx.a, ctx.wa, {
          brief: "Inactive fixture",
        });
        await ctx.invites.deactivate(ctx.a, ctx.wa);
        for (const op of [
          () => ctx.ai.generate(ctx.a, ctx.wa, { brief: "Denied" }),
          () => ctx.ai.list(ctx.a, ctx.wa),
          () => ctx.ai.get(ctx.a, ctx.wa, row.id),
          () => ctx.ai.approve(ctx.a, ctx.wa, row.id),
          () => ctx.ai.reject(ctx.a, ctx.wa, row.id),
        ])
          await expect(op()).rejects.toMatchObject({ code: "NOT_FOUND" });
        expect(
          await ctx.db.select().from(proposals).where(eq(proposals.id, row.id)),
        ).toHaveLength(1);
      }));
    it("independently verifies ordinary grants and RLS on both planning tables", async () =>
      fixture(async (ctx) => {
        await ctx.ai.generate(ctx.a, ctx.wa, { brief: "RLS fixture" });
        for (const table of ["plan_proposals", "ai_generation_attempts"])
          for (const role of ["anon", "authenticated"]) {
            await expect(
              ctx.tx.transaction(async (tx) => {
                await tx.execute(sql.raw(`set local role ${role}`));
                await tx.execute(sql.raw(`select * from public.${table}`));
              }),
            ).rejects.toSatisfy((e: unknown) => sqlState(e) === "42501");
            await ctx.tx.execute(
              sql.raw(
                `grant select,update,delete on public.${table} to ${role}`,
              ),
            );
            await ctx.tx.transaction(async (tx) => {
              await tx.execute(sql.raw(`set local role ${role}`));
              expect(
                (await tx.execute(sql.raw(`select * from public.${table}`)))
                  .rows,
              ).toEqual([]);
              expect(
                (
                  await tx.execute(
                    sql.raw(`delete from public.${table} returning id`),
                  )
                ).rows,
              ).toEqual([]);
              await tx.execute(sql`reset role`);
            });
          }
      }));
    it("applies two genuinely overlapping approvals exactly once with one mapping/audit", async () =>
      committed(async (ctx) => {
        const row = await ctx.ai.generate(ctx.a, ctx.wa, {
          brief: "Concurrent approval fixture",
        });
        const results = await simultaneous(ctx, [
          () => ctx.ai.approve(ctx.a, ctx.wa, row.id),
          () => ctx.ai.approve(ctx.b, ctx.wa, row.id),
        ]);
        expect(results.every((r) => r.status === "fulfilled")).toBe(true);
        const values = results.map(
          (r) =>
            (
              r as PromiseFulfilledResult<
                Awaited<ReturnType<ProposalService["approve"]>>
              >
            ).value,
        );
        expect(values.map((v) => v.alreadyApplied).sort()).toEqual([
          false,
          true,
        ]);
        expect(values[0]!.resources).toEqual(values[1]!.resources);
        const snap = await snapshot(ctx);
        expect(snap.projects).toHaveLength(1);
        expect(snap.tasks).toHaveLength(4);
        expect(snap.edges).toHaveLength(3);
        expect(
          snap.audits.filter((e) => e.action === "ai.proposal_approved"),
        ).toHaveLength(1);
      }));
    it("serializes overlapping approval and rejection without partial work", async () =>
      committed(async (ctx) => {
        const row = await ctx.ai.generate(ctx.a, ctx.wa, {
          brief: "Decision race",
        });
        const results = await simultaneous(ctx, [
          () => ctx.ai.approve(ctx.a, ctx.wa, row.id),
          () => ctx.ai.reject(ctx.b, ctx.wa, row.id),
        ]);
        expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
        expect(results.filter((r) => r.status === "rejected")).toMatchObject([
          { reason: { code: "PROPOSAL_NOT_PENDING" } },
        ]);
        const snap = await snapshot(ctx),
          approved = snap.proposals[0]!.status === "approved";
        expect(snap.projects).toHaveLength(approved ? 1 : 0);
        expect(snap.tasks).toHaveLength(approved ? 4 : 0);
        expect(snap.edges).toHaveLength(approved ? 3 : 0);
        expect(
          snap.audits.filter((e) =>
            ["ai.proposal_approved", "ai.proposal_rejected"].includes(e.action),
          ),
        ).toHaveLength(1);
      }));
    it("serializes the global user quota across two workspace reservations", async () =>
      committed(async (ctx) => {
        await ctx.db
          .insert(workspaceMemberships)
          .values({ workspaceId: ctx.wb, userId: ctx.a.userId, role: "admin" });
        await ctx.db.insert(attempts).values(
          Array.from({ length: 2 }, () => ({
            workspaceId: ctx.wa,
            actorUserId: ctx.a.userId,
            provider: "gemini" as const,
            model: "free-fixture",
            status: "failed" as const,
            createdAt: sql`clock_timestamp() - interval '1 minute'`,
            expiresAt: sql`clock_timestamp() - interval '1 minute' + interval '90 seconds'`,
            finishedAt: sql`clock_timestamp()`,
            errorCode: "AI_UNAVAILABLE",
          })),
        );
        const generate = vi.fn(async () => JSON.stringify(mockPlan)),
          svc = ai(ctx.db, () => ({
            name: "gemini",
            model: "free-fixture",
            generate,
          }));
        const results = await simultaneous(
          ctx,
          [
            () => svc.generate(ctx.a, ctx.wa, { brief: "Global budget A" }),
            () => svc.generate(ctx.a, ctx.wb, { brief: "Global budget B" }),
          ],
          true,
        );
        expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
        expect(results.filter((r) => r.status === "rejected")).toMatchObject([
          { reason: { code: "AI_RATE_LIMITED" } },
        ]);
        expect(generate).toHaveBeenCalledTimes(1);
      }));
    it.each(["demote", "remove", "deactivate"])(
      "rechecks authority after HTTP-like provider delay while %s occurs",
      async (mode) =>
        committed(async (ctx) => {
          let release: (value: string) => void = () => {},
            started: () => void = () => {};
          const ready = new Promise<void>((resolve) => {
              started = resolve;
            }),
            deferred = new Promise<string>((resolve) => {
              release = resolve;
            });
          const svc = ai(ctx.db, () => ({
            name: "mock",
            model: "delayed-fixture",
            generate: async () => {
              started();
              return deferred;
            },
          }));
          const pending = svc.generate(ctx.b, ctx.wa, {
            brief: "Authority change fixture",
          });
          const rejection = expect(pending).rejects.toMatchObject({
            code: mode === "demote" ? "FORBIDDEN" : "NOT_FOUND",
          });
          try {
            await ready;
            await expect(
              ctx.ai.generate(ctx.a, ctx.wa, { brief: "Busy proof" }),
            ).rejects.toMatchObject({ code: "AI_BUSY" });
            if (mode === "demote")
              await ctx.ws.changeRole(ctx.a, ctx.wa, ctx.b.userId, {
                role: "member",
              });
            else if (mode === "remove")
              await ctx.ws.removeMember(ctx.a, ctx.wa, ctx.b.userId);
            else await ctx.invites.deactivate(ctx.a, ctx.wa);
          } finally {
            release(JSON.stringify(mockPlan));
            await rejection;
          }
          expect((await snapshot(ctx)).proposals).toHaveLength(0);
          expect(
            (
              await ctx.db
                .select()
                .from(attempts)
                .where(eq(attempts.workspaceId, ctx.wa))
            )[0],
          ).toMatchObject({ status: "failed" });
        }),
    );
  },
);
