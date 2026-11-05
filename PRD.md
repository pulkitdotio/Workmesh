# PRD — AI Work OS (Backend-First, Portfolio-Grade MVP)

**Version:** 1.0 · **Date:** 2026-11-05 · **Status:** implementation specification · **Owner:** project repository owner

## 1. Executive summary

AI Work OS is a multi-tenant, AI-assisted workspace for small product/engineering teams. It transforms a messy project brief into an **approval-ready structured execution plan**, tracks real tasks and dependencies, detects changes that threaten deadlines using **deterministic graph logic**, and provides grounded AI explanations/search over authorized workspace content.

**Core demonstration:** A team creates a workspace and project. An admin submits a launch brief. Gemini proposes milestones/tasks/dependencies. A human approves, which transactionally creates tasks. Later, a backend task slips: the app computes downstream blocked/at-risk tasks and AI explains the impact from actual project records. Users can search their own team's documents/tasks using semantic retrieval without seeing another team's information.

**Positioning:** A real backend system with meaningful correctness, security and reliability challenges—not a Jira clone with a chatbot bolted on. Resume value comes from architecture, multi-tenancy, graph invariants, RAG isolation, auditable agent approvals, tests, and measured behavior.

## 2. Goals / success criteria

1. **Functional backend first:** All MVP operations accessible through authenticated, documented REST APIs, even before a designed UI exists.
2. **Tenant isolation:** Workspace A cannot read, mutate, search, or infer Workspace B's content; authorization is server-enforced and integration-tested.
3. **Structured work management:** Workspaces, members, projects, tasks, dependency edges, comments, documents, invitations, and audit history persist reliably.
4. **Useful AI, not autonomous chaos:** Structured plan proposals are reviewable, explicitly approved/rejected, validated, auditable and idempotent. Failure of the LLM must never corrupt work data.
5. **Grounded intelligence:** Deadline and blocker flags come from DB task/dependency state; generative explanations cannot invent task relationships. Search returns authorized source references.
6. **Zero-cost development:** Supabase Free, Gemini free-tier access and local open-source tooling. An offline mock AI path is mandatory so development/tests do not depend on quota.
7. **Interview evidence:** Versioned migrations, API docs/OpenAPI or equivalent, automated tests, seed/demo script, architecture diagram, thoughtful tradeoff notes, and reproducible local performance measurements.

**NOT a goal:** Building a complete alternative to Jira, Notion, Slack, Google Calendar or Lark. No real payments, employee surveillance, autonomous external actions, or a finished UI during backend phases.

## 3. User roles and permission expectations

| Role | Read workspace/project/task/doc data | Create/edit work items | Manage members/invites | Approve AI plan | Delete workspace |
| --- | --- | --- | --- | --- | --- |
| Owner | Yes | Yes | Yes | Yes | Yes |
| Admin | Yes | Yes | Yes (cannot remove/demote owner) | Yes | No |
| Member | Yes | Yes (subject to task/project scope) | No | No | No |
| Viewer | Yes | No | No | No | No |

- Users can belong to multiple workspaces with different roles. There is no global admin for the MVP.
- Private workspace contents must not be discoverable by someone who is merely authenticated.
- On the first version, all tasks and documents in a workspace are visible to all its members. No project-level private ACLs are claimed or required.
- Workspace owner transfer is **out of scope** initially; prevent deletion/removal of last owner and don't expose half-implemented ownership changes.

## 4. Primary MVP user journeys

### Journey A — Get started / membership
1. User signs up or signs in with Supabase Auth (email/password or magic link as supported, without paid email/SMS providers).
2. User creates a workspace; becomes its owner atomically.
3. Owner/admin creates a **single-use or bounded-use invite** with role, expiry and opaque random token. There is **no automatic outbound email requirement**; a shareable link/token is shown once.
4. Another signed-in user redeems the valid invite. Server checks expiry, role, revocation, replay and workspace constraints.
5. Member can view workspace resources but may not use privileged admin endpoints.

### Journey B — Manage work
1. Admin/member creates a project in an authorized workspace.
2. Adds tasks with status (`todo`, `in_progress`, `blocked`, `done`), priority, optional due date and optional assignee who is a member of the workspace.
3. Adds directed `task A must finish before task B` dependency. Server rejects self-edge, duplicates, cross-project/tenant edges and any cycle.
4. Creates comments on tasks. Changes appear in an append-only audit trail.
5. Lists tasks with server-side pagination and basic filters. State transitions respect invariants (e.g. prevent completion if explicitly required predecessors are not done, unless the spec records an intentional override policy; for MVP: reject such completion).

### Journey C — AI plan proposal and approval
1. Owner/admin submits an unstructured product/launch brief bounded by maximum size.
2. AI returns a **structured draft**: suggested project title/description, milestones as labels, proposed tasks (with stable temporary IDs), relative/actual dates where supported, and dependency edges.
3. Backend validates structure, dates, edge references, bounds, absence of cycles and forbidden instructions before storing proposal status `pending`.
4. Human reviews payload through API and either rejects or approves. No DB tasks are created by the draft step.
5. On approval, backend re-verifies role and proposal status, transactionally creates permitted records, applies edges, logs actions, and marks proposal `approved` with mapping to inserted IDs.
6. Repeated approval requests must **not** duplicate tasks or edges. Concurrent approvals must produce a single committed application.

