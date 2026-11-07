# API and Auth usage — Phases 1–8

Current integration/sign-off: [BACKEND_HANDOFF.md](BACKEND_HANDOFF.md), [ACCEPTANCE.md](ACCEPTANCE.md). Phase8 adds no endpoint: all45 operations remain implemented. Seven sensitive operations now require live sessions (generation, approve, reject, reindex, search, summary, ask), and provider-backed calls reverify identity before publication/results. Ordinary CRUD retains trusted Supabase JWT-until-expiry semantics; current membership is always enforced. Production SSR writes set Secure. Historical phase verification snapshots below are retained; the handoff/progress record is authoritative for current status. Deployment: NOT DEPLOYED.

## Phase 7 grounded health and document answers

The importable [OpenAPI 3.1 specification](openapi.yaml) covers **all 28 implemented paths / 45 HTTP operations** from Phases 0–7. Generate/check it with `npm run api:generate` / `npm run api:check`; request schemas come from the actual Zod contracts, table/projection schemas describe responses, and route/method coverage is checked against source. `api:verify-live` and demo requests validate actual JSON response bodies with JSON Schema. Domain rules such as tenant membership, cycle detection, UTF-16/UTF-8 limits and nonempty partial patches are still enforced by application validation; schema-valid input is not authorization. All examples are synthetic. Configure the server URL and genuine bearer/SSR session locally; never save a real credential in a committed API client collection.

| Endpoint                                                           | Permission | Request                                                                    | Behavior                                                                                                       |
| ------------------------------------------------------------------ | ---------- | -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `POST /api/workspaces/:workspaceId/projects/:projectId/ai-summary` | Viewer+    | Exact `{}`                                                                 | Bounded explanation of current deterministic task-risk facts.                                                  |
| `POST /api/workspaces/:workspaceId/ai/ask`                         | Viewer+    | `{query,limit?}`; 1–500 UTF-16 units/1800 UTF-8 bytes, limit 1–5 default 5 | Reuses Phase 6 query embedding/scoped search and returns exact attributed source quotations/current citations. |

Both routes use verified Supabase Auth, current active-workspace membership and nested scope. Cookie POSTs require the existing same-origin CSRF check. These potentially long-running AI reads verify that the **verified** JWT's session_id still exists in `auth.sessions`, belongs to the verified user and has not expired, before and after generation. Cookie tokens are reverified after supported SSR session retrieval; unverified decoded claims never authorize a request. Missing/invalid/expired/signed-out identity returns401, nonmember/inactive/nested mismatch404. Phase8 extends strict live-session checks to planning/indexing/search and human decisions; ordinary CRUD preserves its established JWT-expiry contract. No global session setting changes.

### Health facts and deterministic fallback

The service takes an authorized bounded graph snapshot, calls unchanged `computeRisks`, and constructs at most 32 deterministic fact statements with actual task IDs and dependency paths. Only necessary current task titles are additionally read under the same workspace lock. Titles are quoted data, never instructions. A fingerprint includes task statuses/dates/titles, edges and computed risk categories; the recomputation also detects a due date crossing while the provider is running. Titles and referenced paths in the response are server-owned.

The focused generation adapter can select/order at most six statements, but its selected IDs and **exact text** must match the captured facts. It cannot add a task, edge, deadline, probability or unsupported prediction. The server formats the concise narrative, then freshly authorizes and recomputes the fingerprint before success accounting/audit and response. No transaction/lock spans the network call. Larger contexts fail 422 `AI_CONTEXT_LIMIT_EXCEEDED`; the deterministic `/risks` endpoint remains available.

The response contains `projectId`, `computedAt`, `summary`, `provider`, nullable `model`, `mode`, nullable `fallbackCode`, `grounding: validated-extractive`, `fingerprint`, `riskReference`, selected `facts: [{id,text,taskIds,pathTaskIds}]`, `totalFacts` and `contextTruncated`. The selected facts are actual deterministic evidence; `riskReference` points to the full current `/risks` API, and its timestamp/fingerprint distinguish this captured explanation. Context selection may cover only the first32 deterministic facts; it does not claim a complete narrative of a larger project.

No detected overdue/manual/prerequisite risk (including an empty project) returns `provider: deterministic`, `mode: no_risks` without invoking a model. Configured `AI_PROVIDER=mock` returns deterministic selected facts labeled `mock`. Actual successful Gemini output is labeled `gemini`. A reserved provider timeout/unavailability/model/auth/quota failure can return freshly checked deterministic facts with `mode: fallback`, `provider: deterministic`, `model: null` and the safe `fallbackCode`; its attempted model call remains failed and counts toward budgets. Missing configuration before reservation returns 503. Local rate/busy limits remain 429. Invalid model grounding is 502, not a silently accepted fallback; changed evidence 409 and revoked authority401/404 remain distinct. No business record, task status or graph is mutated.

### Extractive Q&A and citation eligibility

Q&A reuses `SearchService`, its actual cosine SQL, current-version/profile filtering and durable query-embedding accounting. It selects at most five chunks with a maximum 16 KiB JSON evidence context, clearly marked as untrusted question/evidence data in a separate user input beneath a fixed system instruction. The model has no tools, SQL execution, actions or access to complete/unrelated documents. Document-internal commands cannot authorize extra reads or writes.

Provider output is a lightweight `{selections:[{id,text}]}` grammar. Strict application validation rejects unknown/foreign/duplicate IDs, extra properties, oversized/malformed JSON and text that is not an exact contiguous16–400-character quotation from that retrieved chunk. The server supplies citation document/chunk IDs, title, chunk contentHash and document contentVersion. It renders an attributed answer such as `The retrieved sources state: "..."`; it does not accept arbitrary model-authored factual prose. Quotations prove provenance, not the truth/completeness of the document or calibrated semantic confidence. A valid quote may still be incomplete or unhelpful; relevance quality requires further evaluation.

After generation, the service rechecks membership/active workspace, every supplied document/chunk's existence, indexed status, version/body hash, indexed token, chunk hash/text/title, embedding provider/model/space/768 dimensions and chunker version. **All context**, including unselected chunks, must remain eligible. Edits/deletion/reindexing/profile/title changes fail closed with409 `AI_EVIDENCE_SUPERSEDED`; membership removal/deactivation denies access. No stale excerpts are returned or substituted.

The answer response is `{answer,hasEvidence,provider,model,mode,grounding,citations,retrieval}`. Citation fields are `{documentId,chunkId,title,excerpt,contentHash,contentVersion}`; retrieval reports provider/model/dimensions. No raw vectors. Empty/incompatible retrieval returns HTTP 200, `hasEvidence:false`, `mode:insufficient_evidence`, `provider:none`, empty citations and a clear insufficient-evidence message **without an answer-generation call**. A model may also abstain with empty selections; provider/model then identify the actual attempted model. Query-embedding errors retain their safe embedding code, and answer-provider failures return safe generation errors rather than invented answers.

### Provider, quotas and demo safety

Both new adapters follow `AI_PROVIDER=mock|gemini` and configured `GEMINI_MODEL` independently of `EMBEDDING_PROVIDER`. They use a dedicated official Google SDK adapter with a tiny selections grammar and strict independent validation; Phase 5 planning schema/plan-v1 are unchanged. The response approach is intentionally **validated-extractive**, rather than claiming that validating citation IDs proves arbitrary paraphrase entailment.

Plan, health and ask share the existing generation-attempt table, actor advisory lock and provider budgets: **Gemini 3 attempts/actor/hour across all workspaces and all three endpoint types; 10/workspace/24hours**. Mock budgets remain 20/50. One generation reservation per workspace, 90-second lease, 45-second model deadline, 2048 output tokens for these new operations,16KiB selection response and bounded SDK transport. Success/failure both count; no automatic retry, paid fallback or separate unmetered Viewer path. Old attempts retain `operation:plan`; new attempts use `health` or `ask`. Embeddings have their separate existing limits. Expired reservations recover on a later authorized operation; no worker is required.

