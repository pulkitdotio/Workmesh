import "server-only";
import { and, asc, desc, eq } from "drizzle-orm";
import { timePage, type TimePage } from "@/lib/api/cursor";
import type { DatabaseSession } from "@/lib/db/client";
import { auditEvents } from "@/lib/db/schema";
import { cursorTimestamp, timeBoundary } from "@/lib/db/time-cursor";
import type { WorkspaceScope } from "@/lib/security/workspace";

export function buildAuditEvent(
  scope: WorkspaceScope,
  action: string,
  entityType: string,
  entityId: string,
  metadata: Record<string, unknown> = {},
) {
  return {
    workspaceId: scope.workspaceId,
    actorUserId: scope.actorId,
    actorType: "user" as const,
    action,
    entityType,
    entityId,
    metadata,
  };
}
export class AuditRepository {
  constructor(private readonly db: DatabaseSession) {}
  async list(scope: WorkspaceScope, page: TimePage) {
    const rows = await this.db
      .select({
        id: auditEvents.id,
        workspaceId: auditEvents.workspaceId,
        actorUserId: auditEvents.actorUserId,
        actorType: auditEvents.actorType,
        action: auditEvents.action,
        entityType: auditEvents.entityType,
        entityId: auditEvents.entityId,
        metadata: auditEvents.metadata,
        createdAt: auditEvents.createdAt,
        cursorTime: cursorTimestamp(auditEvents.createdAt),
      })
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.workspaceId, scope.workspaceId),
          timeBoundary(
            auditEvents.createdAt,
            auditEvents.id,
            page.cursor,
            true,
          ),
        ),
      )
      .orderBy(desc(auditEvents.createdAt), asc(auditEvents.id))
      .limit(page.limit + 1);
    return timePage(rows, page);
  }
}
