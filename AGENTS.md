# Codex Operating Instructions — AI Work OS

> This file is for Codex working in the root of `pulkitdotio/AI-Work-OS`. Read it first at the beginning of **every** development session, then read `PRD.md`, `ARCHITECTURE.md`, `DATA_MODEL.md`, `API_CONTRACT.md`, and `IMPLEMENTATION_PLAN.md`. These are project specifications, not permission to implement every phase in one run.

## Mission and hard constraints

- Build a genuinely functional, testable **backend-first** MVP of AI Work OS: a multi-tenant, AI-assisted team-project workspace.
- **Do not build the visual UI yet.** The owner will choose UI reference websites only *after the backend is complete*. A minimal route, health page, test harness, and necessary authentication plumbing are okay; no designed dashboard, component library, or styling system in the backend phases.
- **Do not implement the entire roadmap in a single Codex run.** Work on the **specific phase requested by the owner**; finish, verify, document, and stop. Do not automatically start the next phase.
- Budget is **₹0**: no paid APIs, trials that require billing, credit-card requirements, paid workers, or surprise usage. Use Supabase Free and Gemini free-tier access; implement an offline mock AI adapter for tests and development.
- Existing project root already contains `.env.local` with secrets and these Markdown specification files. **Never overwrite, delete, print, display, log, stage, commit, or push `.env.local`**. Never send credentials to issues, logs, CI, or chat. Create `.gitignore` before any Git staging, `git add`, or commits; explicitly verify `.env.local` is ignored. Create `.env.example` with placeholders only.
- No hardcoded model names based on assumptions about quotas. At runtime, choose a currently available free-tier Gemini generation model through config; document and validate the actual model selected. `gemini-embedding-001` with a fixed 768-dimension output is the planned text embedding default; use a consistent dimension for indexing and querying.
- Prefer a narrowly scoped, correct implementation over broad but simulated features. Never fake a successful queue, a live user action, an AI result, benchmarks, or a deployed service.

## Priorities / document authority

1. Owner's **current request/prompt** (for this run) and safety/security constraints.
2. `AGENTS.md` and `IMPLEMENTATION_PLAN.md` for process and scope.
3. `PRD.md` for product behavior and acceptance criteria.
4. `ARCHITECTURE.md` / `DATA_MODEL.md` / `API_CONTRACT.md` for implementation details.
5. Existing code and tests; if code conflicts with the spec, identify the discrepancy instead of quietly diverging.

If a spec is ambiguous, choose the **smallest secure, documented implementation** and record the decision in `docs/DECISIONS.md` (create when needed). Don't ask the owner to design the UI during backend work.

## Backend implementation rules

- Strict TypeScript; Next.js App Router route handlers with Node.js runtime; service/repository/domain separation; Zod at API boundaries; consistent response/error schemas.
- Use Supabase Auth for user identity. **Never trust** `userId`, `role`, or `workspaceId` from a client as proof of authorization. Resolve authenticated identity server-side, authorize workspace membership before every tenant-scoped read/write, then constrain all queries to authorized workspace/project IDs.
- Use PostgreSQL transactions for multi-step writes. Carefully validate tenant boundaries and task dependencies, including cycle detection. Protect approval decisions and writes with transactional state changes / idempotency.
- Every AI action must be a **proposal** until a real authorized human approves it. The LLM must never write directly to tables; all outputs require schema validation, authorization, and safe transactional application. Store an auditable record for approvals, rejections, and resulting mutations.
- Keep RLS policies for any Supabase Data API access, but understand that privileged direct Postgres connections used by an ORM can bypass RLS: service-layer tenant checks and isolation tests are mandatory. Never assert that RLS alone secures privileged Drizzle queries.
- Implement deterministic dependency-risk computation before AI-written explanations. AI explanations should be grounded in real, authorized database state and return evidence/source references where feasible.
- Bound input sizes, AI usage, embedding generation, and response durations; free-tier quota exhaustion should return a clear recoverable error. Provide mock AI for reproducible, zero-cost tests.
- Use migrations in version control; tests should run with a **separate local/test database** and must not delete or modify production/sample data inadvertently.

## GitHub: connect, commit, and push

- Repository: **`https://github.com/pulkitdotio/AI-Work-OS`** (private, default branch `main` when this spec was created).
- At the **first implementation phase**, inspect `git status`, repository state and `git remote -v`. If the folder is not a Git repository, initialize it carefully and attach `origin` to the URL above. If already configured, check that `origin` is correct. Do **not** overwrite divergent histories or force-push.
- Before *any staging*, create/check `.gitignore` for `.env*` (allow only `.env.example`), `.next/`, `node_modules/`, coverage, build artifacts, and local generated files. Check `git check-ignore .env.local` and inspect `git status --short` / `git diff --cached --name-only` before committing. If any secret was exposed, stop and explain remediation, including key rotation.
- Commit and **push** after each **small but meaningful, tested unit** (for example: scaffold + guardrails; migration + authorization; workspace APIs + tests). Typical target: **1–3 logical commits per phase**, not one commit per file or line. Use descriptive conventional messages such as `feat(auth): add workspace membership authorization`.
- Do not push broken work knowingly. Run relevant tests, lint, and type-check before each milestone commit, or explain exactly why a check cannot run. Verify remote push succeeded; if authentication or network fails, keep the local commit and report the blocker, don't claim it was pushed.
- Keep a brief `docs/PROGRESS.md` with finished scope, test evidence, commit SHA, blockers, and the recommended next phase. Maintain it at every phase boundary.
- Never commit credentials, database dumps, service-role keys, personal data, or generated `.env.local` content.

## Phase completion response format

At the end of **each** Codex run, report: (1) exactly what was implemented, (2) file paths changed, (3) migrations/commands and test results, (4) Git commit hashes and remote push result, (5) any security or quota constraints, (6) what was deliberately **not** implemented, and (7) next phase to request. Stop then.

## Scaffolding caveat

The root is **not empty** (it has `.env.local` and project docs). Some `create-next-app` commands refuse to scaffold into a nonempty directory. If needed, scaffold in a separate temporary directory and copy only safe starter files into this root; never delete or overwrite `.env.local` or the specs, and never leave a nested Git repository.
