import "server-only";
import { and, eq, sql } from "drizzle-orm";
import {
  embeddingAttempts as attempts,
  documents,
  workspaces,
  auditEvents,
} from "@/lib/db/schema";
import type { DatabaseSession } from "@/lib/db/client";
import type { WorkspaceScope } from "@/lib/security/workspace";
import { ApiError } from "@/lib/api/errors";
import { WorkspaceRepository } from "@/modules/workspaces/repository";
import { EMBEDDING_LIMITS as limits, type EmbeddingProvider } from "./provider";
const failedIndex = (code: string) => ({
  indexStatus: "failed" as const,
  indexErrorCode: code,
  indexToken: null,
  indexLeaseExpiresAt: null,
  indexedToken: null,
  indexedAt: null,
  indexedChunkCount: 0,
});
export class EmbeddingRepository {
  constructor(readonly db: DatabaseSession) {}
  async reserve(
    scope: WorkspaceScope,
    provider: EmbeddingProvider,
    kind: "index" | "search",
    units: number,
    doc?: typeof documents.$inferSelect,
  ) {
    await this.db.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${"embedding-user:" + scope.actorId},0))`,
    );
    const expired = await this.db
      .update(attempts)
      .set({
        status: "failed",
        errorCode: "EMBEDDING_TIMEOUT",
        finishedAt: sql`clock_timestamp()`,
      })
      .where(
        and(
          eq(attempts.workspaceId, scope.workspaceId),
          eq(attempts.status, "reserved"),
          sql`${attempts.expiresAt}<=clock_timestamp()`,
        ),
      )
      .returning();
    for (const attempt of expired)
      if (attempt.documentId) {
        const changed = await this.db
          .update(documents)
          .set(failedIndex("EMBEDDING_TIMEOUT"))
          .where(
            and(
              eq(documents.workspaceId, scope.workspaceId),
              eq(documents.id, attempt.documentId),
              eq(documents.indexToken, attempt.id),
            ),
          )
          .returning({ id: documents.id });
        if (changed.length)
          await this.db.insert(auditEvents).values({
            workspaceId: scope.workspaceId,
            actorType: "system",
            actorUserId: null,
            action: "document.index_failed",
            entityType: "document",
            entityId: attempt.documentId,
            metadata: {
              attemptId: attempt.id,
              errorCode: "EMBEDDING_TIMEOUT",
              recoveredLease: true,
            },
          });
      }
    const [workspace] = await this.db
      .select({
        requests: sql<number>`count(*) filter(where ${attempts.provider}=${provider.name})::int`,
        units: sql<number>`coalesce(sum(${attempts.units}) filter(where ${attempts.provider}=${provider.name}),0)::int`,
        reserved: sql<number>`count(*) filter(where ${attempts.status}='reserved')::int`,
      })
      .from(attempts)
      .where(
        and(
          eq(attempts.workspaceId, scope.workspaceId),
          sql`${attempts.createdAt}>clock_timestamp()-interval '24 hours'`,
        ),
      );
    const [user] = await this.db
      .select({
        requests: sql<number>`count(*)::int`,
        units: sql<number>`coalesce(sum(${attempts.units}),0)::int`,
      })
      .from(attempts)
      .where(
        and(
          eq(attempts.actorUserId, scope.actorId),
          eq(attempts.provider, provider.name),
          sql`${attempts.createdAt}>clock_timestamp()-interval '1 hour'`,
        ),
      );
    const mock = provider.name === "mock";
    if (
      user!.requests >= (mock ? limits.mockPerUserHour : limits.perUserHour) ||
      workspace!.requests >=
        (mock ? limits.mockPerWorkspaceDay : limits.perWorkspaceDay) ||
      user!.units + units >
        (mock ? limits.mockUserUnitsHour : limits.userUnitsHour) ||
      workspace!.units + units >
        (mock ? limits.mockWorkspaceUnitsDay : limits.workspaceUnitsDay)
    )
      throw new ApiError("EMBEDDING_RATE_LIMITED");
    if (workspace!.reserved) throw new ApiError("EMBEDDING_BUSY");
    const [row] = await this.db
      .insert(attempts)
      .values({
        workspaceId: scope.workspaceId,
        actorUserId: scope.actorId,
        kind,
        documentId: doc?.id ?? null,
        contentVersion: doc?.contentVersion ?? null,
        contentHash: doc?.contentHash ?? null,
        provider: provider.name,
        model: provider.model,
        space: provider.space,
        units,
        status: "reserved",
        createdAt: sql`clock_timestamp()`,
        expiresAt: sql`clock_timestamp()+${limits.leaseSeconds}::double precision*interval '1 second'`,
      })
      .returning();
    return row!;
  }
  async require(scope: WorkspaceScope, id: string) {
    const [row] = await this.db
      .select()
      .from(attempts)
      .where(
        and(
          eq(attempts.id, id),
          eq(attempts.workspaceId, scope.workspaceId),
          eq(attempts.actorUserId, scope.actorId),
          eq(attempts.status, "reserved"),
          sql`${attempts.expiresAt}>clock_timestamp()`,
        ),
      )
      .for("update");
    if (!row) throw new ApiError("EMBEDDING_TIMEOUT");
    return row;
  }
  async complete(scope: WorkspaceScope, id: string) {
    const rows = await this.db
      .update(attempts)
      .set({ status: "succeeded", finishedAt: sql`clock_timestamp()` })
      .where(
        and(
          eq(attempts.workspaceId, scope.workspaceId),
          eq(attempts.actorUserId, scope.actorId),
          eq(attempts.id, id),
          eq(attempts.status, "reserved"),
          sql`${attempts.expiresAt}>clock_timestamp()`,
        ),
      )
      .returning({ id: attempts.id });
    if (!rows.length) throw new ApiError("EMBEDDING_TIMEOUT");
  }
  async fail(
    scope: WorkspaceScope,
    attempt: typeof attempts.$inferSelect,
    code: string,
  ) {
    // Internal cleanup of this server-owned reservation only. Revoked membership or
    // workspace deactivation must not strand it; no content/chunks can be published.
    await this.db.transaction(async (tx) => {
      await tx
        .select({ id: workspaces.id })
        .from(workspaces)
        .where(eq(workspaces.id, scope.workspaceId))
        .for("update");
      const rows = await tx
        .update(attempts)
        .set({
          status: "failed",
          errorCode: code,
          finishedAt: sql`clock_timestamp()`,
        })
        .where(
          and(
            eq(attempts.workspaceId, scope.workspaceId),
            eq(attempts.actorUserId, scope.actorId),
            eq(attempts.id, attempt.id),
            eq(attempts.status, "reserved"),
          ),
        )
        .returning({ id: attempts.id });
      if (!rows.length) return;
      if (attempt.documentId) {
        const changed = await tx
          .update(documents)
          .set(failedIndex(code))
          .where(
            and(
              eq(documents.workspaceId, scope.workspaceId),
              eq(documents.id, attempt.documentId),
              eq(documents.indexToken, attempt.id),
              eq(documents.contentVersion, attempt.contentVersion!),
              eq(documents.contentHash, attempt.contentHash!),
            ),
          )
          .returning({ id: documents.id });
        if (changed.length)
          await new WorkspaceRepository(tx).audit(
            scope,
            "document.index_failed",
            "document",
            attempt.documentId,
            {
              attemptId: attempt.id,
              errorCode: code,
              contentVersion: attempt.contentVersion,
            },
          );
      }
    });
  }
}
