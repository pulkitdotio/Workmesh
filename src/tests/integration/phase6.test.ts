import { eq, sql } from "drizzle-orm";
import { beforeAll, afterAll, describe, it, expect } from "vitest";
import {
  isolatedDatabase,
  rollbackFixture,
  services,
  sqlState,
} from "./support";
import { WorkspaceRepository } from "@/modules/workspaces/repository";
import { DocumentService } from "@/modules/documents/service";
import {
  documents,
  documentChunks,
  embeddingAttempts,
  workspaceMemberships,
  auditEvents,
} from "@/lib/db/schema";
import { contentHash } from "@/modules/documents/chunking";
import { embeddingSpace } from "@/modules/embeddings/provider";
import type { Transaction } from "@/lib/db/client";
let state: Awaited<ReturnType<typeof isolatedDatabase>>;
async function fixture(
  run: (ctx: Awaited<ReturnType<typeof context>>) => Promise<void>,
) {
  await rollbackFixture(state.db, async (tx, a, b, c) =>
    run(await context(tx, a, b, c)),
  );
}
async function context(
  tx: Transaction,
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
  };
}
type Context = Awaited<ReturnType<typeof context>>;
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
    });
    afterAll(async () => {
      if (state) await state.pool.end();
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
        await ctx.docs.create(ctx.a, ctx.wa, {
          title: "Private",
          body: "body",
        });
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
          sql`grant select on public.documents to authenticated`,
        );
        await ctx.tx.execute(sql`set local role authenticated`);
        const rows = await ctx.tx.execute(sql`select id from public.documents`);
        expect(rows.rows).toHaveLength(0);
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
