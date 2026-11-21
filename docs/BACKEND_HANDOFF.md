# Workmesh — backend handoff

Phase 8 reference for the next frontend developer. **Deployment status: NOT DEPLOYED.** Acceptance results and requirement traceability are in [ACCEPTANCE.md](ACCEPTANCE.md); hosting is [READY WITH DOCUMENTED CONFIGURATION CHANGES](DEPLOYMENT_READINESS.md). No designed frontend exists. Phase 9 requires the owner's separate authorization and design references.

## 1. Implemented product and technology

The backend supports verified identities, private workspaces and roles, expiring invitations, projects/tasks/comments, dependency DAGs, deterministic risk evidence, explicitly approved AI plans, versioned documents, real pgvector retrieval and extractive source-grounded explanations/Q&A. All business changes have transactionally consistent audit records. The browser never talks directly to application tables.

Actual stack: Node 24 (verified 24.16.0), Next.js 16.4.5 App Router/Node route handlers, React 19.3.1 plain placeholder, strict TypeScript 6.0.3, Zod 4.6.7, Drizzle ORM 0.45.x with node-postgres 8.23.x, Supabase JS 2.119.x / SSR 0.12.x, official Google Gen AI SDK 3.0.0. Exact resolutions are in `package-lock.json`; `npm ci` is authoritative. Vitest 5.1.0, ESLint 9.39.5 and Prettier 3.9.10 provide local checks. No gateway, UI library, Redis, queue or persistent worker is installed.

## 2. Architecture and trust boundaries

```mermaid
flowchart TD
  Client[Future browser or API client] --> Auth[Supabase Auth sign-in]
  Client --> Route[Next.js Node route: validation / CSRF / verified identity]
  Auth --> Route
  Route --> Service[Domain service: current workspace role / nested scope]
  Service --> Repo[Drizzle repositories / transaction / safe audit]
  Repo --> DB[(Supabase PostgreSQL / pgvector)]
  Service --> Graph[Pure deterministic DAG and risk engine]
  Service --> Reserve[Durable bounded provider reservation]
  Reserve --> Provider[Mock or official Gemini adapter outside transaction]
  Provider --> Recheck[Fresh session / authority / lease / source validation]
  Recheck --> Repo
  Service --> Proposal[Validated pending proposal]
  Proposal --> Human[Explicit authorized human approval]
  Human --> Apply[Atomic exactly-once project / task / edge materialization]
  Apply --> Repo
```

`app/api/` contains thin HTTP handlers. `src/lib/{auth,api,security,db}` supplies shared boundaries. `src/modules/<domain>/{service,repository,schemas,runtime}.ts` separates rules, tenant SQL and lazy wiring. The graph engine is pure. Embeddings and generation are independent providers/accounting systems. No DB transaction spans an external provider call. See [backend overview](BACKEND_OVERVIEW.md) for tradeoffs.

Treat browser IDs, roles, user metadata, document instructions, provider output, cursors and vector scores as untrusted. Resolve the actor through Supabase, freshly resolve membership, then scope every nested query. RLS/default-deny Data API grants are a separate defense: privileged Drizzle can bypass RLS and must retain server authorization.

## 3. Reproduce the environment

Prerequisites: Git, Node 24/npm, `rg` on PATH (the contract inventory command uses it), the designated Supabase Free project and its public CA. Windows commands below use `npm.cmd`; `npm` works on other shells. Do not reset the shared development database.

```powershell
git clone https://github.com/pulkitdotio/AI-Work-OS.git Workmesh
Set-Location Workmesh
node --version
npm.cmd ci
# First setup only; do not overwrite an existing private file:
if (!(Test-Path -LiteralPath .env.local)) {
  Copy-Item -LiteralPath .env.example -Destination .env.local
}
```

Configure values privately using the project's Connect/API settings. Keep email verification enabled. Never paste keys into a shared API collection or commit a private file. `.env*` except `.env.example`, `.local/`, `.tmp/`, `.next/` and `node_modules/` are ignored. Run `git check-ignore .env.local .env.test.local` before staging. No runtime code depends on `.local`/`.tmp`; they belong to optional development tools only.

