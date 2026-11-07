import "server-only";
import { and, asc, eq, gt, sql } from "drizzle-orm";
import { documents, documentChunks } from "@/lib/db/schema";
import type { DatabaseSession } from "@/lib/db/client";
import type { WorkspaceScope } from "@/lib/security/workspace";
import { ApiError } from "@/lib/api/errors";
import { paginate } from "@/modules/workspaces/repository";
import { contentHash, DOCUMENT_LIMITS } from "./chunking";
import type { CreateDocument, UpdateDocument, DocumentPage } from "./schemas";
export const pendingIndex = {
  indexStatus: "pending" as const,
  indexErrorCode: null,
  indexToken: null,
  indexLeaseExpiresAt: null,
  indexedToken: null,
  indexedAt: null,
  indexedChunkCount: 0,
  indexProvider: null,
  indexModel: null,
  indexSpace: null,
  chunkerVersion: null,
};
export class DocumentRepository {
  constructor(readonly db: DatabaseSession) {}
  async get(scope: WorkspaceScope, id: string) {
    const [row] = await this.db
      .select()
      .from(documents)
      .where(
        and(eq(documents.workspaceId, scope.workspaceId), eq(documents.id, id)),
      )
      .for("update");
    if (!row) throw new ApiError("NOT_FOUND");
    return row;
  }
  async list(scope: WorkspaceScope, page: DocumentPage) {
    const rows = await this.db
      .select({
        id: documents.id,
        workspaceId: documents.workspaceId,
        projectId: documents.projectId,
        title: documents.title,
        contentHash: documents.contentHash,
        contentVersion: documents.contentVersion,
        indexStatus: documents.indexStatus,
        indexErrorCode: documents.indexErrorCode,
        indexProvider: documents.indexProvider,
        indexModel: documents.indexModel,
        indexedAt: documents.indexedAt,
        indexedChunkCount: documents.indexedChunkCount,
        createdAt: documents.createdAt,
        updatedAt: documents.updatedAt,
      })
      .from(documents)
      .where(
        and(
          eq(documents.workspaceId, scope.workspaceId),
          page.cursor ? gt(documents.id, page.cursor) : undefined,
          page.projectId ? eq(documents.projectId, page.projectId) : undefined,
        ),
      )
      .orderBy(asc(documents.id))
      .limit(page.limit + 1);
    return paginate(rows, page);
  }
  async clearChunks(scope: WorkspaceScope, id: string) {
    await this.db
      .delete(documentChunks)
      .where(
        and(
          eq(documentChunks.workspaceId, scope.workspaceId),
          eq(documentChunks.documentId, id),
        ),
      );
  }
  async create(scope: WorkspaceScope, values: CreateDocument) {
    const [count] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(documents)
      .where(eq(documents.workspaceId, scope.workspaceId));
    if (count!.count >= DOCUMENT_LIMITS.workspaceDocuments)
      throw new ApiError("DOCUMENT_LIMIT_EXCEEDED");
    const [row] = await this.db
      .insert(documents)
      .values({
        ...values,
        workspaceId: scope.workspaceId,
        createdBy: scope.actorId,
        updatedBy: scope.actorId,
        contentHash: contentHash(values.body),
      })
      .returning();
    return row!;
  }
  async update(
    scope: WorkspaceScope,
    before: typeof documents.$inferSelect,
    values: UpdateDocument,
  ) {
    const bodyChanged =
      values.body !== undefined && values.body !== before.body;
    if (bodyChanged) await this.clearChunks(scope, before.id);
    const [row] = await this.db
      .update(documents)
      .set({
        ...values,
        updatedBy: scope.actorId,
        updatedAt: sql`clock_timestamp()`,
        ...(bodyChanged
          ? {
              ...pendingIndex,
              contentVersion: before.contentVersion + 1,
              contentHash: contentHash(values.body!),
            }
          : {}),
      })
      .where(
        and(
          eq(documents.workspaceId, scope.workspaceId),
          eq(documents.id, before.id),
        ),
      )
      .returning();
    return row!;
  }
  async remove(scope: WorkspaceScope, id: string) {
    await this.db
      .delete(documents)
      .where(
        and(eq(documents.workspaceId, scope.workspaceId), eq(documents.id, id)),
      );
    return { id, deleted: true };
  }
}
