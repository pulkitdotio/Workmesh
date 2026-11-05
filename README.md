# AI Work OS

A backend-first, multi-tenant team workspace being built one phase at a time. The planned product combines project/task management, deterministic dependency risk analysis, and human-approved AI proposals. **Only Phase 0 engineering foundations exist today.** No authentication, database models, AI integration, or designed frontend is implemented.

## Stack and prerequisites

- Node.js 24 LTS and npm (see `.nvmrc` and `package-lock.json`).
- Next.js App Router with Node.js API handlers, React, strict TypeScript, Zod.
- ESLint with Next.js rules, Prettier, and Vitest running in Node.
- Future phases: Supabase Free/PostgreSQL/Drizzle/Auth and configurable Gemini free-tier access with offline mock adapters.

Dependencies were selected from npm's stable tags at setup. The lockfile pins the resolved tree. No CSS framework, UI library, database client, or AI SDK is installed.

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

Phase 0 development, checks, tests, and builds need **no service credentials**. Keep the existing `.env.local` private and untouched. On a new checkout, `.env.example` documents future variables using placeholders; copying it is optional until later phases. Never overwrite an existing environment file.

`src/lib/env.ts` is marked `server-only` and validates each service configuration only when its getter is called. Invalid configuration errors contain no values or raw Zod issues. Health never imports service configuration or constructs external clients. `AI_PROVIDER` defaults to `mock` selection; no mock or live provider implementation exists yet. Selecting `gemini` requires an explicit model; syntactic validation cannot verify model availability or free-tier eligibility. Those checks belong to Phase 5. Planned embedding configuration is `gemini-embedding-001` with exactly 768 dimensions.

Never log configuration objects. `.env*` is ignored except `.env.example`. Verify with `git check-ignore .env.local` before staging. Builds may load local environment variables internally through Next.js, but no Phase 0 code uses service credentials. Tests use synthetic configuration and do not load dotenv files or contact services.

## Commands

| Command                | Purpose                                                              |
| ---------------------- | -------------------------------------------------------------------- |
| `npm run dev`          | Local development server                                             |
| `npm run build`        | Production build                                                     |
| `npm start`            | Run the production build                                             |
| `npm run lint`         | ESLint, zero warnings                                                |
| `npm run typecheck`    | Generate route types, then strict TypeScript check                   |
| `npm test`             | Run unit tests once                                                  |
| `npm run test:watch`   | Watch unit tests                                                     |
| `npm run format`       | Format owned code/docs, preserving owner specs and private env files |
| `npm run format:check` | Check formatting                                                     |

Run lint, typecheck, tests, formatting check, and build before commits. Tests cover health, response/error sanitization, input validation, and lazy configuration. Database integration tests are not implemented; their reserved directory requires a separate test database in Phase 1. Do not point future tests at production/sample data.

No GitHub Actions workflow is enabled: this is a private repository with a strict zero-cost budget, and the account's free Actions allowance/billing controls have not been verified. Local checks are the Phase 0 gate; see `docs/DECISIONS.md`.

## Structure and boundaries

```text
app/
  api/health/route.ts         # only implemented API
  layout.tsx, page.tsx        # plain server-rendered placeholder
src/
  lib/
    api/                     # typed responses, safe errors, Zod validation
    env.ts                   # lazy server-only configuration
    auth/, db/, security/    # reserved directories, no implementations
  modules/
    ai/                      # reserved provider location
                             # domain services/repositories go in modules/<domain>/
  tests/
    unit/                    # offline tests
    integration/             # reserved, no DB tests yet
docs/
  DECISIONS.md
  PROGRESS.md
```

Routes validate input, then later authenticate/authorize and call domain services. Services belong in `src/modules/<domain>/service.ts`; scoped database queries belong in corresponding `repository.ts` files. Reserved directories contain only `.gitkeep`; no future service stubs pretend to work. API failures expose reviewed codes/messages with `details: null` and a request ID. Extend the small error catalog as real endpoints are implemented; never serialize caught errors or raw validation issues.

Read `AGENTS.md`, `IMPLEMENTATION_PLAN.md`, and the other root specifications before development. The next authorized unit must be a separate Phase 1 request. No database operations, migrations, auth, tasks, AI calls, queues, deployment, or designed UI were performed in Phase 0.
