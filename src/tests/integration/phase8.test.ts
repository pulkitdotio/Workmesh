import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { isolatedDatabase, rollbackFixture } from "./support";
import { inspectPublicSecurity } from "../../../scripts/lib/database-security";
import { WorkspaceRepository } from "@/modules/workspaces/repository";
import { ProposalService } from "@/modules/ai/service";
import { MockProvider } from "@/modules/ai/mock";
import { DocumentService } from "@/modules/documents/service";
import { IndexingService } from "@/modules/documents/indexing";
import { SearchService } from "@/modules/documents/search";
import { MockEmbeddingProvider } from "@/modules/embeddings/mock";
import { ApiError } from "@/lib/api/errors";
let state: Awaited<ReturnType<typeof isolatedDatabase>>;
describe.skipIf(!process.env.TEST_DATABASE_URL)(
  "Phase8 real catalog and post-provider integrity",
  () => {
    beforeAll(async () => {
      state = await isolatedDatabase();
    });
    afterAll(async () => {
      await state?.pool.end();
    });
    it("accepts the complete migrated default-deny catalog and exactly two restricted owner definers", async () => {
      expect(await inspectPublicSecurity((q) => state.pool.query(q))).toEqual({
        safe: true,
        tables: 14,
        routines: 10,
        definers: 2,
      });
    });
    it.each([
      "grant select(name) on public.workspaces to authenticated",
      "create function public.phase8_probe() returns integer language sql security definer set search_path=pg_catalog as 'select 1'",
      "alter function public.ai_generation_identity() security definer",
      "alter function public.ai_work_check_owner() set search_path=public",
      "grant execute on function public.ai_work_assert_owner(uuid) to anon",
      "create view public.phase8_probe as select id from public.workspaces",
      "alter table public.tasks add constraint phase8_probe check (true) not valid",
      "alter table public.tasks disable trigger tasks_identity_immutable",
    ])(
      "rejects actual catalog drift %# (rolled back, local only)",
      async (statement) => {
        await rollbackFixture(state.db, async (tx) => {
          await tx.execute(sql.raw(statement));
          expect(
            (await inspectPublicSecurity((q) => tx.execute(sql.raw(q)))).safe,
          ).toBe(false);
        });
      },
    );
    it.each(["plan", "index", "search"] as const)(
      "rejects revoked identity after %s provider completion without publishing",
      async (kind) => {
        await rollbackFixture(state.db, async (tx, actor) => {
          const repository = new WorkspaceRepository(tx);
          const workspace = await repository.create(
            actor,
            "Phase8 revocation fixture",
          );
          const docs = new DocumentService(repository);
          const doc = await docs.create(actor, workspace.id, {
            title: "Synthetic",
            body: "Synthetic onboarding requires authentication and review before QA.",
          });
          let completed = false;
          const generation = new MockProvider(),
            embedding = new MockEmbeddingProvider();
          const planProvider = {
            name: "mock" as const,
            model: generation.model,
            generate: async (
              ...args: Parameters<typeof generation.generate>
            ) => {
              const result = await generation.generate(...args);
              completed = true;
              return result;
            },
          };
          const embedProvider = {
            name: "mock" as const,
            model: embedding.model,
            space: embedding.space,
            embed: async (...args: Parameters<typeof embedding.embed>) => {
              const result = await embedding.embed(...args);
              completed = true;
              return result;
            },
          };
          const verify = async () => {
            expect(completed).toBe(true);
            throw new ApiError("UNAUTHENTICATED");
          };
          const operation =
            kind === "plan"
              ? new ProposalService(repository, () => planProvider).generate(
                  actor,
                  workspace.id,
                  { brief: "Synthetic onboarding launch" },
                  verify,
                )
              : kind === "index"
                ? new IndexingService(repository, () => embedProvider).reindex(
                    actor,
                    workspace.id,
                    doc.id,
                    verify,
                  )
                : new SearchService(repository, () => embedProvider).search(
                    actor,
                    workspace.id,
                    { query: "onboarding" },
                    verify,
                  );
          await expect(operation).rejects.toMatchObject({
            code: "UNAUTHENTICATED",
          });
          const rows = await tx.execute(sql`select
        (select count(*)::int from public.plan_proposals where workspace_id=${workspace.id}) as proposals,
        (select count(*)::int from public.projects where workspace_id=${workspace.id}) as projects,
        (select count(*)::int from public.document_chunks where workspace_id=${workspace.id}) as chunks,
        (select count(*)::int from public.audit_events where workspace_id=${workspace.id} and action in ('ai.proposal_created','document.indexed')) as publications`);
          expect(rows.rows[0]).toEqual({
            proposals: 0,
            projects: 0,
            chunks: 0,
            publications: 0,
          });
          const ledger =
            kind === "plan" ? "ai_generation_attempts" : "embedding_attempts";
          const attempts = await tx.execute(
            sql`select status,error_code from ${sql.identifier(ledger)} where workspace_id=${workspace.id}`,
          );
          expect(attempts.rows).toEqual([
            { status: "failed", error_code: "UNAUTHENTICATED" },
          ]);
        });
      },
    );
  },
);
