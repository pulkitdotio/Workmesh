import nextEnv from "@next/env";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServerClient } from "@supabase/ssr";
import { loadTestEnvironment } from "./lib/test-env";
import { liveIdentities } from "./lib/live-identities";
import { and, eq } from "drizzle-orm";
import { authenticate } from "../src/lib/auth/server";
import { getDatabase } from "../src/lib/db/client";
import { auditEvents, workspaceMemberships } from "../src/lib/db/schema";
import { workspaceService } from "../src/modules/workspaces/runtime";

nextEnv.loadEnvConfig(process.cwd(), true, { info() {}, error() {} });
loadTestEnvironment();

async function main() {
  const tokens = process.argv.includes("--sign-in")
    ? (await liveIdentities()).map((identity) => identity.token)
    : [
        process.env.TEST_USER_A_ACCESS_TOKEN,
        process.env.TEST_USER_B_ACCESS_TOKEN,
      ];
  if (tokens.some((token) => !token)) {
    console.error(
      "NOT RUN: configure two distinct real users with npm run auth:test-login or ignored .env.test.local. Never paste tokens in chat.",
    );
    process.exitCode = 1;
    return;
  }
  const base = new URL(process.env.TEST_BASE_URL ?? "http://127.0.0.1:3000");
  assert(
    ["127.0.0.1", "localhost", "[::1]"].includes(base.hostname),
    "Live smoke only sends credentials to localhost",
  );
  assert.equal(base.protocol, "http:");
  async function request(path: string, token?: string, body?: object) {
    const response = await fetch(new URL(path, base), {
      method: body ? "POST" : "GET",
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(15000),
    });
    return { response, body: await response.json() };
  }
  assert.deepEqual((await request("/api/health")).body, {
    data: { status: "ok" },
  });
  assert.equal((await request("/api/me")).response.status, 401);
  assert.equal(
    (
      await request("/api/workspaces", undefined, {
        name: "Unauthorized must fail",
      })
    ).response.status,
    401,
  );
  assert.equal(
    (await request("/api/me", "invalid-test-token")).response.status,
    401,
  );
  const service = await workspaceService();
  const identities = [];
  const workspaceIds: string[] = [];
  for (let i = 0; i < 2; i++) {
    const token = tokens[i]!;
    const actor = await authenticate(
      new Request(new URL("/api/me", base), {
        headers: { Authorization: `Bearer ${token}` },
      }),
    );
    const me = await request("/api/me", token);
    assert.equal(me.response.status, 200);
    assert.equal(me.body.data.id, actor.userId);
    assert.match(
      me.response.headers.get("cache-control") ?? "",
      /private.*no-store/,
    );
    identities.push(actor);
    const listed = await request("/api/workspaces?limit=50", token);
    assert.equal(listed.response.status, 200);
    assert(Array.isArray(listed.body.data));
    const name = `Phase 1 verification ${i === 0 ? "A" : "B"}`;
    let workspace = listed.body.data.find(
      (item: { name: string }) => item.name === name,
    );
    if (!workspace) {
      const created = await request("/api/workspaces", token, { name });
      assert.equal(created.response.status, 201);
      workspace = created.body.data;
    }
    assert.equal(workspace.role, "owner");
    workspaceIds.push(workspace.id);
    const db = getDatabase();
    const members = await db
      .select({ role: workspaceMemberships.role })
      .from(workspaceMemberships)
      .where(
        and(
          eq(workspaceMemberships.workspaceId, workspace.id),
          eq(workspaceMemberships.userId, actor.userId),
        ),
      );
    assert.deepEqual(members, [{ role: "owner" }]);
    const audit = await db
      .select({ id: auditEvents.id })
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.workspaceId, workspace.id),
          eq(auditEvents.actorUserId, actor.userId),
          eq(auditEvents.action, "workspace.created"),
        ),
      );
    assert.equal(audit.length, 1);
    assert.equal((await service.get(actor, workspace.id)).id, workspace.id);
  }
  const forged = await fetch(new URL("/api/me", base), {
    headers: {
      Authorization: `Bearer ${tokens[0]}`,
      "x-user-id": identities[1]!.userId,
    },
  });
  assert.equal(forged.status, 200);
  assert.equal((await forged.json()).data.id, identities[0]!.userId);
  assert.equal(
    (
      await request("/api/workspaces", tokens[0], {
        name: "Forged must fail",
        role: "admin",
      })
    ).response.status,
    400,
  );

  // Independent JWT-scoped Data API requests: never use the provisioning admin key.
  for (const token of [undefined, ...tokens]) {
    for (const table of [
      "profiles",
      "workspaces",
      "workspace_memberships",
      "audit_events",
      "workspace_invitations",
    ]) {
      const url = new URL(
        `/rest/v1/${table}?select=*`,
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
      );
      const response = await fetch(url, {
        headers: {
          apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        signal: AbortSignal.timeout(15000),
      });
      assert(
        [401, 403, 404].includes(response.status),
        "Data API must deny the Phase 1 tables",
      );
    }
  }
  const elevation = await fetch(
    new URL(
      `/rest/v1/workspace_memberships?workspace_id=eq.${workspaceIds[0]}`,
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
    ),
    {
      method: "PATCH",
      headers: {
        apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
        Authorization: `Bearer ${tokens[1]}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ role: "owner" }),
      signal: AbortSignal.timeout(15000),
    },
  );
  assert(
    [401, 403, 404].includes(elevation.status),
    "Data API role elevation must be denied",
  );

  // Exercise the real SSR cookie format and route cookie verification as well.
  const fixture = JSON.parse(
    await readFile(".local/auth-test-users.json", "utf8"),
  ) as { users: [{ email: string; password: string }] };
  const jar = new Map<string, string>();
  const cookieAuth = createServerClient(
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
  const signedIn = await cookieAuth.auth.signInWithPassword(fixture.users[0]);
  assert.equal(signedIn.error, null);
  const cookie = [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
  const cookieMe = await fetch(new URL("/api/me", base), {
    headers: { Cookie: cookie },
  });
  assert.equal(cookieMe.status, 200);
  assert.equal((await cookieMe.json()).data.id, identities[0]!.userId);
  const csrf = await fetch(new URL("/api/workspaces", base), {
    method: "POST",
    headers: {
      Cookie: cookie,
      Origin: "https://unrelated.example",
      "Content-Type": "application/json",
    },
    body: '{"name":"CSRF must fail"}',
  });
  assert.equal(csrf.status, 403);
  assert.notEqual(identities[0]!.userId, identities[1]!.userId);
  for (let i = 0; i < 2; i++) {
    const list = await request("/api/workspaces?limit=50", tokens[i]);
    assert(
      list.body.data.some(
        (item: { id: string }) => item.id === workspaceIds[i],
      ),
    );
    assert(
      !list.body.data.some(
        (item: { id: string }) => item.id === workspaceIds[1 - i],
      ),
    );
    await assert.rejects(
      service.get(identities[i]!, workspaceIds[1 - i]!),
      (error: unknown) =>
        !!error &&
        typeof error === "object" &&
        "code" in error &&
        error.code === "NOT_FOUND",
    );
  }
  console.log(
    "PASS: real Auth for two identities; bearer and SSR-cookie HTTP; me/create/list; owners/audits; cross-tenant list/service denial; forged identity/role and CSRF denial; JWT-scoped Data API read/elevation denial; health. Synthetic workspaces retained; no data deleted. Genuine token expiry is verified separately by test:expiry.",
  );
}
main().catch(() => {
  console.error(
    "Live smoke failed. Check app availability, non-expired test tokens, migration verification and local configuration. Raw errors/responses/tokens are withheld.",
  );
  process.exitCode = 1;
});
