import nextEnv from "@next/env";
import { randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { createServerClient } from "@supabase/ssr";
import { and, eq } from "drizzle-orm";
import { getDatabase } from "../src/lib/db/client";
import {
  auditEvents,
  tasks,
  taskComments,
  workspaces,
} from "../src/lib/db/schema";
import { loadTestEnvironment } from "./lib/test-env";
import { liveIdentities } from "./lib/live-identities";

nextEnv.loadEnvConfig(process.cwd(), true, { info() {}, error() {} });
loadTestEnvironment(); // Whitelist excludes the Auth Admin credential.
class LiveCheckError extends Error {}
function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new LiveCheckError(message);
}
type Row = {
  id: string;
  workspaceId: string;
  projectId: string;
  taskId: string;
  createdBy: string;
  authorId: string;
  name: string;
  title: string;
  status: string;
  priority: string;
  description: string | null;
  assigneeId: string | null;
  dueAt: string | null;
  completedAt: string | null;
  token: string;
  action: string;
  entityId: string;
  metadata: Record<string, unknown>;
};

async function main() {
  const base = new URL(process.env.TEST_BASE_URL ?? "http://127.0.0.1:3000");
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
      `HTTP status mismatch for ${method} ${path}: expected ${status}, received ${response.status}`,
    );
    if (code) check(result.error?.code === code, "Safe error code mismatch");
    check(
      response.headers.get("cache-control") === "private, no-store",
      "Private no-store response required",
    );
    return result;
  }
  const root = "/api/workspaces";
  const sharedId = (
    await request(
      root,
      a.token,
      "POST",
      { name: `Phase 3 live synthetic ${randomUUID().slice(0, 8)}` },
      201,
    )
  ).data.id;
  const w = `${root}/${sharedId}`,
    p = `${w}/projects`;
  const privateIds: string[] = [];
  for (const [index, identity] of identities.entries()) {
    const name = `Phase 3 private verification ${index === 0 ? "A" : "B"}`;
    const list = (await request<Row[]>(`${root}?limit=50`, identity.token))
      .data;
    privateIds.push(
      list.find((row) => row.name === name)?.id ??
        (await request(root, identity.token, "POST", { name }, 201)).data.id,
    );
  }
  const privateProjects: Row[] = [];
  const privateTasks: Row[] = [];
  for (const [index, identity] of identities.entries()) {
    const path = `${root}/${privateIds[index]}/projects`;
    const project = (
      await request(
        path,
        identity.token,
        "POST",
        { name: "Phase 3 private synthetic project" },
        201,
      )
    ).data;
    privateProjects.push(project);
    privateTasks.push(
      (
        await request(
          `${path}/${project.id}/tasks`,
          identity.token,
          "POST",
          { title: "Phase 3 private task", assigneeId: identity.id },
          201,
        )
      ).data,
    );
  }
  const project = (
    await request(
      p,
      a.token,
      "POST",
      {
        name: "Phase 3 launch",
        description: "x".repeat(4000),
        status: "planned",
      },
      201,
    )
  ).data;
  check(
    project.createdBy === a.id && project.workspaceId === sharedId,
    "Project creator/scope attribution failed",
  );
  const projectPath = `${p}/${project.id}`,
    taskPath = `${projectPath}/tasks`;
  const otherProject = (
    await request(
      p,
      a.token,
      "POST",
      { name: "Phase 3 cascade project", status: "active" },
      201,
    )
  ).data;
  await request(
    taskPath,
    a.token,
    "POST",
    { title: "Reject foreign assignee", assigneeId: b.id },
    422,
    "INVALID_ASSIGNEE",
  );
  await request(
    taskPath,
    a.token,
    "POST",
    { title: "Reject unknown assignee", assigneeId: randomUUID() },
    422,
    "INVALID_ASSIGNEE",
  );
  const invitation = (
    await request(`${w}/invitations`, a.token, "POST", { role: "viewer" }, 201)
  ).data;
  await request("/api/invitations/accept", b.token, "POST", {
    token: invitation.token,
  });
  const task = (
    await request(
      taskPath,
      a.token,
      "POST",
      {
        title: "Phase 3 authentication",
        description: "retain description",
        status: "todo",
        priority: "high",
        assigneeId: b.id,
        dueAt: "2026-12-15T17:30:00+05:30",
      },
      201,
    )
  ).data;
  check(
    task.createdBy === a.id &&
      task.assigneeId === b.id &&
      task.dueAt === "2026-12-15T12:00:00.000Z",
    "Task identity, assignment or ISO instant failed",
  );
  const target = `${taskPath}/${task.id}`,
    comments = `${target}/comments`;
  for (const [method, path, body] of [
    ["POST", p, { name: "Denied" }],
    ["PATCH", projectPath, { name: "Denied" }],
    ["DELETE", projectPath],
    ["POST", taskPath, { title: "Denied" }],
    ["PATCH", target, { title: "Denied" }],
    ["DELETE", target],
    ["POST", comments, { body: "Denied" }],
    ["GET", `${w}/audit-events`],
  ] as const)
    await request(path, b.token, method, body, 403, "FORBIDDEN");
  for (const path of [p, projectPath, taskPath, target, comments])
    await request(path, b.token);
  for (const path of [
    p,
    projectPath,
    taskPath,
    target,
    comments,
    `${w}/audit-events`,
  ])
    await request(path, undefined, "GET", undefined, 401, "UNAUTHENTICATED");
  await request(
    target,
    "invalid-test-token",
    "GET",
    undefined,
    401,
    "UNAUTHENTICATED",
  );
  if (process.env.TEST_EXPIRED_ACCESS_TOKEN)
    await request(
      target,
      process.env.TEST_EXPIRED_ACCESS_TOKEN,
      "GET",
      undefined,
      401,
      "UNAUTHENTICATED",
    );

  // Input/query tampering: no creator, author, status/tenant or body bypass.
  for (const [path, method, body] of [
    [p, "POST", { name: "P", createdBy: b.id }],
    [p, "POST", { name: "P", status: "done" }],
    [p, "POST", { name: String.fromCharCode(0) }],
    [taskPath, "POST", { title: "T", workspaceId: sharedId }],
    [target, "PATCH", { status: "invalid" }],
    [target, "PATCH", { dueAt: "2026-02-30T00:00:00Z" }],
    [target, "PATCH", {}],
    [comments, "POST", { body: "Comment", authorId: b.id }],
    [comments, "POST", { body: " " }],
    [comments, "POST", { body: String.fromCharCode(0) }],
  ] as const)
    await request(path, a.token, method, body, 400, "INVALID_REQUEST");
  for (const path of [
    `${p}?status=invalid`,
    `${taskPath}?priority=invalid`,
    `${taskPath}?assigneeId=bad`,
    `${taskPath}?limit=1&limit=2`,
    `${comments}?cursor=bad`,
    `${w}/audit-events?limit=51`,
  ])
    await request(path, a.token, "GET", undefined, 400, "INVALID_REQUEST");
  await request(
    `${root}/bad/projects`,
    a.token,
    "GET",
    undefined,
    400,
    "INVALID_REQUEST",
  );

  // Member writes and lifecycle/omission/null behavior through actual HTTP.
  await request(`${w}/members/${b.id}`, a.token, "PATCH", { role: "member" });
  const memberProject = (
    await request(p, b.token, "POST", { name: "Phase 3 member project" }, 201)
  ).data;
  check(memberProject.createdBy === b.id, "Member project creator mismatch");
  const renamed = (
    await request(projectPath, b.token, "PATCH", { name: "Phase 3 renamed" })
  ).data;
  check(
    renamed.description === project.description && renamed.status === "planned",
    "Project partial patch reset omitted fields",
  );
  await request(projectPath, b.token, "PATCH", {
    description: null,
    status: "active",
  });
  const memberTask = (
    await request(
      taskPath,
      b.token,
      "POST",
      { title: "Phase 3 member task", status: "blocked", priority: "low" },
      201,
    )
  ).data;
  check(memberTask.createdBy === b.id, "Member task creator mismatch");
  await request(target, b.token, "PATCH", { status: "in_progress" });
  const done = (await request(target, b.token, "PATCH", { status: "done" }))
    .data;
  check(done.completedAt !== null, "Completion timestamp not recorded");
  const edited = (
    await request(target, b.token, "PATCH", {
      title: "Phase 3 edited",
      status: "done",
      priority: "urgent",
    })
  ).data;
  check(
    edited.completedAt === done.completedAt &&
      edited.description === "retain description" &&
      edited.assigneeId === b.id &&
      edited.dueAt === task.dueAt,
    "Completed timestamp or partial patch semantics failed",
  );
  const reopened = (
    await request(target, b.token, "PATCH", {
      status: "blocked",
      description: null,
      dueAt: null,
      assigneeId: null,
    })
  ).data;
  check(
    reopened.completedAt === null &&
      reopened.description === null &&
      reopened.dueAt === null &&
      reopened.assigneeId === null,
    "Reopen/null clearing failed",
  );
  await request(target, b.token, "PATCH", { status: "done", assigneeId: b.id });
  await request(
    comments,
    a.token,
    "POST",
    { body: "Phase 3 owner comment" },
    201,
  );
  const memberComment = (
    await request(
      comments,
      b.token,
      "POST",
      { body: "Phase 3 member comment" },
      201,
    )
  ).data;
  check(
    memberComment.authorId === b.id &&
      memberComment.taskId === task.id &&
      memberComment.projectId === project.id,
    "Comment attribution/scope failed",
  );

  const filtered = (
    await request<Row[]>(
      `${taskPath}?status=done&priority=urgent&assigneeId=${b.id}`,
      b.token,
    )
  ).data;
  check(
    filtered.length === 1 && filtered[0]!.id === task.id,
    "Combined task filters failed",
  );
  check(
    (
      await request<Row[]>(`${taskPath}?assigneeId=unassigned`, b.token)
    ).data.some((row) => row.id === memberTask.id),
    "Unassigned filter failed",
  );
  check(
    (await request<Row[]>(`${p}?status=active`, b.token)).data.every(
      (row) => row.status === "active",
    ),
    "Project status filter failed",
  );
  for (const [path, count] of [
    [taskPath, 2],
    [comments, 2],
  ] as const) {
    let cursor: string | null = null;
    const seen = new Set<string>();
    let records = 0;
    do {
      const page: {
        data: Row[];
        pagination: { limit: number; nextCursor: string | null };
      } = await request<Row[]>(
        `${path}?limit=1${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`,
        b.token,
      );
      for (const row of page.data) {
        records++;
        check(!seen.has(row.id), "Pagination returned duplicate records");
        seen.add(row.id);
      }
      cursor = page.pagination.nextCursor;
      check(records <= 10, "Pagination failed to terminate");
    } while (cursor);
    check(records === count, "Pagination skipped records");
  }

  // B cannot discover A-only resources; even A's own role in shared cannot bind
  // private/other-project IDs under that shared prefix.
  const privateA = `${root}/${privateIds[0]}/projects`,
    privateAP = `${privateA}/${privateProjects[0]!.id}`,
    privateAT = `${privateAP}/tasks/${privateTasks[0]!.id}`;
  for (const [method, path, body] of [
    ["GET", privateA],
    ["POST", privateA, { name: "No" }],
    ["GET", privateAP],
    ["PATCH", privateAP, { name: "No" }],
    ["DELETE", privateAP],
    ["GET", `${privateAP}/tasks`],
    ["POST", `${privateAP}/tasks`, { title: "No" }],
    ["GET", privateAT],
    ["PATCH", privateAT, { title: "No" }],
    ["DELETE", privateAT],
    ["GET", `${privateAT}/comments`],
    ["POST", `${privateAT}/comments`, { body: "No" }],
    ["GET", `${root}/${privateIds[0]}/audit-events`],
  ] as const)
    await request(path, b.token, method, body, 404, "NOT_FOUND");
  const mismatched = `${p}/${otherProject.id}/tasks/${task.id}`;
  for (const [method, path, body] of [
    ["GET", `${p}/${privateProjects[0]!.id}`],
    ["PATCH", `${p}/${privateProjects[0]!.id}`, { name: "No" }],
    ["DELETE", `${p}/${privateProjects[0]!.id}`],
    ["GET", mismatched],
    ["PATCH", mismatched, { title: "No" }],
    ["DELETE", mismatched],
    ["GET", `${mismatched}/comments`],
    ["POST", `${mismatched}/comments`, { body: "No" }],
  ] as const)
    await request(path, a.token, method, body, 404, "NOT_FOUND");
  check(
    !(await request<Row[]>(p, b.token)).data.some(
      (row) => row.id === privateProjects[0]!.id,
    ),
    "Project list leaked another tenant",
  );
  await request(projectPath, b.token, "DELETE", undefined, 403, "FORBIDDEN");
  await request(`${taskPath}/${memberTask.id}`, b.token, "DELETE");
  await request(
    `${taskPath}/${memberTask.id}`,
    b.token,
    "GET",
    undefined,
    404,
    "NOT_FOUND",
  );

  // Admin deletion retains audit and cascades only the requested project.
  await request(`${w}/members/${b.id}`, a.token, "PATCH", { role: "admin" });
  const cascadePath = `${p}/${otherProject.id}`;
  const cascadeTask = (
    await request(
      `${cascadePath}/tasks`,
      b.token,
      "POST",
      { title: "Phase 3 cascade task" },
      201,
    )
  ).data;
  await request(
    `${cascadePath}/tasks/${cascadeTask.id}/comments`,
    b.token,
    "POST",
    { body: "Phase 3 cascade comment" },
    201,
  );
  await request(cascadePath, b.token, "DELETE");
  check(
    (await db.select().from(tasks).where(eq(tasks.projectId, otherProject.id)))
      .length === 0 &&
      (
        await db
          .select()
          .from(taskComments)
          .where(eq(taskComments.projectId, otherProject.id))
      ).length === 0,
    "Project cascade left orphan data",
  );
  await request(projectPath, b.token);
  const auditList = (
    await request<Row[]>(`${w}/audit-events?limit=50`, b.token)
  ).data;
  for (const action of [
    "workspace.created",
    "invitation.redeemed",
    "project.created",
    "project.updated",
    "project.deleted",
    "task.created",
    "task.updated",
    "task.status_changed",
    "task.assigned",
    "task.deleted",
    "task.comment_created",
  ])
    check(
      auditList.some((event) => event.action === action),
      `Required audit action missing: ${action}`,
    );
  check(
    !JSON.stringify(auditList).includes(invitation.token) &&
      !JSON.stringify(auditList).includes("retain description") &&
      !JSON.stringify(auditList).includes("Phase 3 member comment"),
    "Audit returned token or complete content body",
  );
  const firstAudit = await request<Row[]>(`${w}/audit-events?limit=1`, a.token);
  check(firstAudit.pagination.nextCursor, "Audit cursor missing");
  const secondAudit = await request<Row[]>(
    `${w}/audit-events?limit=1&cursor=${encodeURIComponent(firstAudit.pagination.nextCursor)}`,
    a.token,
  );
  check(
    secondAudit.data[0]!.id !== firstAudit.data[0]!.id,
    "Audit cursor repeated a record",
  );

  // Actual cookie creation/deletion plus cross-origin denials on new routes.
  const fixture = JSON.parse(
    await readFile(".local/auth-test-users.json", "utf8"),
  ) as { users: [{ email: string; password: string }] };
  const jar = new Map<string, string>();
  const client = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => [...jar].map(([name, value]) => ({ name, value })),
        setAll: (values) =>
          values.forEach(({ name, value }) => jar.set(name, value)),
      },
    },
  );
  check(
    !(await client.auth.signInWithPassword(fixture.users[0])).error,
    "Cookie sign-in failed",
  );
  const cookie = [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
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
        Cookie: cookie,
        Origin: origin,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(15000),
    });
    httpRequests++;
    check(response.status === status, `Cookie ${method} status mismatch`);
    return (await response.json()) as { data: Row };
  }
  const cookieTask = (
    await cookieRequest(
      taskPath,
      "POST",
      { title: "Phase 3 cookie task" },
      base.origin,
      201,
    )
  ).data;
  await cookieRequest(
    `${taskPath}/${cookieTask.id}`,
    "PATCH",
    { priority: "high" },
    base.origin,
    200,
  );
  for (const [method, path, body] of [
    ["POST", comments, { body: "No" }],
    ["PATCH", target, { title: "No" }],
    ["DELETE", target],
  ] as const)
    await cookieRequest(path, method, body, "https://unrelated.example", 403);
  await cookieRequest(
    `${taskPath}/${cookieTask.id}`,
    "DELETE",
    undefined,
    base.origin,
    200,
  );

  for (const token of [undefined, a.token, b.token])
    for (const table of ["projects", "tasks", "task_comments"])
      for (const method of ["GET", "PATCH"]) {
        const response = await fetch(
          new URL(
            `/rest/v1/${table}?workspace_id=eq.${sharedId}&select=*`,
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
          ),
          {
            method,
            headers: {
              apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
              "Content-Type": "application/json",
            },
            ...(method === "PATCH" ? { body: "{}" } : {}),
            signal: AbortSignal.timeout(15000),
          },
        );
        dataApiRequests++;
        check(
          [401, 403, 404].includes(response.status),
          "Data API must deny new table access",
        );
      }
  await request(`${w}/members/${b.id}`, a.token, "DELETE");
  const unassigned = (await request(target, a.token)).data;
  check(
    unassigned.assigneeId === null &&
      unassigned.status === "done" &&
      unassigned.completedAt !== null,
    "Member removal broke task attribution/lifecycle",
  );
  const privateBTask = await request(
    `${root}/${privateIds[1]}/projects/${privateProjects[1]!.id}/tasks/${privateTasks[1]!.id}`,
    b.token,
  );
  check(
    privateBTask.data.assigneeId === b.id,
    "Member removal affected another workspace",
  );
  await request(
    target,
    a.token,
    "PATCH",
    { assigneeId: b.id },
    422,
    "INVALID_ASSIGNEE",
  );
  await request(target, b.token, "GET", undefined, 404, "NOT_FOUND");
  const cleanupAudit = (
    await request<Row[]>(`${w}/audit-events?limit=50`, a.token)
  ).data;
  check(
    cleanupAudit.some(
      (event) =>
        event.action === "task.assigned" &&
        event.entityId === task.id &&
        event.metadata.reason === "membership_removed",
    ),
    "Unassignment audit missing",
  );
  check(
    (
      await db
        .select()
        .from(auditEvents)
        .where(
          and(
            eq(auditEvents.workspaceId, sharedId),
            eq(auditEvents.action, "project.deleted"),
          ),
        )
    ).length === 1,
    "Project deletion audit missing",
  );
  await request(w, a.token, "DELETE");
  for (const [method, path, body] of [
    ["GET", p],
    ["POST", p, { name: "No" }],
    ["GET", projectPath],
    ["PATCH", projectPath, { name: "No" }],
    ["DELETE", projectPath],
    ["GET", taskPath],
    ["POST", taskPath, { title: "No" }],
    ["GET", target],
    ["PATCH", target, { title: "No" }],
    ["DELETE", target],
    ["GET", comments],
    ["POST", comments, { body: "No" }],
    ["GET", `${w}/audit-events`],
  ] as const)
    await request(path, a.token, method, body, 404, "NOT_FOUND");
  check(
    (await db.select().from(workspaces).where(eq(workspaces.id, sharedId)))[0]!
      .deletedAt,
    "Workspace was not soft-deleted",
  );
  check(
    (await db.select().from(tasks).where(eq(tasks.id, task.id))).length === 1 &&
      (
        await db
          .select()
          .from(taskComments)
          .where(eq(taskComments.taskId, task.id))
      ).length === 2,
    "Workspace deactivation removed retained domain data",
  );
  // Only generated project IDs from this invocation are deleted; private workspaces
  // and all workspace audit history remain, and no real user is changed.
  for (const [index, identity] of identities.entries())
    await request(
      `${root}/${privateIds[index]}/projects/${privateProjects[index]!.id}`,
      identity.token,
      "DELETE",
    );
  const result = {
    passed: true,
    testedAt: new Date().toISOString(),
    authenticatedUsers: 2,
    httpRequests,
    dataApiRequests,
    projectTaskCommentCrud: true,
    lifecycleNullableFields: true,
    assignmentCleanup: true,
    filtersPagination: true,
    viewerMemberAdminRoles: true,
    allNestedTenantSurfacesDenied: true,
    safeAuditRetrieval: true,
    cookieCsrf: true,
    workspaceSoftDeletion: true,
    sqlIntegrityVerified: true,
  };
  await writeFile(".local/phase3-live-result.json", JSON.stringify(result), {
    mode: 0o600,
  });
  console.log(JSON.stringify(result));
  console.log(
    "PASS: real Phase 3 project/task/comment/audit API walkthrough and SQL verification using the two existing Supabase users; no Auth Admin credential, private-file mutation, unrelated cleanup or paid service.",
  );
}
main().catch((error: unknown) => {
  if (error instanceof LiveCheckError) console.error(error.message);
  console.error(
    "Phase 3 live verification failed. Raw errors, responses and credentials are withheld.",
  );
  process.exitCode = 1;
});
