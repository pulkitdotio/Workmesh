# AI Work OS

A backend-first, multi-tenant team workspace being built one phase at a time. **Phase 5 is complete; Phase 6 is in progress:** real Gemini generation creates a strictly validated pending proposal, and explicit human approval applies work atomically and idempotently. Live Gemini and mock/security workflows passed. See [PROGRESS.md](docs/PROGRESS.md). No designed frontend exists.

## Stack and prerequisites

- Node.js 24 LTS and npm (see `.nvmrc` and `package-lock.json`).
- Next.js App Router with Node.js API handlers, React, strict TypeScript, Zod.
- ESLint with Next.js rules, Prettier, and Vitest running in Node.
- Supabase Auth (`@supabase/ssr` and `@supabase/supabase-js`), PostgreSQL, Drizzle ORM/Kit, and `pg` with a one-connection pool.
- Google Gen AI SDK 3.0.0, configurable Gemini free-tier access and an offline mock adapter.

The lockfile pins the resolved dependency tree. No CSS framework, UI library, or AI SDK is installed.

## Local development

```sh
npm ci
npm run dev
```

Open `http://localhost:3000` for a plain placeholder or request:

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

`src/lib/env.ts` is marked `server-only` and validates each service configuration only when its getter is called. Invalid configuration errors contain no values or raw Zod issues. Health never imports service configuration or constructs external clients. `AI_PROVIDER` defaults to the deterministic `mock` implementation and needs no Gemini key/model. Selecting `gemini` requires `GEMINI_API_KEY`, an explicit bare `GEMINI_MODEL` ID and `GEMINI_FREE_TIER_CONFIRMED=true` after checking current pricing and confirming the project's Free/no-billing status. There is no paid fallback. The selected configurable model is gemini-3.5-flash-lite: Free pricing/model metadata and one successful live generation were verified on 2026-11-06. Its lightweight output grammar is separate from unchanged strict Zod/DAG validation. The real call returned upstream 200/API 201, four tasks/three edges in one pending proposal, with zero work items. Provider/HTTP/reservation deadlines are 45/75/90 seconds. Upstream request/schema rejection is safely distinguished from credentials by AI_PROVIDER_REQUEST_REJECTED. See [provider setup and exact results](docs/API_USAGE.md#phase-5-ai-plan-proposals). Planned embeddings remain Phase 6 work: `gemini-embedding-001`, 768 dimensions, with no indexing implemented yet.

Never log configuration objects. `.env*` is ignored except `.env.example`; `.local/` and `.tmp/` are ignored too. Verify with `git check-ignore .env.local .env.test.local` before staging. Offline unit tests use synthetic configuration. Real integration and live smoke commands are separate and explicitly labeled. The privileged `SUPABASE_TEST_ADMIN_KEY` is optional, used only by the development provisioning script, and belongs in ignored `.env.test.local`.

## Commands

| Command                          | Purpose                                                                            |
| -------------------------------- | ---------------------------------------------------------------------------------- |
| `npm run dev`                    | Local development server                                                           |
| `npm run build`                  | Production build                                                                   |
| `npm start`                      | Run the production build                                                           |
| `npm run lint`                   | ESLint, zero warnings                                                              |
| `npm run typecheck`              | Generate route types, then strict TypeScript check                                 |
| `npm test`                       | Run unit tests once                                                                |
| `npm run test:watch`             | Watch unit tests                                                                   |
| `npm run test:integration`       | Run PostgreSQL tests only with a guarded local `TEST_DATABASE_URL`                 |
| `npm run test:integration:local` | Start temporary portable PostgreSQL and run real tests (Windows x64)               |
| `npm run db:generate`            | Generate offline reviewed migrations                                               |
| `npm run db:inspect`             | Read-only target/history preflight                                                 |
| `npm run db:migrate -- --apply`  | Apply reviewed migrations to the matched project                                   |
| `npm run db:verify`              | Verify constraints, RLS and effective Data API privileges                          |
| `npm run auth:test-setup`        | Provision/reuse two synthetic users with an authorized Admin API key and sign in   |
| `npm run auth:test-login`        | Optional interactive sign-in for two existing test users                           |
| `npm run test:live`              | Real HTTP/Auth/tenant/cookie/Data API smoke tests                                  |
| `npm run test:live -- --sign-in` | Same regression smoke with in-memory sign-in of existing synthetic users           |
| `npm run test:live:phase2`       | Real two-user collaboration, invitations, roles, deletion and security walkthrough |
| `npm run test:live:phase3`       | Real projects/tasks/comments/audits, lifecycle, isolation and assignment cleanup   |
| `npm run test:live:phase4`       | Real dependency DAG, completion rules, risks, isolation, audits and deletion       |
| `npm run test:live:phase5`       | Real Auth/SQL/HTTP approval workflow with explicitly labeled mock planning         |
| `npm run test:live:gemini`       | One bounded synthetic Gemini request; no automatic approval/retry                  |
| `npm run benchmark:graph`        | Reproducible bounded pure-engine benchmark; no Auth/DB/HTTP latency claim          |
| `npm run test:expiry -- --wait`  | Verify genuine issued-token rejection after natural expiry                         |
| `npm run format`                 | Format owned code/docs, preserving owner specs and private env files               |
| `npm run format:check`           | Check formatting                                                                   |

