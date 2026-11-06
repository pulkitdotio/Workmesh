import "server-only";
import { and, asc, eq, gt, sql } from "drizzle-orm";
import { ApiError } from "@/lib/api/errors";
import type { DatabaseSession } from "@/lib/db/client";
import {
  projects,
  tasks,
  taskComments,
  taskDependencies,
} from "@/lib/db/schema";
import type { WorkspaceScope } from "@/lib/security/workspace";
import { paginate } from "@/modules/workspaces/repository";
import type { CreateProject, UpdateProject, ProjectPage } from "./schemas";

export class ProjectRepository {
  constructor(private readonly db: DatabaseSession) {}
  async get(scope: WorkspaceScope, projectId: string) {
    const [row] = await this.db
      .select()
      .from(projects)
      .where(
        and(
          eq(projects.workspaceId, scope.workspaceId),
          eq(projects.id, projectId),
        ),
      )
      .for("update");
    if (!row) throw new ApiError("NOT_FOUND");
    return row;
  }
  async list(scope: WorkspaceScope, page: ProjectPage) {
    const rows = await this.db
      .select()
      .from(projects)
      .where(
        and(
          eq(projects.workspaceId, scope.workspaceId),
          page.status ? eq(projects.status, page.status) : undefined,
          page.cursor ? gt(projects.id, page.cursor) : undefined,
        ),
      )
      .orderBy(asc(projects.id))
      .limit(page.limit + 1);
    return paginate(rows, page);
  }
  async create(scope: WorkspaceScope, values: CreateProject) {
    const [row] = await this.db
      .insert(projects)
      .values({
        ...values,
        workspaceId: scope.workspaceId,
        createdBy: scope.actorId,
      })
      .returning();
    if (!row) throw new Error("Project insert failed");
    return row;
  }
  async update(
    scope: WorkspaceScope,
    projectId: string,
    values: UpdateProject,
  ) {
    const [row] = await this.db
      .update(projects)
      .set({ ...values, updatedAt: sql`clock_timestamp()` })
      .where(
        and(
          eq(projects.workspaceId, scope.workspaceId),
          eq(projects.id, projectId),
        ),
      )
      .returning();
    if (!row) throw new ApiError("NOT_FOUND");
    return row;
  }
  async remove(scope: WorkspaceScope, projectId: string) {
    const [dependencyCount] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(taskDependencies)
      .where(
        and(
          eq(taskDependencies.workspaceId, scope.workspaceId),
          eq(taskDependencies.projectId, projectId),
        ),
      );
    const [taskCount] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(tasks)
      .where(
        and(
          eq(tasks.workspaceId, scope.workspaceId),
          eq(tasks.projectId, projectId),
        ),
      );
    const [commentCount] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(taskComments)
      .where(
        and(
          eq(taskComments.workspaceId, scope.workspaceId),
          eq(taskComments.projectId, projectId),
        ),
      );
    const removed = await this.db
      .delete(projects)
      .where(
        and(
          eq(projects.workspaceId, scope.workspaceId),
          eq(projects.id, projectId),
        ),
      )
      .returning({ id: projects.id });
    if (!removed.length) throw new ApiError("NOT_FOUND");
    return {
      tasksDeleted: taskCount!.count,
      commentsDeleted: commentCount!.count,
      dependenciesDeleted: dependencyCount!.count,
    };
  }
}