The optional `X-AI-Require-Mock: true` header makes planning, reindex, search, summary and Q&A refuse applicable real configured providers before reservation/execution. It never overrides provider configuration. The [idempotent demo](DEMO.md) uses this guard, real synthetic identities, explicit `demo:seed -- --apply`, `demo:verify` and `api:verify-live`. Audit actions `ai.health_summary` and `ai.answer` contain safe IDs/fingerprints/query hash/provider/attempt metadata, not prompts, full answers/documents, keys or vectors. Success accounting and its corresponding audit are atomic; failed bookkeeping is limited to the initiating reservation even if membership is later removed.

Actual Phase 7 live generation used **exactly one short summary and one short answer** with `gemini-3.5-flash-lite`, confirmed current Free standard pricing/existing-key access and the owner's unchanged no-billing acknowledgement. Both upstream200 in 2977/1313 ms; application200, six exact risk facts and one current source quotation, three HTTP bodies validated against OpenAPI. Retrieval embeddings were mock; no real embedding/planning request, retry, model switch, paid service or work mutation. Independent SQL verified two succeeded `health`/`ask` attempts with null errors and unchanged one project/four tasks/three edges/one proposal. Separate three negative HTTP checks proved the mock-only guard refused the real configured provider without another model call. Full mandatory live mock, regression and final check counts are in [PROGRESS.md](PROGRESS.md); [benchmark scope/results](BENCHMARKS.md) distinguish pure computation, real local SQL/vector search and network-inclusive HTTP.

Public `GET /api/health` and authenticated identity/workspace APIs remain available. Phase 2 adds workspace/member/invitation workflows; Phase 3 adds projects, tasks, comments and admin audit retrieval; Phase 4 adds dependencies and deterministic risks; Phase 5 adds approval-gated AI plan proposals; Phase 6 adds documents and source-based semantic retrieval. Frontend work remains out of scope.

## Phase 6 documents and semantic search

All paths below start with `/api/workspaces/:workspaceId`. They require a genuinely verified Supabase identity, current membership and an active workspace. Viewer can read/search; Member/Admin/Owner can mutate/index. Cross-workspace IDs and inactive workspaces return 404; viewer mutation returns 403; missing/invalid identity returns 401. Private responses use `Cache-Control: private, no-store`. Cookie-authenticated POST/PATCH/DELETE requests require the established same-origin CSRF check, including search POST. The client cannot set creator, workspace, provider, version or indexing fields.

