import "server-only";
import { and, asc, eq, gt, isNull, sql } from "drizzle-orm";
import { ApiError } from "@/lib/api/errors";
import type { DatabaseSession } from "@/lib/db/client";
import { tasks, taskDependencies } from "@/lib/db/schema";
import type { WorkspaceScope } from "@/lib/security/workspace";
import { paginate } from "@/modules/workspaces/repository";
import type { CreateTask, UpdateTask, TaskPage } from "./schemas";
import type { completionChange } from "./lifecycle";

export class TaskRepository {
  constructor(private readonly db: DatabaseSession) {}
  async get(scope: WorkspaceScope, projectId: string, taskId: string) {
    const [row] = await this.db
      .select()
      .from(tasks)
      .where(
        and(
          eq(tasks.workspaceId, scope.workspaceId),
          eq(tasks.projectId, projectId),
          eq(tasks.id, taskId),
        ),
      )
      .for("update");
    if (!row) throw new ApiError("NOT_FOUND");
    return row;
  }
  async list(scope: WorkspaceScope, projectId: string, page: TaskPage) {
    const rows = await this.db
      .select()
      .from(tasks)
      .where(
        and(
          eq(tasks.workspaceId, scope.workspaceId),
          eq(tasks.projectId, projectId),
          page.status ? eq(tasks.status, page.status) : undefined,
          page.priority ? eq(tasks.priority, page.priority) : undefined,
          page.assigneeId === "unassigned"
            ? isNull(tasks.assigneeId)
            : page.assigneeId
              ? eq(tasks.assigneeId, page.assigneeId)
              : undefined,
          page.cursor ? gt(tasks.id, page.cursor) : undefined,
        ),
      )
      .orderBy(asc(tasks.id))
      .limit(page.limit + 1);
    return paginate(rows, page);
  }
  async create(scope: WorkspaceScope, projectId: string, values: CreateTask) {
    const [row] = await this.db
      .insert(tasks)
      .values({
        ...values,
        workspaceId: scope.workspaceId,
        projectId,
        createdBy: scope.actorId,
        completedAt: values.status === "done" ? sql`clock_timestamp()` : null,
      })
      .returning();
    if (!row) throw new Error("Task insert failed");
    return row;
  }
  async update(
    scope: WorkspaceScope,
    projectId: string,
    taskId: string,
    values: UpdateTask,
    completion: ReturnType<typeof completionChange>,
  ) {
    const [row] = await this.db
      .update(tasks)
      .set({
        ...values,
        updatedAt: sql`clock_timestamp()`,
        completedAt:
          completion === "set"
            ? sql`clock_timestamp()`
            : completion === "clear"
              ? null
              : undefined,
      })
      .where(
        and(
          eq(tasks.workspaceId, scope.workspaceId),
          eq(tasks.projectId, projectId),
          eq(tasks.id, taskId),
        ),
      )
      .returning();
    if (!row) throw new ApiError("NOT_FOUND");
    return row;
  }
  async remove(scope: WorkspaceScope, projectId: string, taskId: string) {
    const [dependencies] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(taskDependencies)
      .where(
        and(
          eq(taskDependencies.workspaceId, scope.workspaceId),
          eq(taskDependencies.projectId, projectId),
          sql`(${taskDependencies.prerequisiteTaskId} = ${taskId} or ${taskDependencies.dependentTaskId} = ${taskId})`,
        ),
      );
    const removed = await this.db
      .delete(tasks)
      .where(
        and(
          eq(tasks.workspaceId, scope.workspaceId),
          eq(tasks.projectId, projectId),
          eq(tasks.id, taskId),
        ),
      )
      .returning({ id: tasks.id });
    if (!removed.length) throw new ApiError("NOT_FOUND");
    return { dependenciesDeleted: dependencies!.count };
  }
}
