import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import { tasks } from "@/lib/db/schema";
import type { AuthenticatedActor } from "@/lib/auth/actor";
import { ApiError } from "@/lib/api/errors";
import { validateInput } from "@/lib/api/validation";
import { databaseOperation } from "@/lib/db/errors";
import type { DatabaseSession } from "@/lib/db/client";
import type { WorkspaceScope } from "@/lib/security/workspace";
import { WorkspaceRepository } from "@/modules/workspaces/repository";
import { ProjectRepository } from "@/modules/projects/repository";
import { DependencyRepository } from "@/modules/dependency-graph/repository";
import { ProposalRepository } from "@/modules/ai/repository";
import { generateBounded, type AIProvider } from "@/modules/ai/provider";
import { SearchService } from "@/modules/documents/search";
import { CHUNKER_VERSION, contentHash } from "@/modules/documents/chunking";
import { documentIdSchema } from "@/modules/documents/schemas";
import { embeddingSpace } from "@/modules/embeddings/provider";
import { createGroundedProvider } from "./provider";
import { boundedContext, healthFacts, validateSelections } from "./grounding";
import { askSchema, summarySchema, idsSchema } from "./schemas";
type Reverify = () => Promise<AuthenticatedActor>;
type Retrieval = Awaited<ReturnType<SearchService["search"]>>;
async function reverified(actor: AuthenticatedActor, verify?: Reverify) {
  const fresh = verify ? await verify() : actor;
  if (fresh.userId !== actor.userId) throw new ApiError("UNAUTHENTICATED");
  return fresh;
}
export class GroundedService {
  constructor(
    private readonly workspace: WorkspaceRepository,
    private readonly providerFactory: () => AIProvider = createGroundedProvider,
    private readonly search = new SearchService(workspace),
    private readonly now: () => Date = () => new Date(),
  ) {}
  private async facts(
    db: DatabaseSession,
    scope: WorkspaceScope,
    projectId: string,
  ) {
    await new ProjectRepository(db).get(scope, projectId);
    const titles = await db
      .select({ id: tasks.id, title: tasks.title })
      .from(tasks)
      .where(
        and(
          eq(tasks.workspaceId, scope.workspaceId),
          eq(tasks.projectId, projectId),
        ),
      )
      .orderBy(asc(tasks.id))
      .limit(1001);
    return healthFacts(
      projectId,
      await new DependencyRepository(db).snapshot(scope, projectId),
      this.now(),
      Object.fromEntries(titles.map((t) => [t.id, t.title])),
    );
  }
  async summary(
    actor: AuthenticatedActor,
    workspaceId: string,
    projectId: string,
    input: unknown,
    verify?: Reverify,
  ) {
    const ids = validateInput(idsSchema, { workspaceId, projectId });
    validateInput(summarySchema, input);
    const prepared = await databaseOperation(() =>
      this.workspace.withWorkspace(
        actor,
        ids.workspaceId,
        "read",
        async (repo, scope) => {
          const facts = await this.facts(repo.db, scope, ids.projectId);
          const context = boundedContext({
            purpose: "health",
            question: "Explain only these deterministic project facts.",
            evidence: facts.evidence.map(({ id, text }) => ({ id, text })),
          });
          if (!facts.hasRisks)
            return { facts, context, provider: null, attempt: null };
          const provider = this.providerFactory();
          const attempt = await new ProposalRepository(repo.db).reserve(
            scope,
            provider,
            "health",
          );
          return { facts, context, provider, attempt };
        },
      ),
    );
    const { facts, provider, attempt } = prepared;
    let selections = facts.evidence
      .slice(0, 6)
      .map(({ id, text }) => ({ id, text }));
    let mode: "gemini" | "mock" | "deterministic" =
      provider?.name ?? "deterministic";
    let fallbackCode: string | null = null;
    try {
      if (provider) {
        try {
          selections = validateSelections(
            await generateBounded(provider, prepared.context),
            facts.evidence,
            true,
          );
        } catch (error) {
          const safe =
            error instanceof ApiError ? error : new ApiError("AI_UNAVAILABLE");
          if (
            ![
              "AI_TIMEOUT",
              "AI_UNAVAILABLE",
              "AI_MODEL_UNAVAILABLE",
              "AI_QUOTA_EXCEEDED",
              "AI_NOT_CONFIGURED",
            ].includes(safe.code)
          )
            throw safe;
          await new ProposalRepository(this.workspace.db).failReservation(
            ids.workspaceId,
            actor.userId,
            attempt!.id,
            safe.code,
          );
          mode = "deterministic";
          fallbackCode = safe.code;
        }
      }
      const freshActor = await reverified(actor, verify);
      return await databaseOperation(() =>
        this.workspace.withWorkspace(
          freshActor,
          ids.workspaceId,
          "read",
          async (repo, scope) => {
            const current = await this.facts(repo.db, scope, ids.projectId);
            if (current.fingerprint !== facts.fingerprint)
              throw new ApiError("AI_EVIDENCE_SUPERSEDED");
            if (attempt && !fallbackCode)
              await new ProposalRepository(repo.db).completeReservation(
                scope,
                attempt.id,
              );
            await repo.audit(
              scope,
              "ai.health_summary",
              "project",
              ids.projectId,
              {
                provider: mode,
                attemptId: attempt?.id ?? null,
                fingerprint: facts.fingerprint,
                factIds: selections.map((s) => s.id),
                fallbackCode,
              },
            );
            return {
              projectId: ids.projectId,
              computedAt: facts.risks.computedAt,
              summary: selections.map((s) => s.text).join(" "),
              provider: mode,
              model: mode === "deterministic" ? null : provider!.model,
              mode: fallbackCode
                ? "fallback"
                : facts.hasRisks
                  ? "grounded"
                  : "no_risks",
              fallbackCode,
              grounding: "validated-extractive" as const,
              fingerprint: facts.fingerprint,
              riskReference: `/api/workspaces/${ids.workspaceId}/projects/${ids.projectId}/risks`,
              facts: facts.evidence.filter((e) =>
                selections.some((s) => s.id === e.id),
              ),
              totalFacts: facts.totalFacts,
              contextTruncated: facts.totalFacts > facts.evidence.length,
            };
          },
        ),
      );
    } catch (error) {
      const safe =
        error instanceof ApiError ? error : new ApiError("AI_UNAVAILABLE");
      if (attempt)
        await new ProposalRepository(this.workspace.db)
          .failReservation(ids.workspaceId, actor.userId, attempt.id, safe.code)
          .catch(() => {});
      throw safe;
    }
  }
  private async currentEvidence(
    db: DatabaseSession,
    scope: WorkspaceScope,
    retrieval: Retrieval,
  ) {
    for (const source of retrieval.results) {
      const rows =
        await db.execute(sql`select c.id from public.document_chunks c join public.documents d on d.workspace_id=c.workspace_id and d.id=c.document_id
        where c.workspace_id=${scope.workspaceId} and d.workspace_id=${scope.workspaceId} and c.id=${source.chunkId} and d.id=${source.documentId}
        and d.index_status='indexed' and d.content_version=${source.contentVersion} and c.document_version=d.content_version and c.document_hash=d.content_hash
        and c.index_id=d.indexed_token and c.content_hash=${source.contentHash} and c.chunk_text=${source.excerpt} and d.title=${source.title}
        and c.embedding_provider=${retrieval.provider} and c.embedding_model=${retrieval.model} and c.dimensions=768
        and c.embedding_space=${embeddingSpace(retrieval.provider, retrieval.model)} and d.index_space=c.embedding_space
        and c.chunker_version=${CHUNKER_VERSION} and d.chunker_version=${CHUNKER_VERSION}`);
      if (rows.rows.length !== 1) throw new ApiError("AI_EVIDENCE_SUPERSEDED");
    }
  }
  async ask(
    actor: AuthenticatedActor,
    workspaceId: string,
    input: unknown,
    verify?: Reverify,
  ) {
    const id = validateInput(documentIdSchema, workspaceId),
      values = validateInput(askSchema, input);
    const retrieval = await this.search.search(actor, id, values);
    const evidence = retrieval.results.map((r) => ({
      id: r.chunkId,
      text: r.excerpt,
    }));
    const context = boundedContext({
      purpose: "ask",
      question: values.query,
      evidence,
    });
    const prepared = await databaseOperation(() =>
      this.workspace.withWorkspace(actor, id, "read", async (repo, scope) => {
        await this.currentEvidence(repo.db, scope, retrieval);
        if (!evidence.length) return { provider: null, attempt: null };
        const provider = this.providerFactory();
        return {
          provider,
          attempt: await new ProposalRepository(repo.db).reserve(
            scope,
            provider,
            "ask",
          ),
        };
      }),
    );
    const { provider, attempt } = prepared;
    try {
      const selections = provider
        ? validateSelections(
            await generateBounded(provider, context),
            evidence,
            false,
          )
        : [];
      if (selections.length > values.limit)
        throw new ApiError("AI_GROUNDING_INVALID");
      const freshActor = await reverified(actor, verify);
      return await databaseOperation(() =>
        this.workspace.withWorkspace(
          freshActor,
          id,
          "read",
          async (repo, scope) => {
            // Revalidate ALL evidence supplied to the model, including unselected chunks.
            await this.currentEvidence(repo.db, scope, retrieval);
            if (attempt)
              await new ProposalRepository(repo.db).completeReservation(
                scope,
                attempt.id,
              );
            const citations = selections.map((s) => {
              const source = retrieval.results.find((r) => r.chunkId === s.id)!;
              return {
                documentId: source.documentId,
                chunkId: source.chunkId,
                title: source.title,
                excerpt: s.text,
                contentHash: source.contentHash,
                contentVersion: source.contentVersion,
              };
            });
            await repo.audit(scope, "ai.answer", "workspace", id, {
              provider: provider?.name ?? "none",
              attemptId: attempt?.id ?? null,
              queryHash: contentHash(values.query),
              chunkIds: citations.map((c) => c.chunkId),
              hasEvidence: !!citations.length,
            });
            return {
              answer: citations.length
                ? `The retrieved sources state: ${citations.map((c) => JSON.stringify(c.excerpt)).join(" ")}`
                : "Insufficient current document evidence to answer this question.",
              hasEvidence: !!citations.length,
              provider: provider?.name ?? "none",
              model: provider?.model ?? null,
              mode: citations.length ? "grounded" : "insufficient_evidence",
              grounding: "validated-extractive" as const,
              citations,
              retrieval: {
                provider: retrieval.provider,
                model: retrieval.model,
                dimensions: retrieval.dimensions,
              },
            };
          },
        ),
      );
    } catch (error) {
      const safe =
        error instanceof ApiError ? error : new ApiError("AI_UNAVAILABLE");
      if (attempt)
        await new ProposalRepository(this.workspace.db)
          .failReservation(id, actor.userId, attempt.id, safe.code)
          .catch(() => {});
      throw safe;
    }
  }
}
