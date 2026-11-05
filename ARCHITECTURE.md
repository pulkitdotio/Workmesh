# Architecture — AI Work OS (Backend-First)

## 1. Architecture decision summary

**Runtime:** Next.js App Router + TypeScript, Node.js Route Handlers (`app/api/...`) for HTTP. A single deployable codebase minimizes cost and handoffs. Domain services and repositories are separate from route handlers to make them testable and reusable when the future UI is added.

**Database:** Supabase-hosted PostgreSQL + Drizzle ORM/schema/migrations. Use Supabase Auth for identities and sessions; pgvector for document search. Never run application queries under an unverified user ID.

**AI:** Google Gen AI SDK (`@google/genai` or current supported SDK) behind an `AIProvider` interface with `GeminiProvider` and `MockProvider`. Configure a verified **free-tier** text generation model with `GEMINI_MODEL`; for embeddings use `gemini-embedding-001` with output dimensionality **768** (unless a migration deliberately changes the vector dimension). Validate structured AI output with Zod.

**Realtime:** Deferred until the owner chooses the UI. If needed, prefer Supabase Realtime where plan limits permit. **Do not host a Socket.IO/WebSocket server in Vercel Functions**. No real-time requirement blocks backend MVP acceptance.

**Redis / BullMQ:** Optional local worker extension, not a critical-path runtime dependency. Redis can run in Docker locally at ₹0; an always-on hosted worker may not be free. The deployed MVP must be usable without this worker. Keep queue interface boundaries so BullMQ can be added without rewriting domain logic.

**Deployment:** Local Node for development; Supabase Free; optionally Vercel Hobby for API demo within its terms/quotas. The app must not depend on high-frequency cron jobs or permanent containers for correctness.

## 2. Logical data flow

```mermaid
flowchart TD
  Client[Future UI / API client / test script] --> HTTP[Next.js Route Handlers]
  HTTP --> Session[Supabase Auth session verification]
  Session --> Guard[Workspace role + resource authorization]
  Guard --> Service[Domain services]
  Service --> Repo[Drizzle repositories]
  Repo --> PG[(Supabase PostgreSQL)]
  Service --> Graph[Deterministic task dependency engine]
  Service --> Proposals[Plan proposal validator + approval service]
  Service --> Search[Chunking + pgvector retrieval]
  Proposals --> AI[AIProvider interface]
  Search --> AI
  AI --> Gemini[Gemini free-tier API]
  AI --> Mock[Deterministic mock for tests]
  PG --> Vector[(pgvector 768 dimensions)]
```

**Critical trust boundaries**
1. Client is untrusted. Validate body/query/path data with Zod.
2. Supabase Auth confirms caller identity; a workspace membership/role lookup authorizes action. Do both before tenant operations.
3. Every repository query receives an authorized workspace scope; avoid generic unscoped `findById` access paths.
4. Gemini output is *untrusted proposed data*. Parse, validate, and approve it; never let model-generated IDs or actions bypass membership checks.
5. Vector retrieval includes mandatory server-side workspace filtering **before** snippets are returned/passed into AI. Do not merely prompt the model to ignore other tenants.

## 3. Suggested code organization (Codex may adapt thoughtfully)

```text
app/
  api/
    health/route.ts
    me/route.ts
    workspaces/.../route.ts
    invitations/accept/route.ts
  page.tsx                    # Empty or simple placeholder; NO designed UI yet
src/
  lib/
    env.ts                    # validated server environment + public config
    auth/                     # Supabase SSR session and getAuthenticatedUser()
    db/                       # Drizzle client, schema, migrations support
    api/                      # response/error helpers and request validation
    security/                 # authorization, rate limits, safe logging
  modules/
    workspaces/{service,repository,schemas}.ts
    projects/{service,repository,schemas}.ts
    tasks/{service,repository,schemas}.ts
    dependency-graph/{engine,service}.ts
    documents/{service,repository,chunking}.ts
    ai/{provider,gemini,mock,proposals,health}.ts
    audit/{service,repository}.ts
  tests/                      # unit and integration by domain
  scripts/                    # seed, smoke tests, benchmarks
  ...
drizzle/                      # versioned SQL migrations
.docs or docs/
  DECISIONS.md
  PROGRESS.md
  API_USAGE.md
  BACKEND_HANDOFF.md
AGENTS.md
PRD.md
ARCHITECTURE.md
DATA_MODEL.md
API_CONTRACT.md
IMPLEMENTATION_PLAN.md
.env.example                     # placeholders only
.env.local                       # existing PRIVATE file; NEVER commit
.gitignore
```

