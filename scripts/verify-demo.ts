import { readFile, writeFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDatabase } from "../src/lib/db/client";
import { aiGenerationAttempts, auditEvents } from "../src/lib/db/schema";
import {
  demoClient,
  check,
  DemoError,
  DEMO_QUERY,
  DEMO_BODY,
  REVISED_BODY,
  reportFailure,
  distribution,
} from "./lib/demo";
import type { GroundedService } from "../src/modules/grounded/service";
type Answer = Awaited<ReturnType<GroundedService["ask"]>>;
type Summary = Awaited<ReturnType<GroundedService["summary"]>>;
async function main() {
  const started = performance.now(),
    client = await demoClient(),
    { fixture: f, a, b, request, list } = client;
  check(
    f?.workspaceA &&
      f.workspaceC &&
      f.projectId &&
      f.proposalId &&
      f.taskIds &&
      f.dependencyIds &&
      f.documentA &&
      f.documentC &&
      f.preApprovalVerified,
    "Run demo:seed -- --apply first.",
  );
  const w = `/api/workspaces/${f.workspaceA}`,
    c = `/api/workspaces/${f.workspaceC}`,
    p = `${w}/projects/${f.projectId}`,
    docPath = `${w}/documents/${f.documentA}`;
  const db = getDatabase();
  const proposal = (
    await request<{ status: string; provider: string }>(
      `${w}/ai/plan-proposals/${f.proposalId}`,
      a.token,
    )
  ).data;
  check(
    proposal.status === "approved" && proposal.provider === "mock",
    "Expected approved mock fixture.",
  );
  const approval = (
    await request<{
      alreadyApplied: boolean;
      resources: { taskIds: Record<string, string> };
    }>(`${w}/ai/plan-proposals/${f.proposalId}/approve`, a.token, "POST", {})
  ).data;
  check(approval.alreadyApplied, "Demo approval repeat was not idempotent.");
  const taskRows = await list<{ id: string }>(`${p}/tasks`, a.token),
    edgeRows = await list<{
      prerequisiteTaskId: string;
      dependentTaskId: string;
    }>(`${p}/dependencies`, a.token);
  check(
    taskRows.length === Object.keys(f.taskIds).length &&
      edgeRows.length === f.dependencyIds.length,
    "Materialized work count mismatch.",
  );
  const taskSet = new Set(taskRows.map((t) => t.id));
  const risks = (
    await request<{
      riskSources: { taskId: string; reasons: string[] }[];
      downstreamImpact: { pathTaskIds: string[] }[];
    }>(`${p}/risks`, a.token)
  ).data;
  check(
    risks.riskSources.some(
      (s) =>
        s.taskId === f.taskIds!.t1 &&
        s.reasons.includes("overdue") &&
        s.reasons.includes("manual_blocked"),
    ) && risks.downstreamImpact.some((i) => i.pathTaskIds.length >= 3),
    "Expected actual transitive overdue/blocked risk paths.",
  );
  const summary = (
    await request<Summary>(`${p}/ai-summary`, a.token, "POST", {})
  ).data;
  check(
    summary.provider === "mock" &&
      summary.facts.every((fact) =>
        fact.taskIds.every((id) => taskSet.has(id)),
      ) &&
      summary.facts.every(
        (fact) =>
          !fact.pathTaskIds.length ||
          risks.downstreamImpact.some(
            (i) =>
              JSON.stringify(i.pathTaskIds) ===
              JSON.stringify(fact.pathTaskIds),
          ),
      ),
    "Health facts/path evidence mismatch.",
  );
  const search = (
    await request<{ results: { documentId: string }[] }>(
      `${w}/search`,
      a.token,
      "POST",
      { query: DEMO_QUERY },
    )
  ).data;
  check(
    search.results.some((s) => s.documentId === f.documentA) &&
      search.results.every((s) => s.documentId !== f.documentC),
    "Search isolation failed.",
  );
  const initial = (
    await request<{
      body: string;
      contentVersion: number;
      indexStatus: string;
    }>(docPath, a.token)
  ).data;
  check(
    [DEMO_BODY, REVISED_BODY].includes(initial.body),
    "Fixture body was changed outside the demo; refusing overwrite.",
  );
  const answer = (
    await request<Answer>(`${w}/ai/ask`, a.token, "POST", { query: DEMO_QUERY })
  ).data;
  check(
    answer.provider === "mock" &&
      answer.hasEvidence &&
      answer.citations.every(
        (s) =>
          s.documentId === f.documentA &&
          s.contentVersion === initial.contentVersion &&
          initial.body.includes(s.excerpt),
      ),
    "RAG citations are not actual current excerpts.",
  );
  for (const path of [p, `${p}/risks`, `${p}/tasks`, docPath])
    await request(path, b.token);
  await request<Summary>(`${p}/ai-summary`, b.token, "POST", {});
  await request<Answer>(`${w}/ai/ask`, b.token, "POST", { query: DEMO_QUERY });
  for (const [path, method, body] of [
    [`${p}/tasks`, "POST", { title: "Denied" }],
    [`${p}/tasks/${f.taskIds.t1}`, "PATCH", { status: "done" }],
    [`${w}/documents`, "POST", { title: "Denied", body: "Denied" }],
    [`${docPath}/reindex`, "POST", {}],
    [`${w}/ai/plan-proposals`, "POST", { brief: "Denied" }],
  ] as const)
    await request(path, b.token, method, body, 403, "FORBIDDEN");
  for (const [path, method, body] of [
    [`${c}/projects/${f.projectId}`, "GET"],
    [`${c}/projects/${f.projectId}/risks`, "GET"],
    [`${c}/projects/${f.projectId}/ai-summary`, "POST", {}],
    [`${c}/documents/${f.documentA}`, "GET"],
    [`${c}/ai/plan-proposals/${f.proposalId}`, "GET"],
  ] as const)
    await request(path, b.token, method, body, 404, "NOT_FOUND");
  for (const [path, method, body] of [
    [`${c}/search`, "POST", { query: DEMO_QUERY }],
    [`${c}/ai/ask`, "POST", { query: DEMO_QUERY }],
    [`${c}/documents/${f.documentC}`, "GET"],
  ] as const)
    await request(path, a.token, method, body, 404, "NOT_FOUND");
  const foreignAnswer = (
    await request<Answer>(`${c}/ai/ask`, b.token, "POST", { query: DEMO_QUERY })
  ).data;
  check(
    foreignAnswer.citations.every((s) => s.documentId === f.documentC) &&
      !JSON.stringify(foreignAnswer).includes(f.documentA),
    "Workspace C answer referenced Alpha evidence.",
  );
  for (const [path, body] of [
    [`${p}/ai-summary`, {}],
    [`${w}/ai/ask`, { query: DEMO_QUERY }],
  ] as const) {
    await request(path, undefined, "POST", body, 401, "UNAUTHENTICATED");
    await request(
      path,
      "synthetic.invalid.token",
      "POST",
      body,
      401,
      "UNAUTHENTICATED",
    );
  }
  await request(
    `${p}/tasks/${f.taskIds.t4}`,
    a.token,
    "PATCH",
    { status: "done" },
    409,
    "PREREQUISITE_INCOMPLETE",
  );
  await request(p, a.token, "DELETE", undefined, 409, "CONFLICT");
  const changedBody = initial.body === DEMO_BODY ? REVISED_BODY : DEMO_BODY;
  const changed = (
    await request<{ contentVersion: number; indexStatus: string }>(
      docPath,
      a.token,
      "PATCH",
      { body: changedBody },
    )
  ).data;
  check(
    changed.contentVersion === initial.contentVersion + 1 &&
      changed.indexStatus === "pending",
    "Body edit failed to invalidate old index.",
  );
  const before = (
    await db
      .select()
      .from(aiGenerationAttempts)
      .where(eq(aiGenerationAttempts.workspaceId, f.workspaceA))
  ).length;
  const empty = (
    await request<Answer>(`${w}/ai/ask`, a.token, "POST", { query: DEMO_QUERY })
  ).data;
  check(
    !empty.hasEvidence && !empty.citations.length && empty.provider === "none",
    "Pending document must yield insufficient evidence.",
  );
  check(
    (
      await db
        .select()
        .from(aiGenerationAttempts)
        .where(eq(aiGenerationAttempts.workspaceId, f.workspaceA))
    ).length === before,
    "No-evidence answer invoked generation.",
  );
  await request(`${docPath}/reindex`, a.token, "POST", {});
  const refreshed = (
    await request<Answer>(`${w}/ai/ask`, a.token, "POST", { query: DEMO_QUERY })
  ).data;
  check(
    refreshed.hasEvidence &&
      refreshed.citations.every(
        (s) =>
          s.documentId === f.documentA &&
          s.contentVersion === changed.contentVersion &&
          changedBody.includes(s.excerpt),
      ),
    "Reindex answer returned old or foreign chunks.",
  );
  const credentials = JSON.parse(
    await readFile(".local/auth-test-users.json", "utf8"),
  ) as {
    users: [
      { email: string; password: string },
      { email: string; password: string },
    ];
  };
  const cookies = new Map<string, string>(),
    cookieClient = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      {
        cookies: {
          getAll: () => [...cookies].map(([name, value]) => ({ name, value })),
          setAll: (values) => {
            for (const v of values) cookies.set(v.name, v.value);
          },
        },
        global: {
          fetch: (input, init) =>
            fetch(input, { ...init, signal: AbortSignal.timeout(15000) }),
        },
      },
    );
  check(
    !(await cookieClient.auth.signInWithPassword(credentials.users[0])).error,
    "Cookie fixture sign-in failed.",
  );
  const cookie = [...cookies]
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
  for (const [path, body] of [
    [`${p}/ai-summary`, {}],
    [`${w}/ai/ask`, { query: DEMO_QUERY }],
  ] as const)
    for (const [origin, status] of [
      ["https://foreign.example", 403],
      [client.base.origin, 200],
    ] as const)
      await request(
        path,
        undefined,
        "POST",
        body,
        status,
        status === 403 ? "FORBIDDEN" : undefined,
        { Cookie: cookie, Origin: origin },
      );
  // A dedicated public-key sign-in session is revoked locally. No other user's or
  // fixture's active session is invalidated, and no admin credential is used.
  const revokedClient = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      global: {
        fetch: (input, init) =>
          fetch(input, { ...init, signal: AbortSignal.timeout(15000) }),
      },
    },
  );
  const login = await revokedClient.auth.signInWithPassword(
    credentials.users[0],
  );
  check(!login.error && login.data.session, "Revocation fixture login failed.");
  const revokedToken = login.data.session.access_token;
  check(
    !(await revokedClient.auth.signOut({ scope: "local" })).error,
    "Revocation fixture sign-out failed.",
  );
  await request(
    `${p}/ai-summary`,
    revokedToken,
    "POST",
    {},
    401,
    "UNAUTHENTICATED",
  );
  await request(
    `${w}/ai/ask`,
    revokedToken,
    "POST",
    { query: DEMO_QUERY },
    401,
    "UNAUTHENTICATED",
  );
  // All provider-backed operations and explicit plan decisions now require a
  // live session; a signed-out, otherwise unexpired JWT must not reserve work.
  for (const [path, body] of [
    [`${w}/ai/plan-proposals`, { brief: "Synthetic revoked request" }],
    [`${w}/ai/plan-proposals/${f.proposalId}/approve`, {}],
    [`${w}/ai/plan-proposals/${f.proposalId}/reject`, {}],
    [`${w}/search`, { query: DEMO_QUERY }],
    [`${docPath}/reindex`, {}],
  ] as const)
    await request(path, revokedToken, "POST", body, 401, "UNAUTHENTICATED");
  let expiredAuth = "NOT RUN: no matching expired provenance fixture";
  const expired = process.env.TEST_EXPIRED_ACCESS_TOKEN;
  if (expired) {
    const provenance = JSON.parse(
      await readFile(".local/auth-expiry.json", "utf8"),
    ) as { hash: string; project: string; expiresAt: number };
    if (
      provenance.hash === createHash("sha256").update(expired).digest("hex") &&
      provenance.project ===
        new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).hostname &&
      provenance.expiresAt * 1000 + 2000 < Date.now()
    ) {
      await request(
        `${p}/ai-summary`,
        expired,
        "POST",
        {},
        401,
        "UNAUTHENTICATED",
      );
      await request(
        `${w}/ai/ask`,
        expired,
        "POST",
        { query: DEMO_QUERY },
        401,
        "UNAUTHENTICATED",
      );
      expiredAuth = "PASS: genuine previously issued expired token";
    }
  }
  let dataApiChecks = 0;
  for (const token of [undefined, a.token, b.token])
    for (const method of ["GET", "POST", "PATCH", "DELETE"]) {
      const url = new URL(
        "/rest/v1/ai_generation_attempts",
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
      );
      if (method !== "POST")
        url.searchParams.set("workspace_id", `eq.${f.workspaceA}`);
      if (method === "GET") url.searchParams.set("select", "id,operation");
      const payload =
        method === "POST"
          ? {
              workspace_id: f.workspaceA,
              actor_user_id: a.id,
              provider: "mock",
              model: "denied",
              operation: "ask",
              status: "reserved",
              expires_at: new Date(Date.now() + 90000).toISOString(),
            }
          : method === "PATCH"
            ? { operation: "ask" }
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
      const result = (await response.json()) as { code?: string };
      check(
        response.status === (token ? 403 : 401) && result.code === "42501",
        "Data API generation table denial failed.",
      );
      dataApiChecks++;
    }
  const events = await db
    .select()
    .from(auditEvents)
    .where(eq(auditEvents.workspaceId, f.workspaceA));
  for (const action of [
    "workspace.created",
    "invitation.redeemed",
    "ai.proposal_created",
    "ai.proposal_approved",
    "task.updated",
    "document.created",
    "document.indexed",
    "ai.health_summary",
    "ai.answer",
  ])
    check(
      events.some((e) => e.action === action),
      `Missing demo audit action ${action}`,
    );
  check(
    events.filter((e) => e.action === "ai.proposal_approved").length === 1,
    "Repeated approval duplicated its audit.",
  );
  const metadata = JSON.stringify(events.map((e) => e.metadata));
  check(
    !metadata.includes(DEMO_BODY) &&
      !metadata.includes(REVISED_BODY) &&
      !metadata.includes('"embedding"'),
    "Audit exposed full source/vector data.",
  );
  for (let i = 0; i < 2; i++) await request(`${p}/risks`, a.token);
  const times: number[] = [];
  for (let i = 0; i < 10; i++) {
    const t = performance.now();
    await request(`${p}/risks`, a.token);
    times.push(performance.now() - t);
  }
  const evidence = {
    passed: true,
    verifiedAt: new Date().toISOString(),
    httpChecks: client.measurements.length,
    openapiResponsesValidated: client.contract.checks,
    dataApiChecks,
    provider: "mock",
    embeddingProvider: "mock",
    geminiRequests: 0,
    journeySteps: 22,
    preApprovalZeroWork: f.preApprovalVerified,
    approvalExactlyOnce: true,
    actualRiskPaths: true,
    groundedHealth: true,
    currentCitations: true,
    viewerPermissions: true,
    tenantIsolation: true,
    staleInvalidationAndRetry: true,
    cookieCsrf: true,
    revokedSessionRejected: true,
    expiredAuth,
    safeAudits: true,
    workflowMilliseconds: performance.now() - started,
    authenticatedApiBenchmark: {
      operation:
        "GET project risks over loopback API using remote Supabase Auth/PostgreSQL; no model",
      tasks: taskRows.length,
      edges: edgeRows.length,
      warmups: 2,
      milliseconds: distribution(times),
    },
    fixtureManifest: ".local/demo-fixtures.json",
  };
  await writeFile(
    ".local/phase7-demo-result.json",
    JSON.stringify(evidence, null, 2) + "\n",
    { mode: 0o600 },
  );
  console.log(JSON.stringify(evidence, null, 2));
}
main().catch((error) =>
  reportFailure(error instanceof DemoError ? error : undefined),
);
