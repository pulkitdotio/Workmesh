import "server-only";
import { and, asc, eq, gt } from "drizzle-orm";
import type { AuthenticatedActor } from "@/lib/auth/actor";
import type { DatabaseSession } from "@/lib/db/client";
import {
  auditEvents,
  profiles,
  workspaceMemberships,
  workspaces,
} from "@/lib/db/schema";
import type { WorkspaceScope } from "@/lib/security/workspace";
import type { WorkspacePage } from "./schemas";

export class WorkspaceRepository {
  constructor(private readonly db: DatabaseSession) {}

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
      .where(
        and(
          eq(workspaceMemberships.userId, actorId),
          eq(workspaceMemberships.workspaceId, workspaceId),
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
}
