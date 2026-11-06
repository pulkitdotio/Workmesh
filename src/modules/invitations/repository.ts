import "server-only";
import { and, asc, eq, gt, isNull, sql } from "drizzle-orm";
import type { AuthenticatedActor } from "@/lib/auth/actor";
import { ApiError } from "@/lib/api/errors";
import type { DatabaseSession } from "@/lib/db/client";
import {
  auditEvents,
  profiles,
  workspaceInvitations as invitations,
  workspaceMemberships,
  workspaces,
} from "@/lib/db/schema";
import type { WorkspaceScope } from "@/lib/security/workspace";
import { WorkspaceRepository, paginate } from "@/modules/workspaces/repository";
import type { WorkspacePage } from "@/modules/workspaces/schemas";
import type { CreateInvitation } from "./schemas";

// Explicit projection: tokens and hashes never leave repository lookup/write paths.
const metadata = {
  id: invitations.id,
  workspaceId: invitations.workspaceId,
  role: invitations.role,
  createdBy: invitations.createdBy,
  expiresAt: invitations.expiresAt,
  maxUses: invitations.maxUses,
  usesCount: invitations.usesCount,
  revokedAt: invitations.revokedAt,
  createdAt: invitations.createdAt,
};

export class InvitationRepository {
  constructor(private readonly db: DatabaseSession) {}

  async create(
    scope: WorkspaceScope,
    input: CreateInvitation,
    tokenHash: string,
  ) {
    const [row] = await this.db
      .insert(invitations)
      .values({
        workspaceId: scope.workspaceId,
        createdBy: scope.actorId,
        tokenHash,
        role: input.role,
        maxUses: input.maxUses,
        expiresAt: sql`now() + ${input.expiresInHours} * interval '1 hour'`,
      })
      .returning(metadata);
    if (!row) throw new Error("Invitation insert failed");
    await new WorkspaceRepository(this.db).audit(
      scope,
      "invitation.created",
      "workspace_invitation",
      row.id,
      {
        role: row.role,
        maxUses: row.maxUses,
        expiresAt: row.expiresAt.toISOString(),
      },
    );
    return row;
  }

  async list(scope: WorkspaceScope, page: WorkspacePage) {
    const rows = await this.db
      .select(metadata)
      .from(invitations)
      .where(
        and(
          eq(invitations.workspaceId, scope.workspaceId),
          page.cursor ? gt(invitations.id, page.cursor) : undefined,
        ),
      )
      .orderBy(asc(invitations.id))
      .limit(page.limit + 1);
    return paginate(rows, page);
  }

  async revoke(scope: WorkspaceScope, invitationId: string) {
    const [row] = await this.db
      .select(metadata)
      .from(invitations)
      .where(
        and(
          eq(invitations.workspaceId, scope.workspaceId),
          eq(invitations.id, invitationId),
        ),
      )
      .for("update");
    if (!row) throw new ApiError("NOT_FOUND");
    if (row.revokedAt) return row;
    const [updated] = await this.db
      .update(invitations)
      .set({ revokedAt: sql`clock_timestamp()` })
      .where(
        and(
          eq(invitations.workspaceId, scope.workspaceId),
          eq(invitations.id, invitationId),
        ),
      )
      .returning(metadata);
    await new WorkspaceRepository(this.db).audit(
      scope,
      "invitation.revoked",
      "workspace_invitation",
      invitationId,
    );
    return updated!;
  }

  async deactivate(scope: WorkspaceScope) {
    // Revoke first while active; the transaction makes both effects visible together.
    const revoked = await this.db
      .update(invitations)
      .set({ revokedAt: sql`clock_timestamp()` })
      .where(
        and(
          eq(invitations.workspaceId, scope.workspaceId),
          isNull(invitations.revokedAt),
        ),
      )
      .returning({ id: invitations.id });
    const [row] = await this.db
      .update(workspaces)
      .set({
        deletedAt: sql`clock_timestamp()`,
        updatedAt: sql`clock_timestamp()`,
      })
      .where(
        and(eq(workspaces.id, scope.workspaceId), isNull(workspaces.deletedAt)),
      )
      .returning({ id: workspaces.id, deletedAt: workspaces.deletedAt });
    if (!row) throw new ApiError("NOT_FOUND");
    await new WorkspaceRepository(this.db).audit(
      scope,
      "workspace.deactivated",
      "workspace",
      row.id,
      { revokedInvitations: revoked.length },
    );
    return row;
  }

  async accept(actor: AuthenticatedActor, tokenHash: string) {
    return this.db.transaction(async (tx) => {
      // Hash is the sole exception to membership lookup: possession is only a candidate
      // capability until all checks below succeed. No candidate metadata is exposed.
      const [candidate] = await tx
        .select({ workspaceId: invitations.workspaceId })
        .from(invitations)
        .where(eq(invitations.tokenHash, tokenHash));
      if (!candidate) throw new ApiError("INVITATION_UNAVAILABLE");
      const repository = new WorkspaceRepository(tx);
      try {
        await repository.lockActive(candidate.workspaceId);
      } catch (error) {
        if (error instanceof ApiError && error.code === "NOT_FOUND")
          throw new ApiError("INVITATION_UNAVAILABLE");
        throw error;
      }
      const [invite] = await tx
        .select(metadata)
        .from(invitations)
        .where(
          and(
            eq(invitations.tokenHash, tokenHash),
            eq(invitations.workspaceId, candidate.workspaceId),
            isNull(invitations.revokedAt),
            sql`${invitations.expiresAt} > clock_timestamp()`,
            sql`${invitations.usesCount} < ${invitations.maxUses}`,
          ),
        )
        .for("update");
      if (!invite) throw new ApiError("INVITATION_UNAVAILABLE");
      if (await repository.membership(actor.userId, invite.workspaceId))
        throw new ApiError("CONFLICT");
      await tx
        .insert(profiles)
        .values({ userId: actor.userId })
        .onConflictDoNothing();
      const [membership] = await tx
        .insert(workspaceMemberships)
        .values({
          workspaceId: invite.workspaceId,
          userId: actor.userId,
          role: invite.role,
        })
        .returning({
          id: workspaceMemberships.id,
          workspaceId: workspaceMemberships.workspaceId,
          userId: workspaceMemberships.userId,
          role: workspaceMemberships.role,
        });
      // Check wall-clock expiry AGAIN after membership work/possible lock waits.
      const consumed = await tx
        .update(invitations)
        .set({ usesCount: sql`${invitations.usesCount} + 1` })
        .where(
          and(
            eq(invitations.id, invite.id),
            eq(invitations.workspaceId, invite.workspaceId),
            isNull(invitations.revokedAt),
            sql`${invitations.expiresAt} > clock_timestamp()`,
            sql`${invitations.usesCount} < ${invitations.maxUses}`,
          ),
        )
        .returning({ id: invitations.id });
      if (!consumed.length) throw new ApiError("INVITATION_UNAVAILABLE");
      await tx.insert(auditEvents).values({
        workspaceId: invite.workspaceId,
        actorUserId: actor.userId,
        actorType: "user",
        action: "invitation.redeemed",
        entityType: "workspace_invitation",
        entityId: invite.id,
        metadata: { membershipId: membership!.id, role: invite.role },
      });
      return membership!;
    });
  }
}