| Method/path                           | Input and result                                                                                                                                                                                                                   |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /documents`                      | `limit` 1–50 (default 20), optional UUID `cursor` and same-workspace `projectId`; ascending immutable UUID order, `data` array and `pagination: {limit,nextCursor}`. Metadata/status only; no bodies/vectors.                      |
| `POST /documents`                     | Strict `{title, body, projectId?}`; 201 with saved document, `indexStatus: pending`, `contentVersion: 1`. No embedding call.                                                                                                       |
| `GET /documents/:documentId`          | Current authorized body, metadata, hash/version and indexing state.                                                                                                                                                                |
| `PATCH /documents/:documentId`        | Strict nonempty subset of `{title, body, projectId}`; omitted fields preserved, null unlinks project. Actual body change invalidates old chunks atomically and increments version; title/project alone preserve the index.         |
| `DELETE /documents/:documentId`       | Hard-deletes this document and cascades its chunks; `{id, deleted: true}`. Audit history remains.                                                                                                                                  |
| `POST /documents/:documentId/reindex` | Exact `{}`; bounded synchronous attempt, returning `{documentId,indexStatus,contentVersion,chunkCount,provider,model,alreadyIndexed}`. Same current profile/chunker returns `alreadyIndexed: true` without another embedding call. |
| `POST /search`                        | Strict `{query,limit?}`; query 1–500 UTF-16 units and ≤1800 UTF-8 bytes, limit 1–20 (default 5). Returns current source evidence and actual cosine scores.                                                                         |

Title is trimmed, nonempty and ≤180 UTF-16 units. Body retains its raw text and must be nonblank, well-formed Unicode, ≤20000 UTF-16 units and ≤40000 UTF-8 bytes. Binary control characters are rejected (tab/CR/LF allowed). No files, HTML rendering, parsing of executable instructions, uploads or PDFs. Each workspace holds at most 200 documents; reaching that cap returns 422 `DOCUMENT_LIMIT_EXCEEDED`. Optional projects must belong to the same workspace. A referenced project cannot be deleted until its documents are explicitly unlinked/deleted (409); this prevents silent document loss.

For example, create a document with:

```json
{
  "title": "Launch Brief",
  "body": "# Launch Brief\nFinish authentication and frontend integration before onboarding QA.",
  "projectId": null
}
```

Then explicitly POST `{}` to its reindex path. Create/edit always works without Gemini configuration or availability. A body edit immediately removes the previous semantic index; reindex is required even when the old index succeeded. No worker or automatic retry is running. `pending → indexing → indexed|failed` is persisted. An interrupted process leaves a 90-second lease; the next authorized embedding operation recovers expired reservations before starting new work. Quota/busy rejection before reservation leaves the current pending/failed state unchanged. A configuration failure records a failed index while retaining the body. Retry the same authorized reindex endpoint after resolving the error; do not loop on quota errors.

The `paragraph-v1` chunker walks Unicode code points in order, caps each chunk at 900 UTF-16 units/1800 UTF-8 bytes, prefers paragraph/heading boundaries in the last 15% of a candidate slice, trims chunk edges and overlaps up to 80 code points. At most 32 nonempty, zero-numbered chunks are permitted; unchunkable input fails before saving. SHA-256 hashes identify raw document bytes and each trimmed chunk. Identical body text gives identical boundaries/hashes. Only body is embedded, so metadata changes need no regeneration.

Search returns:

```text
{data: {provider, model, dimensions: 768, hasEvidence, results: [
  {documentId, chunkId, title, excerpt, score, chunkIndex, contentHash, contentVersion}
]}}
```

Excerpts are actual bounded current chunks, and IDs/hashes/version identify their sources. `score = 1 - cosine_distance`, with a 0.15 minimum; order is distance, document UUID, chunk index, chunk UUID. Empty/irrelevant/incompatible data returns `hasEvidence: false, results: []`; this does not assert the workspace has no related fact. Query embedding failure returns an error, not fabricated results. Raw vectors are never returned. This endpoint retrieves evidence; Phase 7 adds the separately validated `/ai/ask` route described above.

### Embedding configuration, compatibility and limits

`EMBEDDING_PROVIDER=mock` is the independent default; it needs no key/network and works with `AI_PROVIDER=mock`. Its `mock-token-hash-v1` vectors are deterministic lexical fixtures, not production semantic quality. `EMBEDDING_PROVIDER=gemini` uses the existing private key, requires `GEMINI_FREE_TIER_CONFIRMED=true`, `GEMINI_EMBEDDING_MODEL=gemini-embedding-001` and `GEMINI_EMBEDDING_DIMENSIONS=768`. Configuration remains lazy; build and ordinary CRUD require no Gemini access. Generation provider/model and plan validation are unchanged.

The official SDK sends `config: {taskType: 'RETRIEVAL_DOCUMENT'|'RETRIEVAL_QUERY', outputDimensionality: 768, abortSignal}`. Document indexing sends only that authorized body's chunks; search sends only the user's bounded query. All vectors must have exactly 768 finite, nonzero components and are manually L2-normalized. Google recommends 768 among the model's truncated dimensions; this matches the specified storage/query contract and reduces storage versus 3072. See [official embeddings guidance](https://ai.google.dev/gemini-api/docs/embeddings) and [current pricing](https://ai.google.dev/gemini-api/docs/pricing). On 2026-11-07, standard text embedding was free-tier eligible and the existing key could access version 001. The owner confirmed no billing account. No billing, paid fallback or async Batch job is enabled; the SDK's synchronous `batchEmbedContents` transport is a standard request, not the paid asynchronous Batch service.

Compatibility includes provider, model, 768 dimensions, retrieval task convention, normalization version and chunker version. Search excludes incompatible rows **in SQL**. Switching to Gemini does not relabel or compare old mock vectors: POST reindex for each intended document under the new server config. It replaces that document's chunks atomically after success. Do not fabricate metadata or change dimension/model constants to reuse an old index; future contracts require reviewed code/schema changes. There is no global unscoped search or bulk rebuild job.

| Safeguard                                            | Gemini | Mock  |
| ---------------------------------------------------- | ------ | ----- |
| Attempts per actor, rolling hour (across workspaces) | 10     | 100   |
| Attempts per workspace, rolling 24 hours             | 30     | 500   |
| Text inputs per actor/hour                           | 64     | 3200  |
| Text inputs per workspace/24 hours                   | 256    | 16000 |

Both success and failure consume reserved budgets; a document consumes one attempt and one text unit per chunk, a query one attempt/unit. Generation accounting is separate. One embedding operation can be in flight per workspace. Reservations and actor-wide advisory locks make these limits durable across processes. Provider deadline is 45 seconds, reservation lease 90 seconds, response cap 512 KiB, maximum one SDK HTTP attempt, and no automatic retry. These are conservative application caps, not a promise of Google's current quota.

Safe errors include `EMBEDDING_NOT_CONFIGURED` (503), `EMBEDDING_REQUEST_REJECTED` (502), `EMBEDDING_UNAVAILABLE` (503), `EMBEDDING_QUOTA_EXCEEDED`/`EMBEDDING_RATE_LIMITED`/`EMBEDDING_BUSY` (429), `EMBEDDING_TIMEOUT` (504), `EMBEDDING_INVALID_RESPONSE` (502), and `INDEX_SUPERSEDED` (409) when content changes during indexing. No upstream bodies, keys or raw vectors are exposed. Missing authority remains its ordinary authorization error rather than a provider error.

### Reproduce the two-workspace isolation demo

Use the existing synthetic users (run `npm run auth:test-setup` only if local fixture configuration needs provisioning/refresh). In PowerShell, start the loopback app with mock embeddings:

```powershell
$env:AI_PROVIDER='mock'
$env:EMBEDDING_PROVIDER='mock'
npm.cmd run build
npm.cmd run start -- --hostname 127.0.0.1
# In a separate terminal:
npm.cmd run test:live:phase6
npm.cmd run test:live:phase5
```

The Phase 6 harness uses public-key sign-in for the existing two users, creates labeled workspace A/B fixtures, indexes **identical text/vectors** in both, then searches A. SQL filters to A before cosine/order/limit, so B cannot become a result even with equal similarity. It checks foreign detail/reindex/search denial, viewer read/search and mutation rejection, edits/deletes, failure/retry, a synthetic expired lease, member removal, workspace deactivation, CSRF, audits and 36 direct Data API denials. It uses no admin key for these requests and never prints fixture passwords/tokens. Only clearly labeled generated records are mutated; no unrelated cleanup. Earlier failed harness runs left additional labeled fixtures; only completed result records count as passing.

For a separately authorized minimal real smoke, stop the mock server, set `EMBEDDING_PROVIDER=gemini` and the Free acknowledgement locally, keep `AI_PROVIDER=mock`, start the app, then run `npm.cmd run test:live:embeddings`. That command makes at most one short document embedding and one query embedding, stops on provider error, and records checkpoints in ignored `.local/phase6-gemini-embedding-result.json`. Do not blindly repeat it if a later assertion fails: inspect the checkpoint first. It does not use a generation model or approve any AI plan.

Actual 2026-11-07 results: **62 mock-provider HTTP checks + 36 Data API denials**, **90 prior-proposal mock HTTP checks + 24 Data API denials**, and separately **11 HTTP checks with exactly two real Gemini embedding calls**. The real same-workspace source scored **0.75697399634278**; both upstream responses were 200. Actual SQL independently confirmed one current indexed chunk, 768 dimensions, norm 0.999999997082668 and two succeeded attempts. Mock injected quota failure and expired-lease fixtures do not claim observed Gemini outages. Normal unit/integration suites make zero Gemini calls. Safe live evidence stays ignored under `.local/`; no credentials or vectors are committed.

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

Cookie sessions use a new `@supabase/ssr` server client per request with Next.js `cookies().getAll/set`. Route handlers can persist refreshed cookies before producing a response. Every private response, including errors, uses `Cache-Control: private, no-store`. Cookie-authenticated POST/PATCH/DELETE requests require an exact matching `Origin`; bearer clients are not subject to that cookie CSRF check. Next.js normalizes loopback URLs, so the guard preserves the actual loopback Host before comparing origins; localhost and 127.0.0.1 remain distinct origins. Do not spoof Host or rely on X-Forwarded-Host. Phase 1–2 JSON bodies are limited to 2048 UTF-8 bytes even without Content-Length; Phase 3 text-bearing routes allow 32 KiB as detailed below. All retain the five-second total read deadline.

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

Audit events include workspace.updated/deactivated, membership.role_changed/removed, invitation.created/revoked/redeemed and the original workspace.created. Actor IDs, entity IDs, timestamps and safe metadata are persisted in the mutation transaction. Ordinary users cannot modify audit records. Phase 3 adds the paginated audit-reading endpoint described below. Since Phase 3, removing a member also unassigns their tasks in that workspace and appends safe assignment audits atomically.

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

## Phase 3 — Projects, tasks, comments and audit history

All operations use the established verified bearer/SSR-cookie identity, private no-store responses and cookie CSRF protection. Every nested UUID is validated, the active workspace is locked and current membership/permission is rechecked, then the project/task must match all URL IDs. A valid role in one workspace does not authorize another workspace. Missing/inaccessible/mismatched/inactive resources return 404; a current member lacking permission receives 403.

| Method | Path                                                                      | Permission  |
| ------ | ------------------------------------------------------------------------- | ----------- |
| GET    | `/api/workspaces/:workspaceId/projects`                                   | Viewer+     |
| POST   | `/api/workspaces/:workspaceId/projects`                                   | Member+     |
| GET    | `/api/workspaces/:workspaceId/projects/:projectId`                        | Viewer+     |
| PATCH  | `/api/workspaces/:workspaceId/projects/:projectId`                        | Member+     |
| DELETE | `/api/workspaces/:workspaceId/projects/:projectId`                        | Admin/Owner |
| GET    | `/api/workspaces/:workspaceId/projects/:projectId/tasks`                  | Viewer+     |
| POST   | `/api/workspaces/:workspaceId/projects/:projectId/tasks`                  | Member+     |
| GET    | `/api/workspaces/:workspaceId/projects/:projectId/tasks/:taskId`          | Viewer+     |
| PATCH  | `/api/workspaces/:workspaceId/projects/:projectId/tasks/:taskId`          | Member+     |
| DELETE | `/api/workspaces/:workspaceId/projects/:projectId/tasks/:taskId`          | Member+     |
| GET    | `/api/workspaces/:workspaceId/projects/:projectId/tasks/:taskId/comments` | Viewer+     |
| POST   | `/api/workspaces/:workspaceId/projects/:projectId/tasks/:taskId/comments` | Member+     |
| GET    | `/api/workspaces/:workspaceId/audit-events`                               | Admin/Owner |

All three creation endpoints return 201; other successful operations return 200. No comment PATCH/DELETE or audit mutation endpoint exists. Project status is metadata and does not automatically change child tasks or prohibit further edits.

### Payloads and lifecycle

Project creation:

```json
{
  "name": "SaaS Product Launch",
  "description": "Launch brief",
  "status": "planned"
}
```

`name` is trimmed, nonempty, at most 160 UTF-16 units. Description is nullable, at most 4000; default null. Status is planned/active/on_hold/completed, default planned. PATCH allows any nonempty subset of those fields. Example `{ "description": null }` clears description without resetting name/status. Unknown fields or an empty patch return 400.

Project GET/POST/PATCH response example:

```json
{
  "data": {
    "id": "33333333-3333-4333-8333-333333333333",
    "workspaceId": "22222222-2222-4222-8222-222222222222",
    "name": "SaaS Product Launch",
    "description": "Launch brief",
    "status": "planned",
    "createdBy": "11111111-1111-4111-8111-111111111111",
    "createdAt": "2026-11-06T07:00:00.000Z",
    "updatedAt": "2026-11-06T07:00:00.000Z"
  }
}
```

Task creation:

```json
{
  "title": "Implement authentication API",
  "description": "Build and test endpoints",
  "status": "todo",
  "priority": "high",
  "dueAt": "2026-12-15T12:00:00Z",
  "assigneeId": null
}
```

| Field       | Validation/default                                      | PATCH behavior                                    |
| ----------- | ------------------------------------------------------- | ------------------------------------------------- |
| title       | Trimmed, 1–200 UTF-16 units, required on creation       | Omission preserves title                          |
| description | Nullable, max 4000; default null                        | Null clears; omission preserves                   |
| status      | todo/in_progress/blocked/done; default todo             | Manual transition rules below                     |
| priority    | low/medium/high/urgent; default medium                  | Omission preserves                                |
| dueAt       | Nullable valid ISO instant with Z/offset; default null  | Null clears; equivalent offset instant is a no-op |
| assigneeId  | Nullable UUID of current workspace member; default null | Null unassigns; supplied member revalidated       |

Task GET/POST/PATCH returns all stored camelCase fields: `id`, `workspaceId`, `projectId`, `title`, `description`, `status`, `priority`, `dueAt`, `assigneeId`, `createdBy`, `createdAt`, `updatedAt`, `completedAt`. Timestamps serialize as ISO UTC strings, nullable dates as null. Creator/completion/tenant/identity fields cannot be supplied by clients.

Creating or entering done sets `completedAt` using PostgreSQL's clock. Repeating done or editing another field on a done task preserves completion. Reopening to any other valid status clears it. Phase 4 adds the prerequisite/reopening restrictions below. `blocked` remains manually stored; computed dependency blockers never overwrite status.

Project/task effective no-op patches return the current row without changing timestamps or appending an audit. Other successful patches update `updatedAt`. Names/titles/bodies reject NUL characters and invalid/unknown fields. Phase 3 POST/PATCH JSON has a 32 KiB actual-byte cap and the existing five-second total read deadline; Phase 1–2 endpoint limits remain unchanged. Strict schemas still enforce field limits even within that byte cap.

Assignments may target any current workspace role, including viewer. Nonexistent/foreign-workspace/removed assignees receive generic 422 `INVALID_ASSIGNEE`, without a user-existence lookup response. Removing a member unassigns only their tasks in that workspace and logs each cleanup plus membership removal in one transaction. Task status and completion stay intact; assignments in other workspaces remain. Concurrent member removal and assignment cannot leave an inactive assignee.

### Comments, deletion and audit history

Create a comment with exactly `{ "body": "Authentication API is ready for testing." }`. Body is trimmed, nonempty and capped at 2000 UTF-16 units. Author always comes from verified identity. HTTP 201 data contains `id`, `workspaceId`, `projectId`, `taskId`, `authorId`, `body`, `createdAt`. No Auth metadata is exposed.

Project/task DELETE returns `{ "data": { "id": "<target-uuid>", "deleted": true } }`. Project deletion hard-deletes its tasks/comments; task deletion hard-deletes only that task/comments. Other projects/workspaces and the workspace audit history remain. Missing/repeated deletion returns 404. Workspace DELETE continues to soft-delete and retain domain records, making all project/task/comment/audit APIs inaccessible. No restoration/purge or comment mutation endpoint exists.

Audit events include project.created/updated/deleted, task.created/updated/status_changed/assigned/deleted and task.comment_created, alongside existing workspace/member/invitation events. Multiple task-change events in one request share the mutation transaction. Task updates record changed field names and status/assignment summaries, not complete descriptions or comment bodies. Member-removal cleanup records `reason: membership_removed`. A failed mutation/audit leaves no partial data or history entry.

Audit GET response example:

```json
{
  "data": [
    {
      "id": "66666666-6666-4666-8666-666666666666",
      "workspaceId": "22222222-2222-4222-8222-222222222222",
      "actorUserId": "11111111-1111-4111-8111-111111111111",
      "actorType": "user",
      "action": "task.status_changed",
      "entityType": "task",
      "entityId": "44444444-4444-4444-8444-444444444444",
      "metadata": {
        "projectId": "33333333-3333-4333-8333-333333333333",
        "previousStatus": "todo",
        "status": "done"
      },
      "createdAt": "2026-11-06T07:00:00.000Z"
    }
  ],
  "pagination": { "limit": 20, "nextCursor": null }
}
```

Only admin/owner may retrieve audits. Ordinary users cannot alter/delete audit records, and Data API access remains default-deny. Backend SQL independently enforces workspace scopes; privileged ORM access is not secured by RLS alone.

### Pagination and filters

All Phase 3 lists use `limit` 1–50 (default 20), optional cursor, and the flat `{ data: [], pagination: { limit, nextCursor } }` envelope. Unknown and duplicate query keys are rejected, as are malformed filters/cursors.

- Projects: ascending UUID; optional `status=planned|active|on_hold|completed`. Cursor is the last project UUID.
- Tasks: ascending UUID; optional `status`, `priority`, and `assigneeId=<uuid>|unassigned`. Filters combine with AND. Cursor is the last task UUID; every query also constrains workspace and project.
- Comments: oldest-first createdAt, ascending UUID ties. Cursor is an opaque validated base64url timestamp/UUID pair, returned in `nextCursor`.
- Audits: newest-first createdAt, ascending UUID ties. Uses the same opaque cursor format. Full PostgreSQL microseconds are retained internally so events sharing a millisecond do not repeat or disappear. API timestamp display remains ordinary ISO milliseconds.

Pass `nextCursor` back unchanged with the same filters. Cursors are untrusted positioning input, never authorization. Pages are keyset continuations rather than snapshots of concurrent changes. Do not substitute a UUID for a comment/audit cursor or decode/rebuild its timestamp using JavaScript Date.

### End-to-end Postman walkthrough

Use a private Postman environment with `base=http://127.0.0.1:3000/api`, `tokenA`, `tokenB`, `workspaceId`, `projectId`, `taskId`, `userBId`, and `invitationToken`. Keep credential/token values local and out of shared exports. Authenticate both existing test users legitimately first; ordinary calls never use an Admin key. Save returned IDs manually from successful creation responses.