Avoid enormous generic 'utility' modules. Route handlers should be thin: authenticate, authorize, validate, call service, serialize response.

## 4. Authentication / authorization architecture

- Use official Supabase SSR-supported cookie session handling for Next.js where applicable. On server, verify the user with a trusted mechanism (`getUser()`/verified claims per current docs), not just decoding a bearer JWT without validation.
- Future browser UI will use Supabase Auth. During backend-only development, use documented API-client session/cookie setup or carefully controlled authenticated test fixtures; never build an insecure dev `x-user-id` bypass.
- Authorize membership by `(workspaceId, userId)` and role on each request; embed this in domain service APIs as an explicit `actor` context. Enforce project and task's belonging to that authorized workspace.
- **Database privileges:** Drizzle's direct Postgres connection may be privileged and **bypass PostgreSQL RLS**. Mandatory service guard + scoped query tests are the actual boundary for these paths. If Supabase Data API is used, write/test RLS policies for JWT-scoped access; don't expose privileged service-role keys to the browser. Document which DB access paths rely on which security mechanism.
- Creation of workspace + owner membership is one transaction. Membership removal/demotion protects owner invariants.
- Use random, high-entropy invitation tokens hashed in DB, time-limited, not stored plaintext or logged. Redeeming invitation is a transaction, not an insecure query string shortcut.

## 5. Transactions and graph correctness

- Enforce unique edge `(project_id, prerequisite_task_id, dependent_task_id)`; both endpoints must belong to same project and workspace.
- Reject self-edge and cycle. Use recursive CTE or in-memory traversal after a transactionally consistent read. Prevent concurrent cycle race by serializing graph edits per project (e.g. transaction-scoped advisory lock or explicit project row lock) and rechecking before insert.
- `blocked` may be a user-visible status, but computed `blockedBy` depends on incomplete prerequisites; report computed state separately from manually selected status.
- For project-risk computation, traverse outgoing edges from a delayed/blocked/overdue incomplete task; report affected incomplete successors, reason chains and date evidence. Clearly distinguish deterministic flags from speculation.
- AI plan approval must lock proposal row / apply an atomic conditional update; persist a unique approval idempotency key or proposal status and transactionally create tasks and edges. Concurrent approvals must have one successful effect; repeated approvals can return an idempotent already-applied response.
- Audit data is immutable to ordinary users; include creator/approver and entity references. Use transactionally written audit entries for domain mutations.

## 6. Embeddings and RAG

- Initial content types: UTF-8 plain text or Markdown docs only; tasks can be included as separately indexed records in a later optional step. Do not implement PDF ingestion now.
- Bound document size (suggested <= 20,000 chars) and chunk size (approx 500–1,000 chars with slight overlap; document actual choice); use deterministic chunk ordering and content hash.
- Use `gemini-embedding-001` with `outputDimensionality: 768`; store as `vector(768)`, and use the **same model, dimensionality and task type conventions** for insert and query. Re-embedding requires versioning if any model/config changes.
- On doc create/edit, update DB and index in a safe, documented lifecycle. For tiny MVP content, bounded synchronous embedding on API requests is acceptable while quota is available. If embedding fails, doc is saved with explicit indexing state `pending`/`failed`; provide a protected retry endpoint and do not falsely report it indexed.
- Explicitly filter retrieval by authorized workspace and doc visibility. Include source IDs, title and excerpt in results; no blind AI citations.
- When free-tier quota is exhausted, return `AI_QUOTA_EXCEEDED`/`EMBEDDING_UNAVAILABLE` without breaking unrelated CRUD. Mock embeddings must be deterministic, not presented as equivalent search quality or live production embeddings.
- Query only the scoped subset of vectors and avoid adding a global similarity endpoint without tenant filters. Consider SQL RPC using SECURITY INVOKER where Data API is used; verify effective privileges.

