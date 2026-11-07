import { and, eq, sql } from "drizzle-orm";
import { beforeAll, afterAll, describe, it, expect, vi } from "vitest";
import {
  isolatedDatabase,
  rollbackFixture,
  services,
  sqlState,
  testActor,
} from "./support";
import { WorkspaceRepository } from "@/modules/workspaces/repository";
import { DocumentService } from "@/modules/documents/service";
import {
  documents,
  documentChunks,
  embeddingAttempts,
  workspaceMemberships,
  auditEvents,
  projects,
  profiles,
  workspaces,
} from "@/lib/db/schema";
import { contentHash } from "@/modules/documents/chunking";
import {
  embeddingSpace,
  type EmbeddingProvider,
} from "@/modules/embeddings/provider";
import type { DatabaseSession } from "@/lib/db/client";
import { IndexingService } from "@/modules/documents/indexing";
import { SearchService } from "@/modules/documents/search";
import { MockEmbeddingProvider } from "@/modules/embeddings/mock";
import { EmbeddingRepository } from "@/modules/embeddings/repository";
import { ApiError } from "@/lib/api/errors";
let state: Awaited<ReturnType<typeof isolatedDatabase>>;
let other: Awaited<ReturnType<typeof isolatedDatabase>>;
async function fixture(
  run: (ctx: Awaited<ReturnType<typeof context>>) => Promise<void>,
) {
  await rollbackFixture(state.db, async (tx, a, b, c) =>
    run(await context(tx, a, b, c)),
  );
}
async function context(
  tx: DatabaseSession,
  a: Parameters<DocumentService["create"]>[0],
  b: typeof a,
  c: typeof a,
) {
  const svc = services(tx),
    wa = (await svc.ws.create(a, { name: "Phase6 isolated Alpha" })).id,
    wb = (await svc.ws.create(c, { name: "Phase6 isolated Beta" })).id;
  const pa = (await svc.projects.create(a, wa, { name: "Alpha project" })).id,
    pb = (await svc.projects.create(c, wb, { name: "Beta project" })).id;
  await tx
    .insert(workspaceMemberships)
    .values({ workspaceId: wa, userId: b.userId, role: "member" });
  return {
    tx,
    a,
    b,
    c,
    wa,
    wb,
    pa,
    pb,
    ...svc,
    docs: new DocumentService(new WorkspaceRepository(tx)),
    index: new IndexingService(
      new WorkspaceRepository(tx),
      () => new MockEmbeddingProvider(),
    ),
    search: new SearchService(
      new WorkspaceRepository(tx),
      () => new MockEmbeddingProvider(),
    ),
  };
}
type Context = Awaited<ReturnType<typeof context>>;
async function committed(run: (ctx: Context) => Promise<void>) {
  const actors = [testActor(), testActor(), testActor()] as const;
  let ctx: Context | undefined;
  try {
    for (const actor of actors) {
      await state.pool.query("insert into auth.users(id) values($1)", [
        actor.userId,
      ]);
      await state.db.insert(profiles).values({ userId: actor.userId });
    }
    ctx = await context(state.db, ...actors);
    await run(ctx);
  } finally {
    if (ctx)
      for (const id of [ctx.wa, ctx.wb]) {
        await state.db.delete(documents).where(eq(documents.workspaceId, id));
        await state.db
          .delete(embeddingAttempts)
          .where(eq(embeddingAttempts.workspaceId, id));
        await state.db.delete(projects).where(eq(projects.workspaceId, id));
        await state.db.delete(workspaces).where(eq(workspaces.id, id));
      }
    for (const actor of actors) {
      await state.db.delete(profiles).where(eq(profiles.userId, actor.userId));
      await state.pool.query("delete from auth.users where id=$1", [
        actor.userId,
      ]);
    }
  }
}
function deferredProvider() {
  const base = new MockEmbeddingProvider();
  let release!: () => void, started!: () => void;
  const gate = new Promise<void>((resolve) => {
      release = resolve;
    }),
    entered = new Promise<void>((resolve) => {
      started = resolve;
    });
  const embed = vi
    .fn<EmbeddingProvider["embed"]>()
    .mockImplementation(async (texts, task, signal) => {
      started();
      await gate;
      return base.embed(texts, task, signal);
    });
  return {
    provider: {
      name: base.name,
      model: base.model,
      space: base.space,
      embed,
    } as const,
    release,
    entered,
    embed,
  };
}
async function indexed(
  ctx: Context,
  workspaceId = ctx.wa,
  actor = ctx.a,
  body = "onboarding authentication integration QA",
  vector = [1, ...Array<number>(767).fill(0)],
) {
  const doc = await ctx.docs.create(actor, workspaceId, {
    title: "Vector fixture",
    body,
  });
  const [attempt] = await ctx.tx
    .insert(embeddingAttempts)
    .values({
      workspaceId,
      actorUserId: actor.userId,
      kind: "index",
      documentId: doc.id,
      contentVersion: doc.contentVersion,
      contentHash: doc.contentHash,
      provider: "mock",
      model: "mock-token-hash-v1",
      space: embeddingSpace("mock", "mock-token-hash-v1"),
      units: 1,
      status: "succeeded",
      createdAt: sql`clock_timestamp()`,
      expiresAt: sql`clock_timestamp()+interval '90 seconds'`,
      finishedAt: sql`clock_timestamp()`,
    })
    .returning();
  await ctx.tx
    .update(documents)
    .set({
      indexStatus: "indexed",
      indexedToken: attempt!.id,
      indexedAt: sql`clock_timestamp()`,
      indexedChunkCount: 1,
      indexProvider: "mock",
      indexModel: "mock-token-hash-v1",
      indexSpace: attempt!.space,
      chunkerVersion: "paragraph-v1",
    })
    .where(eq(documents.id, doc.id));
  const chunk = {
    workspaceId,
    documentId: doc.id,
    documentVersion: doc.contentVersion,
    documentHash: doc.contentHash,
    indexId: attempt!.id,
    chunkIndex: 0,
    chunkText: body,
    contentHash: contentHash(body),
    embedding: vector,
    embeddingProvider: "mock" as const,
    embeddingModel: "mock-token-hash-v1",
    embeddingSpace: attempt!.space,
    chunkerVersion: "paragraph-v1",
  };
  return { doc, chunk, attempt: attempt! };
}
describe.skipIf(!process.env.TEST_DATABASE_URL)(
  "Phase6 real PostgreSQL/pgvector persistence",
  () => {
    beforeAll(async () => {
      state = await isolatedDatabase();
      other = await isolatedDatabase();
    });
    afterAll(async () => {
      if (state) await state.pool.end();
      if (other) await other.pool.end();
    });
    it("installs real pgvector in extensions with a 768-dimensional column", async () => {
      const ext = await state.pool.query(
        "select e.extversion,n.nspname from pg_extension e join pg_namespace n on n.oid=e.extnamespace where extname='vector'",
      );
      expect(ext.rows[0]).toMatchObject({
        extversion: "0.8.2",
        nspname: "extensions",
      });
      const column = await state.pool.query(
        "select atttypmod,format_type(atttypid,atttypmod) as type from pg_attribute where attrelid='public.document_chunks'::regclass and attname='embedding'",
      );
      expect(column.rows[0]).toMatchObject({
        atttypmod: 768,
        type: "extensions.vector(768)",
      });
    });
    it("orders genuine cosine ties stably and excludes orthogonal evidence", async () =>
      fixture(async (ctx) => {
        const one = await indexed(ctx, ctx.wa, ctx.a, "first vector fixture"),
          two = await indexed(ctx, ctx.wa, ctx.a, "second vector fixture"),
          orthogonal = await indexed(ctx, ctx.wa, ctx.a, "orthogonal fixture", [
            0,
            1,
            ...Array<number>(766).fill(0),
          ]);
        for (const row of [one, two, orthogonal])
          await ctx.tx.insert(documentChunks).values(row.chunk);
        const base = new MockEmbeddingProvider(),
          query = new SearchService(new WorkspaceRepository(ctx.tx), () => ({
            name: base.name,
            model: base.model,
            space: base.space,
            embed: async () => [[1, ...Array<number>(767).fill(0)]],
          }));
        const result = await query.search(ctx.a, ctx.wa, {
          query: "fixed vector fixture",
          limit: 20,
        });
        expect(result.results.map((r) => r.documentId)).toEqual(
          [one.doc.id, two.doc.id].sort(),
        );
        expect(result.results.every((r) => Math.abs(r.score - 1) < 1e-6)).toBe(
          true,
        );
      }));
    it.each([
      "EMBEDDING_QUOTA_EXCEEDED",
      "EMBEDDING_TIMEOUT",
      "EMBEDDING_UNAVAILABLE",
      "EMBEDDING_INVALID_RESPONSE",
    ] as const)(
      "records %s and safely retries without stale chunks",
      async (code) =>
        fixture(async (ctx) => {
          const doc = await ctx.docs.create(ctx.a, ctx.wa, {
              title: "Failure",
              body: "recoverable indexing content",
            }),
            base = new MockEmbeddingProvider();
          const service = new IndexingService(
            new WorkspaceRepository(ctx.tx),
            () => ({
              name: base.name,
              model: base.model,
              space: base.space,
              embed: async () => {
                if (code === "EMBEDDING_INVALID_RESPONSE")
                  return [Array<number>(768).fill(0)];
                throw new ApiError(code);
              },
            }),
          );
          await expect(
            service.reindex(ctx.a, ctx.wa, doc.id),
          ).rejects.toMatchObject({ code });
          expect(await ctx.docs.get(ctx.a, ctx.wa, doc.id)).toMatchObject({
            indexStatus: "failed",
            indexErrorCode: code,
            body: "recoverable indexing content",
          });
          expect(await ctx.tx.select().from(documentChunks)).toHaveLength(0);
          expect(
            (
              await ctx.tx
                .select()
                .from(embeddingAttempts)
                .where(eq(embeddingAttempts.documentId, doc.id))
            )[0],
          ).toMatchObject({ status: "failed", errorCode: code });
          expect(
            await ctx.tx
              .select()
              .from(auditEvents)
              .where(eq(auditEvents.action, "document.index_failed")),
          ).toHaveLength(1);
          await ctx.index.reindex(ctx.a, ctx.wa, doc.id);
          expect((await ctx.docs.get(ctx.a, ctx.wa, doc.id)).indexStatus).toBe(
            "indexed",
          );
        }),
    );
    it("counts failed attempts against a global per-user embedding quota across workspaces", async () =>
      fixture(async (ctx) => {
        await ctx.tx.insert(workspaceMemberships).values({
          workspaceId: ctx.wb,
          userId: ctx.a.userId,
          role: "viewer",
        });
        const embed = vi
          .fn<EmbeddingProvider["embed"]>()
          .mockRejectedValue(new ApiError("EMBEDDING_UNAVAILABLE"));
        const service = new SearchService(
          new WorkspaceRepository(ctx.tx),
          () => ({
            name: "gemini",
            model: "gemini-embedding-001",
            space: embeddingSpace("gemini", "gemini-embedding-001"),
            embed,
          }),
        );
        for (let i = 0; i < 10; i++)
          await expect(
            service.search(ctx.a, ctx.wa, { query: "quota fixture" }),
          ).rejects.toMatchObject({ code: "EMBEDDING_UNAVAILABLE" });
        await expect(
          service.search(ctx.a, ctx.wb, { query: "quota fixture" }),
        ).rejects.toMatchObject({ code: "EMBEDDING_RATE_LIMITED" });
        expect(embed).toHaveBeenCalledTimes(10);
        expect(
          await ctx.tx
            .select()
            .from(embeddingAttempts)
            .where(eq(embeddingAttempts.actorUserId, ctx.a.userId)),
        ).toHaveLength(10);
      }));
    it("enforces the workspace embedding budget independently of each user's quota", async () =>
      fixture(async (ctx) => {
        await ctx.tx.insert(workspaceMemberships).values({
          workspaceId: ctx.wa,
          userId: ctx.c.userId,
          role: "viewer",
        });
        const d = testActor();
        await ctx.tx.execute(
          sql`insert into auth.users(id) values(${d.userId})`,
        );
        await ctx.tx.insert(profiles).values({ userId: d.userId });
        await ctx.tx
          .insert(workspaceMemberships)
          .values({ workspaceId: ctx.wa, userId: d.userId, role: "viewer" });
        const embed = vi
            .fn<EmbeddingProvider["embed"]>()
            .mockResolvedValue([[1, ...Array<number>(767).fill(0)]]),
          service = new SearchService(new WorkspaceRepository(ctx.tx), () => ({
            name: "gemini",
            model: "gemini-embedding-001",
            space: embeddingSpace("gemini", "gemini-embedding-001"),
            embed,
          }));
        for (const actor of [ctx.a, ctx.b, ctx.c])
          for (let i = 0; i < 10; i++)
            await service.search(actor, ctx.wa, {
              query: "workspace quota fixture",
            });
        await expect(
          service.search(d, ctx.wa, { query: "workspace quota fixture" }),
        ).rejects.toMatchObject({ code: "EMBEDDING_RATE_LIMITED" });
        expect(embed).toHaveBeenCalledTimes(30);
      }));
    it("serializes overlapping global-user reservations across independent workspaces", async () =>
      committed(async (ctx) => {
        await state.db.insert(workspaceMemberships).values({
          workspaceId: ctx.wb,
          userId: ctx.a.userId,
          role: "viewer",
        });
        const profile = {
          provider: "gemini" as const,
          model: "gemini-embedding-001",
          space: embeddingSpace("gemini", "gemini-embedding-001"),
        };
        await state.db.insert(embeddingAttempts).values(
          Array.from({ length: 9 }, () => ({
            ...profile,
            workspaceId: ctx.wa,
            actorUserId: ctx.a.userId,
            kind: "search" as const,
            units: 1,
            status: "failed" as const,
            errorCode: "EMBEDDING_UNAVAILABLE",
            createdAt: sql`clock_timestamp()`,
            expiresAt: sql`clock_timestamp()+interval '90 seconds'`,
            finishedAt: sql`clock_timestamp()`,
          })),
        );
        const blocker = await state.pool.connect();
        const embed = vi
            .fn<EmbeddingProvider["embed"]>()
            .mockResolvedValue([[1, ...Array<number>(767).fill(0)]]),
          factory = () => ({
            name: "gemini" as const,
            model: profile.model,
            space: profile.space,
            embed,
          });
        let pending: Promise<PromiseSettledResult<unknown>[]> | undefined;
        try {
          await blocker.query("begin");
          await blocker.query(
            "select pg_advisory_xact_lock(hashtextextended($1,0))",
            ["embedding-user:" + ctx.a.userId],
          );
          pending = Promise.allSettled([
            new SearchService(
              new WorkspaceRepository(state.db),
              factory,
            ).search(ctx.a, ctx.wa, { query: "concurrent quota" }),
            new SearchService(
              new WorkspaceRepository(other.db),
              factory,
            ).search(ctx.a, ctx.wb, { query: "concurrent quota" }),
          ]);
          const deadline = Date.now() + 3000;
          let waiting = 0;
          while (waiting < 2 && Date.now() < deadline) {
            await blocker.query("select pg_stat_clear_snapshot()");
            waiting = (
              await blocker.query(
                "select count(*)::int as n from pg_stat_activity where application_name='ai-work-os-phase3-integration' and wait_event_type='Lock' and pid<>pg_backend_pid() ",
              )
            ).rows[0].n;
            if (waiting < 2)
              await new Promise((resolve) => setTimeout(resolve, 20));
          }
          expect(waiting).toBeGreaterThanOrEqual(2);
          await blocker.query("commit");
          const results = await pending;
          expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(
            1,
          );
          expect(results.find((r) => r.status === "rejected")).toMatchObject({
            reason: { code: "EMBEDDING_RATE_LIMITED" },
          });
          expect(embed).toHaveBeenCalledTimes(1);
        } finally {
          await blocker.query("rollback");
          blocker.release();
          await pending;
        }
      }));
    it("indexes current text atomically, retrieves actual cosine evidence and reuses an already current index", async () =>
      fixture(async (ctx) => {
        const body = "onboarding authentication before integration QA",
          doc = await ctx.docs.create(ctx.a, ctx.wa, { title: "Launch", body });
        const first = await ctx.index.reindex(ctx.a, ctx.wa, doc.id);
        expect(first).toMatchObject({
          indexStatus: "indexed",
          chunkCount: 1,
          provider: "mock",
          alreadyIndexed: false,
        });
        const second = await ctx.index.reindex(ctx.b, ctx.wa, doc.id);
        expect(second.alreadyIndexed).toBe(true);
        const found = await ctx.search.search(ctx.b, ctx.wa, {
          query: body,
          limit: 5,
        });
        expect(found.hasEvidence).toBe(true);
        expect(found.results[0]).toMatchObject({
          documentId: doc.id,
          title: "Launch",
          excerpt: body,
          contentVersion: 1,
        });
        expect(found.results[0]!.score).toBeCloseTo(1, 6);
        expect(found.results[0]).not.toHaveProperty("embedding");
        const chunks = await ctx.tx.select().from(documentChunks);
        expect(chunks).toHaveLength(1);
        expect(chunks[0]!.embedding).toHaveLength(768);
        expect(Math.hypot(...chunks[0]!.embedding)).toBeCloseTo(1, 5);
        const events = await ctx.tx
          .select()
          .from(auditEvents)
          .where(eq(auditEvents.entityId, doc.id));
        expect(
          events.filter((e) => e.action === "document.indexed"),
        ).toHaveLength(1);
        expect(JSON.stringify(events)).not.toContain(body);
      }));
    it("filters identical foreign vectors in SQL before distance/order/limit", async () =>
      fixture(async (ctx) => {
        const body = "identical onboarding integration QA evidence",
          a = await ctx.docs.create(ctx.a, ctx.wa, { title: "Alpha", body }),
          b = await ctx.docs.create(ctx.c, ctx.wb, {
            title: "Beta secret",
            body,
          });
        await ctx.index.reindex(ctx.a, ctx.wa, a.id);
        await ctx.index.reindex(ctx.c, ctx.wb, b.id);
        const rows = await ctx.tx.select().from(documentChunks);
        expect(rows).toHaveLength(2);
        expect(rows[0]!.embedding).toEqual(rows[1]!.embedding);
        const result = await ctx.search.search(ctx.a, ctx.wa, {
          query: body,
          limit: 20,
        });
        expect(result.results.map((r) => r.documentId)).toEqual([a.id]);
        expect(JSON.stringify(result)).not.toContain("Beta secret");
        await expect(
          ctx.search.search(ctx.c, ctx.wa, { query: body }),
        ).rejects.toMatchObject({ code: "NOT_FOUND" });
        await expect(
          ctx.index.reindex(ctx.a, ctx.wa, b.id),
        ).rejects.toMatchObject({ code: "NOT_FOUND" });
      }));
    it("lets Viewer search but denies indexing, and closes every path after workspace deactivation", async () =>
      fixture(async (ctx) => {
        const doc = await ctx.docs.create(ctx.a, ctx.wa, {
          title: "Read only",
          body: "viewer searchable evidence",
        });
        await ctx.index.reindex(ctx.a, ctx.wa, doc.id);
        await ctx.tx
          .update(workspaceMemberships)
          .set({ role: "viewer" })
          .where(eq(workspaceMemberships.userId, ctx.b.userId));
        expect(
          (
            await ctx.search.search(ctx.b, ctx.wa, {
              query: "viewer searchable evidence",
            })
          ).results,
        ).toHaveLength(1);
        await expect(
          ctx.index.reindex(ctx.b, ctx.wa, doc.id),
        ).rejects.toMatchObject({ code: "FORBIDDEN" });
        await ctx.invites.deactivate(ctx.a, ctx.wa);
        for (const op of [
          () => ctx.docs.get(ctx.a, ctx.wa, doc.id),
          () => ctx.search.search(ctx.a, ctx.wa, { query: "evidence" }),
          () => ctx.index.reindex(ctx.a, ctx.wa, doc.id),
        ])
          await expect(op()).rejects.toMatchObject({ code: "NOT_FOUND" });
      }));
    it("excludes old edited/deleted/failed content and never mixes embedding spaces", async () =>
      fixture(async (ctx) => {
        const doc = await ctx.docs.create(ctx.a, ctx.wa, {
          title: "Version",
          body: "old distinctive onboarding evidence",
        });
        await ctx.index.reindex(ctx.a, ctx.wa, doc.id);
        const realSpace = embeddingSpace("gemini", "gemini-embedding-001"),
          base = new MockEmbeddingProvider();
        const incompatible = new SearchService(
          new WorkspaceRepository(ctx.tx),
          () => ({
            name: "gemini",
            model: "gemini-embedding-001",
            space: realSpace,
            embed: (...args) => base.embed(...args),
          }),
        );
        expect(
          (
            await incompatible.search(ctx.a, ctx.wa, {
              query: "old distinctive onboarding evidence",
            })
          ).results,
        ).toHaveLength(0);
        await ctx.docs.update(ctx.a, ctx.wa, doc.id, {
          body: "new version only",
        });
        expect(
          (
            await ctx.search.search(ctx.a, ctx.wa, {
              query: "old distinctive onboarding evidence",
            })
          ).results,
        ).toHaveLength(0);
        const fail = new IndexingService(
          new WorkspaceRepository(ctx.tx),
          () => ({
            name: base.name,
            model: base.model,
            space: base.space,
            embed: async () => {
              throw new ApiError("EMBEDDING_QUOTA_EXCEEDED");
            },
          }),
        );
        await expect(fail.reindex(ctx.a, ctx.wa, doc.id)).rejects.toMatchObject(
          { code: "EMBEDDING_QUOTA_EXCEEDED" },
        );
        expect(await ctx.docs.get(ctx.a, ctx.wa, doc.id)).toMatchObject({
          indexStatus: "failed",
          indexErrorCode: "EMBEDDING_QUOTA_EXCEEDED",
        });
        expect(
          (
            await ctx.search.search(ctx.a, ctx.wa, {
              query: "old distinctive onboarding evidence",
            })
          ).hasEvidence,
        ).toBe(false);
        await ctx.index.reindex(ctx.a, ctx.wa, doc.id);
        expect(
          (
            await ctx.search.search(ctx.a, ctx.wa, {
              query: "new version only",
            })
          ).results[0]!.contentVersion,
        ).toBe(2);
        await ctx.docs.remove(ctx.a, ctx.wa, doc.id);
        expect(
          (
            await ctx.search.search(ctx.a, ctx.wa, {
              query: "new version only",
            })
          ).results,
        ).toHaveLength(0);
      }));
    it("persists configuration failure without losing a valid document", async () =>
      fixture(async (ctx) => {
        const doc = await ctx.docs.create(ctx.a, ctx.wa, {
          title: "Retained",
          body: "CRUD independent",
        });
        const missing = new IndexingService(
          new WorkspaceRepository(ctx.tx),
          () => {
            throw new ApiError("EMBEDDING_NOT_CONFIGURED");
          },
        );
        await expect(
          missing.reindex(ctx.a, ctx.wa, doc.id),
        ).rejects.toMatchObject({ code: "EMBEDDING_NOT_CONFIGURED" });
        expect(await ctx.docs.get(ctx.a, ctx.wa, doc.id)).toMatchObject({
          body: "CRUD independent",
          indexStatus: "failed",
        });
        await ctx.index.reindex(ctx.a, ctx.wa, doc.id);
        expect((await ctx.docs.get(ctx.a, ctx.wa, doc.id)).indexStatus).toBe(
          "indexed",
        );
      }));
    it.each(["chunk", "index_state", "index_audit"])(
      "rolls back all published chunks/state on %s failure",
      async (mode) =>
        fixture(async (ctx) => {
          const doc = await ctx.docs.create(ctx.a, ctx.wa, {
            title: "Atomic",
            body: "atomic indexing body",
          });
          const ddl =
            mode === "chunk"
              ? "alter table public.document_chunks add constraint phase6_injected_failure check(false) not valid"
              : mode === "index_state"
                ? "alter table public.documents add constraint phase6_injected_failure check(index_status<>'indexed') not valid"
                : "alter table public.audit_events add constraint phase6_injected_failure check(action<>'document.indexed') not valid";
          await ctx.tx.execute(sql.raw(ddl));
          await expect(
            ctx.index.reindex(ctx.a, ctx.wa, doc.id),
          ).rejects.toMatchObject({ code: "CONFLICT" });
          expect(await ctx.tx.select().from(documentChunks)).toHaveLength(0);
          expect((await ctx.docs.get(ctx.a, ctx.wa, doc.id)).indexStatus).toBe(
            "failed",
          );
          expect(
            await ctx.tx
              .select()
              .from(auditEvents)
              .where(eq(auditEvents.action, "document.indexed")),
          ).toHaveLength(0);
        }),
    );
    it("recovers a genuinely expired lease and rejects its stale token", async () =>
      fixture(async (ctx) => {
        const doc = await ctx.docs.create(ctx.a, ctx.wa, {
          title: "Crash",
          body: "recover expired index",
        });
        const [old] = await ctx.tx
          .insert(embeddingAttempts)
          .values({
            workspaceId: ctx.wa,
            actorUserId: ctx.a.userId,
            kind: "index",
            documentId: doc.id,
            contentVersion: 1,
            contentHash: doc.contentHash,
            provider: "mock",
            model: "mock-token-hash-v1",
            space: embeddingSpace("mock", "mock-token-hash-v1"),
            units: 1,
            status: "reserved",
            createdAt: sql`clock_timestamp()-interval '2 minutes'`,
            expiresAt: sql`clock_timestamp()-interval '30 seconds'`,
          })
          .returning();
        await ctx.tx
          .update(documents)
          .set({
            indexStatus: "indexing",
            indexToken: old!.id,
            indexLeaseExpiresAt: old!.expiresAt,
            indexProvider: "mock",
            indexModel: old!.model,
            indexSpace: old!.space,
            chunkerVersion: "paragraph-v1",
          })
          .where(eq(documents.id, doc.id));
        expect(
          (await ctx.index.reindex(ctx.a, ctx.wa, doc.id)).indexStatus,
        ).toBe("indexed");
        expect(
          (
            await ctx.tx
              .select()
              .from(embeddingAttempts)
              .where(eq(embeddingAttempts.id, old!.id))
          )[0]!.status,
        ).toBe("failed");
        await expect(
          new WorkspaceRepository(ctx.tx).withWorkspace(
            ctx.a,
            ctx.wa,
            "write",
            (repo, scope) =>
              new EmbeddingRepository(repo.db).require(scope, old!.id),
          ),
        ).rejects.toMatchObject({ code: "EMBEDDING_TIMEOUT" });
      }));
    it.each(["edit", "delete", "remove", "demote", "deactivate"])(
      "does not hold locks over HTTP or publish after independent %s",
      async (mode) =>
        committed(async (ctx) => {
          const doc = await ctx.docs.create(ctx.a, ctx.wa, {
              title: "Concurrent",
              body: "old source body",
            }),
            gate = deferredProvider(),
            service = new IndexingService(
              new WorkspaceRepository(state.db),
              () => gate.provider,
            );
          const outcome = service.reindex(ctx.b, ctx.wa, doc.id).then(
            (value) => ({ value, error: null }),
            (error) => ({ value: null, error }),
          );
          try {
            await gate.entered;
            const otherDocs = new DocumentService(
              new WorkspaceRepository(other.db),
            );
            const mutation =
              mode === "edit"
                ? otherDocs.update(ctx.a, ctx.wa, doc.id, {
                    body: "new source only",
                  })
                : mode === "delete"
                  ? otherDocs.remove(ctx.a, ctx.wa, doc.id)
                  : mode === "deactivate"
                    ? services(other.db).invites.deactivate(ctx.a, ctx.wa)
                    : mode === "remove"
                      ? other.db
                          .delete(workspaceMemberships)
                          .where(
                            and(
                              eq(workspaceMemberships.workspaceId, ctx.wa),
                              eq(workspaceMemberships.userId, ctx.b.userId),
                            ),
                          )
                      : other.db
                          .update(workspaceMemberships)
                          .set({ role: "viewer" })
                          .where(
                            and(
                              eq(workspaceMemberships.workspaceId, ctx.wa),
                              eq(workspaceMemberships.userId, ctx.b.userId),
                            ),
                          );
            await Promise.race([
              mutation,
              new Promise((_, reject) =>
                setTimeout(
                  () =>
                    reject(new Error("Mutation blocked over provider HTTP")),
                  2500,
                ),
              ),
            ]);
          } finally {
            gate.release();
          }
          const result = await outcome;
          expect(result.error).toMatchObject({
            code:
              mode === "edit"
                ? "INDEX_SUPERSEDED"
                : mode === "demote"
                  ? "FORBIDDEN"
                  : "NOT_FOUND",
          });
          expect(await state.db.select().from(documentChunks)).toHaveLength(0);
          const attempts = await state.db
            .select()
            .from(embeddingAttempts)
            .where(eq(embeddingAttempts.workspaceId, ctx.wa));
          expect(attempts[0]!.status).toBe("failed");
          if (mode === "edit") {
            expect(
              (await ctx.docs.get(ctx.a, ctx.wa, doc.id)).indexStatus,
            ).toBe("pending");
            await ctx.index.reindex(ctx.a, ctx.wa, doc.id);
            expect(
              (
                await ctx.search.search(ctx.a, ctx.wa, {
                  query: "new source only",
                })
              ).results[0]!.contentVersion,
            ).toBe(2);
          }
        }),
    );
    it("reserves once across independent overlapping indexing requests", async () =>
      committed(async (ctx) => {
        const doc = await ctx.docs.create(ctx.a, ctx.wa, {
            title: "Once",
            body: "single index attempt",
          }),
          gate = deferredProvider(),
          first = new IndexingService(
            new WorkspaceRepository(state.db),
            () => gate.provider,
          ).reindex(ctx.a, ctx.wa, doc.id);
        try {
          await gate.entered;
          await expect(
            new IndexingService(
              new WorkspaceRepository(other.db),
              () => new MockEmbeddingProvider(),
            ).reindex(ctx.b, ctx.wa, doc.id),
          ).rejects.toMatchObject({ code: "EMBEDDING_BUSY" });
        } finally {
          gate.release();
        }
        expect((await first).indexStatus).toBe("indexed");
        expect(gate.embed).toHaveBeenCalledTimes(1);
        expect(
          await state.db
            .select()
            .from(embeddingAttempts)
            .where(eq(embeddingAttempts.workspaceId, ctx.wa)),
        ).toHaveLength(1);
      }));
    it.each(["edit", "delete", "revoke", "deactivate"])(
      "rechecks query authority/current content after independent %s",
      async (mode) =>
        committed(async (ctx) => {
          const doc = await ctx.docs.create(ctx.a, ctx.wa, {
            title: "Search race",
            body: "old query source evidence",
          });
          await ctx.index.reindex(ctx.a, ctx.wa, doc.id);
          const gate = deferredProvider(),
            service = new SearchService(
              new WorkspaceRepository(state.db),
              () => gate.provider,
            ),
            outcome = service
              .search(ctx.b, ctx.wa, { query: "old query source evidence" })
              .then(
                (value) => ({ value, error: null }),
                (error) => ({ value: null, error }),
              );
          try {
            await gate.entered;
            if (mode === "edit")
              await new DocumentService(
                new WorkspaceRepository(other.db),
              ).update(ctx.a, ctx.wa, doc.id, { body: "new content pending" });
            else if (mode === "delete")
              await new DocumentService(
                new WorkspaceRepository(other.db),
              ).remove(ctx.a, ctx.wa, doc.id);
            else if (mode === "deactivate")
              await services(other.db).invites.deactivate(ctx.a, ctx.wa);
            else
              await other.db
                .delete(workspaceMemberships)
                .where(
                  and(
                    eq(workspaceMemberships.workspaceId, ctx.wa),
                    eq(workspaceMemberships.userId, ctx.b.userId),
                  ),
                );
          } finally {
            gate.release();
          }
          const result = await outcome;
          if (mode === "edit" || mode === "delete")
            expect(result.value?.results).toHaveLength(0);
          else expect(result.error).toMatchObject({ code: "NOT_FOUND" });
        }),
    );
    it("persists authorized documents independently of any provider and lists metadata only", async () =>
      fixture(async (ctx) => {
        const doc = await ctx.docs.create(ctx.b, ctx.wa, {
          title: " Launch ",
          body: "# Launch\n\nOriginal private body",
          projectId: ctx.pa,
        });
        expect(doc).toMatchObject({
          title: "Launch",
          createdBy: ctx.b.userId,
          updatedBy: ctx.b.userId,
          indexStatus: "pending",
          contentVersion: 1,
          projectId: ctx.pa,
        });
        expect((await ctx.docs.get(ctx.a, ctx.wa, doc.id)).body).toBe(doc.body);
        const page = await ctx.docs.list(ctx.b, ctx.wa, { limit: 1 });
        expect(page.data).toHaveLength(1);
        expect(page.data[0]).not.toHaveProperty("body");
        expect(page.data[0]).not.toHaveProperty("embedding");
        const events = await ctx.tx
          .select()
          .from(auditEvents)
          .where(eq(auditEvents.entityId, doc.id));
        expect(events[0]!.action).toBe("document.created");
        expect(JSON.stringify(events)).not.toContain("Original private body");
      }));
    it("preserves omitted fields, no-op timestamps and explicit project reassociation", async () =>
      fixture(async (ctx) => {
        const doc = await ctx.docs.create(ctx.a, ctx.wa, {
          title: "Original",
          body: "Original body",
          projectId: ctx.pa,
        });
        expect(
          await ctx.docs.update(ctx.b, ctx.wa, doc.id, { title: "New" }),
        ).toMatchObject({
          body: doc.body,
          contentVersion: 1,
          projectId: ctx.pa,
          updatedBy: ctx.b.userId,
        });
        const latest = await ctx.docs.get(ctx.a, ctx.wa, doc.id),
          same = await ctx.docs.update(ctx.a, ctx.wa, doc.id, { title: "New" });
        expect(same.updatedAt).toEqual(latest.updatedAt);
        expect(
          (await ctx.docs.update(ctx.a, ctx.wa, doc.id, { projectId: null }))
            .projectId,
        ).toBeNull();
      }));
    it("filters project/cursor listings and denies tenant/path substitutions", async () =>
      fixture(async (ctx) => {
        const a = await ctx.docs.create(ctx.a, ctx.wa, {
            title: "A",
            body: "body",
            projectId: ctx.pa,
          }),
          b = await ctx.docs.create(ctx.c, ctx.wb, {
            title: "B",
            body: "secret Beta",
          });
        expect(
          (await ctx.docs.list(ctx.a, ctx.wa, { projectId: ctx.pa })).data.map(
            (x) => x.id,
          ),
        ).toEqual([a.id]);
        for (const operation of [
          () => ctx.docs.get(ctx.c, ctx.wa, a.id),
          () => ctx.docs.get(ctx.a, ctx.wa, b.id),
          () => ctx.docs.update(ctx.a, ctx.wa, b.id, { title: "forged" }),
          () => ctx.docs.remove(ctx.a, ctx.wa, b.id),
          () =>
            ctx.docs.create(ctx.a, ctx.wa, {
              title: "bad",
              body: "body",
              projectId: ctx.pb,
            }),
          () => ctx.docs.list(ctx.a, ctx.wa, { projectId: ctx.pb }),
        ])
          await expect(operation()).rejects.toMatchObject({
            code: "NOT_FOUND",
          });
      }));
    it("allows Viewer reads but denies every document mutation", async () =>
      fixture(async (ctx) => {
        const doc = await ctx.docs.create(ctx.a, ctx.wa, {
          title: "Read only",
          body: "body",
        });
        await ctx.tx
          .update(workspaceMemberships)
          .set({ role: "viewer" })
          .where(eq(workspaceMemberships.userId, ctx.b.userId));
        expect((await ctx.docs.get(ctx.b, ctx.wa, doc.id)).id).toBe(doc.id);
        for (const op of [
          () => ctx.docs.create(ctx.b, ctx.wa, { title: "bad", body: "body" }),
          () => ctx.docs.update(ctx.b, ctx.wa, doc.id, { title: "bad" }),
          () => ctx.docs.remove(ctx.b, ctx.wa, doc.id),
        ])
          await expect(op()).rejects.toMatchObject({ code: "FORBIDDEN" });
      }));
    it("uses actual pgvector cosine distance and rejects stale/tenant chunk relationships", async () =>
      fixture(async (ctx) => {
        const { doc, chunk } = await indexed(ctx);
        await ctx.tx.insert(documentChunks).values(chunk);
        const result = await ctx.tx.execute(
          sql`select embedding OPERATOR(extensions.<=>) ${JSON.stringify(chunk.embedding)}::extensions.vector as distance from public.document_chunks where workspace_id=${ctx.wa} and document_id=${doc.id}`,
        );
        expect(Number(result.rows[0]!.distance)).toBeCloseTo(0, 6);
        await expect(
          ctx.tx.transaction((tx) =>
            tx
              .insert(documentChunks)
              .values({ ...chunk, workspaceId: ctx.wb, chunkIndex: 1 }),
          ),
        ).rejects.toSatisfy((error: unknown) => sqlState(error) === "23503");
      }));
    it.each(["dimension", "zero", "hash", "version"])(
      "enforces actual vector/hash/version constraints: %s",
      async (mode) =>
        fixture(async (ctx) => {
          const { chunk } = await indexed(ctx);
          if (mode === "dimension") chunk.embedding = Array(767).fill(0.1);
          if (mode === "zero") chunk.embedding = Array(768).fill(0);
          if (mode === "hash") chunk.contentHash = "0".repeat(64);
          if (mode === "version") chunk.documentVersion++;
          await expect(
            ctx.tx.transaction((tx) => tx.insert(documentChunks).values(chunk)),
          ).rejects.toSatisfy((error: unknown) =>
            ["23514", "23503", "22000"].includes(sqlState(error) ?? ""),
          );
        }),
    );
    it("invalidates chunks atomically on body edits, retains metadata-only indexes and cascades deletion", async () =>
      fixture(async (ctx) => {
        const { doc, chunk } = await indexed(ctx);
        await ctx.tx.insert(documentChunks).values(chunk);
        expect(
          (
            await ctx.docs.update(ctx.a, ctx.wa, doc.id, {
              title: "Metadata only",
            })
          ).indexStatus,
        ).toBe("indexed");
        expect(await ctx.tx.select().from(documentChunks)).toHaveLength(1);
        const changed = await ctx.docs.update(ctx.a, ctx.wa, doc.id, {
          body: "Entirely new content",
        });
        expect(changed).toMatchObject({
          contentVersion: 2,
          indexStatus: "pending",
          indexedAt: null,
          indexedToken: null,
          indexedChunkCount: 0,
        });
        expect(await ctx.tx.select().from(documentChunks)).toHaveLength(0);
        await ctx.docs.remove(ctx.b, ctx.wa, doc.id);
        expect(await ctx.tx.select().from(documents)).toHaveLength(0);
        expect(await ctx.tx.select().from(embeddingAttempts)).toHaveLength(1);
      }));
    it("independently enforces scope immutability and workspace/project FK", async () =>
      fixture(async (ctx) => {
        const doc = await ctx.docs.create(ctx.a, ctx.wa, {
          title: "Stable",
          body: "body",
        });
        await expect(
          ctx.tx.transaction((tx) =>
            tx
              .update(documents)
              .set({ workspaceId: ctx.wb })
              .where(eq(documents.id, doc.id)),
          ),
        ).rejects.toSatisfy((e: unknown) => sqlState(e) === "23514");
        await expect(
          ctx.tx.transaction((tx) =>
            tx
              .update(documents)
              .set({ projectId: ctx.pb })
              .where(eq(documents.id, doc.id)),
          ),
        ).rejects.toSatisfy((e: unknown) => sqlState(e) === "23503");
        await expect(
          ctx.tx.transaction((tx) =>
            tx
              .update(documents)
              .set({ contentVersion: 2 })
              .where(eq(documents.id, doc.id)),
          ),
        ).rejects.toSatisfy((e: unknown) => sqlState(e) === "23514");
      }));
    it("enforces RLS default-deny independently of table grants", async () =>
      fixture(async (ctx) => {
        const privateIndex = await indexed(ctx);
        await ctx.tx.insert(documentChunks).values(privateIndex.chunk);
        for (const table of [
          "documents",
          "document_chunks",
          "embedding_attempts",
        ]) {
          const priv = await ctx.tx.execute(
            sql.raw(
              `select has_table_privilege('authenticated','public.${table}','SELECT') as allowed`,
            ),
          );
          expect(priv.rows[0]!.allowed).toBe(false);
        }
        await ctx.tx.execute(
          sql`grant select on public.documents, public.document_chunks, public.embedding_attempts to authenticated`,
        );
        await ctx.tx.execute(sql`set local role authenticated`);
        for (const table of [
          "documents",
          "document_chunks",
          "embedding_attempts",
        ]) {
          const rows = await ctx.tx.execute(
            sql.raw(`select id from public.${table}`),
          );
          expect(rows.rows).toHaveLength(0);
        }
        await ctx.tx.execute(sql`reset role`);
      }));
    it("rolls back document mutation when its audit fails", async () =>
      fixture(async (ctx) => {
        await ctx.tx.execute(
          sql`alter table public.audit_events add constraint phase6_audit_failure check(action<>'document.created') not valid`,
        );
        await expect(
          ctx.docs.create(ctx.a, ctx.wa, { title: "Rollback", body: "body" }),
        ).rejects.toMatchObject({ code: "CONFLICT" });
        expect(await ctx.tx.select().from(documents)).toHaveLength(0);
      }));
  },
);
