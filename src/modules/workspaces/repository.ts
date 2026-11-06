import "server-only";
import { and, asc, eq, gt, isNull, sql } from "drizzle-orm";
import { ApiError } from "@/lib/api/errors";
import type { AuthenticatedActor } from "@/lib/auth/actor";
import type { DatabaseSession } from "@/lib/db/client";
import {
  auditEvents,
  profiles,
  workspaceMemberships,
  workspaces,
} from "@/lib/db/schema";
import {
  authorizeWorkspace,
  type Permission,
  type WorkspaceScope,
} from "@/lib/security/workspace";
import type { WorkspacePage } from "./schemas";
import { buildAuditEvent } from "@/modules/audit/repository";
import { unassignMemberTasks } from "@/modules/tasks/assignment";

export class WorkspaceRepository {
  constructor(readonly db: DatabaseSession) {}

  // All workspace mutations acquire this lock BEFORE checking current membership.
  // Services added later must use this active-workspace boundary as well.
  async lockActive(workspaceId: string) {
    const [row] = await this.db
      .select()
      .from(workspaces)
      .where(and(eq(workspaces.id, workspaceId), isNull(workspaces.deletedAt)))
      .for("update");
    if (!row) throw new ApiError("NOT_FOUND");
    return row;
  }

  async withWorkspace<T>(
    actor: AuthenticatedActor,
    workspaceId: string,
    permission: Permission,
    operation: (
      repository: WorkspaceRepository,
      scope: WorkspaceScope,
    ) => Promise<T>,
  ) {
    return this.db.transaction(async (tx) => {
      const repository = new WorkspaceRepository(tx);
      await repository.lockActive(workspaceId);
      const scope = await authorizeWorkspace(
        actor,
        workspaceId,
        permission,
        (actorId, id) => repository.membership(actorId, id),
      );
      return operation(repository, scope);
    });
  }

  async audit(
    scope: WorkspaceScope,
    action: string,
    entityType: string,
    entityId: string,
    metadata: Record<string, unknown> = {},
  ) {
    await this.db
      .insert(auditEvents)
      .values(buildAuditEvent(scope, action, entityType, entityId, metadata));
  }

  async profile(actor: AuthenticatedActor) {
    await this.db
      .insert(profiles)
      .values({ userId: actor.userId })
      .onConflictDoNothing();
    const [profile] = await this.db
      .select({ userId: profiles.userId, displayName: profiles.displayName })
      .from(profiles)
      .where(eq(profiles.userId, actor.userId));
    if (!profile) throw new Error("Profile missing after insert");
    return profile;
  }

  async membership(actorId: string, workspaceId: string) {
    const [membership] = await this.db
      .select({ role: workspaceMemberships.role })
      .from(workspaceMemberships)
      .innerJoin(
        workspaces,
        eq(workspaces.id, workspaceMemberships.workspaceId),
      )
      .where(
        and(
          eq(workspaceMemberships.userId, actorId),
          eq(workspaceMemberships.workspaceId, workspaceId),
          isNull(workspaces.deletedAt),
        ),
      )
      .limit(1);
    return membership ?? null;
  }

  async list(actor: AuthenticatedActor, page: WorkspacePage) {
    const rows = await this.db
      .select({
        id: workspaces.id,
        name: workspaces.name,
        createdAt: workspaces.createdAt,
        updatedAt: workspaces.updatedAt,
        role: workspaceMemberships.role,
      })
      .from(workspaces)
      .innerJoin(
        workspaceMemberships,
        eq(workspaceMemberships.workspaceId, workspaces.id),
      )
      .where(
        and(
          eq(workspaceMemberships.userId, actor.userId),
          isNull(workspaces.deletedAt),
          page.cursor ? gt(workspaces.id, page.cursor) : undefined,
        ),
      )
      .orderBy(asc(workspaces.id))
      .limit(page.limit + 1);
    const data = rows.slice(0, page.limit);
    return {
      data,
      pagination: {
        limit: page.limit,
        nextCursor: rows.length > page.limit ? data.at(-1)!.id : null,
      },
    };
  }