## 7. Runtime jobs / async boundary

An optional interface such as `DocumentIndexer.enqueue(documentId, workspaceId)` may have:
- **Default:** bounded inline indexing with explicit status and retry; safe for Vercel Hobby-like request execution constraints and small sample docs.
- **Optional development extension:** Redis + BullMQ consumer locally; workers are separate Node processes and may not run on Vercel. If activated, add retries, deduplication and dead-letter/failure recording; do not mark a job successful just because it entered Redis.

Do **not** introduce a queue dependency that strands production records due to unavailable workers. Do not schedule high-frequency cron on Vercel Hobby; its cron minimum interval may be daily.

## 8. Environment contract

**Already locally present (private):**

```dotenv
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
DATABASE_URL=...
GEMINI_API_KEY=...
```

**Add to `.env.example` and configure if needed (never use secret values in docs):**

```dotenv
GEMINI_MODEL=choose_verified_free_tier_generation_model
GEMINI_EMBEDDING_MODEL=gemini-embedding-001
GEMINI_EMBEDDING_DIMENSIONS=768
AI_PROVIDER=gemini # or mock for offline tests
# Optional local-only queue settings (not required for deployed MVP):
# REDIS_URL=redis://localhost:6379
# ENABLE_BULLMQ=false
```

If Drizzle migrations need a separate direct/session pooler URL instead of the application's pooled `DATABASE_URL`, add `DATABASE_MIGRATION_URL` as an **optional private env var** with clear setup directions. Don't assume the existing connection string works in every network environment. Never log connection strings.

## 9. API and error contracts

`API_CONTRACT.md` defines paths, roles and behavior; implement it consistently. Use JSON responses with a `data` object on success and a stable `error` object with `code`, `message`, optional `details` on failure. Do not return internal SQL/LLM errors verbatim. Implement request IDs and log only redacted metadata.

## 10. Testing and deployment stance

- Unit: graph cycle detection, transitively impacted tasks, date risk logic, chunking, Zod normalization, role matrix, AI-output validation.
- Integration (isolated test DB): workspace creation, cross-tenant access, member invitation, task graph concurrent edge insertions, approval double-submit, document search isolation, audit records.
- Contract/smoke: documented API call sequences; mock AI mode works even with no Gemini quota.
- Build/lint/types: run in each relevant phase. Document skipped services; no misleading green test summary.
- Benchmark: local generated dataset; document scale, hardware and p50/p95 so real measured metrics can support resume claims.

## 11. Free tier / external references (review when implementing)

- Supabase Free / pausing: https://supabase.com/kb/faqs/platform/free-postgres-for-side-projects
- Supabase SSR auth: https://supabase.com/docs/guides/auth/server-side
- Gemini embeddings: https://ai.google.dev/gemini-api/docs/embeddings
- Gemini pricing and rate limits: https://ai.google.dev/gemini-api/docs/pricing and https://ai.google.dev/gemini-api/docs/rate-limits
- Vercel Hobby limits and cron: https://vercel.com/docs/plans/hobby and https://vercel.com/docs/cron-jobs/usage-and-pricing
- Vercel websocket limitation: https://vercel.com/docs/limits

These links are **references, not promises** of perpetual free access or identical quotas. Verify current limits before making implementation commitments.
