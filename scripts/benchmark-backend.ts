import { performance } from "node:perf_hooks";
import { cpus, totalmem, platform, arch, release } from "node:os";
import { mkdir, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import {
  isolatedDatabase,
  services,
  testActor,
} from "../src/tests/integration/support";
import {
  profiles,
  tasks,
  taskDependencies,
  documentChunks,
} from "../src/lib/db/schema";
import { WorkspaceRepository } from "../src/modules/workspaces/repository";
import { DependencyService } from "../src/modules/dependency-graph/service";
import { DocumentService } from "../src/modules/documents/service";
import { IndexingService } from "../src/modules/documents/indexing";
import { SearchService } from "../src/modules/documents/search";
import { MockEmbeddingProvider } from "../src/modules/embeddings/mock";
function stats(samples: number[]) {
  samples.sort((a, b) => a - b);
  return {
    samples: samples.length,
    min: samples[0],
    p50: samples[Math.ceil(samples.length * 0.5) - 1],
    p95: samples[Math.ceil(samples.length * 0.95) - 1],
    max: samples.at(-1),
  };
}
async function measure(run: () => Promise<unknown>) {
  for (let i = 0; i < 5; i++) await run();
  const samples = [];
  for (let i = 0; i < 30; i++) {
    const t = performance.now();
    await run();
    samples.push(performance.now() - t);
  }
  return stats(samples);
}
async function main() {
  // isolatedDatabase refuses non-loopback/non-_test/application targets. No .env load.
  const state = await isolatedDatabase();
  try {
    const actor = testActor();
    await state.pool.query("insert into auth.users(id) values($1)", [
      actor.userId,
    ]);
    await state.db.insert(profiles).values({ userId: actor.userId });
    const svc = services(state.db),
      workspace = (
        await svc.ws.create(actor, { name: "Phase7 isolated benchmark" })
      ).id,
      project = (
        await svc.projects.create(actor, workspace, { name: "Fixed graph" })
      ).id;
    const ids = Array.from({ length: 100 }, () => randomUUID());
    await state.db.insert(tasks).values(
      ids.map((id, i) => ({
        id,
        workspaceId: workspace,
        projectId: project,
        createdBy: actor.userId,
        title: `Synthetic task ${i}`,
        status: i === 0 ? ("blocked" as const) : ("todo" as const),
      })),
    );
    await state.db.insert(taskDependencies).values(
      ids.slice(1).map((id, i) => ({
        workspaceId: workspace,
        projectId: project,
        createdBy: actor.userId,
        prerequisiteTaskId: ids[i]!,
        dependentTaskId: id,
      })),
    );
    const repo = new WorkspaceRepository(state.db),
      documents = new DocumentService(repo),
      index = new IndexingService(repo, () => new MockEmbeddingProvider()),
      search = new SearchService(repo, () => new MockEmbeddingProvider()),
      graph = new DependencyService(
        repo,
        () => new Date("2026-11-07T00:00:00Z"),
      );
    const body =
      "Synthetic onboarding QA requires authentication integration and checklist review. ".repeat(
        16,
      );
    for (let i = 0; i < 50; i++) {
      const doc = await documents.create(actor, workspace, {
        title: `Vector benchmark ${i}`,
        body: body + ` Fixture ${i}.`,
      });
      await index.reindex(actor, workspace, doc.id);
    }
    const chunks = (
      await state.db.select({ id: documentChunks.id }).from(documentChunks)
    ).length;
    const versions = (
      await state.pool.query(
        "select version() as postgres,(select extversion from pg_extension where extname='vector') as vector",
      )
    ).rows[0];
    const graphMs = await measure(() => graph.risks(actor, workspace, project));
    const searchMs = await measure(() =>
      search.search(actor, workspace, {
        query: "What is required before onboarding QA?",
        limit: 5,
      }),
    );
    const evidence = {
      measuredAt: new Date().toISOString(),
      environment: {
        node: process.version,
        platform: platform(),
        release: release(),
        arch: arch(),
        cpu: cpus()[0]?.model,
        logicalCpus: cpus().length,
        ramGiB: Number((totalmem() / 2 ** 30).toFixed(1)),
        ...versions,
      },
      method:
        "Single-process sequential performance.now; five warmups and thirty samples per operation; isolated loopback PostgreSQL, genuine SQL/cosine. No Supabase Auth/network HTTP or real Gemini. Search includes reservation transactions and deterministic mock query embedding. Graph includes scoped SQL snapshot plus computeRisks. Fixture setup excluded; no throughput extrapolation.",
      dataset: {
        tasks: 100,
        edges: 99,
        documents: 50,
        chunks,
        dimensions: 768,
        provider: "mock-token-hash-v1",
      },
      milliseconds: { projectRisks: graphMs, pgvectorSearch: searchMs },
      geminiRequests: 0,
    };
    await mkdir(".local", { recursive: true });
    await writeFile(
      ".local/phase7-database-benchmark.json",
      JSON.stringify(evidence, null, 2) + "\n",
    );
    console.log(JSON.stringify(evidence, null, 2));
  } finally {
    await state.pool.end();
  }
}
main().catch(() => {
  console.error(
    "Isolated database benchmark failed; no private details displayed.",
  );
  process.exitCode = 1;
});