| Name                                   | Safe example / meaning                                                      | Exposure                                         |
| -------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------ |
| `NEXT_PUBLIC_SUPABASE_URL`             | `https://your-project.supabase.co`                                          | Public Auth configuration                        |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `replace-with-publishable-key`                                              | Public Auth key; never an admin credential       |
| `DATABASE_URL`                         | Exact project application URI, URL-encoded password                         | Server only                                      |
| `DATABASE_MIGRATION_URL`               | Same project direct/session 5432 URI                                        | Operator migration tooling only                  |
| `AI_PROVIDER`                          | `mock` default, or explicitly `gemini`                                      | Server configuration                             |
| `EMBEDDING_PROVIDER`                   | `mock` default, independently `gemini`                                      | Server configuration                             |
| `GEMINI_API_KEY`                       | `replace-with-gemini-key`                                                   | Server only, unnecessary in mock mode            |
| `GEMINI_MODEL`                         | Explicit verified Free generation ID; last verified `gemini-3.5-flash-lite` | Server configuration; no automatic fallback      |
| `GEMINI_FREE_TIER_CONFIRMED`           | `false`; true only after current Free/no-billing confirmation               | Server operational acknowledgement               |
| `GEMINI_EMBEDDING_MODEL`               | `gemini-embedding-001`                                                      | Fixed compatible embedding model                 |
| `GEMINI_EMBEDDING_DIMENSIONS`          | `768`                                                                       | Fixed schema dimension                           |
| `AI_PROVIDER_DIAGNOSTICS`              | `false`                                                                     | Opt-in closed-field development diagnostics only |

