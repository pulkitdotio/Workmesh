# AI Work OS

A multi-tenant team workspace with a complete authenticated frontend and an approved public landing page. **Phase 9B — complete frontend pass:** real Supabase authentication, workspace switching, projects/tasks/comments/board, dependency graph/risks, human-reviewed AI plans, documents/indexing/cited Q&A, team/invitations, activity and settings use the verified backend. The app follows Shadcn Dashboard Modern dark with neutral black/graphite surfaces. The entire landing remains frozen. Start with the [application design](docs/APP_DESIGN.md), [routes/startup/QA guide](docs/FRONTEND_IMPLEMENTATION.md), [progress and test evidence](docs/PROGRESS.md), [backend handoff](docs/BACKEND_HANDOFF.md) and [45-operation OpenAPI](docs/openapi.yaml). **Hosted portfolio demo:** [open AI Work OS](https://ai-work-os-pulkit-4084.vercel.app), with mock generation/embeddings.

Deployment phase: [Vercel configuration, Auth trade-offs and verification status](docs/DEPLOYMENT.md).
Hosted Auth/persistence/features/security checks pass. Email ownership is unverified;
open signup is owner-accepted for this Free-tier demo. No email service or SLA.

## Stack and prerequisites

- Node.js 24 LTS and npm (see `.nvmrc` and `package-lock.json`).
- Next.js App Router with Node.js API handlers, React, strict TypeScript, Zod.
- ESLint with Next.js rules, Prettier, and Vitest running in Node.
- Supabase Auth (`@supabase/ssr` and `@supabase/supabase-js`), PostgreSQL, Drizzle ORM/Kit, and `pg` with a one-connection pool.
- Google Gen AI SDK 3.0.0, configurable Gemini free-tier access and an offline mock adapter.

The lockfile pins the resolved dependency tree. The landing page uses plain CSS, self-hosted Inter for the frozen hero, scoped Instrument Sans below it, and MIT-licensed Phosphor icons. No CSS framework or animation library is required; Gemini uses Google's official SDK.

## Local development

```sh
npm ci
npm run dev
```

Open `http://localhost:3000` for the public landing page; it needs no database or AI request and retains its labeled synthetic previews. Open `/login` or `/app` for the working application. Authenticated workflows require the configured Supabase project/database. Use process-local `AI_PROVIDER=mock` and `EMBEDDING_PROVIDER=mock` for repeatable zero-cost QA; [the application guide](docs/FRONTEND_IMPLEMENTATION.md) includes PowerShell startup and the full route map. For application liveness, request:

```sh
curl http://localhost:3000/api/health
```

Expected HTTP 200 body:

```json
{ "data": { "status": "ok" } }
```

This is application **liveness only**. It does not check Supabase or Gemini. Responses carry a server-generated `X-Request-Id` and `Cache-Control: no-store`.

On Windows with PowerShell script restrictions, use `npm.cmd` in place of `npm`; no execution policy change is necessary.

## Environment safety

Health, lint, unit tests, type checking and builds need **no service credentials**. Authenticated operations require the configured Supabase project and database. Keep `.env.local` private; never overwrite an existing environment file. See [database setup](docs/DATABASE.md) and [API usage/authentication](docs/API_USAGE.md). `.env.example` contains placeholders only.

`src/lib/env.ts` is marked `server-only` and validates each service configuration only when its getter is called. Invalid configuration errors contain no values or raw Zod issues. Health never imports service configuration or constructs external clients. `AI_PROVIDER` defaults to the deterministic `mock` implementation and needs no Gemini key/model. Selecting `gemini` requires `GEMINI_API_KEY`, an explicit bare `GEMINI_MODEL` ID and `GEMINI_FREE_TIER_CONFIRMED=true` after checking current pricing and confirming the project's Free/no-billing status. There is no paid fallback. The selected configurable model is gemini-3.5-flash-lite: Free pricing/model metadata and one successful live generation were verified on 2026-11-06. Its lightweight output grammar is separate from unchanged strict Zod/DAG validation. The real call returned upstream 200/API 201, four tasks/three edges in one pending proposal, with zero work items. Provider/HTTP/reservation deadlines are 45/75/90 seconds. Upstream request/schema rejection is safely distinguished from credentials by AI_PROVIDER_REQUEST_REJECTED. See [provider setup and exact results](docs/API_USAGE.md#phase-5-ai-plan-proposals).

`EMBEDDING_PROVIDER=mock|gemini` is configured independently and defaults to mock. Real embeddings use only `gemini-embedding-001`, exactly 768 dimensions, RETRIEVAL_DOCUMENT/QUERY and manual L2 normalization. The same private key/Free acknowledgement is required; no generation call is needed for indexing/search. Two real embedding calls passed on 2026-11-07. Create/edit stores a document without AI; explicitly POST its `/reindex` endpoint, then POST workspace `/search` for current chunk evidence. Mock vectors are deterministic lexical fixtures; incompatible model/provider/chunker rows are excluded. See [limits, lifecycle, safe errors and the reproducible two-workspace demo](docs/API_USAGE.md#phase-6-documents-and-semantic-search) and [pgvector setup](docs/DATABASE.md#phase-6-pgvector-document-versions-and-scoped-retrieval).

Never log configuration objects. `.env*` is ignored except `.env.example`; `.local/` and `.tmp/` are ignored too. Verify with `git check-ignore .env.local .env.test.local` before staging. Offline unit tests use synthetic configuration. Real integration and live smoke commands are separate and explicitly labeled. The privileged `SUPABASE_TEST_ADMIN_KEY` is optional, used only by the development provisioning script, and belongs in ignored `.env.test.local`.

## Commands

| Command                                   | Purpose                                                                            |
| ----------------------------------------- | ---------------------------------------------------------------------------------- |
| `npm run dev`                             | Local development server                                                           |
| `npm run build`                           | Production build                                                                   |
| `npm start`                               | Run the production build                                                           |
| `npm run lint`                            | ESLint, zero warnings                                                              |
| `npm run typecheck`                       | Generate route types, then strict TypeScript check                                 |
| `npm test`                                | Run unit tests once                                                                |
| `npm run test:watch`                      | Watch unit tests                                                                   |
| `npm run test:frontend`                   | Public auth/axe,320px stress and client-navigation landing freeze checks           |
| `npm run frontend:verify-live -- --apply` | Actual synthetic-user browser/API/database walkthrough with mock-only AI           |
| `npm run test:integration`                | Run PostgreSQL tests only with a guarded local `TEST_DATABASE_URL`                 |
| `npm run test:integration:local`          | Start temporary portable PostgreSQL and run real tests (Windows x64)               |
| `npm run db:generate`                     | Generate offline reviewed migrations                                               |
| `npm run db:inspect`                      | Read-only target/history preflight                                                 |
| `npm run db:migrate -- --apply`           | Apply reviewed migrations to the matched project                                   |
| `npm run db:verify`                       | Verify constraints, RLS and effective Data API privileges                          |
| `npm run auth:test-setup`                 | Provision/reuse two synthetic users with an authorized Admin API key and sign in   |
| `npm run auth:test-login`                 | Optional interactive sign-in for two existing test users                           |
| `npm run test:live`                       | Real HTTP/Auth/tenant/cookie/Data API smoke tests                                  |
| `npm run test:live -- --sign-in`          | Same regression smoke with in-memory sign-in of existing synthetic users           |
| `npm run test:live:phase2`                | Real two-user collaboration, invitations, roles, deletion and security walkthrough |
| `npm run test:live:phase3`                | Real projects/tasks/comments/audits, lifecycle, isolation and assignment cleanup   |
| `npm run test:live:phase4`                | Real dependency DAG, completion rules, risks, isolation, audits and deletion       |
| `npm run test:live:phase5`                | Real Auth/SQL/HTTP approval workflow with explicitly labeled mock planning         |
| `npm run test:live:gemini`                | One bounded synthetic Gemini request; no automatic approval/retry                  |
| `npm run test:live:phase6`                | Real two-user document/vector/isolation workflow with explicit mock embeddings     |
| `npm run test:live:embeddings`            | Separately authorized real smoke: at most one document + one query embedding       |
| `npm run benchmark:graph`                 | Reproducible bounded pure-engine benchmark; no Auth/DB/HTTP latency claim          |
| `npm run test:expiry -- --wait`           | Verify genuine issued-token rejection after natural expiry                         |
| `npm run format`                          | Format owned code/docs, preserving owner specs and private env files               |
| `npm run format:check`                    | Check formatting                                                                   |

Run lint, typecheck, unit tests, formatting check, and build before commits. Unit tests mock service boundaries; they are not proof of PostgreSQL or live Auth behavior. Database integration tests use a distinct local database, rollback ordinary fixtures, and clean only their generated IDs for committed concurrency fixtures. Live tests use genuine user sessions and clearly labeled synthetic workspaces. The Phase 2 walkthrough soft-deletes its collaboration workspace and retains audit history. Read the test instructions before execution; no integration reset targets Supabase.

No GitHub Actions workflow is enabled: this private repository has a strict zero-cost budget and its free allowance/billing controls have not been verified. See `docs/DECISIONS.md`.

## Structure and boundaries

Backend integration commands:

| Command                        | Purpose                                                                                              |
| ------------------------------ | ---------------------------------------------------------------------------------------------------- |
| `npm run demo:seed -- --apply` | Safely create/reuse labeled mock-only fixtures; acknowledgement required                             |
| `npm run demo:verify`          | Complete real authenticated HTTP/SQL journey, stale-source/role/CSRF/session checks                  |
| `npm run api:generate`         | Regenerate OpenAPI 3.1 from source contracts and explicit response projections                       |
| `npm run api:check`            | Validate syntax/schema/local references, freshness and exact route/method coverage                   |
| `npm run test:landing`         | Free local Playwright/axe responsive, navigation and accessibility tests (production build required) |
| `npm run api:verify-live`      | Validate real mock-mode response bodies against OpenAPI                                              |
| `npm run benchmark:database`   | Fresh isolated real PostgreSQL/pgvector service measurements                                         |
| `npm run test:live:grounded`   | Separately authorized maximum one real health and one real answer generation; no retry               |

Generation mode/model are shared across plan/health/ask, with the same durable actor/workspace budget. The focused health/Q&A adapter selects exact deterministic risk statements or current document quotations; it cannot execute actions or publish arbitrary unsupported prose. No evidence skips answer generation. Fresh authority/source/session checks guard results after HTTP. See [endpoint contracts and limits](docs/API_USAGE.md#phase-7-grounded-health-and-document-answers), [backend overview](docs/BACKEND_OVERVIEW.md) and [measurements](docs/BENCHMARKS.md).

```text
app/
  api/{health,me,workspaces,invitations}/.../route.ts
  layout.tsx, page.tsx        # public server-rendered landing page and metadata
  globals.css, icon.svg      # small design foundation and original product icon
src/
  components/landing/        # marketing sections, synthetic fixtures, responsive header
  lib/
    api/                     # typed responses, safe errors, Zod validation
    env.ts                   # lazy server-only configuration
    auth/, db/, security/    # verified identity, schema/client, scoped permissions
  modules/
    workspaces/              # service, scoped repository, schemas
    invitations/             # hashed capabilities, transactional redemption
    projects/, tasks/        # scoped work items, lifecycle and member assignments
    comments/, audit/        # chronological comments and admin audit history
    dependency-graph/        # cycle-safe mutations and pure deterministic risk engine
    ai/                      # strict providers, durable reservations, approved plan materialization
    documents/               # scoped CRUD, deterministic chunks, versioned indexing and search
    embeddings/              # separate mock/Gemini adapters and durable embedding budgets
    grounded/                # exact risk statements, cited quotations and fresh authority/source checks
                             # domain services/repositories go in modules/<domain>/
  tests/
    unit/                    # offline tests
    integration/             # real local PostgreSQL tests
    browser/                 # landing-page browser/accessibility coverage
public/                      # original SVG landscape, self-hosted font and license
drizzle/                     # reviewed SQL, snapshots, migration journal
scripts/                     # guarded migrations and dev-only auth/testing
config/prod-ca-2021.crt       # public Supabase CA, not a private key
docs/
  DECISIONS.md
  PROGRESS.md
  DATABASE.md
  API_USAGE.md
```

Routes verify identity, validate input and call domain services. Domain services enforce current membership permissions under the active workspace lock; repositories constrain every nested workspace/project/task ID. Mutations and audit records share a transaction. Composite foreign keys independently enforce tenant/resource and assignee-membership relationships. Member removal unassigns only that workspace's tasks and audits the changes. Projects/tasks hard-delete with child cascades and retained workspace audits; workspace soft deletion closes access while retaining domain history. Direct privileged SQL can bypass RLS, so service/repository isolation is independently tested. The Data API is default-deny for all fourteen application tables. API failures contain safe codes/messages, `details: null`, and a request ID; private responses use `Cache-Control: private, no-store`.

Edges mean prerequisite → dependent. Completion requires all direct prerequisites done; reopen completed dependents before their prerequisites. Graph writes, task transitions and deletions share the existing workspace transaction lock. The risk endpoint reports incomplete prerequisites, strictly overdue incomplete tasks and shortest downstream evidence paths from overdue/manually blocked sources. It never changes stored status or calls an LLM. See [exact rules and limits](docs/API_USAGE.md#phase-4-dependencies-and-deterministic-risks).

Plan generation stores only pending review data. Explicit Admin/Owner approval creates one project, todo tasks and validated edges atomically with audits and a stable resource mapping. Repeated/concurrent approval cannot apply twice. No transaction is held over provider HTTP; current authority is rechecked after generation. See [API usage](docs/API_USAGE.md#phase-5-ai-plan-proposals) for limits, lifecycle and an end-to-end demonstration.

Search uses actual cosine distance after SQL workspace/current-version/profile filtering, with fresh authority after provider calls. Body edits atomically invalidate old chunks; late indexing cannot republish edited/deleted content or bypass changed membership. RLS/default-deny grants remain independent of privileged service isolation. Migration 0006 enables vector 0.8.2;0007 shares generation accounting across operations. All eight unchanged migrations/fourteen protected tables verify without resetting data.

Phase 6 verification passed **432 offline units**, **192 real isolated PostgreSQL/pgvector cases**, **62 live mock HTTP checks + 36 Data API denials**, the previous **90 HTTP + 24 denials** proposal regression, and separately **11 HTTP checks using exactly two real Gemini embeddings** (both upstream 200, relevant score 0.75697399634278). Lint, typecheck, production build, formatting, migration verification and zero-vulnerability npm audit passed. The isolated Windows vector runtime uses PG 16.15, while live Supabase uses PG 17.11; both use vector 0.8.2. Manual indexing, bounded exact search and conservative free-tier caps are deliberate constraints.

Phase 7 final verification passed **491 offline units / 27 files**, **226 real isolated SQL/pgvector cases / seven files**, the complete **59 HTTP + 12 Data API** mock demo (all 59 response bodies schema-validated), **21 additional live contract checks**, and previous **90/24** proposal plus **62/36** document HTTP/Data API regressions. Separately, exactly one real Gemini health summary and one real answer succeeded (both upstream 200), with current validated facts/citations and zero work mutations. Lint, typecheck, build, formatting, eight-migration verification, OpenAPI coverage and zero-vulnerability npm audit passed.

Phase 8 final verification passed **499 offline tests/28 files**, **238 actual isolated SQL/pgvector cases/eight files**, all prior live regressions, **64 actual demo HTTP/OpenAPI checks +12 Data API denials**, and **21 additional actual response contracts**. A clean credential-free checkout independently passed installation, offline gates, production build and fresh native SQL setup/tests. Provider-backed operations recheck live sessions before and after calls; human plan decisions require a live session; production SSR writes are Secure. Catalog checks detect unexpected public objects, column privileges and helper security drift. History/staged/current-secret scans found no leaks. Exact results/benchmarks/limits/commits are in [PROGRESS.md](docs/PROGRESS.md) and [ACCEPTANCE.md](docs/ACCEPTANCE.md).

**Stop after Phase 9A-R.** The public landing page now has a coherent dark redesign below the pixel-preserved hero, with readable product stories and exact hero regression checks. Authentication, onboarding, dashboards and application screens require separately requested frontend milestones. Manual indexing, bounded exact search, extractive answers, coarse workspace locking and free-tier variability remain deliberate backend constraints. No deployment or paid service is introduced. See [frontend design and browser test instructions](docs/FRONTEND_DESIGN.md), [owner brief](design.md) and [derived post-hero system](docs/DESIGN.md); hosting remains a separate task.
