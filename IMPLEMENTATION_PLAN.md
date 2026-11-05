# Backend-First Phased Implementation Plan — AI Work OS

**Working mode:** The project owner will send **one phase-specific prompt at a time** to Codex in VS Code. Codex must finish that requested phase, verify it, write `docs/PROGRESS.md`, commit + push meaningful units to `pulkitdotio/AI-Work-OS`, and **stop**. Never assume the next phase is authorized.

**Important:** The root presently contains only `.env.local` and these context files. Protect existing files. The owner will provide UI references after the backend is accepted; **no designed UI in Phases 0–8**.

## Phase 0 — Git safety, scaffold and engineering guardrails

**Deliver:**
- Inspect root, existing `.env.local` keys **without printing values**, Git status, and remote repository. Immediately create `.gitignore`; ensure private env and generated files are ignored, only `.env.example` with placeholders is versioned.
- Initialize/attach Git repo remote `https://github.com/pulkitdotio/AI-Work-OS.git` as needed. Respect existing `main` history, no force-push, no destructive overwrite; show verification of safe staged paths.
- Scaffold Next.js (App Router, strict TypeScript, Node runtime route handlers), basic `/api/health`, env validation, lint/format/type-check/test scripts; initialize Vitest; README explaining backend-first workflow.
- Establish folder structure, error/response helpers and `docs/PROGRESS.md`, `docs/DECISIONS.md`.
- Add a CI workflow if it runs free and does not require project secrets (lint/types/unit tests only). Do not launch live Gemini or DB integration tests on public CI without isolated secrets and deliberate approval.

**Gate:** `npm run lint`, `npm run typecheck`, `npm run test`, and production build succeed on scaffold; `.env.local` is ignored and absent from staging; `origin` is correct; initial logical commits are pushed.

**Suggested commit units:** `chore: scaffold backend-first Next.js project`; `chore: add test and repository guardrails`.

## Phase 1 — Database foundations + authentication

**Deliver:**
- Drizzle schema/migrations for profiles, workspaces, memberships, initial audit; DB client with suitable Supabase connection strategy; private migration config; document pooled versus direct URL needs.
- Supabase Auth server-side identity verification, `/api/me`, basic `GET/POST /api/workspaces`; workspace creation with owner membership in a transaction.
- Workspace authorization guard/service with role matrix. Supabase RLS policy decisions documented, explicitly distinguishing privileged ORM path from JWT-scoped Data API path.
- Safe migration command and separate test DB configuration; tests for unauthenticated calls and cross-user workspace access.

**Gate:** Migrations applied to intended DB (no destructive reset), Auth verifies real user, cross-workspace access denied in tested cases; lint/types/unit/integration as available; no sensitive output. Commit/push.

## Phase 2 — Members, invitations, full workspace management

**Deliver:**
- Membership role updates/removal, workspace update/delete policy, invitation create/revoke/redeem with expiry, hashed random tokens, atomic redemption, owner protection.
- Tests for roles/forbidden operations, expired/revoked/used tokens, duplicate redemption and owner invariants.

**Gate:** At least two distinct authenticated users can join workspace via invitation; membership security and concurrency tests pass. Commit/push.

## Phase 3 — Projects, tasks, comments, audit

**Deliver:**
- Projects/tasks/comments schema, REST CRUD, validation, pagination, task assignment membership validation, due dates, status lifecycle, consistent audit events.
- Typed service and repository interfaces, integration tests for tenant scoping and resource path mismatches.

**Gate:** End-to-end API walkthrough can create and update work items; another workspace cannot read or modify them; audit events capture changes; tests pass. Commit/push.

## Phase 4 — Dependency DAG + deterministic project health

**Deliver:**
- Dependency graph schema, FK/uniqueness constraints, project-level locking to prevent concurrent cycles, self-edge/cross-tenant/duplicate/cycle rejection, deletion cleanup.
- Block completion if prerequisite remains incomplete. Deterministic blocked/overdue/downstream-impact service and `/risks` endpoint.
- Unit tests for DAG traversal and integration tests for concurrent edge writes and resource isolation.

**Gate:** Add intentionally problematic dependency; safe `409`; delay predecessor, get accurate downstream impacted tasks with explicit path evidence. No LLM needed. Commit/push.

## Phase 5 — Gemini provider + safe AI plan proposals

**Deliver:**
- Gemini SDK adapter (configurable verified free-tier model), mock adapter, prompt/schema versioning, model response parsing and Zod validation; explicit quota/error handling.
- Proposal tables and lifecycle endpoints (draft/approve/reject). **No AI writes directly**. Approval runs one DB transaction and records audit, including idempotency under simultaneous requests.
- Tight rate limits, max generated objects, secure error handling; tests primarily use mock and mocked provider failures.