  async scoped(scope: WorkspaceScope) {
    const [row] = await this.db
      .select({
        id: workspaces.id,
        name: workspaces.name,
        role: workspaceMemberships.role,
        createdAt: workspaces.createdAt,
        updatedAt: workspaces.updatedAt,
      })
      .from(workspaces)
      .innerJoin(
        workspaceMemberships,
        eq(workspaceMemberships.workspaceId, workspaces.id),
      )
      .where(
        and(
          eq(workspaces.id, scope.workspaceId),
          eq(workspaceMemberships.userId, scope.actorId),
          isNull(workspaces.deletedAt),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  async create(actor: AuthenticatedActor, name: string) {
    return this.db.transaction(async (tx) => {
      await tx
        .insert(profiles)
        .values({ userId: actor.userId })
        .onConflictDoNothing();
      const [workspace] = await tx
        .insert(workspaces)
        .values({ name, createdBy: actor.userId })
        .returning();
      if (!workspace) throw new Error("Workspace insert failed");
      await tx.insert(workspaceMemberships).values({
        workspaceId: workspace.id,
        userId: actor.userId,
        role: "owner",
      });
      await tx.insert(auditEvents).values({
        workspaceId: workspace.id,
        actorUserId: actor.userId,
        actorType: "user",
        action: "workspace.created",
        entityType: "workspace",
        entityId: workspace.id,
        metadata: {},
      });
      return {
        id: workspace.id,
        name: workspace.name,
        createdAt: workspace.createdAt,
        updatedAt: workspace.updatedAt,
        role: "owner" as const,
      };
    });
  }

  async rename(scope: WorkspaceScope, name: string) {
    const [row] = await this.db
      .update(workspaces)
      .set({ name, updatedAt: sql`clock_timestamp()` })
      .where(
        and(eq(workspaces.id, scope.workspaceId), isNull(workspaces.deletedAt)),
      )
      .returning();
    if (!row) throw new ApiError("NOT_FOUND");
    await this.audit(scope, "workspace.updated", "workspace", row.id, { name });
    return this.scoped(scope);
  }

  async members(scope: WorkspaceScope, page: WorkspacePage) {
    const rows = await this.db
      .select({
        id: workspaceMemberships.id,
        userId: profiles.userId,
        displayName: profiles.displayName,
        role: workspaceMemberships.role,
        createdAt: workspaceMemberships.createdAt,
      })
      .from(workspaceMemberships)
      .innerJoin(profiles, eq(profiles.userId, workspaceMemberships.userId))
      .where(
        and(
          eq(workspaceMemberships.workspaceId, scope.workspaceId),
          page.cursor ? gt(workspaceMemberships.id, page.cursor) : undefined,
        ),
      )
      .orderBy(asc(workspaceMemberships.id))
      .limit(page.limit + 1);
    return paginate(rows, page);
  }

  async targetMember(scope: WorkspaceScope, userId: string) {
    const [row] = await this.db
      .select()
      .from(workspaceMemberships)
      .where(
        and(
          eq(workspaceMemberships.workspaceId, scope.workspaceId),
          eq(workspaceMemberships.userId, userId),
        ),
      )
      .for("update");
    if (!row) throw new ApiError("NOT_FOUND");
    if (row.role === "owner") throw new ApiError("FORBIDDEN");
    return row;
  }

  async changeRole(
    scope: WorkspaceScope,
    userId: string,
    role: "admin" | "member" | "viewer",
  ) {
    const target = await this.targetMember(scope, userId);
    if (target.role === role) return { userId, role };
    await this.db
      .update(workspaceMemberships)
      .set({ role })
      .where(
        and(
          eq(workspaceMemberships.workspaceId, scope.workspaceId),
          eq(workspaceMemberships.id, target.id),
        ),
      );
    await this.audit(
      scope,
      "membership.role_changed",
      "workspace_membership",
      target.id,
      { userId, previousRole: target.role, role },
    );
    return { userId, role };
  }

  async removeMember(scope: WorkspaceScope, userId: string) {
    const target = await this.targetMember(scope, userId);
    const unassignedTasks = await unassignMemberTasks(this.db, scope, userId);
    await this.db
      .delete(workspaceMemberships)
      .where(
        and(
          eq(workspaceMemberships.workspaceId, scope.workspaceId),
          eq(workspaceMemberships.id, target.id),
        ),
      );
    await this.audit(
      scope,
      "membership.removed",
      "workspace_membership",
      target.id,
      {
        userId,
        role: target.role,
        ...(unassignedTasks ? { unassignedTasks } : {}),
      },
    );
    return { userId, removed: true };
  }
}

export function paginate<T extends { id: string }>(
  rows: T[],
  page: WorkspacePage,
) {
  const data = rows.slice(0, page.limit);
  return {
    data,
    pagination: {
      limit: page.limit,
      nextCursor: rows.length > page.limit ? data.at(-1)!.id : null,
    },
  };
}
