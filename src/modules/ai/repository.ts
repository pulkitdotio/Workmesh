import "server-only";
import { and, asc, eq, gt, sql } from "drizzle-orm";
import { ApiError } from "@/lib/api/errors";
import type { DatabaseSession } from "@/lib/db/client";
import {
  aiGenerationAttempts as attempts,
  planProposals as proposals,
  workspaces,
} from "@/lib/db/schema";
import type { WorkspaceScope } from "@/lib/security/workspace";
import { paginate } from "@/modules/workspaces/repository";
import { GENERATION_LIMITS, type AIProvider } from "./provider";
import {
  PLAN_SCHEMA_VERSION,
  type Plan,
  type ProposalPage,
  type ResourceMap,
} from "./schemas";
import { PLAN_PROMPT_VERSION } from "./prompt";

export class ProposalRepository {
  constructor(private readonly db: DatabaseSession) {}
  async reserve(
    scope: WorkspaceScope,
    provider: Pick<AIProvider, "name" | "model">,
    operation: "plan" | "health" | "ask" = "plan",
  ) {
    // Workspace first, then one actor advisory lock: serialize the per-user budget
    // across different workspaces/instances without holding either lock over HTTP.
    await this.db.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${"ai-generation-user:" + scope.actorId},0))`,
    );
    // The caller holds the workspace lock. Expired processes cannot reserve forever.
    await this.db
      .update(attempts)
      .set({
        status: "failed",
        errorCode: "AI_TIMEOUT",
        finishedAt: sql`clock_timestamp()`,
      })
      .where(
        and(
          eq(attempts.workspaceId, scope.workspaceId),
          eq(attempts.status, "reserved"),
          sql`${attempts.expiresAt} <= clock_timestamp()`,
        ),
      );
    const [counts] = await this.db
      .select({
        day: sql<number>`(count(*) filter (where ${attempts.provider} = ${provider.name}))::int`,
        reserved: sql<number>`(count(*) filter (where ${attempts.status} = 'reserved'))::int`,
      })
      .from(attempts)
      .where(
        and(
          eq(attempts.workspaceId, scope.workspaceId),
          sql`${attempts.createdAt} > clock_timestamp() - interval '24 hours'`,
        ),
      );
    const [userBudget] = await this.db
      .select({ hour: sql<number>`count(*)::int` })
      .from(attempts)
      .where(
        and(
          eq(attempts.actorUserId, scope.actorId),
          eq(attempts.provider, provider.name),
          sql`${attempts.createdAt} > clock_timestamp() - interval '1 hour'`,
        ),
      );
    if (
      counts!.day >=
        (provider.name === "mock"
          ? GENERATION_LIMITS.mockPerWorkspaceDay
          : GENERATION_LIMITS.perWorkspaceDay) ||
      userBudget!.hour >=
        (provider.name === "mock"
          ? GENERATION_LIMITS.mockPerUserHour
          : GENERATION_LIMITS.perUserHour)
    )
      throw new ApiError("AI_RATE_LIMITED");
    if (counts!.reserved) throw new ApiError("AI_BUSY");
    const [row] = await this.db
      .insert(attempts)
      .values({
        workspaceId: scope.workspaceId,
        actorUserId: scope.actorId,
        provider: provider.name,
        model: provider.model,
        operation,
        status: "reserved",
        createdAt: sql`clock_timestamp()`,
        expiresAt: sql`clock_timestamp() + ${GENERATION_LIMITS.leaseSeconds}::double precision * interval '1 second'`,
      })
      .returning();
    if (!row) throw new Error("Generation reservation failed");
    return row;
  }
  async requireReservation(scope: WorkspaceScope, id: string) {
    const [row] = await this.db
      .select()
      .from(attempts)
      .where(
        and(
          eq(attempts.workspaceId, scope.workspaceId),
          eq(attempts.actorUserId, scope.actorId),
          eq(attempts.id, id),
          eq(attempts.status, "reserved"),
          sql`${attempts.expiresAt} > clock_timestamp()`,
        ),
      )
      .for("update");
    if (!row) throw new ApiError("AI_TIMEOUT");
    return row;
  }
  async completeReservation(scope: WorkspaceScope, id: string) {
    const rows = await this.db
      .update(attempts)
      .set({ status: "succeeded", finishedAt: sql`clock_timestamp()` })
      .where(
        and(
          eq(attempts.workspaceId, scope.workspaceId),
          eq(attempts.actorUserId, scope.actorId),
          eq(attempts.id, id),
          eq(attempts.status, "reserved"),
          sql`${attempts.expiresAt} > clock_timestamp()`,
        ),
      )
      .returning({ id: attempts.id });
    if (!rows.length) throw new ApiError("AI_TIMEOUT");
  }
  async failReservation(
    workspaceId: string,
    actorId: string,
    id: string,
    code: string,
  ) {
    // Internal cleanup only: current authority may have been removed during the call.
    // Preserve lock order, including inactive workspaces, and update only this actor's reservation.
    await this.db.transaction(async (tx) => {
      await tx
        .select({ id: workspaces.id })
        .from(workspaces)
        .where(eq(workspaces.id, workspaceId))
        .for("update");
      await tx
        .update(attempts)
        .set({
          status: "failed",
          finishedAt: sql`clock_timestamp()`,
          errorCode: code,
        })
        .where(
          and(
            eq(attempts.id, id),
            eq(attempts.workspaceId, workspaceId),
            eq(attempts.actorUserId, actorId),
            eq(attempts.status, "reserved"),
          ),
        );
    });
  }
  async create(
    scope: WorkspaceScope,
    brief: string,
    plan: Plan,
    provider: Pick<AIProvider, "name" | "model">,
  ) {
    const [row] = await this.db
      .insert(proposals)
      .values({
        workspaceId: scope.workspaceId,
        createdBy: scope.actorId,
        brief,
        proposedPlan: plan,
        status: "pending",
        provider: provider.name,
        model: provider.model,
        schemaVersion: PLAN_SCHEMA_VERSION,
        promptVersion: PLAN_PROMPT_VERSION,
      })
      .returning();
    if (!row) throw new Error("Proposal insert failed");
    return row;
  }
  async get(scope: WorkspaceScope, id: string) {
    const [row] = await this.db
      .select()
      .from(proposals)
      .where(
        and(eq(proposals.workspaceId, scope.workspaceId), eq(proposals.id, id)),
      )
      .for("update");
    if (!row) throw new ApiError("NOT_FOUND");
    return row;
  }
  async list(scope: WorkspaceScope, page: ProposalPage) {
    const rows = await this.db
      .select({
        id: proposals.id,
        workspaceId: proposals.workspaceId,
        createdBy: proposals.createdBy,
        status: proposals.status,
        provider: proposals.provider,
        model: proposals.model,
        schemaVersion: proposals.schemaVersion,
        promptVersion: proposals.promptVersion,
        errorCode: proposals.errorCode,
        createdAt: proposals.createdAt,
        updatedAt: proposals.updatedAt,
        approvedAt: proposals.approvedAt,
        rejectedAt: proposals.rejectedAt,
        taskCount: sql<number>`coalesce(jsonb_array_length(${proposals.proposedPlan}->'tasks'),0)`,
        dependencyCount: sql<number>`coalesce(jsonb_array_length(${proposals.proposedPlan}->'dependencies'),0)`,
      })
      .from(proposals)
      .where(
        and(
          eq(proposals.workspaceId, scope.workspaceId),
          page.status ? eq(proposals.status, page.status) : undefined,
          page.cursor ? gt(proposals.id, page.cursor) : undefined,
        ),
      )
      .orderBy(asc(proposals.id))
      .limit(page.limit + 1);
    return paginate(rows, page);
  }
  async approve(scope: WorkspaceScope, id: string, mapping: ResourceMap) {
    const [row] = await this.db
      .update(proposals)
      .set({
        status: "approved",
        approvedBy: scope.actorId,
        approvedAt: sql`clock_timestamp()`,
        updatedAt: sql`clock_timestamp()`,
        createdResourceMap: mapping,
      })
      .where(
        and(
          eq(proposals.workspaceId, scope.workspaceId),
          eq(proposals.id, id),
          eq(proposals.status, "pending"),
        ),
      )
      .returning();
    if (!row) throw new ApiError("PROPOSAL_NOT_PENDING");
    return row;
  }
  async reject(scope: WorkspaceScope, id: string) {
    const [row] = await this.db
      .update(proposals)
      .set({
        status: "rejected",
        rejectedBy: scope.actorId,
        rejectedAt: sql`clock_timestamp()`,
        updatedAt: sql`clock_timestamp()`,
      })
      .where(
        and(
          eq(proposals.workspaceId, scope.workspaceId),
          eq(proposals.id, id),
          eq(proposals.status, "pending"),
        ),
      )
      .returning();
    if (!row) throw new ApiError("PROPOSAL_NOT_PENDING");
    return row;
  }
}