**Gate:** 0 tasks created by generation; exactly one set after approval; repeat/concurrent approve does not duplicate; unauthorized role cannot approve; mock mode works with zero live quota. Commit/push.

## Phase 6 — Documents + pgvector + workspace RAG

**Deliver:**
- Document CRUD for Markdown/plain text, versioned chunking, pgvector extension and fixed `vector(768)` migrations.
- Real Gemini embeddings interface and deterministic offline mock embeddings for testing. Embed/reindex docs in bounded synchronous mode by default; explicit indexing states/failure/retry; invalidation of stale chunks; scoped vector search and evidence references.
- Optional RAG answer endpoint with cited snippets. Quota exhaustion should degrade gracefully without making document CRUD unusable.
- Test tenant isolation for retrieval, stale-content removal after edits, delete behavior and no-evidence responses.

**Gate:** A question about Workspace A never retrieves a distinctive snippet from Workspace B, even if it is a closer semantic match; doc editing removes stale results; no secrets or other-tenant data in prompts. Commit/push.

## Phase 7 — Backend integration, quality and optional async extensions

**Deliver (required):**
- Resolve integration issues between auth, DB, tasks, graph, AI and documents. Implement project AI-health narrative grounded in Phase 4 facts.
- Comprehensive test suite (unit and isolated integration), API usage documentation/OpenAPI or Bruno/Postman, synthetic seed/demo script, reproducible local benchmark and architecture/tradeoff notes.
- Robust error responses, response size/time boundaries, explicit fallback behavior, and verify no endpoint depends on a permanently running paid worker.

**Optional only if core is done and free:** Redis cache / BullMQ worker *locally* for background indexing with correct retries; document how hosted demo works without it. Do not compromise correctness for a queue demo.

**Gate:** Complete PRD demo scenarios pass in mock mode and, if available, manually with the real Gemini free-tier API; no cross-tenant leaks; meaningful benchmarks accurately labeled; commit/push.

## Phase 8 — Backend handoff and deployment readiness (still no designed UI)

**Deliver:**
- `docs/BACKEND_HANDOFF.md`: exact endpoint inventory, auth instructions, environment variable names with redacted sample values, database setup/migration steps, tests, API client collection, deployed API availability status, known free-tier limits, and UI integration notes.
- If requested and feasible at ₹0, deploy Next.js API to Vercel Hobby and configure Supabase/Gemini env values securely in provider settings. Do not add paid plans or billing. Verify hosting constraints, including functions, no persistent Socket.IO/BullMQ process, and Supabase Free pausing.
- Final audit: all main flows work, role and tenant checks are tested, migrations are reproducible, seed data is synthetic, README honest, no secrets in Git history; record benchmark method/results.
- Clean Git working tree, meaningful final commits pushed to `main` or a documented working branch; provide GitHub commit references.

**Gate / definition of BACKEND COMPLETE:** All required sections in PRD §5 and scenarios in PRD §7 demonstrably work via API; critical negative tests pass; handoff docs exist; limitations and optional features are clearly called out. **STOP; request UI design references from owner.**

## Later Phase 9 — UI (do not begin yet)

Only after the owner provides visual references: study those references, agree on experience, implement Next.js frontend screens against already working APIs, authentication, task graph, AI proposal review, knowledge search, workspace switching, responsive states and error handling. UI references are **not known at the time of writing**; do not invent or choose them proactively.

## Git discipline across every phase

- Repo remote: `https://github.com/pulkitdotio/AI-Work-OS.git`.
- Meaningful commits, usually **1–3 per phase**; commit after functionality and tests form a coherent reviewable unit, not for each line.
- Push to remote after passing checks; never force push or override remote changes. Report actual push result and SHAs.
- Every commit must exclude `.env.local`, `.env.*` secrets, generated credentials, private user data, and local database artifacts. `.env.example` is the only intentionally tracked env example.
- At each stop, update `docs/PROGRESS.md` with current completed phase, tested commands, known issues, Git state and exact next-phase recommendation. Never silently claim a phase is complete if its tests/gates weren't met.

## Notes on speed and cost

- No time estimates or artificial deadlines are part of this plan; correctness is more important than a one-prompt demo.
- Gemini model availability/rate limits may change; choose the free-tier model actually accessible on the user's account and keep `AI_PROVIDER=mock` as a fully supported fallback.
- Supabase Free can pause from inactivity; this is not a coding failure. Keep documented resume steps.
- Vercel Functions cannot host a traditional always-on WebSocket or BullMQ worker process. Do not design a backend that needs an unpaid perpetual worker to function in production.