### Journey D — Detect and explain execution risks
1. A predecessor task becomes delayed/blocked or overdue.
2. Deterministic graph analysis identifies downstream incomplete tasks, blocked chains, and at-risk due dates based on explicit rules; do not claim predictive probabilities without a validated model.
3. API returns machine-readable impacted tasks and reasons, plus source task IDs/dependency edges.
4. Optionally Gemini produces a short project-health narrative **only from the computed facts**. If Gemini is unavailable, deterministic risk data remains accessible.

### Journey E — Workspace knowledge and RAG
1. A permitted member creates/edits plain-text or Markdown documents. Initial release has no binary uploads/PDF ingestion.
2. Backend chunks bounded text, embeds chunks with `gemini-embedding-001` (768 output dimensions), stores vectors in Supabase pgvector, and indexes asynchronously **only if a free, running worker exists**. Deployed MVP must also support a bounded synchronous indexing path; no silently stalled queues.
3. Search returns ranked relevant, authorized excerpts with document IDs, chunk IDs and scores. A `search` response must not contain data from other workspaces.
4. An optional RAG answer uses the same allowed snippets and returns citations. If no evidence exists, it says so rather than inventing an answer.
5. Editing/deleting documents removes/replaces stale search chunks so outdated content is not silently returned.

## 5. MVP feature priorities

**Required to call the backend complete**
- Auth session verification; `/api/me`; workspace CRUD (workspace deletion can be guarded/hard-delete in a transaction or safer soft-delete, document choice); invitations and role-based memberships.
- Project/task/comment CRUD as defined in API contract; due dates; pagination, validation, consistent errors.
- Dependency DAG, cycle prevention and computed project health/risk API.
- Document text CRUD, bounded chunk indexing, pgvector tenant-scoped semantic search; evidence-bearing results.
- Gemini adapter + offline mock, structured plan proposal and explicit approval/rejection, idempotency and audit log.
- Tests for negative permissions and concurrency/race invariants; migrations/seed/demo and API documentation.

**Deferred until after core backend (only if requested and free to operate)**
- Redis caching/BullMQ local worker demonstration behind feature flags; use only when the documented deployment will not depend on an always-running paid worker.
- Supabase Realtime event consumption, richer notifications, activity feed convenience endpoints.
- GitHub/calendar/email integrations, meeting audio transcription, PDF/file upload, complex AI agents, analytics dashboards, full-text editor, teams chat.
- End-user UI and responsive visual design. The owner will supply design references after backend sign-off.

## 6. Non-functional requirements

- Authenticated tenant-scoped endpoints by default; consistent `401`, `403`, `404`, `409`, `422`, `429`, and `503` handling. Prefer `404` for inaccessible resource IDs when appropriate to avoid information leaks.
- Zod validation and safe errors; pagination with fixed limits; explicit max lengths and rate limiting for AI/embedding endpoints.
- Never place Gemini key, database connection string or service credentials in public environment variables, repository, responses or logs.
- Strict database constraints, unique keys, foreign keys and transactions; record audit actor, workspace, action, entity, timestamp and safe before/after summary where useful (never secrets).
- Idempotent plan approval, duplicate request handling; concurrency test with simultaneous approval calls.
- One database migration path and non-destructive rollout instructions; tests must use an isolated test database.
- `npm run lint`, `npm run typecheck`, `npm run test` and (when configured) integration tests/production build produce reproducible results. If external services are not available, mark integration tests as skipped with an explicit reason—not as passed.
- Test performance locally with a declared dataset/hardware. **Targets are benchmarks to verify, not claims**: e.g. 1,000 tasks, 5,000 dependency edges, 100 docs/chunks; measured response times and correctness. Do not claim 100k objects or sub-second vector search unless measured.

## 7. MVP cut line (backend acceptance demonstration)

A reviewer can, using documented curl/Postman/Bruno requests or a generated API client:
1. Sign in as two distinct users; create two workspaces; verify cross-workspace denial on every major API surface.
2. Create a project and task graph; try to add a cycle and see a safe rejection.
3. Request a generated project plan using live Gemini if free quota is available or deterministic mock if not; observe **no created tasks before approval**; approve once and verify records/audit; approve again and verify no duplicates.
4. Delay a task and obtain a specific, deterministic downstream-impact report; optionally receive grounded natural-language summary.
5. Create two documents in different workspaces and verify vector search filters by membership and workspace scope.
6. Run test suite and follow the README to reproduce the setup at ₹0.

## 8. Explicit exclusions / assumptions

- No designed UI before backend completion; authentication test flows can use a minimal dev-only helper or documented Supabase Auth flow.
- No paid LLM fallback. The free-tier Gemini model is **configurable** and may change, be rate-limited, or be unavailable regionally. Mock mode must not be mislabeled as live AI.
- No production SLA, guaranteed 24/7 uptime or unbounded free infrastructure: Supabase Free projects can pause for low activity, and free model quotas change.
- No automatic email sending; invite token/link may be copied manually.
- No hosted Socket.IO server inside Vercel Functions; real-time transport can be selected later when building the UI.
- Workspaces contain synthetic/demo content only during development, especially if using a free-tier AI provider with non-confidential usage terms.

## 9. Out-of-scope frontend and handoff

After all backend gates pass, Codex produces an API inventory, sample responses, auth/session handling guide, test credentials creation instructions (never hardcoded passwords), and backend completion report. **Then stop and wait for the owner's UI design references.** Do not decide layout, colors, navigation, typography, or build a dashboard during backend phases.
