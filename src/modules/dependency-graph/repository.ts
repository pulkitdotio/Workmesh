import "server-only";
import { and, asc, eq, gt, sql } from "drizzle-orm";
import { ApiError } from "@/lib/api/errors";
import type { DatabaseSession } from "@/lib/db/client";
import { taskDependencies as edges, tasks } from "@/lib/db/schema";
import type { WorkspaceScope } from "@/lib/security/workspace";
import { paginate } from "@/modules/workspaces/repository";
import { GRAPH_LIMITS, assertSnapshotBounds, type GraphEdge } from "./engine";
import type { DependencyPage } from "./schemas";

export class DependencyRepository {
  constructor(private readonly db: DatabaseSession) {}
  private scope(scope: WorkspaceScope, projectId: string) {
    return and(
      eq(edges.workspaceId, scope.workspaceId),
      eq(edges.projectId, projectId),
    );
  }
  async list(scope: WorkspaceScope, projectId: string, page: DependencyPage) {
    const rows = await this.db
      .select()
      .from(edges)
      .where(
        and(
          this.scope(scope, projectId),
          page.cursor ? gt(edges.id, page.cursor) : undefined,
        ),
      )
      .orderBy(asc(edges.id))
      .limit(page.limit + 1);
    return paginate(rows, page);
  }
  // Called only under the active-workspace lock; bounded queries fail instead of truncating.
  async snapshot(scope: WorkspaceScope, projectId: string) {
    const taskRows = await this.db
      .select({ id: tasks.id, status: tasks.status, dueAt: tasks.dueAt })
      .from(tasks)
      .where(
        and(
          eq(tasks.workspaceId, scope.workspaceId),
          eq(tasks.projectId, projectId),
        ),
      )
      .orderBy(asc(tasks.id))
      .limit(GRAPH_LIMITS.tasks + 1);
    const edgeRows = await this.db
      .select({
        prerequisiteTaskId: edges.prerequisiteTaskId,
        dependentTaskId: edges.dependentTaskId,
      })
      .from(edges)
      .where(this.scope(scope, projectId))
      .orderBy(asc(edges.id))
      .limit(GRAPH_LIMITS.edges + 1);
    const snapshot = { tasks: taskRows, edges: edgeRows };
    assertSnapshotBounds(snapshot);
    return snapshot;
  }
  async create(scope: WorkspaceScope, projectId: string, candidate: GraphEdge) {
    const [row] = await this.db
      .insert(edges)
      .values({
        ...candidate,
        workspaceId: scope.workspaceId,
        projectId,
        createdBy: scope.actorId,
      })
      .returning();
    if (!row) throw new Error("Dependency insert failed");
    return row;
  }
  async remove(scope: WorkspaceScope, projectId: string, dependencyId: string) {
    const [row] = await this.db
      .delete(edges)
      .where(and(this.scope(scope, projectId), eq(edges.id, dependencyId)))
      .returning();
    if (!row) throw new ApiError("NOT_FOUND");
    return row;
  }
  async statusConflicts(
    scope: WorkspaceScope,
    projectId: string,
    taskId: string,
  ) {
    // EXISTS stays bounded even when a project exceeds the analysis snapshot cap.
    const [row] = await this.db
      .select({
        incompletePrerequisite: sql<boolean>`exists(select 1 from public.task_dependencies d join public.tasks t on (t.workspace_id,t.project_id,t.id)=(d.workspace_id,d.project_id,d.prerequisite_task_id) where d.workspace_id=${scope.workspaceId} and d.project_id=${projectId} and d.dependent_task_id=${taskId} and t.status <> 'done')`,
        completedDependent: sql<boolean>`exists(select 1 from public.task_dependencies d join public.tasks t on (t.workspace_id,t.project_id,t.id)=(d.workspace_id,d.project_id,d.dependent_task_id) where d.workspace_id=${scope.workspaceId} and d.project_id=${projectId} and d.prerequisite_task_id=${taskId} and t.status = 'done')`,
      })
      .from(tasks)
      .where(
        and(
          eq(tasks.workspaceId, scope.workspaceId),
          eq(tasks.projectId, projectId),
          eq(tasks.id, taskId),
        ),
      );
    if (!row) throw new ApiError("NOT_FOUND");
    return row;
  }
}