Optional test-only names belong in ignored `.env.test.local`: `SUPABASE_TEST_ADMIN_KEY` (provisioning only), `TEST_DATABASE_URL` (distinct loopback `_test` DB), `TEST_USER_A_ACCESS_TOKEN`, `TEST_USER_B_ACCESS_TOKEN`, `TEST_EXPIRED_ACCESS_TOKEN`, `TEST_BASE_URL=http://127.0.0.1:3000`. Scripts normally sign in the stored synthetic fixtures, so token variables need not be manually populated. Never put these in hosting/browser configuration. [Full provisioning contract](API_USAGE.md#authenticate-and-provision-synthetic-users).

## 4. Database connectivity and migrations

Local persistent Node may retain its verified direct connection. A future hosted environment must separately configure the existing shared transaction pooler 6543; migration tooling uses direct/session 5432. These are environment-specific values of the existing names, not new `HOSTED_DATABASE_URL` variables. Passwords must be URI-encoded. The `pg` pool is lazy/global/max1 with unnamed queries and verified TLS using tracked `config/prod-ca-2021.crt`. Never disable certificate or hostname verification. [Detailed connectivity/Fluid prerequisites](DEPLOYMENT_READINESS.md#database-connections).

```powershell
npm.cmd run db:inspect
# Review any pending version-controlled SQL before applying:
npm.cmd run db:migrate -- --apply
npm.cmd run db:verify
```

The runner matches Auth/application/migration targets, checks the ordered hashes and preserves `auth.users` relation identity. Eight migrations0000–0007 reproduce fourteen application tables. Migration0006 enables pgvector in `extensions` and `vector(768)`; do not click-create an alternate schema, edit an applied migration or use `drizzle-kit push`. Phase 8 adds no DDL. Generate/review a new additive migration only when a future schema change is authorized. Keep migration credentials off a public host. [Database reference](DATABASE.md).

Runtime setup needs no native local PostgreSQL installation. Isolated SQL tests do: Windows x64's optional runner downloads a pinned PG 16.15/vector 0.8.2 distribution into ignored storage, with archive checksum/path checks and Windows tar zip/zstd support. It starts loopback 55432 with a new random password, applies all migrations and stops finally. Other platforms can supply a separate local `_test` database with pgvector; `test:integration` rejects nonloopback/shared URLs. Live Supabase is PG 17.11/vector 0.8.2; identical-major-version local coverage is not claimed.

## 5. Supabase Auth and browser sessions

There is no custom login/sign-out API or password store. A future client uses the official Supabase browser client with only the public URL/publishable key, calls legitimate `auth.signInWithPassword` (or a separately implemented supported flow) and `auth.signOut`, observes Auth state and refetches `/api/me`. New-user confirmation remains a Supabase flow. Magic-link/OAuth callback pages and protected Server Components are not implemented; do not assume their routes exist.

Choose one consistent frontend transport:

- **Bearer:** send the current access JWT in `Authorization: Bearer <access-token>`. Refresh legitimately with Supabase when needed. Invalid Authorization never falls back to cookies. Do not hardcode/store tokens in source, exported API examples or URLs.
- **SSR cookie:** use `@supabase/ssr`'s browser client and matching server options. Cookies can be chunked; never build their values/names manually. Route handlers verify with `getUser()` and can persist refresh writes. Production server writes are Secure, SameSite lax, path `/`; the future browser client must also select Secure on HTTPS and avoid a broad Domain. Cookies remain browser-readable for the supported client; XSS-safe rendering matters.

Same-origin browser `fetch('/api/...',{credentials:'same-origin',...})` sends cookies and the browser's Origin. Cookie POST/PATCH/DELETE must have **exact matching Origin**, including scheme/host/port; Referer is not a substitute, and cross-site Fetch Metadata is rejected. No browser cross-origin CORS contract is enabled. Nonbrowser cookie clients must supply Origin themselves. Prefer bearer auth for curl/native clients. `localhost` and `127.0.0.1` are distinct origins.

Every route uses trusted Supabase `getUser`, never decoded claims/user-editable metadata as identity or role authority. **Seven operations** additionally validate the verified session ID against `auth.sessions` and DB-clock token/session expiry: plan generation, approve, reject, reindex, search, health summary and ask. Provider-backed services reverify the same principal after external calls and before publication/results; ask verifies after its embedding and generation stages. Membership and evidence are separately rechecked. Revocation immediately blocks a subsequent sensitive check; sign-out after a final check cannot retroactively recall a response already authorized.

Ordinary CRUD/list/read routes retain Supabase's JWT-until-expiry logout semantics; do not promise immediate token revocation everywhere. Membership removal/demotion and workspace deletion are checked freshly regardless of JWT role claims. On401, refresh once through Supabase or require sign-in; on404 after a workspace switch/membership change, clear its stale state. Auth outages use503 `AUTH_UNAVAILABLE`, not a fake invalid-password claim. Adding authenticated Server Components later requires current Next.js 16/Supabase Proxy cookie synchronization; it does not replace route/service verification. [Official SSR guidance](https://supabase.com/docs/guides/auth/server-side/creating-a-client).

## 6. Complete endpoint inventory

Base URL is `http://127.0.0.1:3000` locally; all paths include `/api`. No hosted base exists. The source-checked [OpenAPI3.1](openapi.yaml) contains **28 paths /45 operations**,43 component schemas, exact request/response/error shapes and synthetic examples. Import it into a compatible API client using private environment values. YAML imports need no expanded alias limit. `x-minimum-role` and `x-live-session` make the following contracts explicit.

Roles below are minimums; Owner inherits Admin/Member/Viewer, Admin inherits Member/Viewer, Member inherits Viewer. `JWT` means trusted Supabase verification, `Live` adds the strict session check. All tenant operations require current active-workspace membership and correct nested ownership. Public health is the sole exception.

| Method | Path                                                                             | Minimum role  | Session |
| ------ | -------------------------------------------------------------------------------- | ------------- | ------- |
| GET    | `/api/health`                                                                    | public        | —       |
| GET    | `/api/me`                                                                        | authenticated | JWT     |
| GET    | `/api/workspaces`                                                                | authenticated | JWT     |
| POST   | `/api/workspaces`                                                                | authenticated | JWT     |
| GET    | `/api/workspaces/{workspaceId}`                                                  | viewer        | JWT     |
| PATCH  | `/api/workspaces/{workspaceId}`                                                  | admin         | JWT     |
| DELETE | `/api/workspaces/{workspaceId}`                                                  | owner         | JWT     |
| GET    | `/api/workspaces/{workspaceId}/members`                                          | viewer        | JWT     |
| PATCH  | `/api/workspaces/{workspaceId}/members/{userId}`                                 | admin         | JWT     |
| DELETE | `/api/workspaces/{workspaceId}/members/{userId}`                                 | admin         | JWT     |
| GET    | `/api/workspaces/{workspaceId}/invitations`                                      | admin         | JWT     |
| POST   | `/api/workspaces/{workspaceId}/invitations`                                      | admin         | JWT     |
| DELETE | `/api/workspaces/{workspaceId}/invitations/{invitationId}`                       | admin         | JWT     |
| POST   | `/api/invitations/accept`                                                        | authenticated | JWT     |
| GET    | `/api/workspaces/{workspaceId}/projects`                                         | viewer        | JWT     |
| POST   | `/api/workspaces/{workspaceId}/projects`                                         | member        | JWT     |
| GET    | `/api/workspaces/{workspaceId}/projects/{projectId}`                             | viewer        | JWT     |
| PATCH  | `/api/workspaces/{workspaceId}/projects/{projectId}`                             | member        | JWT     |
| DELETE | `/api/workspaces/{workspaceId}/projects/{projectId}`                             | admin         | JWT     |
| GET    | `/api/workspaces/{workspaceId}/projects/{projectId}/tasks`                       | viewer        | JWT     |
| POST   | `/api/workspaces/{workspaceId}/projects/{projectId}/tasks`                       | member        | JWT     |
| GET    | `/api/workspaces/{workspaceId}/projects/{projectId}/tasks/{taskId}`              | viewer        | JWT     |
| PATCH  | `/api/workspaces/{workspaceId}/projects/{projectId}/tasks/{taskId}`              | member        | JWT     |
| DELETE | `/api/workspaces/{workspaceId}/projects/{projectId}/tasks/{taskId}`              | member        | JWT     |
| GET    | `/api/workspaces/{workspaceId}/projects/{projectId}/tasks/{taskId}/comments`     | viewer        | JWT     |
| POST   | `/api/workspaces/{workspaceId}/projects/{projectId}/tasks/{taskId}/comments`     | member        | JWT     |
| GET    | `/api/workspaces/{workspaceId}/projects/{projectId}/dependencies`                | viewer        | JWT     |
| POST   | `/api/workspaces/{workspaceId}/projects/{projectId}/dependencies`                | member        | JWT     |
| DELETE | `/api/workspaces/{workspaceId}/projects/{projectId}/dependencies/{dependencyId}` | member        | JWT     |
| GET    | `/api/workspaces/{workspaceId}/projects/{projectId}/risks`                       | viewer        | JWT     |
| GET    | `/api/workspaces/{workspaceId}/audit-events`                                     | admin         | JWT     |
| GET    | `/api/workspaces/{workspaceId}/ai/plan-proposals`                                | admin         | JWT     |
| POST   | `/api/workspaces/{workspaceId}/ai/plan-proposals`                                | admin         | Live    |
| GET    | `/api/workspaces/{workspaceId}/ai/plan-proposals/{proposalId}`                   | admin         | JWT     |
| POST   | `/api/workspaces/{workspaceId}/ai/plan-proposals/{proposalId}/approve`           | admin         | Live    |
| POST   | `/api/workspaces/{workspaceId}/ai/plan-proposals/{proposalId}/reject`            | admin         | Live    |
| GET    | `/api/workspaces/{workspaceId}/documents`                                        | viewer        | JWT     |
| POST   | `/api/workspaces/{workspaceId}/documents`                                        | member        | JWT     |
| GET    | `/api/workspaces/{workspaceId}/documents/{documentId}`                           | viewer        | JWT     |
| PATCH  | `/api/workspaces/{workspaceId}/documents/{documentId}`                           | member        | JWT     |
| DELETE | `/api/workspaces/{workspaceId}/documents/{documentId}`                           | member        | JWT     |
| POST   | `/api/workspaces/{workspaceId}/documents/{documentId}/reindex`                   | member        | Live    |
| POST   | `/api/workspaces/{workspaceId}/search`                                           | viewer        | Live    |
| POST   | `/api/workspaces/{workspaceId}/projects/{projectId}/ai-summary`                  | viewer        | Live    |
| POST   | `/api/workspaces/{workspaceId}/ai/ask`                                           | viewer        | Live    |

<!-- endpoint-inventory-end -->

Comments support creation/listing only, as defined in the MVP contract; there is no invented comment edit/delete API. Proposals create a **new project only**; a supplied existing target is scope-checked then rejected with422. No workspace ownership-transfer/restore/purge route exists.

## 7. Permission matrix and workspace workflow

| Action                                                                          | Owner | Admin | Member | Viewer |
| ------------------------------------------------------------------------------- | ----- | ----- | ------ | ------ |
| Read work/members/docs/risks; search/summary/ask                                | Yes   | Yes   | Yes    | Yes    |
| Create/edit projects/tasks/comments/documents; edges/reindex; delete tasks/docs | Yes   | Yes   | Yes    | No     |
| Rename workspace, manage non-owner members/invites, read audits, delete project | Yes   | Yes   | No     | No     |
| Generate/list/review/approve/reject plans                                       | Yes   | Yes   | No     | No     |
| Soft-delete workspace                                                           | Yes   | No    | No     | No     |
| Remove/demote owner or promote another owner                                    | No    | No    | No     | No     |

Any signed-in user may create a workspace or redeem an available invitation. Creation atomically makes that verified actor its single owner. List/switch with `/api/workspaces`, then refetch that workspace's resources and role. `/me` includes at most50 basic memberships; use the list cursor for more.

Invite creation returns a256-bit opaque token **once**, stored only as SHA256. Share privately and redeem through the JSON POST body, never a query string. Default48 h/one use, bounds1–168 h/1–10 uses, admin/member/viewer only. Listing/revocation reveals safe metadata only. Expired/revoked/exhausted/inactive capabilities share422 `INVITATION_UNAVAILABLE`. Existing membership conflict409 never replaces its role or consumes a use. Removing a member unassigns only their tasks in that workspace atomically; owner removal is prohibited. Workspace deletion is soft and closes all subsequent domain access while retaining history.

## 8. Request, response and pagination conventions

Example HTTP request with synthetic placeholders:

```http
POST /api/workspaces/22222222-2222-4222-8222-222222222222/projects
Authorization: Bearer <access-token>
Content-Type: application/json

{"name":"Synthetic launch","status":"active","description":null}
```

Single success is `{ "data": <resource> }`; lists are **flat** `{ "data": [], "pagination": { "limit":20, "nextCursor":null } }`, not a nested page. Create endpoints return201, ordinary reads/patches/deletes/decisions200. DELETE returns JSON, not204. Use UUID strings, nullable explicit nulls, ISO8601 UTC timestamp strings and camelCase JSON fields. The server owns creator/owner/completion/indexing/approval fields. Nonempty strict patches reject unknown keys; omission preserves a field and null clears only supported nullable fields. Task/project/document no-op patches avoid duplicate audits.

```json
{
  "error": {
    "code": "NOT_FOUND",
    "message": "The resource was not found.",
    "details": null
  },
  "requestId": "11111111-1111-4111-8111-111111111111"
}
```

The code is stable; use `docs/openapi.yaml`/the catalog for exact messages. Error details are always null. Responses carry a random server-generated `X-Request-Id`; keep it when reporting a failure. Private responses/errors are `Cache-Control: private, no-store`; public health is no-store. Infrastructure errors, unsupported methods and pre-handler host limits can have platform-owned bodies; check HTTP/content type before JSON parsing.

Lists default20/max50 and use keyset cursors; `/me`'s embedded membership bound is50. UUID-ascending cursors: workspaces, members (membership ID), invitations, projects, tasks, dependencies, documents and proposals. Comments use oldest-first timestamp/UUID, audits newest-first timestamp with ascending UUID ties; their opaque cursors preserve PostgreSQL microseconds. Pass `nextCursor` unchanged with the same filters until null. Pages are not snapshots of concurrent changes. Unknown/duplicate query keys are rejected. Tasks support status/priority/assignee (`unassigned` or same-workspace UUID); projects status; documents project; proposals status. Exact bounds/schemas: [API usage](API_USAGE.md).

| Status / common code                      | Frontend recovery                                                                                                         |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| 400 `INVALID_REQUEST`;408/413             | Correct input/body size; do not resubmit unchanged invalid data.                                                          |
| 401 `UNAUTHENTICATED`                     | Refresh legitimately once or require sign-in; clear sensitive state on sign-out.                                          |
| 403 `FORBIDDEN`                           | Refetch role; disable the unavailable action. Cookie clients also check Origin.                                           |
| 404 `NOT_FOUND`                           | Missing/inaccessible/inactive/nested mismatch intentionally indistinguishable; clear/refetch scoped state.                |
| 409 graph/approval/source conflicts       | Refetch graph/proposal/document; explain the specific safe code. Never force-complete a blocked task.                     |
| 422 scope/size/analysis limits            | Correct the request or reduce the documented bounded dataset; ordinary CRUD may still work.                               |
| 429 rate/quota/busy                       | Show recoverable waiting/quota state; there is no guaranteed Retry-After timestamp. Avoid automatic polling/retry storms. |
| 502 invalid provider output/grounding     | Preserve work and ask for a later deliberate retry; never apply raw output.                                               |
| 503/504 Auth/DB/model unavailable/timeout | Show temporary unavailability. Inspect current state before retrying non-idempotent creates/generation.                   |

Create/generate operations have no general idempotency key. Repeated approval/rejection returns the original decision/map, same-role membership changes and invitation revocation are safe no-ops, and current-profile reindex returns `alreadyIndexed:true` without another embedding. Ordinary hard deletes return404 on repetition. Refetch related lists/detail/audits/risks after mutations; there is no realtime subscription or optimistic ETag contract.

## 9. Tasks, dependencies and deterministic risks

Task statuses: todo/in_progress/blocked/done; priority low/medium/high/urgent; optional dueAt/current member assignee. Completion requires all direct prerequisites done. Reopen completed dependents before their completed prerequisite. Edges are **prerequisite → dependent**, same workspace/project, no self/duplicate/cycle. Task/project deletion cascades valid children/edges while retaining audits; a project linked by a document cannot be deleted until it is unlinked/deleted. Task `blocked` is manual; computed blockers do not rewrite it.

GET project `/risks` needs no Gemini. It returns `computedAt`, overdue incomplete task IDs, incomplete direct blockers, risk sources (overdue/manual blocked), and deterministic shortest downstream `pathTaskIds`. Exposure is not a prediction of guaranteed future lateness. Bounds:1000 tasks/5000edges,2000source-affected pairs/20000 path-ID occurrences; overflow fails rather than truncating. Paginated reads/deletion remain available for recovery. [Exact rules/error codes](API_USAGE.md#phase-4-dependencies-and-deterministic-risks).

## 10. AI plans and explicit human decisions

Owner/Admin POSTs `{brief,targetProjectId:null}` to `/ai/plan-proposals`. Brief≤5000 units; provider output has≤30 tasks/60edges with valid dates, unique temporary IDs, references and an acyclic graph. A lightweight provider grammar guides generation; unchanged strict plan-v1 Zod/DAG validation is authoritative. The result is a **pending review record**, with **zero created work items**. Do not present draft tasks as persisted tasks.

Review via list/detail, show provider/model/status and proposed content, then obtain a real explicit human decision. POST exact `{}` to `/:proposalId/approve` or `/reject`. Approval transactionally creates one project, todo/unassigned tasks and validated edges, writes every audit, records immutable UUID mapping and marks approved. A repeat/concurrent approval returns `alreadyApplied:true` and the same `resources:{projectId,taskIds,dependencyIds}`; no duplicates. Rejection repeats with `alreadyRejected`; conflicting terminal decisions409. Deleting materialized work does not make approval recreate it. No model action, browser-supplied plan or “continue” button may silently approve. [Full planning contract](API_USAGE.md#phase-5-ai-plan-proposals).

Generation budgets are shared across plan/health/ask: Gemini3 attempts/actor/hour across workspaces and10/workspace/day; mock20/50. One generation in flight/workspace,45 s provider deadline,90 s recoverable reservation. Success and failure count. No automatic model switch, repair call, retry or paid fallback. CRUD/risks remain available when Gemini is unavailable.

## 11. Documents, indexing and embedding compatibility

Create/edit plain text or Markdown; no upload/PDF/HTML execution. Title≤180 units, body≤20000 UTF16 units/40000 UTF8 bytes;≤200 documents/workspace,≤32 chunks/document. Saving requires no AI and returns pending. Explicit Member+ POST `{}` to `/documents/:id/reindex` performs bounded synchronous indexing. States are pending→indexing→indexed/failed, with safe `indexErrorCode`. A90 s abandoned lease recovers on a later operation, not a hidden worker; the frontend should refetch current status and offer deliberate retry.

Body edits atomically increment version/hash and remove stale chunks. Title/project metadata changes preserve embeddings; citations still revalidate current titles. Late indexing cannot publish edited/deleted/revoked data. Chunking is deterministic paragraph-v1,≤900 units/1800 bytes per chunk,≤80code-point overlap. Current-profile repeat indexing is idempotent. Do not label pending/failed documents searchable or show stale cached citations after edits.

Real embeddings use `gemini-embedding-001`,768dimensions, RETRIEVAL_DOCUMENT/QUERY and manual L2 normalization. Mock embeddings are lexical token-hash fixtures, **not** equivalent semantic quality. Provider/model/dimension/space/chunker must match on index and query. Changing provider/model/profile excludes incompatible rows; explicitly reindex each document. Generation's model setting does not change embeddings. Embedding budgets are separate: Gemini10 attempts/actor/hour,30/workspace/day,64/256 text units; mock100/500 attempts,3200/16000 units. One embedding operation/workspace. [Lifecycle and errors](API_USAGE.md#phase-6-documents-and-semantic-search).

## 12. Search, citations and Q&A

POST `/search` `{query,limit?}`: query1–500 units/≤1800 bytes; limit 1–20/default5. Actual pgvector cosine operates only on authorized current compatible rows before ranking/limit, with threshold0.15 and stable ties. Response data includes `provider,model,dimensions:768,hasEvidence,results:[{documentId,chunkId,title,excerpt,score,chunkIndex,contentHash,contentVersion}]`. No raw vector. Similarity is a retrieval heuristic, not factual confidence.

POST `/ai/ask` `{query,limit?}` uses limit 1–5/default5 and the same scoped search. Response data is `{answer,hasEvidence,provider,model,mode,grounding,citations,retrieval}`. Citations are server-owned actual `{documentId,chunkId,title,excerpt,contentHash,contentVersion}`. The model selects exact16–400-character contiguous quotes; it cannot fabricate IDs/text or emit unrestricted paraphrases. Render answer/excerpts as escaped text, or sanitize any future Markdown renderer; never inject document HTML.

No evidence returns HTTP200, `mode:insufficient_evidence`, provider none and empty citations, with **no answer-model call**. All supplied source chunks are revalidated before/after generation; edits/deletes/reindex/profile/title changes yield409 `AI_EVIDENCE_SUPERSEDED`. Discard/refetch stale answers. Quotes prove provenance, not the truth/completeness of documents. The frontend should link citations through authorized document GET, not a guessed storage URL or unverified provider link.

## 13. Grounded project health

POST project `/ai-summary` exact `{}`. Response includes projectId/computedAt, summary/provider/model/mode/fallbackCode, `grounding:validated-extractive`, fingerprint, riskReference, selected facts with real task/path IDs, totalFacts/contextTruncated. It uses deterministic risks/current titles, at most32 context facts/six selections. The provider selects exact server statements; source/title/status/graph/time-boundary changes are rechecked and fail409. No risks returns a deterministic no-model result. Availability/quota/timeout after a reservation can return clearly labeled deterministic fallback; invalid grounding does not silently pass. Keep the full `/risks` data available independently and show the provider/mode/fallback honestly. [Grounding contract](API_USAGE.md#phase-7-grounded-health-and-document-answers).

## 14. Tests, demo and measured evidence

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run test:integration:local # optional native Windows runner, actual SQL
npm.cmd run build
npm.cmd run format:check
npm.cmd run db:verify            # real configured project, read-only
npm.cmd run api:check
npm.cmd audit
```

Unit/SDK transport tests are offline; they do not prove real Auth/Google/PostgreSQL. Integration tests use actual separate local PG/vector with rollback and independent race connections, never a reset of Supabase. Live tests use actual Auth/HTTP/SQL/Data API with the existing synthetic users, not Admin credentials or mocked responses. [Final counts/results](ACCEPTANCE.md), [concurrency/security findings](ACCEPTANCE.md#concurrency-and-security-review).

```powershell
# One-time authorized synthetic Auth provisioning, only if not already set up:
npm.cmd run auth:test-setup
# Same terminal used to start the application:
$env:AI_PROVIDER='mock'
$env:EMBEDDING_PROVIDER='mock'
npm.cmd run build
npm.cmd run start -- --hostname 127.0.0.1
# Separate terminal:
npm.cmd run demo:seed -- --apply
npm.cmd run demo:seed -- --apply
npm.cmd run demo:verify
npm.cmd run api:verify-live
npm.cmd run test:live -- --sign-in
# Optional full live regressions: test:live:phase2 through test:live:phase6
```

Provisioning generates confirmed synthetic example.test users/passwords through the official Auth Admin API, safely reuses a project-bound ignored manifest and never changes real users. It requires a one-time local admin key **only for provisioning**. The demo signs in with the publishable key. Seed is opt-in/idempotent/project-bound with bounded discovery/local locking; raw invite tokens stay in memory, private credentials stay ignored, and no unrelated cleanup occurs. `X-AI-Require-Mock:true` refuses real configured providers before quota/execution. [Detailed demonstration](DEMO.md).

Reproduce performance with `benchmark:graph`, `benchmark:database` and `demo:verify`. [BENCHMARKS.md](BENCHMARKS.md) separates pure1000 task/5000edge CPU, actual local100 task/99edge SQL, actual50 doc/100chunk768 D vector SQL and remote-Auth/DB-inclusive4 task/3edge HTTP. Small sequential measurements are not throughput, SLA, ANN or semantic-quality claims. No new Gemini latency sample was taken in Phase 8: preserved successful Phase 5/6/7 live records are explicitly historical.

## 15. Security, limitations and deferred scope

Fourteen application tables have RLS/no policies and revoked ordinary Data API privileges. Ten restricted helpers have fixed search paths; exactly two pre-existing owner-check helpers are SECURITY DEFINER, eight invokers. No public search/admin RPC exists. Constraints, immutable scope/version triggers, owner invariants, workspace-first locks, per-operation leases and transactionally consistent audits are independently tested. Privileged server SQL and server credential protection remain trust boundaries. Migration verification checks exact public inventory and privilege drift, not merely expected names.

Known limitations: Supabase Free leaked-password protection warning (paid feature, unchanged), intentional RLS INFO notices, three informational FK index-tuning notices/tiny-fixture unused indexes, localPG16/livePG17 coverage difference, coarse workspace serialization, bounded exact search/graphs, manual indexing/retry, heuristic relevance, extractive answers, Free quota/pausing and no SLA. No critical unresolved security finding is accepted as optional. See [audit record](ACCEPTANCE.md) and [hosting prerequisites](DEPLOYMENT_READINESS.md).

Deferred: designed UI, owner transfer, workspace restore/purge, general account deletion, comment edit/delete, binary/PDF ingestion, task embeddings, private project ACLs, realtime/notifications, queues/cache/always-on workers, email sending, integrations, unbounded analytics, production load/relevance evaluation, automatic deployment/paid CI. These are outside the PRD MVP cut line; do not silently add them during frontend work.

## 16. Frontend implementation checklist and Git references

- Wait for the owner's separate Phase 9 authorization/design references; do not select visual design here.
- Pick consistent bearer/SSR transport; configure public Auth values, HTTPS cookie options and refresh/sign-out handling. Add Proxy/callback plumbing only for flows actually implemented.
- Import the45-operation OpenAPI contract; preserve flat pages, opaque cursors, nullable fields, timestamp strings and safe error codes/request IDs. Do not request application tables through Supabase Data API.
- Refetch `/me`/workspace roles on Auth changes, and scoped state on workspace switch/revocation. Gate actions for usability while retaining server authorization as the boundary.
- Implement work/graph/completion conflict recovery and deterministic risk evidence; never infer permission from a browser claim.
- Present proposal drafts separately, require explicit human approval/rejection, and consume idempotent stored resource maps before refetching work.
- Show document index states/manual retry, provider compatibility, source citations/no-evidence/stale-source states and escaped content.
- Label mocks, Gemini, deterministic fallbacks and quota/unavailable states honestly; never silently retry a create/generation or enable billing.
- Run authenticated acceptance against the eventual same-origin integration and, only after separate authorization, hosted deployment configuration/security checks.

Source repository: [Workmesh on GitHub](https://github.com/pulkitdotio/AI-Work-OS). Phase 7 feature baseline: [32e226d](https://github.com/pulkitdotio/AI-Work-OS/commit/32e226d4ca420082dce5fa3498361256760ca349), [15d7c77](https://github.com/pulkitdotio/AI-Work-OS/commit/15d7c77f1070d5078cf2778cc9a70687eed9646d). Phase 8 verified security/contract milestone: [56e3b5f](https://github.com/pulkitdotio/AI-Work-OS/commit/56e3b5ff3f5c324b38bc901d1a59ef9a239fb66d). Final handoff/acceptance commit is recorded in Git history and the owner's completion report; [PROGRESS.md](PROGRESS.md) records the phase boundary and evidence.
