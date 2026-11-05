# Phase 1 API and Auth usage

Implemented routes are public `GET /api/health`, authenticated `GET /api/me`, and authenticated `GET/POST /api/workspaces`. No invitation, membership-management or per-workspace HTTP routes exist yet.

## Authenticate and provision synthetic users

There is no designed login page. The future frontend can use Supabase's browser SSR client. Backend clients can send a Supabase Auth access token as `Authorization: Bearer <access-token>`.

For automated development verification, put **this same development project's** Auth-admin secret in ignored `.env.test.local`:

```dotenv
SUPABASE_TEST_ADMIN_KEY=replace-with-project-secret-or-legacy-service-role-key
```

Obtain it from the project's Settings → API Keys. A publishable key and a database password do not confer Auth Admin access. No Supabase management connector was available in this session; the official Auth Admin API is used instead. Never put this key under a `NEXT_PUBLIC_` name, in browser code, in routes, in tracked files, or in chat.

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

Cookie sessions use a new `@supabase/ssr` server client per request with Next.js `cookies().getAll/set`. Route handlers can persist refreshed cookies before producing a response. Every private response, including errors, uses `Cache-Control: private, no-store`. Cookie-authenticated POST requests require matching `Origin`; bearer clients are not subject to that cookie CSRF check. POST bodies must be JSON, are limited to 2048 UTF-8 bytes even without Content-Length, and have a five-second total read deadline.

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

Errors follow `{ "error": { "code": "UNAUTHENTICATED", "message": "A valid authenticated session is required.", "details": null }, "requestId": "<server-generated-id>" }`. Status codes include 400 invalid input, 401 authentication, 403 forbidden, 404 inaccessible/missing resources, 408 body timeout, 409 integrity conflict, 413 body limit, 500 internal failure and 503 Auth/database unavailable. SQL/errors/credentials are never serialized.

## Real verification and token expiry

`test:live` uses the two genuine bearer tokens, public-key SSR cookie sign-in and privileged backend SQL only for the ordinary application/repository path and scoped verification. It checks HTTP me/create/list, owner memberships, audit records, tenant-list isolation, service-level cross-tenant `NOT_FOUND`, missing/invalid credentials, forged identity/role denial, cookie CSRF denial, and anonymous/JWT-scoped Data API read/elevation denial. The Data API tests use the publishable key plus user tokens, never the admin key. Two labeled synthetic workspaces are retained; reruns reuse them.

Genuine expired-token testing is separate:

```sh
npm run test:expiry -- --wait
```

Setup retains an unchanged, previously issued token and records its hash/verified provenance under ignored `.local/`. The expiry test waits locally for natural expiry and then requires Supabase and actual HTTP `/api/me`/`/api/workspaces` to reject it. It never changes the project's token TTL, rewrites/signs a token, or substitutes a mock expiry response. Without `--wait`, an unexpired fixture is reported NOT RUN. Refresh active test tokens with `auth:test-setup` while retaining the original expiry fixture. Keep the local app running for the HTTP part of this check.
