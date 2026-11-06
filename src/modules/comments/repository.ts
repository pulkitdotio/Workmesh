import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { timePage, type TimePage } from "@/lib/api/cursor";
import type { DatabaseSession } from "@/lib/db/client";
import { taskComments } from "@/lib/db/schema";
import { cursorTimestamp, timeBoundary } from "@/lib/db/time-cursor";
import type { WorkspaceScope } from "@/lib/security/workspace";

export class CommentRepository {
  constructor(private readonly db: DatabaseSession) {}
  async create(
    scope: WorkspaceScope,
    projectId: string,
    taskId: string,
    body: string,
  ) {
    const [row] = await this.db
      .insert(taskComments)
      .values({
        workspaceId: scope.workspaceId,
        projectId,
        taskId,
        authorId: scope.actorId,
        body,
      })
      .returning();
    if (!row) throw new Error("Comment insert failed");
    return row;
  }
  async list(
    scope: WorkspaceScope,
    projectId: string,
    taskId: string,
    page: TimePage,
  ) {
    const rows = await this.db
      .select({
        id: taskComments.id,
        workspaceId: taskComments.workspaceId,
        projectId: taskComments.projectId,
        taskId: taskComments.taskId,
        authorId: taskComments.authorId,
        body: taskComments.body,
        createdAt: taskComments.createdAt,
        cursorTime: cursorTimestamp(taskComments.createdAt),
      })
      .from(taskComments)
      .where(
        and(
          eq(taskComments.workspaceId, scope.workspaceId),
          eq(taskComments.projectId, projectId),
          eq(taskComments.taskId, taskId),
          timeBoundary(taskComments.createdAt, taskComments.id, page.cursor),
        ),
      )
      .orderBy(asc(taskComments.createdAt), asc(taskComments.id))
      .limit(page.limit + 1);
    return timePage(rows, page);
  }
}
