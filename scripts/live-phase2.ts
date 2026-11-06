import nextEnv from "@next/env";
import { randomUUID } from "node:crypto";
import { createServerClient } from "@supabase/ssr";
import { readFile, writeFile } from "node:fs/promises";
import { eq } from "drizzle-orm";
import { getDatabase } from "../src/lib/db/client";
import {
  auditEvents,
  workspaceInvitations,
  workspaceMemberships,
  workspaces,
} from "../src/lib/db/schema";
import {
  generateInvitationToken,
  hashInvitationToken,
} from "../src/modules/invitations/token";
import { liveIdentities } from "./lib/live-identities";
import { loadTestEnvironment } from "./lib/test-env";

nextEnv.loadEnvConfig(process.cwd(), true, { info() {}, error() {} });
loadTestEnvironment(); // Admin credential is deliberately excluded.
class LiveCheckError extends Error {}
const check = (condition: unknown, message: string): void => {
  if (!condition) throw new LiveCheckError(message);
};
type Row = {
  id: string;
  role: string;
  name: string;
  token: string;
  revokedAt: string | null;
  usesCount: number;
};
type Payload = {
  data: Row & { userId: string };
  error?: { code: string };
  pagination?: { nextCursor: string | null };
};

async function main() {
  const base = new URL(process.env.TEST_BASE_URL ?? "http://127.0.0.1:3000");
  check(
    base.protocol === "http:" &&
      ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname),
    "Localhost test server required",
  );
  const [a, b] = await liveIdentities();
  check(a && b, "Two real fixture identities required");
  const db = getDatabase();
  let requests = 0;
  async function request(
    path: string,
    token: string | undefined,
    method = "GET",
    body?: object,
    expected = 200,
    errorCode?: string,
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
    requests++;
    const payload = (await response.json()) as Payload;
    check(
      response.status === expected,
      `HTTP status check failed for ${method} ${path}`,
    );
    if (errorCode)
      check(payload.error?.code === errorCode, "Safe error-code check failed");
    check(
      response.headers.get("cache-control") === "private, no-store",
      "Private no-store response required",
    );
    return payload;
  }
  const root = "/api/workspaces";
  const invitationPath = "/api/invitations/accept";
  const shared = (
    await request(
      root,
      a!.token,
      "POST",
      { name: `Phase 2 live synthetic ${randomUUID().slice(0, 8)}` },
      201,
    )
  ).data.id;
  const privateIds: string[] = [];
  for (const [index, identity] of [a!, b!].entries()) {
    const name = `Phase 2 private verification ${index === 0 ? "A" : "B"}`;
    const list = (await request(`${root}?limit=50`, identity.token))
      .data as unknown as Row[];
    const existing = list.find(
      (row) => row.name === name && row.role === "owner",
    );
    privateIds.push(
      existing?.id ??
        (await request(root, identity.token, "POST", { name }, 201)).data.id,
    );
  }
  const sharedPath = `${root}/${shared}`;
  await request(
    sharedPath,
    undefined,
    "GET",
    undefined,
    401,
    "UNAUTHENTICATED",
  );
  await request(
    sharedPath,
    "invalid-test-token",
    "GET",
    undefined,
    401,
    "UNAUTHENTICATED",
  );
  await request(
    invitationPath,
    undefined,
    "POST",
    { token: generateInvitationToken().token },
    401,
    "UNAUTHENTICATED",
  );
  await request(
    sharedPath,
    a!.token,
    "PATCH",
    { name: " " },
    400,
    "INVALID_REQUEST",
  );
  await request(
    `${sharedPath}/invitations`,
    a!.token,
    "POST",
    { role: "owner" },
    400,
    "INVALID_REQUEST",
  );
  await request(
    `${sharedPath}/invitations`,
    a!.token,
    "POST",
    { role: "member", expiresInHours: 169 },
    400,
    "INVALID_REQUEST",
  );
  await request(
    invitationPath,
    b!.token,
    "POST",
    { token: "invalid" },
    400,
    "INVALID_REQUEST",
  );
  const first = (
    await request(
      `${sharedPath}/invitations`,
      a!.token,
      "POST",
      { role: "member", expiresInHours: 48 },
      201,
    )
  ).data;
  check(first.token.length === 43, "Secure token length required");
  const listedInvites = await request(
    `${sharedPath}/invitations?limit=1`,
    a!.token,
  );
  check(
    !JSON.stringify(listedInvites).includes(first.token) &&
      !JSON.stringify(listedInvites).includes("tokenHash"),
    "Listing leaked token material",
  );
  const stored = (
    await db
      .select()
      .from(workspaceInvitations)
      .where(eq(workspaceInvitations.id, first.id))
  )[0]!;
  check(
    stored.tokenHash === hashInvitationToken(first.token) &&
      stored.tokenHash !== first.token,
    "Hash-only persistence required",
  );
  check(!("token" in stored), "Database raw token must not exist");
  await request(
    invitationPath,
    b!.token,
    "POST",
    { token: first.token, userId: a!.id },
    400,
    "INVALID_REQUEST",
  );
  const joined = (
    await request(invitationPath, b!.token, "POST", { token: first.token })
  ).data;
  check(
    joined.userId === b!.id && joined.role === "member",
    "Invitation must bind authenticated identity/role",
  );
  await request(
    invitationPath,
    b!.token,
    "POST",
    { token: first.token },
    422,
    "INVITATION_UNAVAILABLE",
  );
  check(
    (await request(sharedPath, b!.token)).data.role === "member",
    "Shared membership missing",
  );
  const members = (await request(`${sharedPath}/members?limit=1`, b!.token))
    .data as unknown as Row[];
  check(members.length === 1, "Bounded member page required");
  const listB = (await request(`${root}?limit=50`, b!.token))
    .data as unknown as Row[];
  check(
    listB.some((r) => r.id === shared) &&
      !listB.some((r) => r.id === privateIds[0]),
    "Tenant-filtered workspace listing failed",
  );

  // Every tenant-scoped HTTP surface: genuine B cannot discover A-only workspace.
  const privatePath = `${root}/${privateIds[0]}`;
  const privateInvite = (
    await request(
      `${privatePath}/invitations`,
      a!.token,
      "POST",
      { role: "viewer" },
      201,
    )
  ).data;
  for (const [method, path, body] of [
    ["GET", privatePath],
    ["PATCH", privatePath, { name: "Denied" }],
    ["DELETE", privatePath],
    ["GET", `${privatePath}/members`],
    ["PATCH", `${privatePath}/members/${a!.id}`, { role: "viewer" }],
    ["DELETE", `${privatePath}/members/${a!.id}`],
    ["GET", `${privatePath}/invitations`],
    ["POST", `${privatePath}/invitations`, { role: "admin" }],
    ["DELETE", `${privatePath}/invitations/${privateInvite.id}`],
  ] as const)
    await request(path, b!.token, method, body, 404, "NOT_FOUND");
  await request(
    `${sharedPath}/invitations/${privateInvite.id}`,
    a!.token,
    "DELETE",
    undefined,
    404,
    "NOT_FOUND",
  );
  await request(
    `${privatePath}/members/${b!.id}`,
    a!.token,
    "PATCH",
    { role: "admin" },
    404,
    "NOT_FOUND",
  );
  await request(
    `${privatePath}/members/${b!.id}`,
    a!.token,
    "DELETE",
    undefined,
    404,
    "NOT_FOUND",
  );

  for (const path of [
    sharedPath,
    `${sharedPath}/members/${a!.id}`,
    `${sharedPath}/invitations`,
  ])
    await request(
      path,
      b!.token,
      path.endsWith("invitations") ? "POST" : "PATCH",
      path.endsWith("invitations")
        ? { role: "admin" }
        : path.includes("members")
          ? { role: "viewer" }
          : { name: "Denied" },
      403,
      "FORBIDDEN",
    );
  await request(
    `${sharedPath}/invitations`,
    b!.token,
    "GET",
    undefined,
    403,
    "FORBIDDEN",
  );
  await request(
    `${sharedPath}/members/${a!.id}`,
    a!.token,
    "PATCH",
    { role: "owner" },
    400,
    "INVALID_REQUEST",
  );
  await request(
    `${sharedPath}/members/${a!.id}`,
    a!.token,
    "DELETE",
    undefined,
    403,
    "FORBIDDEN",
  );
  await request(`${sharedPath}/members/${b!.id}`, a!.token, "PATCH", {
    role: "viewer",
  });
  await request(sharedPath, b!.token);
  await request(
    sharedPath,
    b!.token,
    "PATCH",
    { name: "Viewer denied" },
    403,
    "FORBIDDEN",
  );
  await request(`${sharedPath}/members/${b!.id}`, a!.token, "PATCH", {
    role: "admin",
  });
  await request(sharedPath, b!.token, "PATCH", {
    name: "Phase 2 live synthetic renamed",
  });
  await request(sharedPath, b!.token, "DELETE", undefined, 403, "FORBIDDEN");
  await request(
    `${sharedPath}/members/${a!.id}`,
    b!.token,
    "PATCH",
    { role: "viewer" },
    403,
    "FORBIDDEN",
  );
  await request(
    `${sharedPath}/members/${a!.id}`,
    b!.token,
    "DELETE",
    undefined,
    403,
    "FORBIDDEN",
  );
  const existingMemberInvite = (
    await request(
      `${sharedPath}/invitations`,
      a!.token,
      "POST",
      { role: "viewer", maxUses: 2 },
      201,
    )
  ).data;
  await request(
    invitationPath,
    b!.token,
    "POST",
    { token: existingMemberInvite.token },
    409,
    "CONFLICT",
  );
  check(
    (await request(sharedPath, b!.token)).data.role === "admin",
    "Existing membership role changed on redemption",
  );
  const revoked = (
    await request(
      `${sharedPath}/invitations`,
      b!.token,
      "POST",
      { role: "viewer" },
      201,
    )
  ).data;
  await request(`${sharedPath}/invitations/${revoked.id}`, b!.token, "DELETE");
  await request(`${sharedPath}/invitations/${revoked.id}`, b!.token, "DELETE");
  await request(
    invitationPath,
    b!.token,
    "POST",
    { token: revoked.token },
    422,
    "INVITATION_UNAVAILABLE",
  );
  const expired = generateInvitationToken();
  // An explicitly expired synthetic fixture in THIS test workspace; no existing
  // invitation timestamps or global clocks/settings are changed.
  const [expiredRow] = await db
    .insert(workspaceInvitations)
    .values({
      workspaceId: shared,
      createdBy: a!.id,
      tokenHash: expired.tokenHash,
      role: "member",
      createdAt: new Date(Date.now() - 7200000),
      expiresAt: new Date(Date.now() - 3600000),
    })
    .returning({ id: workspaceInvitations.id });
  await request(
    invitationPath,
    b!.token,
    "POST",
    { token: expired.token },
    422,
    "INVITATION_UNAVAILABLE",
  );
  await request(
    invitationPath,
    b!.token,
    "POST",
    { token: generateInvitationToken().token },
    422,
    "INVITATION_UNAVAILABLE",
  );
  await request(`${sharedPath}/members/${b!.id}`, a!.token, "DELETE");
  for (const path of [
    sharedPath,
    `${sharedPath}/members`,
    `${sharedPath}/invitations`,
  ])
    await request(path, b!.token, "GET", undefined, 404, "NOT_FOUND");
  await request(
    `${sharedPath}/members/${b!.id}`,
    a!.token,
    "DELETE",
    undefined,
    404,
    "NOT_FOUND",
  );
  check(
    !(
      (await request(`${root}?limit=50`, b!.token)).data as unknown as Row[]
    ).some((r) => r.id === shared),
    "Removed member still lists workspace",
  );
  const pending = (
    await request(
      `${sharedPath}/invitations`,
      a!.token,
      "POST",
      { role: "viewer" },
      201,
    )
  ).data;

  // Real SSR-cookie GET/PATCH success and CSRF denial for all mutation methods.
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
  const signed = await client.auth.signInWithPassword(fixture.users[0]);
  check(!signed.error, "Cookie fixture sign-in failed");
  const cookie = [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
  for (const [method, origin, status] of [
    ["GET", base.origin, 200],
    ["PATCH", base.origin, 200],
    ["PATCH", "https://unrelated.example", 403],
    ["DELETE", "https://unrelated.example", 403],
    ["POST", "https://unrelated.example", 403],
  ] as const) {
    const response = await fetch(
      new URL(
        method === "POST" ? `${sharedPath}/invitations` : sharedPath,
        base,
      ),
      {
        method,
        headers: {
          Cookie: cookie,
          Origin: origin,
          "Content-Type": "application/json",
        },
        ...(method === "PATCH"
          ? {
              body: JSON.stringify({
                name: "Phase 2 live synthetic cookie verified",
              }),
            }
          : method === "POST"
            ? { body: JSON.stringify({ role: "member" }) }
            : {}),
        signal: AbortSignal.timeout(15000),
      },
    );
    requests++;
    check(
      response.status === status,
      `Real cookie/CSRF ${method} HTTP check failed: expected ${status}, received ${response.status}`,
    );
  }

  for (const token of [undefined, a!.token, b!.token])
    for (const method of ["GET", "PATCH"] as const) {
      const response = await fetch(
        new URL(
          `/rest/v1/workspace_invitations?workspace_id=eq.${shared}&select=*`,
          process.env.NEXT_PUBLIC_SUPABASE_URL!,
        ),
        {
          method,
          headers: {
            apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            "Content-Type": "application/json",
          },
          ...(method === "PATCH" ? { body: '{"uses_count":0}' } : {}),
          signal: AbortSignal.timeout(15000),
        },
      );
      check(
        [401, 403, 404].includes(response.status),
        "Invitation Data API access must be denied",
      );
    }
  await request(sharedPath, a!.token, "DELETE");
  for (const [method, path, body] of [
    ["GET", sharedPath],
    ["PATCH", sharedPath, { name: "Deleted" }],
    ["DELETE", sharedPath],
    ["GET", `${sharedPath}/members`],
    ["PATCH", `${sharedPath}/members/${a!.id}`, { role: "viewer" }],
    ["DELETE", `${sharedPath}/members/${b!.id}`],
    ["GET", `${sharedPath}/invitations`],
    ["POST", `${sharedPath}/invitations`, { role: "member" }],
    ["DELETE", `${sharedPath}/invitations/${pending.id}`],
  ] as const)
    await request(path, a!.token, method, body, 404, "NOT_FOUND");
  await request(
    invitationPath,
    b!.token,
    "POST",
    { token: pending.token },
    422,
    "INVITATION_UNAVAILABLE",
  );
  const afterA = await request("/api/me", a!.token);
  check(
    !JSON.stringify(afterA.data).includes(shared),
    "Deleted workspace still appears in me",
  );
  check(
    !(
      (await request(`${root}?limit=50`, a!.token)).data as unknown as Row[]
    ).some((r) => r.id === shared),
    "Deleted workspace still lists",
  );
  const memberships = await db
    .select()
    .from(workspaceMemberships)
    .where(eq(workspaceMemberships.workspaceId, shared));
  check(
    memberships.length === 1 &&
      memberships[0]!.userId === a!.id &&
      memberships[0]!.role === "owner",
    "Owner invariant not retained",
  );
  check(
    (await db.select().from(workspaces).where(eq(workspaces.id, shared)))[0]!
      .deletedAt,
    "Workspace was not soft-deleted",
  );
  const rows = await db
    .select()
    .from(workspaceInvitations)
    .where(eq(workspaceInvitations.workspaceId, shared));
  check(
    rows.every((row) => row.revokedAt),
    "Deactivation must revoke all pending invitations",
  );
  check(
    rows.find((row) => row.id === first.id)!.usesCount === 1,
    "Single-use counter incorrect",
  );
  check(
    rows.find((row) => row.id === existingMemberInvite.id)!.usesCount === 0,
    "Existing member consumed invitation",
  );
  check(
    rows.find((row) => row.id === expiredRow!.id)!.usesCount === 0,
    "Expired invitation consumed a use",
  );
  const audits = await db
    .select()
    .from(auditEvents)
    .where(eq(auditEvents.workspaceId, shared));
  for (const action of [
    "workspace.created",
    "workspace.updated",
    "workspace.deactivated",
    "membership.role_changed",
    "membership.removed",
    "invitation.created",
    "invitation.revoked",
    "invitation.redeemed",
  ])
    check(
      audits.some((event) => event.action === action),
      "Required audit event missing",
    );
  check(
    audits.filter((event) => event.action === "invitation.redeemed").length ===
      1,
    "Replay created extra redemption audit",
  );
  check(
    audits.filter((event) => event.action === "invitation.revoked").length ===
      1,
    "Repeat revoke created extra audit",
  );
  for (const token of [
    first.token,
    revoked.token,
    pending.token,
    expired.token,
  ])
    check(!JSON.stringify(audits).includes(token), "Audit leaked a raw token");
  check(
    audits.every(
      (event) => event.actorUserId === a!.id || event.actorUserId === b!.id,
    ),
    "Unexpected audit actor",
  );
  // Leave the unrelated fixture workspace intact and invalidate this test capability.
  await request(
    `${privatePath}/invitations/${privateInvite.id}`,
    a!.token,
    "DELETE",
  );
  const result = {
    passed: true,
    testedAt: new Date().toISOString(),
    authenticatedUsers: 2,
    httpRequests: requests,
    collaboration: true,
    allTenantSurfacesDenied: true,
    roleOwnerRemoval: true,
    expiredRevokedReplayedDenied: true,
    cookieCsrf: true,
    dataApiDenied: true,
    databaseAndAuditsVerified: true,
    softDeletionVerified: true,
  };
  await writeFile(".local/phase2-live-result.json", JSON.stringify(result), {
    mode: 0o600,
  });
  console.log(JSON.stringify(result));
  console.log(
    "PASS: real Phase 2 authenticated collaboration, role enforcement, isolation, invitation lifecycle, cookie/CSRF, Data API denial, soft deletion and SQL/audit verification. Only marked synthetic data was used; no admin key or private-file mutation.",
  );
}
main().catch((error: unknown) => {
  if (error instanceof LiveCheckError) console.error(error.message);
  console.error(
    "Phase 2 live verification failed. Raw errors, requests, responses and credentials are withheld. Check the local server, migrations and existing synthetic Auth fixture.",
  );
  process.exitCode = 1;
});
