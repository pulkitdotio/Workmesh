import "server-only";
import { z } from "zod";
import type { AuthenticatedActor } from "@/lib/auth/actor";
import { validateInput } from "@/lib/api/validation";
import { databaseOperation } from "@/lib/db/errors";
import type { WorkspaceRepository } from "@/modules/workspaces/repository";
import { changedFields } from "@/lib/db/changes";
import { ProjectRepository } from "./repository";
import {
  createProjectSchema,
  updateProjectSchema,
  projectListSchema,
} from "./schemas";

export class ProjectService {
  constructor(private readonly workspace: WorkspaceRepository) {}
  list(actor: AuthenticatedActor, workspaceId: string, input: unknown = {}) {
    const id = validateInput(z.uuid(), workspaceId),
      page = validateInput(projectListSchema, input);
    return databaseOperation(() =>
      this.workspace.withWorkspace(actor, id, "read", (repository, scope) =>
        new ProjectRepository(repository.db).list(scope, page),
      ),
    );
  }
  create(actor: AuthenticatedActor, workspaceId: string, input: unknown) {
    const id = validateInput(z.uuid(), workspaceId),
      values = validateInput(createProjectSchema, input);
    return databaseOperation(() =>
      this.workspace.withWorkspace(
        actor,
        id,
        "write",
        async (repository, scope) => {
          const project = await new ProjectRepository(repository.db).create(
            scope,
            values,
          );
          await repository.audit(
            scope,
            "project.created",
            "project",
            project.id,
            { status: project.status },
          );
          return project;
        },
      ),
    );
  }
  get(actor: AuthenticatedActor, workspaceId: string, projectId: string) {
    const id = validateInput(z.uuid(), workspaceId),
      project = validateInput(z.uuid(), projectId);
    return databaseOperation(() =>
      this.workspace.withWorkspace(actor, id, "read", (repository, scope) =>
        new ProjectRepository(repository.db).get(scope, project),
      ),
    );
  }
  update(
    actor: AuthenticatedActor,
    workspaceId: string,
    projectId: string,
    input: unknown,
  ) {
    const id = validateInput(z.uuid(), workspaceId),
      project = validateInput(z.uuid(), projectId),
      values = validateInput(updateProjectSchema, input);
    return databaseOperation(() =>
      this.workspace.withWorkspace(
        actor,
        id,
        "write",
        async (repository, scope) => {
          const projects = new ProjectRepository(repository.db),
            before = await projects.get(scope, project);
          const fields = changedFields(before, values);
          if (!fields.length) return before;
          const updated = await projects.update(scope, project, values);
          await repository.audit(scope, "project.updated", "project", project, {
            fields,
            ...(fields.includes("status")
              ? { previousStatus: before.status, status: updated.status }
              : {}),
          });
          return updated;
        },
      ),
    );
  }
  remove(actor: AuthenticatedActor, workspaceId: string, projectId: string) {
    const id = validateInput(z.uuid(), workspaceId),
      project = validateInput(z.uuid(), projectId);
    return databaseOperation(() =>
      this.workspace.withWorkspace(
        actor,
        id,
        "manage_members",
        async (repository, scope) => {
          const projects = new ProjectRepository(repository.db);
          await projects.get(scope, project);
          const counts = await projects.remove(scope, project);
          await repository.audit(
            scope,
            "project.deleted",
            "project",
            project,
            counts,
          );
          return { id: project, deleted: true };
        },
      ),
    );
  }
}
