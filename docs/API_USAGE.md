# API and Auth usage — Phases 1–2

Public `GET /api/health` and authenticated identity/workspace APIs from Phase 1 remain available. Phase 2 adds workspace metadata/deactivation, member administration and invitation workflows documented below. Project/task/AI/frontend work remains out of scope.

## Authenticate and provision synthetic users

There is no designed login page. The future frontend can use Supabase's browser SSR client. Backend clients can send a Supabase Auth access token as `Authorization: Bearer <access-token>`.

For automated development verification, put **this same development project's** Auth-admin secret in ignored `.env.test.local`:

```dotenv
SUPABASE_TEST_ADMIN_KEY=replace-with-project-secret-or-legacy-service-role-key
```

Obtain it from the project's Settings → API Keys. A publishable key and a database password do not confer Auth Admin access. Provisioning uses the official Auth Admin API; the connected database-management tool is not an Auth-admin capability. Never put this key under a `NEXT_PUBLIC_` name, in browser code, in routes, in tracked files, or in chat.

```sh
npm run auth:test-setup
npm run dev
# Separate terminal while app is running:
npm run test:live
```

Setup checks Git ignores before writing secrets, verifies the configured database/Auth targets agree, uses `randomBytes` for synthetic emails/passwords, and calls `auth.admin.createUser({ email_confirm: true })`. Addresses are clearly identified fixtures under reserved `example.test`. It creates no project, changes no global Auth settings, sends no email, never inserts into live `auth.users` with SQL, and never changes/deletes existing real users.

Ignored `.local/auth-test-users.json` preserves project-bound fixture IDs/passwords so repeat runs reuse the same two users. Keep it for repeatability; deleting it starts a fresh fixture set. A partial creation can recover only using the generated credentials and verified fixture markers; it does not reset existing passwords. Public-key sign-in and `getUser()` verify each identity. Only access tokens are copied to ignored `.env.test.local`; no credential is printed. The admin key is used only in provisioning/fixture verification, never in ordinary HTTP or tenant tests. Non-provisioning commands whitelist test variables and do not load this admin key from the test file.

`npm run auth:test-login` remains an optional interactive alternative for two already-confirmed test users. It hides passwords and stores tokens locally; automated cookie coverage requires the provisioning manifest.

## Session verification and cookies

Route handlers call Supabase Auth `getUser()` to verify identity server-side. Unverified `getSession()` contents, `userId` JSON, role headers and `x-user-id` are never authorization evidence. Invalid/expired bearer tokens return 401; malformed Authorization headers never fall back to cookies. Auth outages return safe 503 responses.

Cookie sessions use a new `@supabase/ssr` server client per request with Next.js `cookies().getAll/set`. Route handlers can persist refreshed cookies before producing a response. Every private response, including errors, uses `Cache-Control: private, no-store`. Cookie-authenticated POST/PATCH/DELETE requests require an exact matching `Origin`; bearer clients are not subject to that cookie CSRF check. Next.js normalizes loopback URLs, so the guard preserves the actual loopback Host before comparing origins; localhost and 127.0.0.1 remain distinct origins. Do not spoof Host or rely on X-Forwarded-Host. JSON bodies are limited to 2048 UTF-8 bytes even without Content-Length and have a five-second total read deadline.

