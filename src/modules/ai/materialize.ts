import "server-only";
import type { WorkspaceRepository } from "@/modules/workspaces/repository";
import type { WorkspaceScope } from "@/lib/security/workspace";
import { ProjectRepository } from "@/modules/projects/repository";
import { TaskRepository } from "@/modules/tasks/repository";
import { createProjectSchema } from "@/modules/projects/schemas";
import { createTaskSchema } from "@/modules/tasks/schemas";
import { DependencyRepository } from "@/modules/dependency-graph/repository";
import { addValidatedDependency } from "@/modules/dependency-graph/mutation";
import type { Plan, ResourceMap } from "./schemas";

// Called only inside approval's authorized workspace/proposal transaction.
export async function materializePlan(
  repository: WorkspaceRepository,
  scope: WorkspaceScope,
  proposalId: string,
  plan: Plan,
): Promise<ResourceMap> {
  const project = await new ProjectRepository(repository.db).create(
    scope,
    createProjectSchema.parse(plan.project),
  );
  await repository.audit(scope, "project.created", "project", project.id, {
    proposalId,
    status: project.status,
  });
  const mapping: ResourceMap = {
    projectId: project.id,
    taskIds: {},
    dependencyIds: [],
  };
  const tasks = new TaskRepository(repository.db);
  for (const task of plan.tasks) {
    const row = await tasks.create(
      scope,
      project.id,
      createTaskSchema.parse({
        title: task.title,
        description: task.description,
        priority: task.priority,
        dueAt: task.dueAt,
      }),
    );
    mapping.taskIds[task.tempId] = row.id;
    await repository.audit(scope, "task.created", "task", row.id, {
      proposalId,
      projectId: project.id,
      status: row.status,
      priority: row.priority,
      assigneeId: row.assigneeId,
    });
  }
  // Actual persisted scoped tasks/edges, protected by the same workspace lock as ordinary writes.
  const snapshot = await new DependencyRepository(repository.db).snapshot(
    scope,
    project.id,
  );
  for (const edge of plan.dependencies) {
    const candidate = {
      prerequisiteTaskId: mapping.taskIds[edge.prerequisiteTempId]!,
      dependentTaskId: mapping.taskIds[edge.dependentTempId]!,
    };
    const row = await addValidatedDependency(
      repository,
      scope,
      project.id,
      candidate,
      snapshot,
      { proposalId },
    );
    snapshot.edges.push(candidate);
    mapping.dependencyIds.push(row.id);
  }
  return mapping;
}
