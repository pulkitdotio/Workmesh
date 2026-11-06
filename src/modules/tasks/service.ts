import "server-only";
import { z } from "zod";
import type { AuthenticatedActor } from "@/lib/auth/actor";
import { ApiError } from "@/lib/api/errors";
import { validateInput } from "@/lib/api/validation";
import { databaseOperation } from "@/lib/db/errors";
import type { WorkspaceRepository } from "@/modules/workspaces/repository";
import { ProjectRepository } from "@/modules/projects/repository";
import { TaskRepository } from "./repository";
import { createTaskSchema, updateTaskSchema, taskListSchema } from "./schemas";
import { completionChange, taskUpdateAudits } from "./lifecycle";
import { DependencyRepository } from "@/modules/dependency-graph/repository";
import { validateStatusChange } from "@/modules/dependency-graph/engine";

const idsSchema = z.strictObject({
  workspaceId: z.uuid(),
  projectId: z.uuid(),
});
export class TaskService {
  constructor(private readonly workspace: WorkspaceRepository) {}
  list(
    actor: AuthenticatedActor,
    workspaceId: string,
    projectId: string,
    input: unknown = {},
  ) {
    const ids = validateInput(idsSchema, { workspaceId, projectId }),
      page = validateInput(taskListSchema, input);
    return databaseOperation(() =>
      this.workspace.withWorkspace(
        actor,
        ids.workspaceId,
        "read",
        async (repository, scope) => {
          await new ProjectRepository(repository.db).get(scope, ids.projectId);
          return new TaskRepository(repository.db).list(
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
    const ids = validateInput(idsSchema, { workspaceId, projectId }),
      values = validateInput(createTaskSchema, input);
    return databaseOperation(() =>
      this.workspace.withWorkspace(
        actor,
        ids.workspaceId,
        "write",
        async (repository, scope) => {
          await new ProjectRepository(repository.db).get(scope, ids.projectId);
          if (
            values.assigneeId &&
            !(await repository.membership(values.assigneeId, ids.workspaceId))
          )
            throw new ApiError("INVALID_ASSIGNEE");
          const task = await new TaskRepository(repository.db).create(
            scope,
            ids.projectId,
            values,
          );
          await repository.audit(scope, "task.created", "task", task.id, {
            projectId: ids.projectId,
            status: task.status,
            priority: task.priority,
            assigneeId: task.assigneeId,
          });
          return task;
        },
      ),
    );
  }
  get(
    actor: AuthenticatedActor,
    workspaceId: string,
    projectId: string,
    taskId: string,
  ) {
    const ids = validateInput(idsSchema, { workspaceId, projectId }),
      target = validateInput(z.uuid(), taskId);
    return databaseOperation(() =>
      this.workspace.withWorkspace(
        actor,
        ids.workspaceId,
        "read",
        async (repository, scope) => {
          await new ProjectRepository(repository.db).get(scope, ids.projectId);
          return new TaskRepository(repository.db).get(
            scope,
            ids.projectId,
            target,
          );
        },
      ),
    );
  }
  update(
    actor: AuthenticatedActor,
    workspaceId: string,
    projectId: string,
    taskId: string,
    input: unknown,
  ) {
    const ids = validateInput(idsSchema, { workspaceId, projectId }),
      target = validateInput(z.uuid(), taskId),
      values = validateInput(updateTaskSchema, input);
    return databaseOperation(() =>
      this.workspace.withWorkspace(
        actor,
        ids.workspaceId,
        "write",
        async (repository, scope) => {
          await new ProjectRepository(repository.db).get(scope, ids.projectId);
          const tasks = new TaskRepository(repository.db),
            before = await tasks.get(scope, ids.projectId, target);
          // A supplied non-null assignee is revalidated even for a no-op assignment.
          if (
            values.assigneeId &&
            !(await repository.membership(values.assigneeId, ids.workspaceId))
          )
            throw new ApiError("INVALID_ASSIGNEE");
          const audits = taskUpdateAudits(before, values);
          if (!audits.length) return before;
          if (
            values.status !== undefined &&
            values.status !== before.status &&
            (values.status === "done" || before.status === "done")
          ) {
            const conflicts = await new DependencyRepository(
              repository.db,
            ).statusConflicts(scope, ids.projectId, target);
            validateStatusChange(
              before.status,
              values.status,
              conflicts.incompletePrerequisite,
              conflicts.completedDependent,
            );
          }
          const task = await tasks.update(
            scope,
            ids.projectId,
            target,
            values,
            completionChange(before.status, values.status),
          );
          for (const event of audits)
            await repository.audit(scope, event.action, "task", target, {
              projectId: ids.projectId,
              ...event.metadata,
            });
          return task;
        },
      ),
    );
  }
  remove(
    actor: AuthenticatedActor,
    workspaceId: string,
    projectId: string,
    taskId: string,
  ) {
    const ids = validateInput(idsSchema, { workspaceId, projectId }),
      target = validateInput(z.uuid(), taskId);
    return databaseOperation(() =>
      this.workspace.withWorkspace(
        actor,
        ids.workspaceId,
        "write",
        async (repository, scope) => {
          await new ProjectRepository(repository.db).get(scope, ids.projectId);
          const tasks = new TaskRepository(repository.db);
          await tasks.get(scope, ids.projectId, target);
          const counts = await tasks.remove(scope, ids.projectId, target);
          await repository.audit(scope, "task.deleted", "task", target, {
            projectId: ids.projectId,
            ...counts,
          });
          return { id: target, deleted: true };
        },
      ),
    );
  }
}
