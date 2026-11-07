import "server-only";
import { sql } from "drizzle-orm";
import type { AuthenticatedActor } from "@/lib/auth/actor";
import { reverifyActor, type ReverifyActor } from "@/lib/auth/reverify";
import { ApiError } from "@/lib/api/errors";
import { validateInput } from "@/lib/api/validation";
import { databaseOperation } from "@/lib/db/errors";
import type { WorkspaceRepository } from "@/modules/workspaces/repository";
import { createEmbeddingProvider } from "@/modules/embeddings/factory";
import { EmbeddingRepository } from "@/modules/embeddings/repository";
import {
  embedBounded,
  type EmbeddingProvider,
} from "@/modules/embeddings/provider";
import { CHUNKER_VERSION } from "./chunking";
import { documentIdSchema, searchSchema, searchResultSchema } from "./schemas";
export class SearchService {
  constructor(
    private readonly workspace: WorkspaceRepository,
    private readonly providerFactory: () => EmbeddingProvider = createEmbeddingProvider,
  ) {}
  async search(
    actor: AuthenticatedActor,
    workspaceId: string,
    input: unknown,
    verify?: ReverifyActor,
  ) {
    const id = validateInput(documentIdSchema, workspaceId),
      values = validateInput(searchSchema, input);
    const prepared = await databaseOperation(() =>
      this.workspace.withWorkspace(actor, id, "read", async (repo, scope) => {
        const provider = this.providerFactory(),
          attempt = await new EmbeddingRepository(repo.db).reserve(
            scope,
            provider,
            "search",
            1,
          );
        return { scope, provider, attempt };
      }),
    );
    const { scope, provider, attempt } = prepared;
    try {
      const [vector] = await embedBounded(
        provider,
        [values.query],
        "RETRIEVAL_QUERY",
      );
      const freshActor = await reverifyActor(actor, verify);
      return await databaseOperation(() =>
        this.workspace.withWorkspace(
          freshActor,
          id,
          "read",
          async (repo, freshScope) => {
            const embeddings = new EmbeddingRepository(repo.db);
            await embeddings.require(freshScope, attempt.id);
            // MATERIALIZED bounds the vector operation to authorized, current compatible
            // chunks. The same scoped predicates apply before distance/order/limit.
            const rows = await repo.db.execute(sql`
          with eligible as materialized (
            select c.id,c.document_id,c.chunk_index,c.chunk_text,c.content_hash,c.document_version,c.embedding,d.title
            from public.document_chunks c join public.documents d on d.id=c.document_id and d.workspace_id=c.workspace_id
            join public.workspaces w on w.id=d.workspace_id
            where c.workspace_id=${freshScope.workspaceId} and d.workspace_id=${freshScope.workspaceId} and w.deleted_at is null
              and d.index_status='indexed' and c.document_version=d.content_version and c.document_hash=d.content_hash
              and c.index_id=d.indexed_token and c.embedding_space=${provider.space} and d.index_space=${provider.space}
              and c.embedding_provider=${provider.name} and c.embedding_model=${provider.model} and c.dimensions=768
              and c.chunker_version=${CHUNKER_VERSION} and d.chunker_version=${CHUNKER_VERSION}
          )
          select document_id as "documentId",id as "chunkId",title,chunk_text as excerpt,chunk_index as "chunkIndex",content_hash as "contentHash",document_version as "contentVersion",
            1-(embedding OPERATOR(extensions.<=>) ${JSON.stringify(vector)}::extensions.vector) as score
          from eligible where 1-(embedding OPERATOR(extensions.<=>) ${JSON.stringify(vector)}::extensions.vector)>=0.15
          order by embedding OPERATOR(extensions.<=>) ${JSON.stringify(vector)}::extensions.vector,document_id,chunk_index,id limit ${values.limit}`);
            const results = rows.rows.map((row) =>
              searchResultSchema.parse({
                ...row,
                score: Math.max(-1, Math.min(1, Number(row.score))),
              }),
            );
            await embeddings.complete(freshScope, attempt.id);
            return {
              provider: provider.name,
              model: provider.model,
              dimensions: 768,
              hasEvidence: results.length > 0,
              results,
            };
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