1. A: `POST {{base}}/workspaces`, bearer `{{tokenA}}`, JSON `{ "name": "Phase 3 demo" }`. Save workspaceId.
2. A: `POST {{base}}/workspaces/{{workspaceId}}/invitations`, JSON `{ "role": "member" }`. Save the one-time token privately.
3. B: `POST {{base}}/invitations/accept`, bearer `{{tokenB}}`, JSON `{ "token": "{{invitationToken}}" }`. Save userBId from response. A could instead invite viewer, then PATCH the member's role to member after testing read-only denials.
4. B: `POST {{base}}/workspaces/{{workspaceId}}/projects`, JSON `{ "name": "Launch", "status": "active" }`. Save projectId. A and B can GET this project; an unrelated workspace's user receives 404.
5. B: `POST {{base}}/workspaces/{{workspaceId}}/projects/{{projectId}}/tasks`, JSON `{ "title": "Authentication API", "priority": "high", "assigneeId": "{{userBId}}", "dueAt": "2026-12-15T12:00:00Z" }`. Save taskId. Create a second unassigned task for pagination/filter checks.
6. B: PATCH that task with `{ "status": "done" }`, then `{ "title": "Authentication API ready" }`; completion time must be unchanged. Reopen with `{ "status": "in_progress", "dueAt": null }`; completion becomes null and omitted fields remain intact.
7. B: POST the task's `/comments` with `{ "body": "Ready for integration testing." }`. GET `/comments?limit=1` and continue using its returned cursor.
8. A or B: GET `/tasks?priority=high&assigneeId={{userBId}}&limit=1`; verify filtering and continue by cursor. Try a mismatched project/task path and expect 404.
9. B as member: GET `/audit-events` and DELETE the project both return 403. A can retrieve the audit list. A may promote B to admin through the membership endpoint, after which B may read audits/delete projects.
10. A: DELETE B's membership. The task remains, becomes unassigned, and audit records cleanup; B immediately loses access. Reassigning B now returns 422.
11. A: DELETE the task; its comments disappear and task.deleted remains in audit. DELETE the project; project.deleted remains. A may then DELETE the workspace to deactivate it; all subsequent domain paths return 404.

This walkthrough is fully exercised by `npm run test:live:phase3`, which also checks cookie success/CSRF, invalid/expired tokens, all nested denial surfaces, SQL results and anonymous/JWT Data API denial. Its two test users are reused with public-key sign-in. Generated records are labeled synthetic. Only project IDs created by that invocation are deleted through authenticated APIs; its shared workspace is soft-deleted with retained audits/domain data. Private fixture workspaces are reused. Interrupted runs can leave labeled fixtures for inspection; no cleanup touches unrelated data.