No `proxy.ts` is needed for these route-only flows: handlers can write refresh cookies, and no protected Server Component exists. If later adding authenticated Server Components, implement Next.js 16 Proxy cookie synchronization and keep verification in the routes/services. This follows the distinction in [Supabase SSR guidance](https://supabase.com/docs/guides/auth/server-side/creating-a-client?queryGroups=framework&framework=nextjs).

## API examples

Examples use placeholders. Avoid shell-history copies of real tokens; use a private API-client environment or environment variables. Responses never include tokens/email/auth metadata.

```http
GET /api/me
Authorization: Bearer <access-token>
```

```json
{
  "data": {
    "id": "11111111-1111-4111-8111-111111111111",
    "profile": { "displayName": null },
    "workspaces": [
      { "id": "22222222-2222-4222-8222-222222222222", "role": "owner" }
    ],
    "pagination": { "limit": 50, "nextCursor": null }
  }
}
```

The profile is created lazily after verified authentication. `/me` includes the first 50 accessible workspace IDs/roles. Use the workspace list cursor to continue beyond that bound; it does not silently claim all memberships were returned.

```http
POST /api/workspaces
Authorization: Bearer <access-token>
Content-Type: application/json

{ "name": "Engineering Team" }
```

HTTP 201:

```json
{
  "data": {
    "id": "22222222-2222-4222-8222-222222222222",
    "name": "Engineering Team",
    "role": "owner",
    "createdAt": "2026-11-05T12:00:00.000Z",
    "updatedAt": "2026-11-05T12:00:00.000Z"
  }
}
```

Names are trimmed, nonempty and at most 120 UTF-16 code units. Extra fields such as `role`/`userId` are rejected. Creator/owner always comes from the verified server actor. The transaction also inserts a `workspace.created` audit event with safe metadata.

```http
GET /api/workspaces?limit=20&cursor=<last-workspace-uuid>
Authorization: Bearer <access-token>
```

```json
{ "data": [], "pagination": { "limit": 20, "nextCursor": null } }
```

The cursor is optional; limit defaults to 20 and is capped at 50. Results use UUID ascending order and actor-membership joins. Unknown query fields are rejected. UUID cursor pagination is deterministic for existing rows but is not a snapshot across concurrent inserts.

Errors follow `{ "error": { "code": "UNAUTHENTICATED", "message": "A valid authenticated session is required.", "details": null }, "requestId": "<server-generated-id>" }`. Status codes include 400 invalid input, 401 authentication, 403 forbidden, 404 inaccessible/missing/inactive resources, 408 body timeout, 409 integrity/existing-membership conflict, 413 body limit, 422 unavailable invitation, 500 internal failure and 503 Auth/database unavailable. SQL/errors/credentials are never serialized.

## Phase 2 endpoint inventory

All paths below require the same verified bearer or SSR-cookie identity. Workspace/user/invitation path IDs must be UUIDs. Authorization comes from current membership in that active workspace, never headers/body identity claims.

| Method | Path                                                     | Permission             | Result                                    |
| ------ | -------------------------------------------------------- | ---------------------- | ----------------------------------------- |
| GET    | `/api/workspaces/:workspaceId`                           | Viewer+                | Workspace metadata                        |
| PATCH  | `/api/workspaces/:workspaceId`                           | Admin/Owner            | Rename and audit                          |
| DELETE | `/api/workspaces/:workspaceId`                           | Owner                  | Soft-delete, revoke invites and audit     |
| GET    | `/api/workspaces/:workspaceId/members`                   | Viewer+                | Paginated safe member profiles/roles      |
| PATCH  | `/api/workspaces/:workspaceId/members/:userId`           | Admin/Owner            | Change non-owner role                     |
| DELETE | `/api/workspaces/:workspaceId/members/:userId`           | Admin/Owner            | Remove non-owner membership               |
| POST   | `/api/workspaces/:workspaceId/invitations`               | Admin/Owner            | Issue invitation; plaintext returned once |
| GET    | `/api/workspaces/:workspaceId/invitations`               | Admin/Owner            | Paginated invitation history              |
| DELETE | `/api/workspaces/:workspaceId/invitations/:invitationId` | Admin/Owner            | Revoke invitation                         |
| POST   | `/api/invitations/accept`                                | Any authenticated user | Redeem a capability transactionally       |

Lists accept only `limit` (default 20, range 1–50) and optional UUID `cursor`. Member cursors refer to membership IDs; invitation cursors refer to invitation IDs. Both use ascending UUID order, return `limit + 1` internally to find the next page, and are not snapshots across concurrent changes. Nonmembers get 404; existing members lacking the operation's role get 403. A resource from a different workspace cannot be used by changing its URL prefix.

### Workspace metadata and deletion

`GET /api/workspaces/<workspaceId>` returns HTTP 200:

```json
{
  "data": {
    "id": "22222222-2222-4222-8222-222222222222",
    "name": "Engineering Team",
    "role": "owner",
    "createdAt": "2026-11-06T06:00:00.000Z",
    "updatedAt": "2026-11-06T06:00:00.000Z"
  }
}
```

`PATCH` takes exactly `{ "name": "Renamed Team" }`; name validation matches creation (trimmed 1–120 characters). It returns the same metadata shape with an updated timestamp. Extra fields, empty names or invalid JSON return 400. Name and audit changes share a transaction.

Owner-only `DELETE` takes no body and returns HTTP 200:

```json
{
  "data": {
    "id": "22222222-2222-4222-8222-222222222222",
    "deletedAt": "2026-11-06T06:10:00.000Z"
  }
}
```

Soft deletion closes reads and all management paths, removes the workspace from listings and `/me`, and revokes remaining invitations. It retains ownership/memberships, invitation history and audits in the database. Repeated deletion returns 404 and adds no duplicate audit. Admins receive 403. There is no restore, purge or ownership-transfer endpoint.

### Members

`GET /api/workspaces/<workspaceId>/members?limit=20` returns:

```json
{
  "data": [
    {
      "id": "33333333-3333-4333-8333-333333333333",
      "userId": "11111111-1111-4111-8111-111111111111",
      "displayName": null,
      "role": "owner",
      "createdAt": "2026-11-06T06:00:00.000Z"
    }
  ],
  "pagination": { "limit": 20, "nextCursor": null }
}
```

Only public profile details are included; no emails, passwords, sessions or Auth metadata. All workspace members may read this list.

`PATCH /api/workspaces/<workspaceId>/members/<userId>` takes exactly `{ "role": "viewer" }` (admin/member/viewer) and returns `{ "data": { "userId": "<userId>", "role": "viewer" } }`. Owner is not an accepted target role. Owner memberships cannot be changed or removed, even by the owner; service checks and the existing database constraints both protect this. Admins may administer other non-owner admins and themselves. Same-role updates return 200 without a duplicate audit.

`DELETE` on the same member path returns `{ "data": { "userId": "<userId>", "removed": true } }`. Removal immediately closes subsequent access if the actor had no other membership (memberships are unique). Missing or repeated removal returns 404; removing a member only affects the requested workspace. Concurrent changes recheck authority under the workspace lock, so a previously removed/demoted administrator cannot proceed using a stale role.

### Issue, list and revoke invitations

```http
POST /api/workspaces/<workspaceId>/invitations
Authorization: Bearer <owner-or-admin-access-token>
Content-Type: application/json

{ "role": "member", "expiresInHours": 48, "maxUses": 1 }
```

`role` is required and restricted to admin/member/viewer. Optional `expiresInHours` defaults to 48, integer 1–168. Optional `maxUses` defaults to 1, integer 1–10. Strings/fractions/out-of-range values and unknown fields are rejected. Successful HTTP 201 example:

```json
{
  "data": {
    "id": "44444444-4444-4444-8444-444444444444",
    "workspaceId": "22222222-2222-4222-8222-222222222222",
    "role": "member",
    "createdBy": "11111111-1111-4111-8111-111111111111",
    "expiresAt": "2026-11-08T06:00:00.000Z",
    "maxUses": 1,
    "usesCount": 0,
    "revokedAt": null,
    "createdAt": "2026-11-06T06:00:00.000Z",
    "token": "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"
  }
}
```

That all-A string is a fake format example, never a usable fixture. The real token contains 32 random bytes (256 bits) encoded as 43 base64url characters. Its SHA-256 hash is the only token representation stored. Copy the successful creation token privately: it cannot be retrieved later. No automatic email or share-link frontend exists. Redeem through a JSON POST body; do not place it in a URL/query, log or tracked API-client collection.

`GET /api/workspaces/<workspaceId>/invitations?limit=20` returns `{ "data": [<metadata>], "pagination": { "limit": 20, "nextCursor": null } }`. Each metadata object has all fields from creation **except token**. Hashes are never returned. History includes active, expired, exhausted and revoked records; status can be determined from `expiresAt`, `usesCount/maxUses` and `revokedAt`. Deleted workspaces have no ordinary history access.

`DELETE /api/workspaces/<workspaceId>/invitations/<invitationId>` returns `{ "data": <metadata-with-revokedAt> }` with HTTP 200. Repeating it returns the same metadata without a second audit. The invitation must belong to the authorized workspace. Revocation and admission share the workspace lock: a completed revocation prevents subsequent admission; a redemption committed before revocation remains a valid membership and must be removed through the member endpoint if desired.

### Redeem an invitation

```http
POST /api/invitations/accept
Authorization: Bearer <joining-user-access-token>
Content-Type: application/json

{ "token": "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" }
```

Use the actual privately shared token. The only accepted field is `token`, exactly 43 base64url characters; other identities/scopes/roles are rejected. HTTP 200:

```json
{
  "data": {
    "id": "55555555-5555-4555-8555-555555555555",
    "workspaceId": "22222222-2222-4222-8222-222222222222",
    "userId": "66666666-6666-4666-8666-666666666666",
    "role": "member"
  }
}
```

The verified caller becomes a member under the invitation role. Profile creation (if needed), membership, counter increment and audit all commit together. Concurrent single-use redemption admits exactly one user; SQL locking and a conditional counter update enforce it. Expiration uses the database wall clock, checked again after membership work/lock waits.

Edge cases:

- Missing/invalid/expired authentication: 401 `UNAUTHENTICATED` before token lookup.
- Invalid token syntax, role, expiry, IDs or unknown input fields: 400 `INVALID_REQUEST`.
- Unknown, expired, revoked, exhausted or inactive-workspace token: 422 `INVITATION_UNAVAILABLE`, always the same message and no identifying details.
- Already a member of an otherwise valid invitation's workspace: 409 `CONFLICT`; no role replacement, audit or use consumed. Exhausted tokens still return generic 422, including replay by the successful redeemer.
- Database/membership/audit failure: transaction rollback; no use consumed or partial membership retained.
- Simultaneous redemption and revoke/deactivate: one serialized outcome; completed revoke/deactivation closes all later attempts. Deactivation closes access even if an earlier redemption succeeded.

### Two-user collaboration walkthrough

1. Sign in as A and B through Supabase Auth using separate sessions; use their public-key user access tokens for all ordinary requests.
2. A calls `POST /api/workspaces` with `{ "name": "Collaboration Demo" }`; save the returned workspace ID. A is owner. Keep a separate A-only workspace to test isolation.
3. A calls `POST /api/workspaces/<id>/invitations` with `{ "role": "member" }`; privately copy the one-time token.
4. B calls `POST /api/invitations/accept` with that token. B gets member role and can GET the shared workspace/member list; B's workspace list now includes the shared workspace and excludes A's private workspace.
5. B attempts PATCH workspace, GET/POST invitations or member administration: 403. B's requests to A's private workspace and its members/invitations: 404.
6. A PATCHes B's member path to viewer, then admin. Viewer remains read-only; admin can rename and issue/revoke invitations but cannot remove/demote the owner or delete the workspace. Owner promotion is rejected.
7. A DELETEs B's member path. B's next workspace/member/invitation read returns 404 and listings exclude it.
8. Test a revoked invitation and replay of the consumed single-use token: generic 422. An expired fixture is rejected with the same error. Issuing a second invitation never changes an existing member's role.
9. A DELETEs the shared workspace. Owner/audits remain stored; outstanding tokens cannot redeem; subsequent reads/mutations and repeated delete return 404. Other workspaces are untouched.

Audit events include workspace.updated/deactivated, membership.role_changed/removed, invitation.created/revoked/redeemed and the original workspace.created. Actor IDs, entity IDs, timestamps and safe metadata are persisted in the mutation transaction. Ordinary users cannot modify audit records. The paginated audit-reading endpoint belongs to Phase 3 and is not implemented in this phase; live verification checks actual database events.

### Reproduce real verification

After the existing synthetic fixtures have been provisioned once:

```sh
npm run build
npm start -- --hostname 127.0.0.1
# Separate terminal:
npm run test:live -- --sign-in
npm run test:live:phase2
npm run test:expiry
npm run test:integration:local
```

`--sign-in` and `test:live:phase2` read the existing project-bound `.local/auth-test-users.json`, verify server fixture markers and sign in with the public key. Tokens stay in process memory; neither command writes private environment files or loads the Admin key from the test file. No new Auth users are needed. The original `test:live` token-input path still works. All network tests require a localhost HTTP base (optional existing `TEST_BASE_URL`).

The Phase 2 harness performs actual HTTP and SQL checks, including bearer/cookie success, cookie CSRF denials, all tenant surfaces, roles/ownership, invitation lifecycle, membership removal, default-deny Data API and deactivation. It inserts one explicitly expired, clearly scoped synthetic invitation for expiry testing; it does not alter existing invitation timestamps, clocks or global TTL. Local PostgreSQL tests independently prove concurrency and rollback. The live walkthrough uses two authenticated identities; its purpose is collaboration/security, not a claim of a multi-client database stress benchmark.

Synthetic live fixtures are retained. Each run soft-deletes its newly created shared workspace on success and revokes its private-workspace test invitation; private fixture workspaces are reused. An interrupted/failed run can leave a labeled synthetic workspace for inspection. No destructive cleanup of unrelated records occurs. `.local/phase2-live-result.json` stores only result flags/counts/time, no credentials/tokens. Unit mocks, isolated PostgreSQL, and live Supabase evidence are reported separately in `docs/PROGRESS.md`.

## Real verification and token expiry

`test:live` uses the two genuine bearer tokens, public-key SSR cookie sign-in and privileged backend SQL only for the ordinary application/repository path and scoped verification. It checks HTTP me/create/list, owner memberships, audit records, tenant-list isolation, service-level cross-tenant `NOT_FOUND`, missing/invalid credentials, forged identity/role denial, cookie CSRF denial, and anonymous/JWT-scoped Data API read/elevation denial. The Data API tests use the publishable key plus user tokens, never the admin key. Two labeled synthetic workspaces are retained; reruns reuse them.

Genuine expired-token testing is separate:

```sh
npm run test:expiry -- --wait
```

Setup retains an unchanged, previously issued token and records its hash/verified provenance under ignored `.local/`. The expiry test waits locally for natural expiry and then requires Supabase and actual HTTP `/api/me`/`/api/workspaces` to reject it. It never changes the project's token TTL, rewrites/signs a token, or substitutes a mock expiry response. Without `--wait`, an unexpired fixture is reported NOT RUN. Refresh active test tokens with `auth:test-setup` while retaining the original expiry fixture. Keep the local app running for the HTTP part of this check.
