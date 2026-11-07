import "server-only";
import { and, eq, sql } from "drizzle-orm";
import type { AuthenticatedActor } from "@/lib/auth/actor";
import { reverifyActor, type ReverifyActor } from "@/lib/auth/reverify";
import { ApiError } from "@/lib/api/errors";
import { validateInput } from "@/lib/api/validation";
import { databaseOperation } from "@/lib/db/errors";
import { documents, documentChunks } from "@/lib/db/schema";
import type { WorkspaceRepository } from "@/modules/workspaces/repository";
import { createEmbeddingProvider } from "@/modules/embeddings/factory";
import { EmbeddingRepository } from "@/modules/embeddings/repository";
import {
  embedBounded,
  type EmbeddingProvider,
} from "@/modules/embeddings/provider";
import { DocumentRepository, pendingIndex } from "./repository";
import { chunkDocument, CHUNKER_VERSION } from "./chunking";
import { documentIdSchema } from "./schemas";
function result(doc: typeof documents.$inferSelect, alreadyIndexed: boolean) {
  return {
    documentId: doc.id,
    indexStatus: doc.indexStatus,
    contentVersion: doc.contentVersion,
    chunkCount: doc.indexedChunkCount,
    provider: doc.indexProvider,
    model: doc.indexModel,
    alreadyIndexed,
  };
}
export class IndexingService {
  constructor(
    private readonly workspace: WorkspaceRepository,
    private readonly providerFactory: () => EmbeddingProvider = createEmbeddingProvider,
  ) {}
  async reindex(
    actor: AuthenticatedActor,
    workspaceId: string,
    documentId: string,
    verify?: ReverifyActor,
  ) {
    const id = validateInput(documentIdSchema, workspaceId),
      docId = validateInput(documentIdSchema, documentId);
    const prepared = await databaseOperation(() =>
      this.workspace.withWorkspace(actor, id, "write", async (repo, scope) => {
        const docs = new DocumentRepository(repo.db),
          doc = await docs.get(scope, docId);
        let provider: EmbeddingProvider;
        try {
          provider = this.providerFactory();
        } catch {
          await docs.clearChunks(scope, docId);
          await repo.db
            .update(documents)
            .set({
              ...pendingIndex,
              indexStatus: "failed",
              indexErrorCode: "EMBEDDING_NOT_CONFIGURED",
            })
            .where(and(eq(documents.workspaceId, id), eq(documents.id, docId)));
          await repo.audit(scope, "document.index_failed", "document", docId, {
            errorCode: "EMBEDDING_NOT_CONFIGURED",
            contentVersion: doc.contentVersion,
          });
          return { configurationFailure: true } as const;
        }
        if (
          doc.indexStatus === "indexed" &&
          doc.indexSpace === provider.space &&
          doc.chunkerVersion === CHUNKER_VERSION
        )
          return { already: result(doc, true) } as const;
        const chunks = chunkDocument(doc.body),
          attempt = await new EmbeddingRepository(repo.db).reserve(
            scope,
            provider,
            "index",
            chunks.length,
            doc,
          );
        await docs.clearChunks(scope, docId);
        await repo.db
          .update(documents)
          .set({
            ...pendingIndex,
            indexStatus: "indexing",
            indexToken: attempt.id,
            indexLeaseExpiresAt: attempt.expiresAt,
            indexProvider: provider.name,
            indexModel: provider.model,
            indexSpace: provider.space,
            chunkerVersion: CHUNKER_VERSION,
          })
          .where(and(eq(documents.workspaceId, id), eq(documents.id, docId)));
        return { scope, doc, chunks, attempt, provider } as const;
      }),
    );
    if ("configurationFailure" in prepared)
      throw new ApiError("EMBEDDING_NOT_CONFIGURED");
    if ("already" in prepared) return prepared.already!;
    const { scope, doc, chunks, attempt, provider } = prepared;
    try {
      const vectors = await embedBounded(
        provider,
        chunks.map((chunk) => chunk.chunkText),
        "RETRIEVAL_DOCUMENT",
      );
      const freshActor = await reverifyActor(actor, verify);
      return await databaseOperation(() =>
        this.workspace.withWorkspace(
          freshActor,
          id,
          "write",
          async (repo, freshScope) => {
            const current = await new DocumentRepository(repo.db).get(
              freshScope,
              docId,
            );
            if (
              current.contentVersion !== doc.contentVersion ||
              current.contentHash !== doc.contentHash ||
              current.indexStatus !== "indexing" ||
              current.indexToken !== attempt.id
            )
              throw new ApiError("INDEX_SUPERSEDED");
            const embeddings = new EmbeddingRepository(repo.db);
            await embeddings.require(freshScope, attempt.id);
            await repo.db.insert(documentChunks).values(
              chunks.map((chunk, i) => ({
                ...chunk,
                workspaceId: id,
                documentId: docId,
                documentVersion: doc.contentVersion,
                documentHash: doc.contentHash,
                indexId: attempt.id,
                embedding: vectors[i]!,
                embeddingProvider: provider.name,
                embeddingModel: provider.model,
                embeddingSpace: provider.space,
                chunkerVersion: CHUNKER_VERSION,
              })),
            );
            const [indexed] = await repo.db
              .update(documents)
              .set({
                indexStatus: "indexed",
                indexToken: null,
                indexLeaseExpiresAt: null,
                indexedToken: attempt.id,
                indexedAt: sql`clock_timestamp()`,
                indexedChunkCount: chunks.length,
                indexErrorCode: null,
              })
              .where(
                and(eq(documents.workspaceId, id), eq(documents.id, docId)),
              )
              .returning();
            await embeddings.complete(freshScope, attempt.id);
            await repo.audit(
              freshScope,
              "document.indexed",
              "document",
              docId,
              {
                contentVersion: doc.contentVersion,
                contentHash: doc.contentHash,
                provider: provider.name,
                model: provider.model,
                chunkCount: chunks.length,
                indexId: attempt.id,
                chunkerVersion: CHUNKER_VERSION,
              },
            );
            return result(indexed!, false);
          },
        ),
      );
    } catch (error) {
      const safe =
        error instanceof ApiError
          ? error
          : new ApiError("EMBEDDING_UNAVAILABLE");
      await new EmbeddingRepository(this.workspace.db)
        .fail(scope, attempt, safe.code)
        .catch(() => {});
      throw safe;
    }
  }
}