Run `npm run test:live:phase3` alongside the production server after migration. Result-only flags/counts/time are saved to ignored `.local/phase3-live-result.json`; credentials remain in memory. Existing `test:live -- --sign-in`, `test:live:phase2`, and `test:expiry` are separate regression checks. PostgreSQL concurrency/rollback proof comes from `test:integration:local`, not from mocked unit tests or a claim of live stress benchmarking.

## Phase 4 dependencies and deterministic risks

All paths below are under `/api/workspaces/:workspaceId/projects/:projectId`. Both nested IDs must match an active workspace and its project. Existing Auth, current membership, exact-origin cookie CSRF, private no-store responses and safe errors apply.

| Method | Suffix                        | Permission | Result                                |
| ------ | ----------------------------- | ---------- | ------------------------------------- |
| GET    | `/dependencies`               | Viewer+    | Flat paginated edge list              |
| POST   | `/dependencies`               | Member+    | New edge, HTTP 201                    |
| DELETE | `/dependencies/:dependencyId` | Member+    | `{ data: { id, deleted: true } }`     |
| GET    | `/risks`                      | Viewer+    | Computed facts and evidence, HTTP 200 |

POST takes exactly `{ "prerequisiteTaskId": "<task-A-uuid>", "dependentTaskId": "<task-B-uuid>" }`. Direction **A → B** means A must finish before B can complete. Both tasks must belong to the requested workspace and project; missing, foreign or mismatched resources return 404 `NOT_FOUND` before semantic graph errors. Accepted UUIDs are canonicalized to lowercase for graph comparisons, matching PostgreSQL. Clients cannot set edge ID, creator, creation time or scope. JSON is capped at 2048 actual UTF-8 bytes with the existing five-second read deadline.

Edge responses contain `id`, `workspaceId`, `projectId`, `prerequisiteTaskId`, `dependentTaskId`, `createdBy`, `createdAt`. The verified actor supplies createdBy. GET accepts only `limit` 1–50 (default 20) and optional UUID `cursor`, ordered ascending edge UUID. It uses the same `{ data: [], pagination: { limit, nextCursor } }` envelope as tasks. Unknown/duplicate parameters are invalid. Pagination remains available even when a graph exceeds analysis limits. DELETE requires the exact edge/project/workspace relationship; missing or repeated deletion is 404. There is no edge PATCH; remove/recreate to change direction.

| Code                      | Status | Meaning                                                                                               |
| ------------------------- | ------ | ----------------------------------------------------------------------------------------------------- |
| `DEPENDENCY_SELF`         | 409    | A task cannot depend on itself                                                                        |
| `DEPENDENCY_EXISTS`       | 409    | Exact directed edge exists                                                                            |
| `DEPENDENCY_CYCLE`        | 409    | Dependent already reaches proposed prerequisite                                                       |
| `PREREQUISITE_INCOMPLETE` | 409    | Completing a task or adding an edge would leave a completed dependent with an incomplete prerequisite |
| `DEPENDENT_COMPLETED`     | 409    | Reopening a prerequisite requires reopening its directly completed dependents first                   |
| `GRAPH_INVALID`           | 409    | Stored graph violates structural/completion invariants; analysis fails closed                         |
| `GRAPH_LIMIT_EXCEEDED`    | 422    | Snapshot or complete risk evidence exceeds documented bounds; no partial findings                     |

Completion checks run in the same transaction/lock as the PATCH, before timestamp/field changes or audits. Rejected changes preserve the entire row and history. Repeated status updates and unrelated edits retain Phase 3 semantics. Adding a done prerequisite to a done dependent is allowed if acyclic; an incomplete prerequisite to a done dependent is rejected. No status cascade, override, automatic completion or implicit graph repair exists. Deleting an edge/prerequisite removes that requirement. Task deletion cascades both incoming and outgoing edges; project deletion cascades its entire graph. Their task.deleted/project.deleted audits include `dependenciesDeleted`; explicit edge changes create `task.dependency_added`/`task.dependency_removed` with project ID and both task IDs, entity type `task_dependency`. Every mutation and audit commits or rolls back together. Workspace soft deletion retains graph/history but closes all access.

GET `/risks` accepts no query parameters or client clock. It takes one server `computedAt` instant after reading the protected snapshot; pure logic accepts an injected Date for deterministic tests. It returns `{ data: { projectId, computedAt, overdueTaskIds, blockedTasks, riskSources, downstreamImpact } }`:

- **Overdue:** incomplete, dueAt exists, and dueAt is strictly earlier than computedAt. Equality is not overdue. Completed historical deadlines are excluded; dates use UTC instants.
- **Dependency-blocked:** each incomplete task with at least one incomplete direct prerequisite yields `{ taskId, incompletePrerequisiteIds, reason: "prerequisite_incomplete" }`. This is independent of manual status. A manual in_progress task may be dependency-blocked; a manually blocked task may have no dependency blocker. Completed tasks are excluded.
- **Risk source:** incomplete and overdue or manually blocked. `riskSources` lists taskId and ordered reasons (`overdue`, `manual_blocked`). No due date, planned duration, probability or forecast is invented.
- **Downstream exposure:** iterative BFS along outgoing edges from every source yields each distinct source/affected incomplete pair with `pathTaskIds` containing both endpoints. This is exposure, not proof of a missed future deadline. Choose the shortest path; equal-length paths use lexicographically smallest task-ID sequences via sorted neighbors. Sort task/source/affected IDs ascending; no duplicate diamond pairs. Never cross a completed intermediate. The completion invariant actually rules out incomplete ancestors of completed nodes; inconsistent snapshots fail closed rather than silently suppressing contradictions. Disconnected components stay separate.

The same snapshot and timestamp always produce identical ordered output without mutating tasks or audits. Empty projects yield empty arrays. Algorithms are iterative adjacency-list BFS plus a Kahn validation pass, without recursive call stacks or enumeration of all paths. Cycle insertion checks reachability from dependent back to prerequisite while holding the transaction lock.

**Limits:** analysis and dependency insertion support at most 1000 project tasks and 5000 edges. Repository queries fetch at most limit+1 and reject overflow. A single risk result permits at most 2000 source/affected pairs and 20000 total task-ID occurrences across evidence paths. Exceeding any limit rejects the entire operation with 422, never a truncated or misleading report. A graph can exceed task limits through ordinary task creation; paginated reads, task edits/deletion, edge deletion and project deletion remain available for recovery. Completion checks use scoped EXISTS queries, independent of snapshot limits. Risk output is bounded by these counts (including at most 5000 prerequisite IDs), not a claim of unbounded project support.

### Reproduce the backend-delay demonstration

Use the private authenticated API-client setup above with two existing users and a labeled synthetic workspace/project. No Admin key is used for application calls.

1. Create four todo tasks: **Backend API**, **Frontend Integration**, **QA**, **Launch**. Save IDs A, B, C, D in your private client environment.
2. POST dependencies A → B, B → C, C → D. GET `/dependencies?limit=1` and follow each nextCursor to retrieve all three edges. Attempt D → A (409 DEPENDENCY_CYCLE), A → A (409 DEPENDENCY_SELF) and A → B again (409 DEPENDENCY_EXISTS).
3. PATCH B status done while A is todo: 409 PREREQUISITE_INCOMPLETE. Complete A, then B: allowed. Attempt to reopen A: 409 DEPENDENT_COMPLETED. Reopen B, then A: allowed.
4. PATCH A with `{ "status": "blocked", "dueAt": "<a-real-UTC-instant-earlier-than-now>" }`. GET `/risks`. A is overdue and manually blocked; B/C/D have direct incomplete prerequisites. Downstream impact includes A→B, A→B→C and A→B→C→D. Stored B status remains its manual value. This answers which work is blocked and which downstream activities are exposed without calling an LLM.
5. Before inviting B's user, verify unrelated-user graph/risk reads and writes return 404. Invite as viewer: reads work, writes return 403. Promote to member: legitimate writes work. Try task/edge IDs from another project/workspace: 404.
6. Remove an edge or delete its prerequisite and verify requirements/impacts change. Delete a project: edges disappear and safe audit history remains. Deactivate a workspace: all four paths return 404 while retained graph rows remain inaccessible.

