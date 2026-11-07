import nextEnv from "@next/env";
import { randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { createServerClient } from "@supabase/ssr";
import { and, eq, sql } from "drizzle-orm";
import { getDatabase } from "../src/lib/db/client";
import {
  documents,
  documentChunks,
  embeddingAttempts,
  auditEvents,
} from "../src/lib/db/schema";
import { authenticate } from "../src/lib/auth/server";
import { WorkspaceRepository } from "../src/modules/workspaces/repository";
import { IndexingService } from "../src/modules/documents/indexing";
import { SearchService } from "../src/modules/documents/search";
import { MockEmbeddingProvider } from "../src/modules/embeddings/mock";
import { EMBEDDING_LIMITS } from "../src/modules/embeddings/provider";
import { contentHash } from "../src/modules/documents/chunking";
import { ApiError } from "../src/lib/api/errors";
import { loadTestEnvironment } from "./lib/test-env";
import { liveIdentities } from "./lib/live-identities";
nextEnv.loadEnvConfig(process.cwd(), true, { info() {}, error() {} });
loadTestEnvironment();
class LiveCheckError extends Error {}
function check(value: unknown, message: string): asserts value {
  if (!value) throw new LiveCheckError(message);
}
type Doc = {
  id: string;
  title: string;
  body: string;
  projectId: string | null;
  indexStatus: string;
  indexErrorCode: string | null;
  contentVersion: number;
  contentHash: string;
  updatedAt: string;
  indexProvider: string;
  indexModel: string;
  indexedChunkCount: number;
  createdBy: string;
};
type SearchReply = Awaited<ReturnType<SearchService["search"]>>;
type IndexReply = Awaited<ReturnType<IndexingService["reindex"]>>;
async function main() {
  const gemini = process.argv.includes("--gemini"),
    base = new URL(process.env.TEST_BASE_URL ?? "http://127.0.0.1:3000");
  check(
    base.protocol === "http:" &&
      ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname) &&
      !base.username &&
      !base.password,
    "Require localhost HTTP",
  );
  const [a, b] = await liveIdentities();
  check(a && b, "Require two existing synthetic identities");
  const db = getDatabase(),
    run = randomUUID().slice(0, 8);
  let httpChecks = 0,
    dataApiChecks = 0;
  async function request<T = Doc>(
    path: string,
    token: string | undefined,
    method = "GET",
    body?: object,
    expected: number | readonly number[] = 200,
    code?: string,
  ) {
    const response = await fetch(new URL(path, base), {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body ? { "content-type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(EMBEDDING_LIMITS.liveHttpTimeoutMs),
    });
    httpChecks++;
    const value = (await response.json()) as {
      data: T;
      error?: { code: string };
    };
    check(
      (typeof expected === "number" ? [expected] : expected).includes(
        response.status,
      ),
      `Unexpected HTTP ${response.status} on ${method} ${path}`,
    );
    check(
      response.headers.get("cache-control") === "private, no-store",
      "Private responses must be uncached",
    );
    if (code) check(value.error?.code === code, "Safe error mismatch");
    return { ...value, status: response.status };
  }
  const root = "/api/workspaces",
    wa = (
      await request<{ id: string }>(
        root,
        a.token,
        "POST",
        { name: `Phase6 ${gemini ? "Gemini" : "mock"} Alpha synthetic ${run}` },
        201,
      )
    ).data.id,
    wb = (
      await request<{ id: string }>(
        root,
        b.token,
        "POST",
        { name: `Phase6 ${gemini ? "Gemini" : "mock"} Beta synthetic ${run}` },
        201,
      )
    ).data.id;
  const w = `${root}/${wa}`,
    bw = `${root}/${wb}`,
    d = `${w}/documents`,
    bd = `${bw}/documents`;
  const body =
    "Synthetic onboarding launch: finish authentication and profile setup before frontend integration. Onboarding QA starts only after integration is complete. Release review follows QA.";
  const docA = (
      await request(
        d,
        a.token,
        "POST",
        { title: `Phase6 Alpha launch ${run}`, body },
        201,
      )
    ).data,
    docB = (
      await request(
        bd,
        b.token,
        "POST",
        { title: `Phase6 Beta private ${run}`, body },
        201,
      )
    ).data;
  check(
    docA.indexStatus === "pending" && docA.createdBy === a.id,
    "Create must persist pending with verified creator",
  );
  if (gemini) {
    const evidencePath = ".local/phase6-gemini-embedding-result.json";
    let documentRequests = 0,
      queryRequests = 0;
    const evidence = {
      provider: "gemini",
      model: "gemini-embedding-001",
      dimensions: 768,
      workspaceId: wa,
      foreignWorkspaceId: wb,
      documentId: docA.id,
      foreignDocumentId: docB.id,
    };
    async function record(extra: object) {
      await writeFile(
        evidencePath,
        JSON.stringify(
          {
            ...evidence,
            documentRequests,
            queryRequests,
            verifiedAt: new Date().toISOString(),
            ...extra,
          },
          null,
          2,
        ) + "\n",
        { mode: 0o600 },
      );
    }
    await record({ passed: false, stage: "prepared" });
    // At most one indexing call and one query call. No retries or generation API.
    const indexed = await request<IndexReply>(
      `${d}/${docA.id}/reindex`,
      a.token,
      "POST",
      {},
      [200, 429, 502, 503, 504],
    );
    documentRequests++;
    if (indexed.status !== 200) {
      const stored = (await request(`${d}/${docA.id}`, a.token)).data;
      check(
        stored.body === body && stored.indexStatus !== "indexed",
        "Failed embedding must retain document without claiming an index",
      );
      await record({
        passed: false,
        stage: "document_embedding",
        httpStatus: indexed.status,
        errorCode: indexed.error?.code,
        indexStatus: stored.indexStatus,
      });
      console.log(
        `NOT VERIFIED real embeddings: document request ${indexed.status} ${indexed.error?.code}; document retained; no query, retry, model switch or billing change.`,
      );
      process.exitCode = 2;
      return;
    }
    check(
      indexed.data.provider === "gemini" &&
        indexed.data.model === "gemini-embedding-001" &&
        indexed.data.indexStatus === "indexed" &&
        !indexed.data.alreadyIndexed,
      "Expected genuine Gemini indexing metadata",
    );
    const chunks = await db
      .select()
      .from(documentChunks)
      .where(
        and(
          eq(documentChunks.workspaceId, wa),
          eq(documentChunks.documentId, docA.id),
        ),
      );
    check(
      chunks.length === 1 &&
        chunks.every(
          (chunk) =>
            chunk.embedding.length === 768 &&
            chunk.embedding.every(Number.isFinite) &&
            Math.abs(Math.hypot(...chunk.embedding) - 1) < 0.001 &&
            chunk.embeddingProvider === "gemini" &&
            chunk.embeddingModel === "gemini-embedding-001",
        ),
      "Invalid real embedding storage/normalization",
    );
    await record({
      passed: false,
      stage: "document_indexed",
      chunkCount: chunks.length,
    });
    const found = await request<SearchReply>(
      `${w}/search`,
      a.token,
      "POST",
      { query: "What must be completed before onboarding QA?", limit: 5 },
      [200, 429, 502, 503, 504],
    );
    queryRequests++;
    if (found.status !== 200) {
      await record({
        passed: false,
        stage: "query_embedding",
        httpStatus: found.status,
        errorCode: found.error?.code,
      });
      console.log(
        `NOT VERIFIED real embeddings: query request ${found.status} ${found.error?.code}; no retry or model switch.`,
      );
      process.exitCode = 2;
      return;
    }
    check(
      found.data.provider === "gemini" &&
        found.data.model === "gemini-embedding-001" &&
        found.data.hasEvidence &&
        found.data.results.some((result) => result.documentId === docA.id) &&
        found.data.results.every(
          (result) =>
            result.documentId !== docB.id && Number.isFinite(result.score),
        ),
      "Real query must retrieve its current workspace source",
    );
    await request(
      `${d}/${docA.id}`,
      b.token,
      "GET",
      undefined,
      404,
      "NOT_FOUND",
    );
    await request(
      `${w}/search`,
      b.token,
      "POST",
      { query: "Denied" },
      404,
      "NOT_FOUND",
    );
    await request(
      `${w}/search`,
      undefined,
      "POST",
      { query: "Denied" },
      401,
      "UNAUTHENTICATED",
    );
    await request(
      `${bd}/${docB.id}`,
      a.token,
      "GET",
      undefined,
      404,
      "NOT_FOUND",
    );
    const stored = (await request(`${d}/${docA.id}`, a.token)).data,
      attempts = await db
        .select()
        .from(embeddingAttempts)
        .where(eq(embeddingAttempts.workspaceId, wa)),
      events = await db
        .select()
        .from(auditEvents)
        .where(eq(auditEvents.workspaceId, wa));
    check(
      stored.indexStatus === "indexed" &&
        stored.indexProvider === "gemini" &&
        attempts.length === 2 &&
        attempts.every(
          (attempt) =>
            attempt.status === "succeeded" &&
            attempt.provider === "gemini" &&
            attempt.model === "gemini-embedding-001" &&
            attempt.actorUserId === a.id,
        ),
      "Real attempt/actor/model accounting mismatch",
    );
    check(
      events.filter((event) => event.action === "document.indexed").length ===
        1 &&
        !JSON.stringify(events.map((event) => event.metadata)).includes(body),
      "Real indexing audit mismatch",
    );
    await record({
      passed: true,
      stage: "complete",
      httpChecks,
      chunkCount: chunks.length,
      finiteNormalizedVectors: true,
      documentTask: "RETRIEVAL_DOCUMENT",
      queryTask: "RETRIEVAL_QUERY",
      sameWorkspaceEvidence: true,
      unrelatedTenantDenied: true,
      sourceChunkIds: found.data.results.map((result) => result.chunkId),
      scores: found.data.results.map((result) => result.score),
      indexStatus: "indexed",
      attemptsSucceeded: 2,
      rawVectorsExposed: false,
    });
    console.log(
      `PASS real Gemini embeddings: ${documentRequests} document request + ${queryRequests} query request; genuine normalized 768-D storage/cosine evidence; ${httpChecks} HTTP checks; tenant denial and audits verified. Synthetic records retained.`,
    );
    return;
  }
  const page = await request<Doc[]>(d, a.token);
  check(
    page.data.some((row) => row.id === docA.id) &&
      page.data.every((row) => !Object.hasOwn(row, "body")),
    "Document listing must omit bodies",
  );
  const empty = (
    await request<SearchReply>(`${bw}/search`, b.token, "POST", { query: body })
  ).data;
  check(
    !empty.hasEvidence && empty.results.length === 0,
    "Pending documents must not appear in search",
  );
  for (const [path, method, payload] of [
    [d, "GET"],
    [`${d}/${docA.id}`, "GET"],
    [d, "POST", { title: "Denied", body }],
    [`${d}/${docA.id}`, "PATCH", { title: "Denied" }],
    [`${d}/${docA.id}`, "DELETE"],
    [`${d}/${docA.id}/reindex`, "POST", {}],
    [`${w}/search`, "POST", { query: body }],
  ] as const) {
    await request(path, b.token, method, payload, 404, "NOT_FOUND");
    await request(path, undefined, method, payload, 401, "UNAUTHENTICATED");
  }
  await request(
    `${d}/${docA.id}/reindex`,
    a.token,
    "POST",
    { provider: "gemini" },
    400,
    "INVALID_REQUEST",
  );
  const ia = (
      await request<IndexReply>(`${d}/${docA.id}/reindex`, a.token, "POST", {})
    ).data,
    ib = (
      await request<IndexReply>(`${bd}/${docB.id}/reindex`, b.token, "POST", {})
    ).data;
  check(
    ia.provider === "mock" &&
      ib.provider === "mock" &&
      ia.chunkCount === 1 &&
      ib.chunkCount === 1,
    "Expected explicit mock embedding profiles",
  );
  const vectorA = (
      await db
        .select()
        .from(documentChunks)
        .where(eq(documentChunks.documentId, docA.id))
    )[0]!,
    vectorB = (
      await db
        .select()
        .from(documentChunks)
        .where(eq(documentChunks.documentId, docB.id))
    )[0]!;
  check(
    JSON.stringify(vectorA.embedding) === JSON.stringify(vectorB.embedding),
    "Foreign isolation fixture must have identical vectors",
  );
  const found = (
    await request<SearchReply>(`${w}/search`, a.token, "POST", {
      query: body,
      limit: 20,
    })
  ).data;
  check(
    found.results.some((result) => result.documentId === docA.id) &&
      found.results.every((result) => result.documentId !== docB.id) &&
      found.results[0]!.score > 0.999 &&
      !Object.hasOwn(found.results[0]!, "embedding"),
    "Identical foreign vector leaked or cosine evidence missing",
  );
  const repeat = (
    await request<IndexReply>(`${d}/${docA.id}/reindex`, a.token, "POST", {})
  ).data;
  check(
    repeat.alreadyIndexed,
    "Current-index repeat must not issue another embedding operation",
  );
  const invitation = (
    await request<{ token: string }>(
      `${w}/invitations`,
      a.token,
      "POST",
      { role: "viewer" },
      201,
    )
  ).data;
  await request("/api/invitations/accept", b.token, "POST", {
    token: invitation.token,
  });
  check(
    (
      await request<SearchReply>(`${w}/search`, b.token, "POST", {
        query: body,
      })
    ).data.results.some((result) => result.documentId === docA.id),
    "Viewer must be able to search",
  );
  for (const [path, method, payload] of [
    [d, "POST", { title: "Denied", body }],
    [`${d}/${docA.id}`, "PATCH", { title: "Denied" }],
    [`${d}/${docA.id}`, "DELETE"],
    [`${d}/${docA.id}/reindex`, "POST", {}],
  ] as const)
    await request(path, b.token, method, payload, 403, "FORBIDDEN");
  await request(`${w}/members/${b.id}`, a.token, "PATCH", { role: "member" });
  await request(`${d}/${docA.id}`, b.token, "PATCH", {
    title: "Member updated title",
  });
  check(
    (await request(`${d}/${docA.id}`, a.token)).data.indexStatus === "indexed",
    "Metadata-only edit must keep current index",
  );
  const changedBody = `Phase6 new content ${run}: release readiness checks require the current deployment checklist.`;
  await request(`${d}/${docA.id}`, a.token, "PATCH", { body: changedBody });
  check(
    (
      await request<SearchReply>(`${w}/search`, a.token, "POST", {
        query: body,
      })
    ).data.results.length === 0,
    "Edited old content remained searchable",
  );
  // Real DB failure/transaction path with a genuinely verified actor and an explicitly
  // injected mock provider error. This is not claimed as a Gemini quota failure.
  const verified = await authenticate(
      new Request(new URL("/api/me", base), {
        headers: { Authorization: `Bearer ${a.token}` },
      }),
    ),
    mock = new MockEmbeddingProvider();
  const failing = new IndexingService(new WorkspaceRepository(db), () => ({
    name: mock.name,
    model: mock.model,
    space: mock.space,
    embed: async () => {
      throw new ApiError("EMBEDDING_QUOTA_EXCEEDED");
    },
  }));
  let failed = false;
  try {
    await failing.reindex(verified, wa, docA.id);
  } catch (error) {
    failed =
      error instanceof ApiError && error.code === "EMBEDDING_QUOTA_EXCEEDED";
  }
  check(
    failed,
    "Injected provider failure did not reach actual failure accounting",
  );
  check(
    (await request(`${d}/${docA.id}`, a.token)).data.indexStatus === "failed",
    "Failure state not visible over HTTP",
  );
  await request(`${d}/${docA.id}/reindex`, a.token, "POST", {});
  const current = (
    await request<SearchReply>(`${w}/search`, a.token, "POST", {
      query: changedBody,
    })
  ).data;
  check(
    current.results[0]?.documentId === docA.id &&
      current.results[0].contentVersion === 2 &&
      !JSON.stringify(current).includes(body),
    "Retry did not publish only the current version",
  );
  const project = (
      await request<{ id: string }>(
        `${w}/projects`,
        a.token,
        "POST",
        { name: `Phase6 scoped project ${run}` },
        201,
      )
    ).data,
    foreignProject = (
      await request<{ id: string }>(
        `${bw}/projects`,
        b.token,
        "POST",
        { name: `Phase6 foreign project ${run}` },
        201,
      )
    ).data;
  await request(
    d,
    a.token,
    "POST",
    { title: "Bad project", body, projectId: foreignProject.id },
    404,
    "NOT_FOUND",
  );
  const recovery = (
    await request(
      d,
      a.token,
      "POST",
      {
        title: "Phase6 crash lease fixture",
        body: "Synthetic recovery indexing text",
        projectId: project.id,
      },
      201,
    )
  ).data;
  const [expired] = await db
    .insert(embeddingAttempts)
    .values({
      workspaceId: wa,
      actorUserId: a.id,
      kind: "index",
      documentId: recovery.id,
      contentVersion: 1,
      contentHash: recovery.contentHash,
      provider: "mock",
      model: mock.model,
      space: mock.space,
      units: 1,
      status: "reserved",
      createdAt: sql`clock_timestamp()-interval '2 minutes'`,
      expiresAt: sql`clock_timestamp()-interval '30 seconds'`,
    })
    .returning();
  await db
    .update(documents)
    .set({
      indexStatus: "indexing",
      indexToken: expired!.id,
      indexLeaseExpiresAt: expired!.expiresAt,
      indexProvider: "mock",
      indexModel: mock.model,
      indexSpace: mock.space,
      chunkerVersion: "paragraph-v1",
    })
    .where(and(eq(documents.workspaceId, wa), eq(documents.id, recovery.id)));
  await request(`${d}/${recovery.id}/reindex`, a.token, "POST", {});
  check(
    (
      await db
        .select()
        .from(embeddingAttempts)
        .where(eq(embeddingAttempts.id, expired!.id))
    )[0]!.status === "failed",
    "Expired synthetic lease was not recovered",
  );
  await request(
    `${w}/projects/${project.id}`,
    a.token,
    "DELETE",
    undefined,
    409,
    "CONFLICT",
  );
  await request(`${d}/${recovery.id}`, a.token, "PATCH", { projectId: null });
  await request(`${w}/projects/${project.id}`, a.token, "DELETE");
  await request(`${bw}/projects/${foreignProject.id}`, b.token, "DELETE");
  const fixture = JSON.parse(
      await readFile(".local/auth-test-users.json", "utf8"),
    ) as {
      users: [
        { email: string; password: string },
        { email: string; password: string },
      ];
    },
    cookies = new Map<string, string>();
  const cookieClient = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => [...cookies].map(([name, value]) => ({ name, value })),
        setAll: (values) => {
          for (const c of values) cookies.set(c.name, c.value);
        },
      },
      global: {
        fetch: (input, init) =>
          fetch(input, { ...init, signal: AbortSignal.timeout(15000) }),
      },
    },
  );
  check(
    !(await cookieClient.auth.signInWithPassword(fixture.users[0])).error,
    "Cookie sign-in failed",
  );
  for (const [origin, status] of [
    ["https://foreign.example", 403],
    [base.origin, 200],
  ] as const) {
    const response = await fetch(new URL(`${w}/search`, base), {
      method: "POST",
      headers: {
        Cookie: [...cookies]
          .map(([name, value]) => `${name}=${value}`)
          .join("; "),
        Origin: origin,
        "content-type": "application/json",
      },
      body: JSON.stringify({ query: changedBody }),
      signal: AbortSignal.timeout(75000),
    });
    httpChecks++;
    check(response.status === status, "Cookie search CSRF outcome mismatch");
  }
  const chunk = (
    await db
      .select()
      .from(documentChunks)
      .where(eq(documentChunks.documentId, recovery.id))
  )[0]!;
  const inserts: Record<string, object> = {
    documents: {
      id: randomUUID(),
      workspace_id: wa,
      title: "Denied document",
      body: "Denied body",
      created_by: a.id,
      updated_by: a.id,
      content_hash: contentHash("Denied body"),
    },
    document_chunks: {
      id: randomUUID(),
      workspace_id: wa,
      document_id: recovery.id,
      document_version: 1,
      document_hash: recovery.contentHash,
      index_id: chunk.indexId,
      chunk_index: 1,
      chunk_text: chunk.chunkText,
      content_hash: chunk.contentHash,
      embedding: chunk.embedding,
      embedding_provider: "mock",
      embedding_model: mock.model,
      embedding_space: mock.space,
      dimensions: 768,
      chunker_version: "paragraph-v1",
    },
    embedding_attempts: {
      id: randomUUID(),
      workspace_id: wa,
      actor_user_id: a.id,
      kind: "search",
      provider: "mock",
      model: mock.model,
      space: mock.space,
      units: 1,
      status: "failed",
      error_code: "EMBEDDING_UNAVAILABLE",
      created_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + 90000).toISOString(),
      finished_at: new Date().toISOString(),
    },
  };
  for (const table of ["documents", "document_chunks", "embedding_attempts"])
    for (const token of [undefined, a.token, b.token])
      for (const method of ["GET", "POST", "PATCH", "DELETE"]) {
        const url = new URL(
          `/rest/v1/${table}`,
          process.env.NEXT_PUBLIC_SUPABASE_URL!,
        );
        if (method !== "POST")
          url.searchParams.set(
            "id",
            `eq.${table === "documents" ? recovery.id : table === "document_chunks" ? chunk.id : chunk.indexId}`,
          );
        if (method === "GET") url.searchParams.set("select", "id");
        const payload =
          method === "POST"
            ? inserts[table]
            : method === "PATCH"
              ? table === "documents"
                ? { title: "Denied" }
                : table === "document_chunks"
                  ? { chunk_text: chunk.chunkText }
                  : {
                      status: "failed",
                      error_code: "EMBEDDING_UNAVAILABLE",
                      finished_at: new Date().toISOString(),
                    }
              : undefined;
        const response = await fetch(url, {
          method,
          headers: {
            apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(payload ? { "content-type": "application/json" } : {}),
          },
          ...(payload ? { body: JSON.stringify(payload) } : {}),
          signal: AbortSignal.timeout(15000),
        });
        dataApiChecks++;
        const result = (await response.json()) as { code?: string };
        check(
          response.status === (token ? 403 : 401) && result.code === "42501",
          `Expected Data API denial: ${table} ${method} ${token === undefined ? "anon" : token === a.token ? "userA" : "userB"} returned ${response.status}/${result.code ?? "unknown"}`,
        );
      }
  await request(`${d}/${docA.id}`, a.token, "DELETE");
  check(
    (
      await db
        .select()
        .from(documentChunks)
        .where(eq(documentChunks.documentId, docA.id))
    ).length === 0,
    "Deleted document left vectors",
  );
  check(
    (
      await request<SearchReply>(`${w}/search`, a.token, "POST", {
        query: changedBody,
      })
    ).data.results.every((result) => result.documentId !== docA.id),
    "Deleted content survived search",
  );
  await request(`${w}/members/${b.id}`, a.token, "DELETE");
  await request(
    `${w}/search`,
    b.token,
    "POST",
    { query: body },
    404,
    "NOT_FOUND",
  );
  const events = await db
    .select()
    .from(auditEvents)
    .where(eq(auditEvents.workspaceId, wa));
  for (const action of [
    "document.created",
    "document.updated",
    "document.deleted",
    "document.indexed",
    "document.index_failed",
  ])
    check(
      events.some((event) => event.action === action),
      "Missing document audit action",
    );
  const metadata = JSON.stringify(events.map((event) => event.metadata));
  check(
    !metadata.includes(body) &&
      !metadata.includes(changedBody) &&
      !metadata.includes('"embedding"'),
    "Audit exposed body/vector content",
  );
  await request(w, a.token, "DELETE");
  for (const [path, method, payload] of [
    [d, "GET"],
    [`${d}/${recovery.id}`, "GET"],
    [d, "POST", { title: "Denied", body }],
    [`${d}/${recovery.id}/reindex`, "POST", {}],
    [`${w}/search`, "POST", { query: body }],
  ] as const)
    await request(path, a.token, method, payload, 404, "NOT_FOUND");
  await request(bw, b.token, "DELETE");
  const evidence = {
    passed: true,
    verifiedAt: new Date().toISOString(),
    provider: "mock",
    model: mock.model,
    dimensions: 768,
    httpChecks,
    dataApiChecks,
    identicalForeignVectorsExcluded: true,
    actualCosineSimilarity: true,
    viewerSearchAndMutationDenial: true,
    staleEditDeletionExcluded: true,
    injectedProviderFailureWithVerifiedActor: true,
    failedStateHttpRetry: true,
    syntheticExpiredLeaseRecovered: true,
    scopeAndProjectChecks: true,
    cookieCsrf: true,
    defaultDenyRls: true,
    auditsSafe: true,
    workspaceDeactivation: true,
    geminiRequests: 0,
    workspaces: [wa, wb],
  };
  await writeFile(
    ".local/phase6-live-result.json",
    JSON.stringify(evidence, null, 2) + "\n",
    { mode: 0o600 },
  );
  console.log(
    `PASS Phase6 mock embeddings: ${httpChecks} actual HTTP checks + ${dataApiChecks} Data API denials; real pgvector/Auth/scoped SQL; identical foreign vectors excluded. Injected provider failure and expired lease are explicitly synthetic fixtures; zero Gemini calls.`,
  );
}
main().catch((error) => {
  console.error(
    error instanceof LiveCheckError
      ? error.message
      : "Phase6 live verification failed; no private/provider/database details emitted.",
  );
  process.exitCode = 1;
});
