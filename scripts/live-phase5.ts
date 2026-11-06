import nextEnv from "@next/env";
import { randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { createServerClient } from "@supabase/ssr";
import { and, eq } from "drizzle-orm";
import { getDatabase } from "../src/lib/db/client";
import {
  planProposals,
  aiGenerationAttempts,
  projects,
  tasks,
  taskDependencies,
  auditEvents,
} from "../src/lib/db/schema";
import {
  planSchema,
  resourceMapSchema,
  PLAN_SCHEMA_VERSION,
  type ResourceMap,
} from "../src/modules/ai/schemas";
import { PLAN_PROMPT_VERSION } from "../src/modules/ai/prompt";
import { GENERATION_LIMITS } from "../src/modules/ai/provider";
import { loadTestEnvironment } from "./lib/test-env";
import { liveIdentities } from "./lib/live-identities";
nextEnv.loadEnvConfig(process.cwd(), true, { info() {}, error() {} });
loadTestEnvironment(); // Excludes the Auth Admin key; ordinary calls use user sessions.
class LiveCheckError extends Error {}
function check(value: unknown, message: string): asserts value {
  if (!value) throw new LiveCheckError(message);
}
type Row = {
  id: string;
  name: string;
  token: string;
  status: string;
  provider: string;
  model: string;
  schemaVersion: string;
  promptVersion: string;
  createdBy: string;
  approvedBy: string | null;
  approvedAt: string | null;
  proposedPlan: unknown;
  createdResourceMap: unknown;
  brief: string;
  action: string;
  entityId: string;
  metadata: Record<string, unknown>;
  completedAt: string | null;
  prerequisiteTaskId: string;
  dependentTaskId: string;
};
type Approval = {
  proposalId: string;
  status: string;
  alreadyApplied: boolean;
  resources: ResourceMap;
};
type Rejection = {
  proposalId: string;
  status: string;
  alreadyRejected: boolean;
};
type Risk = {
  projectId: string;
  overdueTaskIds: string[];
  blockedTasks: unknown[];
  downstreamImpact: {
    sourceTaskId: string;
    affectedTaskId: string;
    pathTaskIds: string[];
  }[];
};
async function main() {
  const gemini = process.argv.includes("--gemini"),
    base = new URL(process.env.TEST_BASE_URL ?? "http://127.0.0.1:3000");
  check(
    base.protocol === "http:" &&
      ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname),
    "Live tests require localhost HTTP",
  );
  const identities = await liveIdentities(),
    a = identities[0]!,
    b = identities[1]!,
    db = getDatabase();
  let httpRequests = 0,
    dataApiRequests = 0;
  async function request<T = Row>(
    path: string,
    token: string | undefined,
    method = "GET",
    body?: object,
    status: number | readonly number[] = 200,
    code?: string,
  ) {
    const response = await fetch(new URL(path, base), {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(GENERATION_LIMITS.liveHttpTimeoutMs),
    });
    httpRequests++;
    const result = (await response.json()) as {
      data: T;
      error?: { code: string };
      pagination: { limit: number; nextCursor: string | null };
    };
    check(
      (typeof status === "number" ? [status] : status).includes(
        response.status,
      ),
      `Unexpected HTTP status for ${method} ${path}: ${response.status}`,
    );
    check(
      response.headers.get("cache-control") === "private, no-store",
      "Private responses must be uncached",
    );
    if (code)
      check(
        result.error?.code === code,
        `Safe error mismatch for ${method} ${path}`,
      );
    return { ...result, httpStatus: response.status };
  }
  const root = "/api/workspaces",
    run = randomUUID().slice(0, 8);
  const wa = (
      await request(
        root,
        a.token,
        "POST",
        {
          name: `Phase 5 ${gemini ? "Gemini pending" : "mock workflow"} synthetic ${run}`,
        },
        201,
      )
    ).data.id,
    w = `${root}/${wa}`,
    p = `${w}/ai/plan-proposals`;
  const work = async (workspaceId: string) => ({
    projects: (
      await db
        .select({ id: projects.id })
        .from(projects)
        .where(eq(projects.workspaceId, workspaceId))
    ).length,
    tasks: (
      await db
        .select({ id: tasks.id })
        .from(tasks)
        .where(eq(tasks.workspaceId, workspaceId))
    ).length,
    edges: (
      await db
        .select({ id: taskDependencies.id })
        .from(taskDependencies)
        .where(eq(taskDependencies.workspaceId, workspaceId))
    ).length,
  });
  const assertZero = async () =>
    check(
      Object.values(await work(wa)).every((count) => count === 0),
      "Generation/rejection created work items before approval",
    );
  await assertZero();
  if (gemini) {
    // Exactly one generation POST. No approval, provider retry or alternate model.
    const response = await request(
      p,
      a.token,
      "POST",
      {
        brief:
          "Synthetic demo only: plan a small onboarding API with authentication, profile setup, integration verification and release review. Return four concise tasks and a simple prerequisite chain. No confidential data.",
        targetProjectId: null,
      },
      [201, 429, 502, 503, 504],
    );
    await assertZero();
    if (response.httpStatus !== 201) {
      const allowed = [
        "AI_QUOTA_EXCEEDED",
        "AI_TIMEOUT",
        "AI_UNAVAILABLE",
        "AI_MODEL_UNAVAILABLE",
        "AI_NOT_CONFIGURED",
        "AI_PROVIDER_REQUEST_REJECTED",
        "AI_INVALID_RESPONSE",
      ];
      check(
        allowed.includes(response.error?.code ?? ""),
        "Unexpected live Gemini failure code",
      );
      const evidence = {
        passed: false,
        verifiedAt: new Date().toISOString(),
        provider: "gemini",
        configuredModel: process.env.GEMINI_MODEL ?? null,
        generationRequests: 1,
        httpStatus: response.httpStatus,
        errorCode: response.error?.code,
        workItemsCreated: 0,
        automaticallyApproved: false,
        workspaceId: wa,
      };
      await writeFile(
        ".local/phase5-gemini-result.json",
        JSON.stringify(evidence, null, 2) + "\n",
        { mode: 0o600 },
      );
      console.log(
        `NOT VERIFIED: one real Gemini request returned ${response.httpStatus} ${response.error?.code}; zero work items, no retry/billing/fallback. Result-only limitation recorded.`,
      );
      process.exitCode = 2;
      return;
    }
    const proposal = response.data,
      plan = planSchema.parse(proposal.proposedPlan);
    check(
      proposal.provider === "gemini" &&
        proposal.model === process.env.GEMINI_MODEL &&
        proposal.createdBy === a.id,
      "Actual provider/model metadata mismatch",
    );
    check(
      proposal.status === "pending" &&
        proposal.approvedBy === null &&
        proposal.approvedAt === null &&
        proposal.createdResourceMap === null,
      "Real Gemini proposal was automatically applied",
    );
    check(
      proposal.schemaVersion === PLAN_SCHEMA_VERSION &&
        proposal.promptVersion === PLAN_PROMPT_VERSION,
      "Gemini schema/prompt version mismatch",
    );
    await request(`${p}/${proposal.id}`, a.token);
    await request(`${p}?status=pending`, a.token);
    const rows = await db
      .select()
      .from(planProposals)
      .where(
        and(
          eq(planProposals.id, proposal.id),
          eq(planProposals.workspaceId, wa),
        ),
      );
    check(
      rows.length === 1 &&
        rows[0]!.status === "pending" &&
        rows[0]!.provider === "gemini" &&
        rows[0]!.model === proposal.model &&
        rows[0]!.createdBy === a.id &&
        JSON.stringify(planSchema.parse(rows[0]!.proposedPlan)) ===
          JSON.stringify(plan),
      "Gemini pending proposal missing in PostgreSQL",
    );
    const attempts = await db
      .select()
      .from(aiGenerationAttempts)
      .where(eq(aiGenerationAttempts.workspaceId, wa));
    check(
      attempts.length === 1 &&
        attempts[0]!.status === "succeeded" &&
        attempts[0]!.provider === "gemini" &&
        attempts[0]!.model === proposal.model &&
        attempts[0]!.actorUserId === a.id,
      "Live Gemini request accounting failed",
    );
    await request(
      `${p}/${proposal.id}`,
      b.token,
      "GET",
      undefined,
      404,
      "NOT_FOUND",
    );
    await request(p, b.token, "GET", undefined, 404, "NOT_FOUND");
    await request(
      `${p}/${proposal.id}`,
      undefined,
      "GET",
      undefined,
      401,
      "UNAUTHENTICATED",
    );
    const events = await db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.workspaceId, wa));
    const created = events.filter(
      (event) => event.action === "ai.proposal_created",
    );
    check(
      created.length === 1 &&
        created[0]!.actorUserId === a.id &&
        created[0]!.entityId === proposal.id &&
        created[0]!.metadata?.provider === "gemini" &&
        created[0]!.metadata?.model === proposal.model &&
        !events.some((event) =>
          [
            "ai.proposal_approved",
            "project.created",
            "task.created",
            "task.dependency_added",
          ].includes(event.action),
        ),
      "Gemini generation audit or actor mismatch",
    );
    const evidence = {
      passed: true,
      verifiedAt: new Date().toISOString(),
      provider: proposal.provider,
      model: proposal.model,
      schemaVersion: proposal.schemaVersion,
      promptVersion: proposal.promptVersion,
      generationRequests: 1,
      httpRequests,
      taskCount: plan.tasks.length,
      dependencyCount: plan.dependencies.length,
      status: "pending",
      workItemsCreated: 0,
      automaticallyApproved: false,
      authenticatedActorVerified: true,
      unrelatedWorkspaceDenied: true,
      generationAuditVerified: true,
      workspaceId: wa,
      proposalId: proposal.id,
      syntheticPlan: plan,
    };
    await writeFile(
      ".local/phase5-gemini-result.json",
      JSON.stringify(evidence, null, 2) + "\n",
      { mode: 0o600 },
    );
    console.log(
      `PASS real Gemini: one bounded ${proposal.model} request; validated ${plan.tasks.length} tasks/${plan.dependencies.length} edges; pending persisted; zero work items; no automatic approval. Synthetic proposal retained for review.`,
    );
    return;
  }
  const brief = `Phase5 synthetic private brief marker ${run}: plan an onboarding API release.`;
  const proposal = (
    await request(p, a.token, "POST", { brief, targetProjectId: null }, 201)
  ).data;
  check(
    proposal.status === "pending" &&
      proposal.provider === "mock" &&
      proposal.model === "mock-plan-v1" &&
      proposal.createdBy === a.id,
    "Expected a pending deterministic mock proposal",
  );
  check(
    proposal.schemaVersion === PLAN_SCHEMA_VERSION &&
      proposal.promptVersion === PLAN_PROMPT_VERSION,
    "Mock schema/prompt version mismatch",
  );
  const plan = planSchema.parse(proposal.proposedPlan);
  check(
    plan.tasks.length === 4 && plan.dependencies.length === 3,
    "Unexpected mock fixture",
  );
  await assertZero();
  check(
    (await request(`${p}/${proposal.id}`, a.token)).data.brief === brief,
    "Authorized proposal review missing brief",
  );
  const page = await request<Row[]>(`${p}?status=pending&limit=1`, a.token);
  check(
    page.data.length === 1 &&
      !Object.hasOwn(page.data[0]!, "brief") &&
      !Object.hasOwn(page.data[0]!, "proposedPlan"),
    "List must contain bounded metadata only",
  );
  const wb = (
      await request(
        root,
        b.token,
        "POST",
        { name: `Phase 5 private B synthetic ${run}` },
        201,
      )
    ).data.id,
    bw = `${root}/${wb}`,
    bp = `${bw}/ai/plan-proposals`;
  const privateProposal = (
    await request(
      bp,
      b.token,
      "POST",
      { brief: "Synthetic private B plan" },
      201,
    )
  ).data;
  check(
    Object.values(await work(wb)).every((count) => count === 0),
    "Private generation created work items",
  );
  for (const [path, method, body] of [
    [p, "GET"],
    [`${p}/${proposal.id}`, "GET"],
    [p, "POST", { brief: "Denied" }],
    [`${p}/${proposal.id}/approve`, "POST", {}],
    [`${p}/${proposal.id}/reject`, "POST", {}],
  ] as const) {
    await request(path, b.token, method, body, 404, "NOT_FOUND");
    await request(path, undefined, method, body, 401, "UNAUTHENTICATED");
    await request(path, "invalid", method, body, 401, "UNAUTHENTICATED");
  }
  await request(
    `${p}/${privateProposal.id}`,
    a.token,
    "GET",
    undefined,
    404,
    "NOT_FOUND",
  );
  await request(
    `${p}/${privateProposal.id}/approve`,
    a.token,
    "POST",
    {},
    404,
    "NOT_FOUND",
  );
  await request(
    `${bp}/${proposal.id}/reject`,
    b.token,
    "POST",
    {},
    404,
    "NOT_FOUND",
  );
  for (const body of [
    { brief: " " },
    { brief: "x".repeat(5001) },
    { brief: "NUL\0" },
    { brief: "Synthetic", createdBy: b.id },
    { brief: "Synthetic", provider: "gemini" },
  ])
    await request(p, a.token, "POST", body, 400, "INVALID_REQUEST");
  for (const query of [
    "limit=51",
    "status=unknown",
    "limit=1&limit=2",
    "cursor=bad",
  ])
    await request(
      `${p}?${query}`,
      a.token,
      "GET",
      undefined,
      400,
      "INVALID_REQUEST",
    );
  for (const suffix of ["approve", "reject"])
    await request(
      `${p}/${proposal.id}/${suffix}`,
      a.token,
      "POST",
      { actorId: b.id, status: "approved" },
      400,
      "INVALID_REQUEST",
    );
  const existing = (
      await request(
        `${w}/projects`,
        a.token,
        "POST",
        { name: "Phase 5 unsupported target synthetic" },
        201,
      )
    ).data,
    foreign = (
      await request(
        `${bw}/projects`,
        b.token,
        "POST",
        { name: "Phase 5 foreign target synthetic" },
        201,
      )
    ).data;
  const attemptsBefore = (
    await db
      .select()
      .from(aiGenerationAttempts)
      .where(eq(aiGenerationAttempts.workspaceId, wa))
  ).length;
  await request(
    p,
    a.token,
    "POST",
    { brief: "Unsupported append", targetProjectId: existing.id },
    422,
    "TARGET_PROJECT_UNSUPPORTED",
  );
  await request(
    p,
    a.token,
    "POST",
    { brief: "Foreign append", targetProjectId: foreign.id },
    404,
    "NOT_FOUND",
  );
  check(
    (
      await db
        .select()
        .from(aiGenerationAttempts)
        .where(eq(aiGenerationAttempts.workspaceId, wa))
    ).length === attemptsBefore,
    "Invalid target consumed external generation capacity",
  );
  await request(`${w}/projects/${existing.id}`, a.token, "DELETE");
  await request(`${bw}/projects/${foreign.id}`, b.token, "DELETE");
  const invitation = (
    await request(`${w}/invitations`, a.token, "POST", { role: "viewer" }, 201)
  ).data;
  await request("/api/invitations/accept", b.token, "POST", {
    token: invitation.token,
  });
  for (const role of ["viewer", "member"]) {
    if (role === "member")
      await request(`${w}/members/${b.id}`, a.token, "PATCH", { role });
    for (const [path, method, body] of [
      [p, "GET"],
      [`${p}/${proposal.id}`, "GET"],
      [p, "POST", { brief: "Denied" }],
      [`${p}/${proposal.id}/approve`, "POST", {}],
      [`${p}/${proposal.id}/reject`, "POST", {}],
    ] as const)
      await request(path, b.token, method, body, 403, "FORBIDDEN");
  }
  await request(`${w}/members/${b.id}`, a.token, "PATCH", { role: "admin" });
  await request(`${p}/${proposal.id}`, b.token);
  // This explicit synthetic approval is authorized by the Phase 5 acceptance walkthrough.
  const approved = (
    await request<Approval>(`${p}/${proposal.id}/approve`, b.token, "POST", {})
  ).data;
  check(!approved.alreadyApplied, "First approval must apply once");
  resourceMapSchema.parse(approved.resources);
  check(
    JSON.stringify(await work(wa)) ===
      JSON.stringify({ projects: 1, tasks: 4, edges: 3 }),
    "Approval did not create exactly one plan",
  );
  const approvedRow = (await request(`${p}/${proposal.id}`, a.token)).data;
  check(
    approvedRow.status === "approved" && approvedRow.approvedBy === b.id,
    "Approver attribution missing",
  );
  const stateBefore = await db
      .select()
      .from(planProposals)
      .where(eq(planProposals.id, proposal.id)),
    auditsBefore = (
      await db.select().from(auditEvents).where(eq(auditEvents.workspaceId, wa))
    ).length;
  const repeat = (
    await request<Approval>(`${p}/${proposal.id}/approve`, a.token, "POST", {})
  ).data;
  check(
    repeat.alreadyApplied &&
      JSON.stringify(repeat.resources.dependencyIds) ===
        JSON.stringify(approved.resources.dependencyIds),
    "Repeated approval changed edge mapping",
  );
  check(
    Object.keys(repeat.resources.taskIds).every(
      (key) =>
        repeat.resources.taskIds[key] === approved.resources.taskIds[key],
    ),
    "Repeated approval changed task mapping",
  );
  check(
    JSON.stringify(
      await db
        .select()
        .from(planProposals)
        .where(eq(planProposals.id, proposal.id)),
    ) === JSON.stringify(stateBefore),
    "Repeat approval changed timestamps/decision",
  );
  check(
    (await db.select().from(auditEvents).where(eq(auditEvents.workspaceId, wa)))
      .length === auditsBefore,
    "Repeated approval appended audits",
  );
  await request(
    `${p}/${proposal.id}/reject`,
    a.token,
    "POST",
    {},
    409,
    "PROPOSAL_NOT_PENDING",
  );
  const projectPath = `${w}/projects/${approved.resources.projectId}`,
    taskPath = `${projectPath}/tasks`,
    deps = `${projectPath}/dependencies`,
    risks = `${projectPath}/risks`,
    taskIds = plan.tasks.map(
      (task) => approved.resources.taskIds[task.tempId]!,
    );
  const actualTasks = await db
    .select()
    .from(tasks)
    .where(eq(tasks.projectId, approved.resources.projectId));
  check(
    actualTasks.length === 4 &&
      actualTasks.every(
        (task) =>
          task.status === "todo" &&
          task.completedAt === null &&
          task.createdBy === b.id &&
          task.workspaceId === wa,
      ),
    "Materialized task scope/status/creator mismatch",
  );
  const actualEdges = (await request<Row[]>(deps, a.token)).data;
  check(actualEdges.length === 3, "Materialized graph missing");
  for (const edge of plan.dependencies)
    check(
      actualEdges.some(
        (row) =>
          row.prerequisiteTaskId ===
            approved.resources.taskIds[edge.prerequisiteTempId] &&
          row.dependentTaskId ===
            approved.resources.taskIds[edge.dependentTempId],
      ),
      "Mapped dependency relationship missing",
    );
  const initialRisk = (await request<Risk>(risks, a.token)).data;
  check(
    initialRisk.blockedTasks.length === 3 &&
      initialRisk.downstreamImpact.length === 0,
    "Existing risk endpoint disagrees with approved DAG",
  );
  await request(
    deps,
    a.token,
    "POST",
    { prerequisiteTaskId: taskIds[3], dependentTaskId: taskIds[0] },
    409,
    "DEPENDENCY_CYCLE",
  );
  await request(
    `${taskPath}/${taskIds[1]}`,
    a.token,
    "PATCH",
    { status: "done" },
    409,
    "PREREQUISITE_INCOMPLETE",
  );
  await request(`${taskPath}/${taskIds[0]}`, a.token, "PATCH", {
    status: "done",
  });
  await request(`${taskPath}/${taskIds[1]}`, a.token, "PATCH", {
    status: "done",
  });
  await request(
    `${taskPath}/${taskIds[0]}`,
    a.token,
    "PATCH",
    { status: "blocked" },
    409,
    "DEPENDENT_COMPLETED",
  );
  await request(`${taskPath}/${taskIds[1]}`, a.token, "PATCH", {
    status: "in_progress",
  });
  await request(`${taskPath}/${taskIds[0]}`, a.token, "PATCH", {
    status: "blocked",
    dueAt: new Date(Date.now() - 3600000).toISOString(),
  });
  const exposed = (await request<Risk>(risks, a.token)).data;
  check(
    exposed.downstreamImpact.some(
      (impact) =>
        impact.affectedTaskId === taskIds[3] &&
        JSON.stringify(impact.pathTaskIds) === JSON.stringify(taskIds),
    ),
    "Existing deterministic evidence failed on approved work",
  );
  const rejectedProposal = (
      await request(
        p,
        a.token,
        "POST",
        { brief: "Synthetic rejection fixture" },
        201,
      )
    ).data,
    workBeforeReject = await work(wa);
  const fixture = JSON.parse(
    await readFile(".local/auth-test-users.json", "utf8"),
  ) as {
    users: [
      { email: string; password: string },
      { email: string; password: string },
    ];
  };
  const cookies = new Map<string, string>();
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
  async function cookieDecision(path: string, origin: string, status: number) {
    const response = await fetch(new URL(path, base), {
      method: "POST",
      headers: {
        Cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join("; "),
        Origin: origin,
        "Content-Type": "application/json",
      },
      body: "{}",
      signal: AbortSignal.timeout(15000),
    });
    httpRequests++;
    const result = (await response.json()) as {
      data: Rejection;
      error?: { code: string };
    };
    check(response.status === status, "Cookie decision status mismatch");
    check(
      response.headers.get("cache-control") === "private, no-store",
      "Cookie response cached",
    );
    if (status === 403)
      check(result.error?.code === "FORBIDDEN", "Cookie CSRF mismatch");
    return result;
  }
  await cookieDecision(
    `${p}/${rejectedProposal.id}/reject`,
    "https://unrelated.example",
    403,
  );
  check(
    !(
      await cookieDecision(
        `${p}/${rejectedProposal.id}/reject`,
        base.origin,
        200,
      )
    ).data.alreadyRejected,
    "First rejection should mutate once",
  );
  const beforeRepeatReject = await db
    .select()
    .from(planProposals)
    .where(eq(planProposals.id, rejectedProposal.id));
  check(
    (
      await request<Rejection>(
        `${p}/${rejectedProposal.id}/reject`,
        a.token,
        "POST",
        {},
      )
    ).data.alreadyRejected,
    "Repeated rejection not idempotent",
  );
  check(
    JSON.stringify(
      await db
        .select()
        .from(planProposals)
        .where(eq(planProposals.id, rejectedProposal.id)),
    ) === JSON.stringify(beforeRepeatReject),
    "Repeat rejection changed decision timestamps",
  );
  await request(
    `${p}/${rejectedProposal.id}/approve`,
    a.token,
    "POST",
    {},
    409,
    "PROPOSAL_NOT_PENDING",
  );
  check(
    JSON.stringify(await work(wa)) === JSON.stringify(workBeforeReject),
    "Rejection created work items",
  );
  for (const table of ["plan_proposals", "ai_generation_attempts"])
    for (const token of [undefined, a.token, b.token])
      for (const method of ["GET", "POST", "PATCH", "DELETE"]) {
        const body =
          method === "POST"
            ? table === "plan_proposals"
              ? {
                  workspace_id: wa,
                  created_by: a.id,
                  brief: "Synthetic Data API denial fixture",
                  proposed_plan: plan,
                  provider: "mock",
                  model: "mock-plan-v1",
                  schema_version: PLAN_SCHEMA_VERSION,
                  prompt_version: PLAN_PROMPT_VERSION,
                }
              : {
                  workspace_id: wa,
                  actor_user_id: a.id,
                  provider: "mock",
                  model: "mock-plan-v1",
                  status: "reserved",
                  expires_at: new Date(Date.now() + 90000).toISOString(),
                }
            : method === "PATCH"
              ? { status: "approved" }
              : undefined;
        const response = await fetch(
          new URL(
            `/rest/v1/${table}?workspace_id=eq.${wa}`,
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
          ),
          {
            method,
            headers: {
              apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
              ...(body ? { "Content-Type": "application/json" } : {}),
            },
            ...(body ? { body: JSON.stringify(body) } : {}),
            signal: AbortSignal.timeout(15000),
          },
        );
        dataApiRequests++;
        const result = (await response.json()) as { code?: string };
        check(
          [401, 403].includes(response.status) && result.code === "42501",
          `Planning Data API denial failed: ${table} ${method}, HTTP ${response.status}, code ${/^[A-Z0-9_]{1,30}$/.test(result.code ?? "") ? result.code : "unknown"}`,
        );
      }
  const auditList = (
      await request<Row[]>(`${w}/audit-events?limit=50`, a.token)
    ).data,
    audits = await db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.workspaceId, wa));
  for (const action of [
    "ai.proposal_created",
    "ai.proposal_approved",
    "ai.proposal_rejected",
    "project.created",
    "task.created",
    "task.dependency_added",
  ])
    check(
      auditList.some((e) => e.action === action),
      `Required audit action missing: ${action}`,
    );
  check(
    audits.filter((e) => e.action === "ai.proposal_approved").length === 1 &&
      audits.filter((e) => e.action === "ai.proposal_rejected").length === 1,
    "Duplicate decision audits",
  );
  check(
    !JSON.stringify(audits).includes(brief) &&
      !JSON.stringify(audits).includes(invitation.token),
    "Brief/token leaked into audit metadata",
  );
  const pendingAdmin = (
    await request(
      p,
      b.token,
      "POST",
      { brief: "Synthetic pending before removal" },
      201,
    )
  ).data;
  await request(`${w}/members/${b.id}`, a.token, "PATCH", { role: "member" });
  await request(
    `${p}/${proposal.id}/approve`,
    b.token,
    "POST",
    {},
    403,
    "FORBIDDEN",
  );
  await request(`${w}/members/${b.id}`, a.token, "DELETE");
  await request(
    `${p}/${pendingAdmin.id}/approve`,
    b.token,
    "POST",
    {},
    404,
    "NOT_FOUND",
  );
  await request(projectPath, a.token, "DELETE");
  check(
    Object.values(await work(wa)).every((count) => count === 0),
    "Approved project deletion left work/edges",
  );
  const retained = (
    await request<Approval>(`${p}/${proposal.id}/approve`, a.token, "POST", {})
  ).data;
  check(
    retained.alreadyApplied &&
      retained.resources.projectId === approved.resources.projectId,
    "Deleted approved project was recreated",
  );
  await assertZero();
  await request(w, a.token, "DELETE");
  for (const [path, method, body] of [
    [p, "GET"],
    [`${p}/${proposal.id}`, "GET"],
    [p, "POST", { brief: "Denied" }],
    [`${p}/${pendingAdmin.id}/approve`, "POST", {}],
    [`${p}/${pendingAdmin.id}/reject`, "POST", {}],
  ] as const)
    await request(path, a.token, method, body, 404, "NOT_FOUND");
  await request(bw, b.token, "DELETE");
  check(
    (
      await db
        .select()
        .from(planProposals)
        .where(eq(planProposals.workspaceId, wa))
    ).length === 3,
    "Workspace deactivation deleted review history",
  );
  const evidence = {
    passed: true,
    verifiedAt: new Date().toISOString(),
    provider: "mock",
    model: "mock-plan-v1",
    httpRequests,
    dataApiRequests,
    existingSyntheticUsers: 2,
    zeroWorkBeforeApproval: true,
    explicitSyntheticHumanApproval: true,
    exactlyOnce: true,
    rejection: true,
    tenantIsolation: true,
    currentRoles: true,
    cookieCsrf: true,
    defaultDenyRls: true,
    sqlAndAudits: true,
    phase4Guards: true,
    deletionHistory: true,
    createdPlan: { tasks: 4, edges: 3 },
    resources: approved.resources,
  };
  await writeFile(
    ".local/phase5-live-result.json",
    JSON.stringify(evidence, null, 2) + "\n",
    { mode: 0o600 },
  );
  console.log(
    `PASS Phase 5 mock-provider workflow: ${httpRequests} actual authenticated HTTP checks, ${dataApiRequests} Data API denials and scoped SQL evidence. Real Supabase Auth; mock planning explicitly labeled; no Gemini/Admin key or private-file writes.`,
  );
}
main().catch((error) => {
  console.error(
    error instanceof LiveCheckError
      ? error.message
      : "Phase 5 live verification failed. No credential, provider body or database details emitted.",
  );
  process.exitCode = 1;
});