`npm run test:live:phase4` automates this against `npm start` after a production build and reviewed migration. It reuses the two synthetic identities with public-key sign-in, keeps tokens in memory, checks SQL/audits and anonymous/A/B Data API denial, exercises actual SSR cookies/CSRF, and writes result-only evidence to ignored `.local/phase4-live-result.json`. Only invocation-owned synthetic A project/task IDs are hard-deleted; generated workspaces are deactivated and B's graph/history retained. Interrupted runs can retain clearly labeled fixtures. No unrelated records, existing real users, environment files or global Auth settings are changed. Concurrency proof is a separate isolated PostgreSQL suite, not a claim of live stress testing.

`npm run benchmark:graph` uses 1000 synthetic tasks, 5000 DAG edges, one risk source and 100 measured pure computeRisks calls after ten warmups. It reports hardware/method/p50/p95 in ignored `.local/phase4-benchmark.json`. It excludes Auth, HTTP, database and serialization. This is not an API latency benchmark.

### Observed synthetic live response

This is the actual `/risks` payload captured by the final production walkthrough at 2026-11-06T08:28:41.771Z. IDs refer only to that invocation's synthetic data; its demonstration project was subsequently deleted through the authorized API and audit history retained.

| Task ID                                | Synthetic task       |
| -------------------------------------- | -------------------- |
| `51c35f20-baa0-4204-89c8-1ef42581e036` | Backend API          |
| `3effcc5e-9d0f-4876-8df0-9028c86f480f` | Frontend Integration |
| `a43ddfa2-bd8e-4c17-ac40-331d480478cd` | QA                   |
| `436734ec-d07e-4515-a982-d1909bc182b0` | Launch               |

```json
{
  "data": {
    "projectId": "7b1f596f-7819-4446-8c05-0c7b0510cf8a",
    "computedAt": "2026-11-06T08:28:28.037Z",
    "overdueTaskIds": ["51c35f20-baa0-4204-89c8-1ef42581e036"],
    "blockedTasks": [
      {
        "taskId": "3effcc5e-9d0f-4876-8df0-9028c86f480f",
        "incompletePrerequisiteIds": ["51c35f20-baa0-4204-89c8-1ef42581e036"],
        "reason": "prerequisite_incomplete"
      },
      {
        "taskId": "436734ec-d07e-4515-a982-d1909bc182b0",
        "incompletePrerequisiteIds": ["a43ddfa2-bd8e-4c17-ac40-331d480478cd"],
        "reason": "prerequisite_incomplete"
      },
      {
        "taskId": "a43ddfa2-bd8e-4c17-ac40-331d480478cd",
        "incompletePrerequisiteIds": ["3effcc5e-9d0f-4876-8df0-9028c86f480f"],
        "reason": "prerequisite_incomplete"
      }
    ],
    "riskSources": [
      {
        "taskId": "51c35f20-baa0-4204-89c8-1ef42581e036",
        "reasons": ["overdue", "manual_blocked"]
      }
    ],
    "downstreamImpact": [
      {
        "sourceTaskId": "51c35f20-baa0-4204-89c8-1ef42581e036",
        "affectedTaskId": "3effcc5e-9d0f-4876-8df0-9028c86f480f",
        "pathTaskIds": [
          "51c35f20-baa0-4204-89c8-1ef42581e036",
          "3effcc5e-9d0f-4876-8df0-9028c86f480f"
        ]
      },
      {
        "sourceTaskId": "51c35f20-baa0-4204-89c8-1ef42581e036",
        "affectedTaskId": "436734ec-d07e-4515-a982-d1909bc182b0",
        "pathTaskIds": [
          "51c35f20-baa0-4204-89c8-1ef42581e036",
          "3effcc5e-9d0f-4876-8df0-9028c86f480f",
          "a43ddfa2-bd8e-4c17-ac40-331d480478cd",
          "436734ec-d07e-4515-a982-d1909bc182b0"
        ]
      },
      {
        "sourceTaskId": "51c35f20-baa0-4204-89c8-1ef42581e036",
        "affectedTaskId": "a43ddfa2-bd8e-4c17-ac40-331d480478cd",
        "pathTaskIds": [
          "51c35f20-baa0-4204-89c8-1ef42581e036",
          "3effcc5e-9d0f-4876-8df0-9028c86f480f",
          "a43ddfa2-bd8e-4c17-ac40-331d480478cd"
        ]
      }
    ]
  }
}
```

## Phase 5 AI plan proposals

All five operations below are under `/api/workspaces/:workspaceId/ai/plan-proposals` and require **Admin or Owner**. Member/Viewer are denied even on lists/review or repeated decisions. Identity is Supabase-verified and current membership is checked under the active-workspace transaction lock. Foreign/missing proposal IDs return 404; a real member with an insufficient role gets 403. All responses are private/no-store and cookie mutations retain exact-origin CSRF protection. There is no proposal PATCH/DELETE route, automatic approval or model-controlled action executor.

| Method | Suffix                 | Purpose                                                   |
| ------ | ---------------------- | --------------------------------------------------------- |
| POST   | none                   | Generate and store a validated pending proposal, HTTP 201 |
| GET    | none                   | Cursor-paginated metadata, optional status filter         |
| GET    | `/:proposalId`         | Review the stored brief, validated plan and metadata      |
| POST   | `/:proposalId/approve` | Explicit human approval and atomic materialization        |
| POST   | `/:proposalId/reject`  | Reject pending without creating work                      |

Generate with exactly `{ "brief": "Synthetic demo: plan an onboarding API release.", "targetProjectId": null }`. Brief is trimmed, nonempty, max 5000 UTF-16 units and rejects NUL. Unknown fields are invalid. The generation body is limited to 32 KiB actual UTF-8 bytes and the existing five-second read deadline. A valid response stores **zero projects, tasks and dependencies**. A same-workspace non-null target returns 422 TARGET_PROJECT_UNSUPPORTED after scope validation; a foreign/missing target returns 404. This version supports creating a new project on approval, with no partial append workflow.

Generation returns `{ data: { id, workspaceId, targetProjectId, createdBy, brief, proposedPlan, status, provider, model, schemaVersion, promptVersion, errorCode, approvedBy, approvedAt, rejectedBy, rejectedAt, createdResourceMap, createdAt, updatedAt } }`. Initial status is pending and decision/mapping fields are null. Creator always comes from verified Auth. GET detail revalidates stored plan/version before returning it. GET list accepts limit 1–50 (default 20), UUID cursor and optional pending/approved/rejected/failed status. Unknown/duplicate query keys are rejected. Order is ascending proposal UUID with the existing flat data/pagination envelope. Lists omit brief/plan/mapping and include counts plus safe version/provider/lifecycle metadata.

### Provider configuration and free-tier use

`AI_PROVIDER=mock` is the default, deterministic four-task/three-edge fixture. It uses no Gemini key, model, credits or network and is always labeled mock / mock-plan-v1. The fixed offline fixture does not claim live AI tailoring to every brief. The official @google/genai 3.0.0 adapter is server-only and loaded lazily for generation; neither approval nor ordinary CRUD invokes it.

Gemini requires the existing private GEMINI_API_KEY, a bare model ID in GEMINI_MODEL, AI_PROVIDER=gemini and GEMINI_FREE_TIER_CONFIRMED=true. Confirmation is an explicit operational acknowledgement after reviewing current pricing and the project's billing tier, not a guarantee inferred from an API key. No billing, paid fallback, grounding, tools, image generation, automatic retries or external execution is enabled.

