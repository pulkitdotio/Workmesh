import nextEnv from "@next/env";
import { randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { createServerClient } from "@supabase/ssr";
import { and, eq, sql } from "drizzle-orm";
import { getDatabase } from "../src/lib/db/client";
import {
  taskDependencies,
  tasks,
  projects,
  workspaces,
  auditEvents,
} from "../src/lib/db/schema";
import { loadTestEnvironment } from "./lib/test-env";
import { liveIdentities } from "./lib/live-identities";
import type { computeRisks } from "../src/modules/dependency-graph/engine";

nextEnv.loadEnvConfig(process.cwd(), true, { info() {}, error() {} });
loadTestEnvironment(); // No provisioning Admin credential is loaded or used.
class LiveCheckError extends Error {}
function check(value: unknown, message: string): asserts value {
  if (!value) throw new LiveCheckError(message);
}
type Row = {
  id: string;
  name: string;
  token: string;
  createdBy: string;
  status: string;
  completedAt: string | null;
  updatedAt: string;
  assigneeId: string | null;
  prerequisiteTaskId: string;
  dependentTaskId: string;
  action: string;
  entityId: string;
  metadata: Record<string, unknown>;
};
type Risk = ReturnType<typeof computeRisks>;
async function main() {
  const base = new URL(process.env.TEST_BASE_URL ?? "http://127.0.0.1:3000");
  check(
    base.protocol === "http:" &&
      ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname),
    "Live checks require localhost HTTP",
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
    status = 200,
    code?: string,
  ) {
    const response = await fetch(new URL(path, base), {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(15000),
    });
    httpRequests++;
    const result = (await response.json()) as {
      data: T;
      error?: { code: string };
      pagination: { limit: number; nextCursor: string | null };
    };
    check(
      response.status === status,
      `Unexpected HTTP status for ${method} ${path}: expected ${status}, received ${response.status}`,
    );
    check(
      response.headers.get("cache-control") === "private, no-store",
      "Private no-store header required",
    );
    if (code)
      check(
        result.error?.code === code,
        `Unexpected safe error for ${method} ${path}`,
      );
    return result;
  }
  const root = "/api/workspaces",
    run = randomUUID().slice(0, 8);
  const wa = (
    await request(
      root,
      a.token,
      "POST",
      { name: `Phase 4 live synthetic A ${run}` },
      201,
    )
  ).data.id;
  const wb = (
    await request(
      root,
      b.token,
      "POST",
      { name: `Phase 4 live synthetic B ${run}` },
      201,
    )
  ).data.id;
  const w = `${root}/${wa}`,
    bw = `${root}/${wb}`,
    pa = (
      await request(
        `${w}/projects`,
        a.token,
        "POST",
        { name: "Phase 4 Backend delay demonstration" },
        201,
      )
    ).data.id;
  const other = (
    await request(
      `${w}/projects`,
      a.token,
      "POST",
      { name: "Phase 4 other synthetic project" },
      201,
    )
  ).data.id;
  const pb = (
    await request(
      `${bw}/projects`,
      b.token,
      "POST",
      { name: "Phase 4 private synthetic graph" },
      201,
    )
  ).data.id;
  const p = `${w}/projects/${pa}`,
    op = `${w}/projects/${other}`,
    bp = `${bw}/projects/${pb}`;
  const deps = `${p}/dependencies`,
    risks = `${p}/risks`,
    nodes: Row[] = [];
  for (const title of ["Backend API", "Frontend Integration", "QA", "Launch"])
    nodes.push(
      (await request(`${p}/tasks`, a.token, "POST", { title }, 201)).data,
    );
  const ids = nodes.map((node) => node.id),
    candidate = (x: string, y: string) => ({
      prerequisiteTaskId: x,
      dependentTaskId: y,
    });
  const otherTask = (
    await request(
      `${op}/tasks`,
      a.token,
      "POST",
      { title: "Different project" },
      201,
    )
  ).data;
  const foreignNodes: Row[] = [];
  for (const title of ["Private prerequisite", "Private dependent"])
    foreignNodes.push(
      (await request(`${bp}/tasks`, b.token, "POST", { title }, 201)).data,
    );
  const foreignEdge = (
    await request(
      `${bp}/dependencies`,
      b.token,
      "POST",
      candidate(foreignNodes[0]!.id, foreignNodes[1]!.id),
      201,
    )
  ).data;
  const edges: Row[] = [];
  for (let i = 0; i < 3; i++)
    edges.push(
      (
        await request(
          deps,
          a.token,
          "POST",
          candidate(ids[i]!.toUpperCase(), ids[i + 1]!.toUpperCase()),
          201,
        )
      ).data,
    );
  check(
    edges.every((edge) => edge.createdBy === a.id),
    "Dependency creator must be verified actor",
  );
  const seen: string[] = [];
  let cursor: string | null = null;
  do {
    const page: {
      data: Row[];
      pagination: { limit: number; nextCursor: string | null };
    } = await request<Row[]>(
      `${deps}?limit=1${cursor ? `&cursor=${cursor}` : ""}`,
      a.token,
    );
    seen.push(...page.data.map((row) => row.id));
    cursor = page.pagination.nextCursor;
  } while (cursor && seen.length < 10);
  check(
    seen.length === 3 &&
      new Set(seen).size === 3 &&
      JSON.stringify(seen) === JSON.stringify([...seen].sort()),
    "Deterministic dependency pagination failed",
  );
  await request(
    deps,
    a.token,
    "POST",
    candidate(ids[0]!, ids[0]!),
    409,
    "DEPENDENCY_SELF",
  );
  await request(
    deps,
    a.token,
    "POST",
    candidate(ids[0]!, ids[1]!),
    409,
    "DEPENDENCY_EXISTS",
  );
  await request(
    deps,
    a.token,
    "POST",
    candidate(ids[3]!, ids[0]!),
    409,
    "DEPENDENCY_CYCLE",
  );
  for (const pair of [
    candidate(ids[0]!, otherTask.id),
    candidate(foreignNodes[0]!.id, ids[0]!),
    candidate(randomUUID(), ids[0]!),
    candidate(foreignNodes[0]!.id, foreignNodes[0]!.id),
  ])
    await request(deps, a.token, "POST", pair, 404, "NOT_FOUND");
  await request(
    `${deps}/${foreignEdge.id}`,
    a.token,
    "DELETE",
    undefined,
    404,
    "NOT_FOUND",
  );
  await request(
    `${op}/dependencies/${edges[0]!.id}`,
    a.token,
    "DELETE",
    undefined,
    404,
    "NOT_FOUND",
  );
  await request(`${op}/dependencies`, a.token);
  for (const [path, method, body] of [
    [deps, "GET"],
    [risks, "GET"],
    [deps, "POST", candidate(ids[1]!, ids[3]!)],
    [`${deps}/${edges[0]!.id}`, "DELETE"],
  ] as const)
    await request(path, b.token, method, body, 404, "NOT_FOUND");
  for (const projectPath of [`${w}/projects/${pb}`, `${bw}/projects/${pa}`]) {
    for (const [suffix, method, body] of [
      ["dependencies", "GET"],
      ["risks", "GET"],
      ["dependencies", "POST", candidate(ids[1]!, ids[3]!)],
      [`dependencies/${edges[0]!.id}`, "DELETE"],
    ] as const)
      await request(
        `${projectPath}/${suffix}`,
        a.token,
        method,
        body,
        404,
        "NOT_FOUND",
      );
  }
  for (const path of [deps, risks]) {
    await request(path, undefined, "GET", undefined, 401, "UNAUTHENTICATED");
    await request(path, "invalid", "GET", undefined, 401, "UNAUTHENTICATED");
  }
  await request(
    deps,
    a.token,
    "POST",
    { ...candidate(ids[0]!, ids[2]!), createdBy: b.id },
    400,
    "INVALID_REQUEST",
  );
  await request(
    deps,
    a.token,
    "POST",
    { prerequisiteTaskId: "bad", dependentTaskId: ids[0] },
    400,
    "INVALID_REQUEST",
  );
  for (const query of [
    "limit=51",
    "limit=1&limit=2",
    "cursor=bad",
    "projectId=forged",
  ])
    await request(
      `${deps}?${query}`,
      a.token,
      "GET",
      undefined,
      400,
      "INVALID_REQUEST",
    );
  await request(
    `${risks}?asOf=2026-01-01T00:00:00Z`,
    a.token,
    "GET",
    undefined,
    400,
    "INVALID_REQUEST",
  );
  const target = (i: number) => `${p}/tasks/${ids[i]!}`;
  const before = (await request(target(1), a.token)).data;
  await request(
    target(1),
    a.token,
    "PATCH",
    { status: "done", title: "Rejected mutation" },
    409,
    "PREREQUISITE_INCOMPLETE",
  );
  check(
    JSON.stringify((await request(target(1), a.token)).data) ===
      JSON.stringify(before),
    "Rejected completion changed task data",
  );
  const completedA = (
    await request(target(0), a.token, "PATCH", { status: "done" })
  ).data;
  const completedB = (
    await request(target(1), a.token, "PATCH", { status: "done" })
  ).data;
  check(
    completedA.completedAt && completedB.completedAt,
    "Allowed completion timestamp missing",
  );
  check(
    (await request(target(1), a.token, "PATCH", { status: "done" })).data
      .completedAt === completedB.completedAt,
    "Repeated done reset completion",
  );
  await request(
    target(0),
    a.token,
    "PATCH",
    { status: "in_progress" },
    409,
    "DEPENDENT_COMPLETED",
  );
  const incomplete = (
    await request(
      `${p}/tasks`,
      a.token,
      "POST",
      { title: "Incomplete standalone prerequisite" },
      201,
    )
  ).data;
  await request(
    deps,
    a.token,
    "POST",
    candidate(incomplete.id, ids[1]!),
    409,
    "PREREQUISITE_INCOMPLETE",
  );
  const done = (
    await request(
      `${p}/tasks`,
      a.token,
      "POST",
      {
        title: "Completed historical work",
        status: "done",
        dueAt: "2020-01-01T00:00:00Z",
      },
      201,
    )
  ).data;
  const completeEdge = (
    await request(deps, a.token, "POST", candidate(ids[0]!, done.id), 201)
  ).data;
  await request(`${deps}/${completeEdge.id}`, a.token, "DELETE");
  await request(
    `${deps}/${completeEdge.id}`,
    a.token,
    "DELETE",
    undefined,
    404,
    "NOT_FOUND",
  );
  check(
    (await request(target(1), a.token, "PATCH", { status: "in_progress" })).data
      .completedAt === null,
    "Dependent reopening failed",
  );
  const overdue = new Date(Date.now() - 3600000).toISOString();
  check(
    (
      await request(target(0), a.token, "PATCH", {
        status: "blocked",
        dueAt: overdue,
      })
    ).data.completedAt === null,
    "Prerequisite reopening failed",
  );
  const result = (await request<Risk>(risks, a.token)).data;
  check(
    JSON.stringify(result.overdueTaskIds) === JSON.stringify([ids[0]]),
    "Incorrect overdue tasks",
  );
  check(
    result.blockedTasks.length === 3 && result.downstreamImpact.length === 3,
    "Incorrect blocker/impact counts",
  );
  check(
    result.downstreamImpact.some(
      (impact) =>
        impact.sourceTaskId === ids[0] &&
        impact.affectedTaskId === ids[3] &&
        JSON.stringify(impact.pathTaskIds) === JSON.stringify(ids),
    ),
    "Four-task evidence path missing",
  );
  check(
    result.riskSources[0]?.reasons.join(",") === "overdue,manual_blocked",
    "Risk reasons missing",
  );
  const dbTasks = await db
    .select()
    .from(tasks)
    .where(and(eq(tasks.workspaceId, wa), eq(tasks.projectId, pa)));
  check(
    dbTasks.find((task) => task.id === ids[1])?.status === "in_progress",
    "Risk read changed manual task status",
  );
  const invitation = (
    await request(`${w}/invitations`, a.token, "POST", { role: "viewer" }, 201)
  ).data;
  await request("/api/invitations/accept", b.token, "POST", {
    token: invitation.token,
  });
  await request(deps, b.token);
  const viewerRisk = (await request<Risk>(risks, b.token)).data;
  check(
    JSON.stringify(viewerRisk.downstreamImpact) ===
      JSON.stringify(result.downstreamImpact),
    "Viewer got inconsistent graph evidence",
  );
  await request(
    deps,
    b.token,
    "POST",
    candidate(done.id, ids[0]!),
    403,
    "FORBIDDEN",
  );
  await request(
    `${deps}/${edges[0]!.id}`,
    b.token,
    "DELETE",
    undefined,
    403,
    "FORBIDDEN",
  );
  await request(
    target(0),
    b.token,
    "PATCH",
    { status: "done" },
    403,
    "FORBIDDEN",
  );
  await request(`${w}/members/${b.id}`, a.token, "PATCH", { role: "member" });
  const memberEdge = (
    await request(deps, b.token, "POST", candidate(done.id, ids[0]!), 201)
  ).data;
  check(memberEdge.createdBy === b.id, "Member creator attribution failed");
  await request(`${deps}/${memberEdge.id}`, b.token, "DELETE");
  await request(target(2), b.token, "PATCH", {
    priority: "high",
    assigneeId: b.id,
  });
  await request(
    `${target(2)}/comments`,
    b.token,
    "POST",
    { body: "Phase 4 regression comment" },
    201,
  );
  // Real SSR-cookie sign-in, same-origin successful mutation and cross-origin rejection.
  const fixture = JSON.parse(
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
            for (const c of values) cookies.set(c.name, c.value);
          },
        },
        global: {
          fetch: (input, init) =>
            fetch(input, { ...init, signal: AbortSignal.timeout(15000) }),
        },
      },
    );
  const signed = await cookieClient.auth.signInWithPassword(fixture.users[0]);
  check(!signed.error, "Cookie sign-in failed");
  async function cookieRequest(
    path: string,
    method: string,
    body: object | undefined,
    origin: string,
    status: number,
  ) {
    const response = await fetch(new URL(path, base), {
      method,
      headers: {
        Cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join("; "),
        Origin: origin,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(15000),
    });
    httpRequests++;
    const data = (await response.json()) as {
      data: Row;
      error?: { code: string };
    };
    check(response.status === status, "Cookie graph status mismatch");
    check(
      response.headers.get("cache-control") === "private, no-store",
      "Cookie cache guard failed",
    );
    if (status === 403)
      check(data.error?.code === "FORBIDDEN", "Cookie CSRF error mismatch");
    return data;
  }
  await cookieRequest(
    deps,
    "POST",
    candidate(done.id, ids[0]!),
    "https://unrelated.example",
    403,
  );
  const cookieEdge = (
    await cookieRequest(
      deps,
      "POST",
      candidate(done.id, ids[0]!),
      base.origin,
      201,
    )
  ).data;
  await cookieRequest(
    `${deps}/${cookieEdge.id}`,
    "DELETE",
    undefined,
    "https://unrelated.example",
    403,
  );
  await cookieRequest(
    `${deps}/${cookieEdge.id}`,
    "DELETE",
    undefined,
    base.origin,
    200,
  );
  for (const token of [undefined, a.token, b.token])
    for (const method of ["GET", "POST", "PATCH", "DELETE"]) {
      const dataBody =
        method === "POST"
          ? {
              workspace_id: wa,
              project_id: pa,
              prerequisite_task_id: done.id,
              dependent_task_id: ids[0],
              created_by: a.id,
            }
          : method === "PATCH"
            ? { created_by: b.id }
            : undefined;
      const response = await fetch(
        new URL(
          `/rest/v1/task_dependencies?workspace_id=eq.${wa}`,
          process.env.NEXT_PUBLIC_SUPABASE_URL!,
        ),
        {
          method,
          headers: {
            apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(dataBody ? { "Content-Type": "application/json" } : {}),
          },
          ...(dataBody ? { body: JSON.stringify(dataBody) } : {}),
          signal: AbortSignal.timeout(15000),
        },
      );
      dataApiRequests++;
      const data = (await response.json()) as { code?: string };
      check(
        [401, 403].includes(response.status) && data.code === "42501",
        "Data API dependency access must be denied",
      );
    }
  const dbEdges = await db
    .select()
    .from(taskDependencies)
    .where(
      and(
        eq(taskDependencies.workspaceId, wa),
        eq(taskDependencies.projectId, pa),
      ),
    );
  check(
    dbEdges.length === 3 && dbEdges.every((e) => e.createdBy === a.id),
    "Persisted chain differs from API graph",
  );
  const added = await db
    .select()
    .from(auditEvents)
    .where(
      and(
        eq(auditEvents.workspaceId, wa),
        eq(auditEvents.action, "task.dependency_added"),
      ),
    );
  const removed = await db
    .select()
    .from(auditEvents)
    .where(
      and(
        eq(auditEvents.workspaceId, wa),
        eq(auditEvents.action, "task.dependency_removed"),
      ),
    );
  check(
    added.length === 6 && removed.length === 3,
    "Rejected graph mutations created partial/success audits",
  );
  check(
    added.every(
      (e) =>
        e.metadata.projectId === pa &&
        e.metadata.prerequisiteTaskId &&
        e.metadata.dependentTaskId,
    ),
    "Audit graph evidence missing",
  );
  check(
    !JSON.stringify([...added, ...removed]).includes(invitation.token),
    "Invitation token leaked into audit",
  );
  const publicAudits = (
    await request<Row[]>(`${w}/audit-events?limit=50`, a.token)
  ).data;
  check(
    publicAudits.some((e) => e.action === "task.dependency_added") &&
      publicAudits.some((e) => e.action === "task.dependency_removed"),
    "Graph audit events missing from authorized retrieval",
  );
  await request(`${w}/members/${b.id}`, a.token, "DELETE");
  check(
    (await request(target(2), a.token)).data.assigneeId === null,
    "Membership cleanup regressed",
  );
  await request(risks, b.token, "GET", undefined, 404, "NOT_FOUND");
  await request(deps, b.token, "GET", undefined, 404, "NOT_FOUND");
  // Deleting a prerequisite removes outgoing edges, not unrelated projects or history.
  await request(target(1), a.token, "DELETE");
  const taskDeletion = (
    await db
      .select()
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.entityId, ids[1]!),
          eq(auditEvents.action, "task.deleted"),
        ),
      )
  )[0];
  check(
    taskDeletion?.metadata.dependenciesDeleted === 2,
    "Task cascade audit count missing",
  );
  check(
    (await request<Row[]>(deps, a.token)).data.length === 1,
    "Task deletion left incoming/outgoing edges",
  );
  await request(target(2), a.token, "PATCH", { status: "done" });
  check(
    (await request<Risk>(risks, a.token)).data.downstreamImpact.length === 0,
    "Deleted prerequisite left phantom risk path",
  );
  await request(`${op}/tasks/${otherTask.id}`, a.token);
  await request(`${bp}/dependencies`, b.token);
  await request(p, a.token, "DELETE");
  const projectDeletion = (
    await db
      .select()
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.entityId, pa),
          eq(auditEvents.action, "project.deleted"),
        ),
      )
  )[0];
  check(
    projectDeletion?.metadata.dependenciesDeleted === 1,
    "Project cascade audit count missing",
  );
  check(
    (
      await db
        .select()
        .from(taskDependencies)
        .where(eq(taskDependencies.projectId, pa))
    ).length === 0,
    "Project deletion left edges",
  );
  await request(deps, a.token, "GET", undefined, 404, "NOT_FOUND");
  await request(risks, a.token, "GET", undefined, 404, "NOT_FOUND");
  check(
    (await db.select().from(auditEvents).where(eq(auditEvents.workspaceId, wa)))
      .length > added.length,
    "Project deletion removed audit history",
  );
  // Retain B's labeled graph under workspace soft deletion, deny all four operations.
  await request(bw, b.token, "DELETE");
  for (const [path, method, body] of [
    [`${bp}/dependencies`, "GET"],
    [`${bp}/risks`, "GET"],
    [
      `${bp}/dependencies`,
      "POST",
      candidate(foreignNodes[1]!.id, foreignNodes[0]!.id),
    ],
    [`${bp}/dependencies/${foreignEdge.id}`, "DELETE"],
  ] as const)
    await request(path, b.token, method, body, 404, "NOT_FOUND");
  check(
    (
      await db
        .select()
        .from(taskDependencies)
        .where(eq(taskDependencies.id, foreignEdge.id))
    ).length === 1,
    "Soft deletion removed retained edge",
  );
  await request(w, a.token, "DELETE");
  const ownerRows = await db.execute(
    sql`select w.id from public.workspaces w join public.workspace_memberships m on m.workspace_id=w.id and m.user_id=w.created_by and m.role='owner' where w.id in (${wa},${wb})`,
  );
  check(ownerRows.rows.length === 2, "Workspace ownership regressed");
  check(
    (await db.select().from(workspaces).where(eq(workspaces.id, wa)))[0]
      ?.deletedAt,
    "Synthetic A workspace not deactivated",
  );
  check(
    (await db.select().from(projects).where(eq(projects.id, pb))).length === 1,
    "Unrelated synthetic B project was deleted",
  );
  const output = {
    passed: true,
    verifiedAt: new Date().toISOString(),
    httpRequests,
    dataApiRequests,
    syntheticUsersReused: 2,
    productionHttp: true,
    graphAndStatusInvariants: true,
    tenantIsolation: true,
    defaultDenyDataApi: true,
    atomicAudits: true,
    deletionVerified: true,
    riskExample: result,
    taskLabels: Object.fromEntries(
      nodes.map((node, i) => [
        node.id,
        ["Backend API", "Frontend Integration", "QA", "Launch"][i],
      ]),
    ),
  };
  await writeFile(
    ".local/phase4-live-result.json",
    JSON.stringify(output, null, 2) + "\n",
    { mode: 0o600 },
  );
  console.log(
    `PASS Phase 4: ${httpRequests} actual HTTP checks, ${dataApiRequests} independent Data API denials, scoped SQL evidence; two existing users authenticated without Admin key. Result-only evidence saved locally.`,
  );
}
main().catch((error) => {
  console.error(
    error instanceof LiveCheckError
      ? error.message
      : "Phase 4 live verification failed; inspect local configuration or assertion. No credential/driver details emitted.",
  );
  process.exitCode = 1;
});