Run lint, typecheck, unit tests, formatting check, and build before commits. Unit tests mock service boundaries; they are not proof of PostgreSQL or live Auth behavior. Database integration tests use a distinct local database, rollback ordinary fixtures, and clean only their generated IDs for committed concurrency fixtures. Live tests use genuine user sessions and clearly labeled synthetic workspaces. The Phase 2 walkthrough soft-deletes its collaboration workspace and retains audit history. Read the test instructions before execution; no integration reset targets Supabase.

No GitHub Actions workflow is enabled: this private repository has a strict zero-cost budget and its free allowance/billing controls have not been verified. See `docs/DECISIONS.md`.

## Structure and boundaries

```text
app/
  api/{health,me,workspaces,invitations}/.../route.ts
  layout.tsx, page.tsx        # plain server-rendered placeholder
src/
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
                             # domain services/repositories go in modules/<domain>/
  tests/
    unit/                    # offline tests
    integration/             # real local PostgreSQL tests
drizzle/                     # reviewed SQL, snapshots, migration journal
scripts/                     # guarded migrations and dev-only auth/testing
config/prod-ca-2021.crt       # public Supabase CA, not a private key
docs/
  DECISIONS.md
  PROGRESS.md
  DATABASE.md
  API_USAGE.md
```

Routes verify identity, validate input and call domain services. Domain services enforce current membership permissions under the active workspace lock; repositories constrain every nested workspace/project/task ID. Mutations and audit records share a transaction. Composite foreign keys independently enforce tenant/resource and assignee-membership relationships. Member removal unassigns only that workspace's tasks and audits the changes. Projects/tasks hard-delete with child cascades and retained workspace audits; workspace soft deletion closes access while retaining domain history. Direct privileged SQL can bypass RLS, so service/repository isolation is independently tested. The Data API is default-deny for all eleven application tables. API failures contain safe codes/messages, `details: null`, and a request ID; private responses use `Cache-Control: private, no-store`.

Edges mean prerequisite → dependent. Completion requires all direct prerequisites done; reopen completed dependents before their prerequisites. Graph writes, task transitions and deletions share the existing workspace transaction lock. The risk endpoint reports incomplete prerequisites, strictly overdue incomplete tasks and shortest downstream evidence paths from overdue/manually blocked sources. It never changes stored status or calls an LLM. See [exact rules and limits](docs/API_USAGE.md#phase-4-dependencies-and-deterministic-risks).

Plan generation stores only pending review data. Explicit Admin/Owner approval creates one project, todo tasks and validated edges atomically with audits and a stable resource mapping. Repeated/concurrent approval cannot apply twice. No transaction is held over provider HTTP; current authority is rechecked after generation. See [API usage](docs/API_USAGE.md#phase-5-ai-plan-proposals) for limits, lifecycle and an end-to-end demonstration.

Read the root specifications and [progress evidence](docs/PROGRESS.md) for verification status. Phase 5 gates pass; stop here. Phase 6 document/vector persistence is implemented; indexing/search verification is in progress. Embeddings, deployment and designed UI remain unimplemented.