The selected configurable model is **gemini-3.5-flash-lite**. On 2026-11-06, read-only SDK metadata with the existing key confirmed version **3.5-flash-lite-07-2026** and generateContent. The official [model page](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite) advertises structured outputs; [current standard pricing](https://ai.google.dev/gemini-api/docs/pricing#gemini-3.5-flash-lite) lists free input/output. The owner confirmed no billing account/payment method. Its documented default is minimal thinking, so no override is set. The example selects this model explicitly; the provider has no built-in model/fallback and private env files are unchanged. **The newly authorized live request succeeded: upstream 200, API 201, four strictly validated tasks/three edges, one pending proposal and zero work items. Phase 5 PASS.** Earlier 3.8 failures and the former 3.5 full-schema 400 remain historical evidence in PROGRESS.md; they do not describe current acceptance.

The adapter omits unsupported candidateCount and sampling overrides. SDK 3.0.0 uses the stable /v1/models/<configured-model>:generateContent endpoint with responseMimeType application/json and responseJsonSchema. The provider-facing **geminiPlanOutputSchema** is an 804-byte grammar using only type, properties, required, items and enum, including simple string/null type arrays. All plan-v1 field names and optional milestones are preserved. It omits regex, date format, string lengths, array counts, anyOf, additionalProperties and Draft metadata. Some omitted constructs are documented as supported or ignored; the smaller grammar avoids unnecessary complexity. No tools, grounding, thought summaries or paid features. The prompt requests a concise 4?8 task plan; thinking/output retain the 8192-token cap.

After the earlier 3.8 deadline failure, the owner authorized a **45-second** bounded provider deadline, following [Google's error guidance](https://ai.google.dev/gemini-api/docs/api-errors). SDK HTTP, custom-fetch abort and the outer generation race consume GENERATION_LIMITS.timeoutMs. The live HTTP client uses **75 seconds**, allowing Auth/DB overhead and receipt of the safe provider response. The DB reservation stays **90 seconds**, now derived and used in SQL from the same policy (45-second operation plus 45-second persistence/recovery margin). Existing SQL lease bounds, current-authority checks, failure accounting and one transport attempt remain unchanged. No unlimited timeout or request retry.

Free-tier content may be used to improve Google's products; send only synthetic/non-confidential demo content. Quotas are model/project specific and can vary; do not assume a fixed RPM from examples. See [pricing/data use](https://ai.google.dev/gemini-api/docs/pricing), [current rate limits](https://ai.google.dev/gemini-api/docs/rate-limits) and [structured-output semantics](https://ai.google.dev/gemini-api/docs/structured-output). The application never fetches another tenant's records for a generation prompt: context contains only the authorized caller's submitted brief and fixed versioned instructions.

For local mock acceptance, build and start the production backend with a temporary process setting, keeping both private environment files intact:

```powershell
npm.cmd run build
$env:AI_PROVIDER = 'mock'
npm.cmd start -- --hostname 127.0.0.1
# Separate terminal:
npm.cmd run test:live:phase5
```

For a separately authorized single Gemini diagnostic smoke, stop that server first, then start development mode with temporary non-secret settings. The repair's one-call allowance has already been consumed; the following is a reproduction command, not permission for another call. The existing key is loaded privately; never put it on the command line:

```powershell
$env:AI_PROVIDER = 'gemini'
$env:GEMINI_MODEL = 'gemini-3.5-flash-lite'
$env:GEMINI_FREE_TIER_CONFIRMED = 'true'
$env:AI_PROVIDER_DIAGNOSTICS = 'true'
npm.cmd run dev -- --hostname 127.0.0.1
# Separate terminal, same selected model:
$env:GEMINI_MODEL = 'gemini-3.5-flash-lite'
npm.cmd run test:live:gemini
```

Recheck model pricing/access and Free/no-billing status before future runs. This repair's one generation allowance is consumed. test:live:gemini makes exactly one generation POST per invocation, reports failure with a nonzero exit, writes result-only evidence under ignored .local/phase5-gemini-result.json, never retries/switches models, and never approves a Gemini proposal automatically. This run retained one successful synthetic **pending** proposal with zero work items; it is available for authorized human review. No private environment file is rewritten. Ordinary unit/integration suites and prior-phase regressions make no live Gemini calls.

Diagnostics require NODE_ENV=development (set by next dev) and AI_PROVIDER_DIAGNOSTICS=true; production and ordinary tests emit none. AI_PROVIDER_DIAGNOSTIC selects only a closed label, numeric/null upstreamHttpStatus, allowlisted/null apiCategory, elapsedMs, and at most eight canonical fieldPaths. Structured google.rpc.BadRequest fieldViolations can identify allowlisted roots such as generation_config.response_json_schema. Nested suffixes, arbitrary/oversize paths, unrecognized detail types, descriptions and raw messages are discarded. No exception/stack, URL, body, headers, key, token, actor ID or private environment value is logged/returned. Diagnostics are not API fields or database columns, and a failed diagnostic sink cannot alter generation.

Only our HTTPS transport observing a Response establishes upstream status. Actual 503 is `upstream_unavailable`; 400/422 invalid request, 401 authentication, 403 permission, 429 quota and 408/504 deadline have distinct labels. Known transport machine codes distinguish DNS, TLS and connection failures; unknown fetch failures remain `network_or_fetch`, without claiming HTTP 503. SDK/transport configuration, response byte limits/JSON/envelope and strict plan validation have separate labels. Malformed/oversize error bodies cannot erase an already observed non-2xx status. Public errors remain generic. The timeout can come from our abort, the upstream deadline or a stale reservation; a client 504 alone cannot distinguish them without this private development evidence.

### Strict proposed-plan contract

The authoritative Zod schema remains **plan-v1**, with prompt **planning-v1**, unchanged. Gemini receives the separate lightweight grammar, **not** Zod's full 1657-byte Draft-7 planJsonSchema export. Original strict Zod validation, unique temporary IDs/references and DAG checks run on every parsed response before authenticated pending persistence and again before approval. Thus generated unknown fields, invalid dates/text/priorities, more than 30 tasks/60 edges, self-edges, cycles and oversized plans still fail with AI_INVALID_RESPONSE and a safely failed attempt. Provider grammar is not authorization or the application's validator. It follows the [documented schema subset/complexity guidance](https://ai.google.dev/gemini-api/docs/generate-content/structured-output); exact original offending keywords were not observed. Accepted payload shape:

```json
{
  "project": {
    "name": "Synthetic onboarding launch",
    "description": "A demo release."
  },
  "tasks": [
    {
      "tempId": "t1",
      "title": "Authentication API",
      "description": "Verify identity.",
      "priority": "high",
      "dueAt": null
    },
    {
      "tempId": "t2",
      "title": "Profile setup",
      "description": null,
      "priority": "medium",
      "dueAt": null
    }
  ],
  "dependencies": [{ "prerequisiteTempId": "t1", "dependentTempId": "t2" }],
  "milestones": ["Implementation", "Verification"]
}
```

Only known fields: project name 1–160, nullable description max 4000; 1–30 tasks, unique lowercase temporary IDs matching `t[a-z0-9_-]{1,31}`, titles 1–200, nullable descriptions max 4000, low/medium/high/urgent priorities, nullable ISO due instants with Z/offset. At most 60 distinct non-self edges, existing temporary endpoints and no cycles, using the Phase 4 pure engine. Optional milestones are at most ten labels, each 1–80; they remain review metadata without extra database entities. Names/descriptions reject NUL. No model-supplied database IDs, actor, workspace, assignee, role, task status, SQL or tool fields. Validated compact plan max 96 KiB. Invalid JSON/schema/references/cycles/oversize output is rejected before any pending proposal or work-item write.

### Generation limits, errors and lifecycle

Generation reserves in PostgreSQL under workspace/current authority, then a single actor advisory transaction lock. All locks/transactions are released before provider HTTP. Persist only after rechecking active workspace/current Admin/Owner and a still-valid reservation. Demotion/removal/deactivation while generating prevents persistence. A separate restricted ai_generation_attempts table stores safe metadata and failed attempts, without briefs/output/keys/tokens. Provider failure creates no proposal; failed proposal status remains reserved for explicit historical records rather than disguising an in-flight generation.

| Limit                                       | Gemini                  | Mock            |
| ------------------------------------------- | ----------------------- | --------------- |
| Per user globally, rolling hour             | 3 attempts              | 20 attempts     |
| Per workspace, rolling 24 hours             | 10 attempts             | 50 attempts     |
| In-flight per workspace, all providers      | 1                       | 1               |
| Provider deadline / crash reservation lease | 45 seconds / 90 seconds | Same            |
| Live verification HTTP deadline             | 75 seconds              | Same            |
| Maximum output tokens / SDK or text bytes   | 8192 / 128 KiB          | Same text bound |

Successes and failures count; invalid/unauthorized requests before reservation do not. Mock attempts do not consume Gemini budgets. Expired reservations are failed under lock on the next authorized reservation. The partial unique workspace reservation index and actor lock work across server instances. The limiter is not an in-memory Map. Generation POST is not idempotent: do not automatically retry it; each accepted attempt can create a new pending proposal, never work items.

| Error                        | HTTP | Meaning                                                               |
| ---------------------------- | ---- | --------------------------------------------------------------------- |
| AI_NOT_CONFIGURED            | 503  | Missing config/Free acknowledgement, or upstream 401/403              |
| AI_PROVIDER_REQUEST_REJECTED | 502  | Upstream 400/422 rejected the generation request/schema               |
| AI_MODEL_UNAVAILABLE         | 503  | Configured model unavailable                                          |
| AI_UNAVAILABLE               | 503  | Provider/network generation unavailable; raw cause is withheld        |
| AI_TIMEOUT                   | 504  | Bounded generation deadline or expired reservation                    |
| AI_QUOTA_EXCEEDED            | 429  | Provider quota exhaustion                                             |
| AI_RATE_LIMITED              | 429  | Durable user/workspace budget exhausted                               |
| AI_BUSY                      | 429  | Another generation holds the workspace slot                           |
| AI_INVALID_RESPONSE          | 502  | Empty, truncated, malformed, oversized or semantically invalid output |
| PROPOSAL_INVALID             | 409  | Stored plan/version/mapping cannot be safely applied                  |
| PROPOSAL_NOT_PENDING         | 409  | Conflicting terminal decision                                         |
| TARGET_PROJECT_UNSUPPORTED   | 422  | New-project planning only                                             |

All errors use the existing safe error envelope without provider bodies, secrets or stack traces. Provider failures leave ordinary CRUD functional. There are no automatic SDK retries or paid fallbacks.

Approval and rejection POSTs require exactly an empty JSON object `{}` (2048-byte cap); arbitrary actor/status/plan payloads are rejected. State transitions are pending → approved or pending → rejected only. Approval takes workspace/current Admin/Owner then proposal FOR UPDATE, revalidates versions/plan/DAG, creates one planned project and todo/unassigned tasks using existing validators/repositories, maps temporary IDs to PostgreSQL UUIDs, adds edges using shared Phase 4 mutation rules, and commits all records/audits/approver/time/mapping together. No model call occurs during approval. Any project/task/edge/status/audit failure rolls back the entire application.

Approval returns `{ data: { proposalId, status: "approved", alreadyApplied: false, resources: { projectId, taskIds: { t1: "<uuid>" }, dependencyIds: ["<uuid>"] } } }`. Repeat authorization returns the same mapping with alreadyApplied true, no new writes/audits or changed timestamps. Real independent concurrent approvals produce one application and one repeat. Approve/reject races have one terminal winner. Rejection returns `{ data: { proposalId, status: "rejected", alreadyRejected: false } }`; repeated rejection returns true without another audit. Approved/rejected plans cannot return to pending or be edited. Deleting an applied project leaves immutable review/mapping history; repeat approval never recreates it. Workspace deactivation retains history and closes all five paths.

### End-to-end synthetic walkthrough and evidence

1. Sign in as the two existing synthetic users using public-key Auth; create two labeled workspaces. Owner/Admin POSTs a brief with targetProjectId null. GET detail to review the pending plan; GET list contains metadata only. Verify no project/task/edge rows exist before approval.
2. An unrelated user gets 404 on every proposal path. Invite as Viewer then Member: generation/list/review/approval/rejection remain 403. Promote to Admin for the explicitly authorized synthetic approval fixture.
3. POST `/:proposalId/approve` with `{}`. Save resources.projectId/taskIds/dependencyIds. Verify one project, four todo tasks and three correct scoped edges for the mock fixture. Repeat approval: same mapping, no duplicated rows or audits.
4. GET the created project's existing `/risks`. Phase 4 incomplete blockers work; invalid completion/cycle/reopening remain rejected. Mark a source blocked/overdue and obtain the actual downstream path without an AI call.
5. Generate a separate pending mock proposal, reject it, repeat rejection, and attempt approval (409). No new work. Demote/remove the former admin: decisions immediately fail despite prior access. Check authorized audits for ai.proposal_created/approved/rejected plus project/task/dependency creation; briefs/tokens are absent from audit metadata.
6. Delete only invocation-owned materialized projects and verify proposal/history/mapping remain without recreation. Deactivate synthetic workspaces; all proposal APIs deny access. No unrelated records or users are changed/deleted.

`test:live:phase5` passed **90 actual HTTP checks plus 24 anonymous/A/B Data API denials** and direct scoped SQL against production Next.js and real Supabase Auth. Planning was explicitly MockProvider. Result-only evidence lives in ignored `.local/phase5-live-result.json`. Interrupted runs can retain clearly labeled synthetic fixtures. The first run exposed an invalid column in the Data API test body; the corrected valid table-specific payloads prove real privilege denial. No prior test was weakened. Actual database concurrency/rollback proof is the separate isolated SQL suite, not a claim that sequential live HTTP proves independent transaction overlap.

Latest verification passed **370 offline units / 19 files**, **151 real isolated PostgreSQL cases / five files**, production build, lint, types and formatting. The production mock workflow reran at **21:32:53 IST** with **90 HTTP checks plus 24 Data API denials**, actual Supabase Auth/scoped SQL/audits and Phase 4 guards. No live Gemini call occurs in those suites. Tests compare the two schema shapes/required/enums, inspect real SDK serialization, reject twelve invalid-JSON-plan classes after SDK decoding, retain selected-model/timeout/abort coverage, filter diagnostic field roots, and prove authorization/no work/failed accounting with the SDK over mocked HTTP. Existing independent concurrency, rollback, repeat approval, rate limits, crash recovery, stale authority and RLS cases remain intact. Unrelated long historical live suites were not repeated.

Latest live result, **2026-11-06 21:34:32 IST** (16:04:32.820Z): exactly one newly authorized gemini-3.5-flash-lite generation returned **observed upstream 200**, diagnostic success, **2079 ms** provider elapsed; application **201**. Original strict Zod/DAG validation accepted **four tasks and three edges**. One **pending** proposal, matching creator/provider/model/schema/prompt metadata, safe created audit and succeeded attempt were verified using seven actual HTTP checks and scoped SQL. Owner review/list returned 200; unrelated-user detail/list returned 404 and missing Auth returned 401. Decisions/mapping remained null. **Zero projects/tasks/dependencies** were created; no Gemini proposal was approved. Independent SQL found one succeeded attempt with null error_code, approximately **2449 ms** with bookkeeping, and one proposal. Safe evidence is ignored at .local/phase5-schema-diagnostic.json and .local/phase5-gemini-result.json.

Replacing the full provider schema resolved live generation in this run and supports the schema-compatibility/complexity diagnosis. The old 400 did not expose the exact rejected field, so no particular omitted keyword is claimed proven responsible. Structured output and all application constraints remain enforced. No retry, second generation, automatic model switch, billing change or paid service. **Phase 5 PASS. Stop here; Phase 6 requires an explicit new request.**

## Real verification and token expiry

`test:live` uses the two genuine bearer tokens, public-key SSR cookie sign-in and privileged backend SQL only for the ordinary application/repository path and scoped verification. It checks HTTP me/create/list, owner memberships, audit records, tenant-list isolation, service-level cross-tenant `NOT_FOUND`, missing/invalid credentials, forged identity/role denial, cookie CSRF denial, and anonymous/JWT-scoped Data API read/elevation denial. The Data API tests use the publishable key plus user tokens, never the admin key. Two labeled synthetic workspaces are retained; reruns reuse them.

Genuine expired-token testing is separate:

```sh
npm run test:expiry -- --wait
```

Setup retains an unchanged, previously issued token and records its hash/verified provenance under ignored `.local/`. The expiry test waits locally for natural expiry and then requires Supabase and actual HTTP `/api/me`/`/api/workspaces` to reject it. It never changes the project's token TTL, rewrites/signs a token, or substitutes a mock expiry response. Without `--wait`, an unexpired fixture is reported NOT RUN. Refresh active test tokens with `auth:test-setup` while retaining the original expiry fixture. Keep the local app running for the HTTP part of this check.
