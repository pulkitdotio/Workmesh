import "server-only";
import { z } from "zod";
import type { AuthenticatedActor } from "@/lib/auth/actor";
import { validateInput } from "@/lib/api/validation";
import { databaseOperation } from "@/lib/db/errors";
import type { WorkspaceRepository } from "@/modules/workspaces/repository";
import { ProjectRepository } from "@/modules/projects/repository";
import { TaskRepository } from "@/modules/tasks/repository";
import { computeRisks, validateDependency } from "./engine";
import { DependencyRepository } from "./repository";
import {
  graphScopeSchema,
  createDependencySchema,
  dependencyListSchema,
  riskQuerySchema,
} from "./schemas";

export class DependencyService {
  constructor(
    private readonly workspace: WorkspaceRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}
  list(
    actor: AuthenticatedActor,
    workspaceId: string,
    projectId: string,
    input: unknown = {},
  ) {
    const ids = validateInput(graphScopeSchema, { workspaceId, projectId }),
      page = validateInput(dependencyListSchema, input);
    return databaseOperation(() =>
      this.workspace.withWorkspace(
        actor,
        ids.workspaceId,
        "read",
        async (repository, scope) => {
          await new ProjectRepository(repository.db).get(scope, ids.projectId);
          return new DependencyRepository(repository.db).list(
            scope,
            ids.projectId,
            page,
          );
        },
      ),
    );
  }
  create(
    actor: AuthenticatedActor,
    workspaceId: string,
    projectId: string,
    input: unknown,
  ) {
    const ids = validateInput(graphScopeSchema, { workspaceId, projectId }),
      candidate = validateInput(createDependencySchema, input);
    return databaseOperation(() =>
      this.workspace.withWorkspace(
        actor,
        ids.workspaceId,
        "write",
        async (repository, scope) => {
          await new ProjectRepository(repository.db).get(scope, ids.projectId);
          const tasks = new TaskRepository(repository.db);
          // Scope checks precede semantic errors, including self-edge/duplicate errors.
          for (const id of [
            ...new Set([
              candidate.prerequisiteTaskId,
              candidate.dependentTaskId,
            ]),
          ].sort())
            await tasks.get(scope, ids.projectId, id);
          const graph = new DependencyRepository(repository.db);
          validateDependency(
            await graph.snapshot(scope, ids.projectId),
            candidate,
          );
          const edge = await graph.create(scope, ids.projectId, candidate);
          await repository.audit(
            scope,
            "task.dependency_added",
            "task_dependency",
            edge.id,
            { projectId: ids.projectId, ...candidate },
          );
          return edge;
        },
      ),
    );
  }
  remove(
    actor: AuthenticatedActor,
    workspaceId: string,
    projectId: string,
    dependencyId: string,
  ) {
    const ids = validateInput(graphScopeSchema, { workspaceId, projectId }),
      target = validateInput(z.uuid(), dependencyId);
    return databaseOperation(() =>
      this.workspace.withWorkspace(
        actor,
        ids.workspaceId,
        "write",
        async (repository, scope) => {
          await new ProjectRepository(repository.db).get(scope, ids.projectId);
          const edge = await new DependencyRepository(repository.db).remove(
            scope,
            ids.projectId,
            target,
          );
          await repository.audit(
            scope,
            "task.dependency_removed",
            "task_dependency",
            target,
            {
              projectId: ids.projectId,
              prerequisiteTaskId: edge.prerequisiteTaskId,
              dependentTaskId: edge.dependentTaskId,
            },
          );
          return { id: target, deleted: true };
        },
      ),
    );
  }
  risks(
    actor: AuthenticatedActor,
    workspaceId: string,
    projectId: string,
    input: unknown = {},
  ) {
    const ids = validateInput(graphScopeSchema, { workspaceId, projectId });
    validateInput(riskQuerySchema, input);
    return databaseOperation(() =>
      this.workspace.withWorkspace(
        actor,
        ids.workspaceId,
        "read",
        async (repository, scope) => {
          await new ProjectRepository(repository.db).get(scope, ids.projectId);
          const snapshot = await new DependencyRepository(
            repository.db,
          ).snapshot(scope, ids.projectId);
          return computeRisks(ids.projectId, snapshot, this.now());
        },
      ),
    );
  }
}
