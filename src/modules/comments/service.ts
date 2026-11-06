import "server-only";
import { z } from "zod";
import type { AuthenticatedActor } from "@/lib/auth/actor";
import { validateInput } from "@/lib/api/validation";
import { timePageSchema } from "@/lib/api/cursor";
import { databaseOperation } from "@/lib/db/errors";
import type { WorkspaceRepository } from "@/modules/workspaces/repository";
import { ProjectRepository } from "@/modules/projects/repository";
import { TaskRepository } from "@/modules/tasks/repository";
import { CommentRepository } from "./repository";
import { createCommentSchema } from "./schemas";

const idsSchema = z.strictObject({
  workspaceId: z.uuid(),
  projectId: z.uuid(),
  taskId: z.uuid(),
});
export class CommentService {
  constructor(private readonly workspace: WorkspaceRepository) {}
  list(
    actor: AuthenticatedActor,
    workspaceId: string,
    projectId: string,
    taskId: string,
    input: unknown = {},
  ) {
    const ids = validateInput(idsSchema, { workspaceId, projectId, taskId }),
      page = validateInput(timePageSchema, input);
    return databaseOperation(() =>
      this.workspace.withWorkspace(
        actor,
        ids.workspaceId,
        "read",
        async (repository, scope) => {
          await new ProjectRepository(repository.db).get(scope, ids.projectId);
          await new TaskRepository(repository.db).get(
            scope,
            ids.projectId,
            ids.taskId,
          );
          return new CommentRepository(repository.db).list(
            scope,
            ids.projectId,
            ids.taskId,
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
    taskId: string,
    input: unknown,
  ) {
    const ids = validateInput(idsSchema, { workspaceId, projectId, taskId }),
      values = validateInput(createCommentSchema, input);
    return databaseOperation(() =>
      this.workspace.withWorkspace(
        actor,
        ids.workspaceId,
        "write",
        async (repository, scope) => {
          await new ProjectRepository(repository.db).get(scope, ids.projectId);
          await new TaskRepository(repository.db).get(
            scope,
            ids.projectId,
            ids.taskId,
          );
          const comment = await new CommentRepository(repository.db).create(
            scope,
            ids.projectId,
            ids.taskId,
            values.body,
          );
          await repository.audit(
            scope,
            "task.comment_created",
            "task_comment",
            comment.id,
            { projectId: ids.projectId, taskId: ids.taskId },
          );
          return comment;
        },
      ),
    );
  }
}
