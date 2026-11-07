import "server-only";
import { z } from "zod";
import type { AuthenticatedActor } from "@/lib/auth/actor";
import { reverifyActor, type ReverifyActor } from "@/lib/auth/reverify";
import { ApiError } from "@/lib/api/errors";
import { validateInput } from "@/lib/api/validation";
import { databaseOperation } from "@/lib/db/errors";
import type { WorkspaceRepository } from "@/modules/workspaces/repository";
import { ProjectRepository } from "@/modules/projects/repository";
import { ProposalRepository } from "./repository";
import { createAIProvider } from "./factory";
import { generateBounded, type AIProvider } from "./provider";
import { materializePlan } from "./materialize";
import { PLAN_PROMPT_VERSION } from "./prompt";
import {
  planSchema,
  parsePlanResponse,
  proposalInputSchema,
  proposalListSchema,
  resourceMapSchema,
  PLAN_SCHEMA_VERSION,
} from "./schemas";

const idSchema = z.uuid().transform((value) => value.toLowerCase());
export function approvalState(status: string): "apply" | "repeat" {
  if (status === "approved") return "repeat";
  if (status !== "pending") throw new ApiError("PROPOSAL_NOT_PENDING");
  return "apply";
}
export class ProposalService {
  constructor(
    private readonly workspace: WorkspaceRepository,
    private readonly providerFactory: () => AIProvider = createAIProvider,
  ) {}
  async generate(
    actor: AuthenticatedActor,
    workspaceId: string,
    input: unknown,
    verify?: ReverifyActor,
  ) {
    const id = validateInput(idSchema, workspaceId),
      values = validateInput(proposalInputSchema, input);
    const { attempt, provider } = await databaseOperation(() =>
      this.workspace.withWorkspace(
        actor,
        id,
        "approve_ai",
        async (repository, scope) => {
          if (values.targetProjectId) {
            await new ProjectRepository(repository.db).get(
              scope,
              values.targetProjectId,
            );
            throw new ApiError("TARGET_PROJECT_UNSUPPORTED");
          }
          const provider = this.providerFactory();
          return {
            provider,
            attempt: await new ProposalRepository(repository.db).reserve(
              scope,
              provider,
            ),
          };
        },
      ),
    );
    // No database transaction or row lock survives across this external operation.
    try {
      const plan = parsePlanResponse(
        await generateBounded(provider, values.brief),
      );
      const freshActor = await reverifyActor(actor, verify);
      return await databaseOperation(() =>
        this.workspace.withWorkspace(
          freshActor,
          id,
          "approve_ai",
          async (repository, scope) => {
            const proposals = new ProposalRepository(repository.db);
            await proposals.requireReservation(scope, attempt.id);
            const row = await proposals.create(
              scope,
              values.brief,
              plan,
              provider,
            );
            await repository.audit(
              scope,
              "ai.proposal_created",
              "plan_proposal",
              row.id,
              {
                provider: row.provider,
                model: row.model,
                schemaVersion: row.schemaVersion,
                promptVersion: row.promptVersion,
                taskCount: plan.tasks.length,
                dependencyCount: plan.dependencies.length,
              },
            );
            await proposals.completeReservation(scope, attempt.id);
            return { ...row, proposedPlan: plan };
          },
        ),
      );
    } catch (error) {
      const safe =
        error instanceof ApiError ? error : new ApiError("AI_UNAVAILABLE");
      await new ProposalRepository(this.workspace.db)
        .failReservation(id, actor.userId, attempt.id, safe.code)
        .catch(() => {});
      throw safe;
    }
  }
  list(actor: AuthenticatedActor, workspaceId: string, input: unknown = {}) {
    const id = validateInput(idSchema, workspaceId),
      page = validateInput(proposalListSchema, input);
    return databaseOperation(() =>
      this.workspace.withWorkspace(
        actor,
        id,
        "approve_ai",
        (repository, scope) =>
          new ProposalRepository(repository.db).list(scope, page),
      ),
    );
  }
  get(actor: AuthenticatedActor, workspaceId: string, proposalId: string) {
    const id = validateInput(idSchema, workspaceId),
      target = validateInput(idSchema, proposalId);
    return databaseOperation(() =>
      this.workspace.withWorkspace(
        actor,
        id,
        "approve_ai",
        async (repository, scope) => {
          const row = await new ProposalRepository(repository.db).get(
            scope,
            target,
          );
          if (row.status === "failed") return row;
          const parsed = planSchema.safeParse(row.proposedPlan);
          if (
            !parsed.success ||
            row.schemaVersion !== PLAN_SCHEMA_VERSION ||
            row.promptVersion !== PLAN_PROMPT_VERSION
          )
            throw new ApiError("PROPOSAL_INVALID");
          return { ...row, proposedPlan: parsed.data };
        },
      ),
    );
  }
  approve(actor: AuthenticatedActor, workspaceId: string, proposalId: string) {
    const id = validateInput(idSchema, workspaceId),
      target = validateInput(idSchema, proposalId);
    return databaseOperation(() =>
      this.workspace.withWorkspace(
        actor,
        id,
        "approve_ai",
        async (repository, scope) => {
          const proposals = new ProposalRepository(repository.db),
            row = await proposals.get(scope, target);
          const state = approvalState(row.status);
          const plan = planSchema.safeParse(row.proposedPlan);
          if (
            !plan.success ||
            row.targetProjectId !== null ||
            row.schemaVersion !== PLAN_SCHEMA_VERSION ||
            row.promptVersion !== PLAN_PROMPT_VERSION
          )
            throw new ApiError("PROPOSAL_INVALID");
          if (state === "repeat") {
            const map = resourceMapSchema.safeParse(row.createdResourceMap);
            if (
              !map.success ||
              Object.keys(map.data.taskIds).length !== plan.data.tasks.length ||
              plan.data.tasks.some(
                (task) => !Object.hasOwn(map.data.taskIds, task.tempId),
              ) ||
              map.data.dependencyIds.length !== plan.data.dependencies.length
            )
              throw new ApiError("PROPOSAL_INVALID");
            return {
              proposalId: row.id,
              status: "approved" as const,
              alreadyApplied: true,
              resources: map.data,
            };
          }
          const mapping = await materializePlan(
            repository,
            scope,
            target,
            plan.data,
          );
          await proposals.approve(scope, target, mapping);
          await repository.audit(
            scope,
            "ai.proposal_approved",
            "plan_proposal",
            target,
            {
              provider: row.provider,
              model: row.model,
              schemaVersion: row.schemaVersion,
              promptVersion: row.promptVersion,
              projectId: mapping.projectId,
              taskCount: plan.data.tasks.length,
              dependencyCount: plan.data.dependencies.length,
            },
          );
          return {
            proposalId: row.id,
            status: "approved" as const,
            alreadyApplied: false,
            resources: mapping,
          };
        },
      ),
    );
  }
  reject(actor: AuthenticatedActor, workspaceId: string, proposalId: string) {
    const id = validateInput(idSchema, workspaceId),
      target = validateInput(idSchema, proposalId);
    return databaseOperation(() =>
      this.workspace.withWorkspace(
        actor,
        id,
        "approve_ai",
        async (repository, scope) => {
          const proposals = new ProposalRepository(repository.db),
            row = await proposals.get(scope, target);
          if (row.status === "rejected")
            return {
              proposalId: row.id,
              status: "rejected" as const,
              alreadyRejected: true,
            };
          if (row.status !== "pending")
            throw new ApiError("PROPOSAL_NOT_PENDING");
          await proposals.reject(scope, target);
          await repository.audit(
            scope,
            "ai.proposal_rejected",
            "plan_proposal",
            target,
            {
              provider: row.provider,
              model: row.model,
              schemaVersion: row.schemaVersion,
              promptVersion: row.promptVersion,
            },
          );
          return {
            proposalId: row.id,
            status: "rejected" as const,
            alreadyRejected: false,
          };
        },
      ),
    );
  }
}
