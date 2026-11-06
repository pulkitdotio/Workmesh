# Database setup and verification

Phases 1–4 use the existing Supabase project. No second hosted project or paid network add-on is needed. Never commit a connection URI, password, admin key or access token.

## Connections

In the project's **Connect** dialog, copy the exact hostname and username from **Transaction pooler** (port 6543) into private `DATABASE_URL`. For migrations, copy **Session pooler** (port 5432) into private `DATABASE_MIGRATION_URL`. Session pooling works over IPv4, including this Windows machine. A direct port-5432 URI is also supported for migrations when IPv6 connectivity exists. Do not infer a pooler hostname from the region.

Percent-encode the password portion, preserving the host, username and remaining URI. For example, `#` becomes `%23`, `?` becomes `%3F`, `/` becomes `%2F`, and literal square brackets become `%5B`/`%5D`. Remove example placeholder brackets rather than treating them as part of a real password. Do this privately; never paste the original or encoded URI into chat or logs.

Application queries use `pg` through Drizzle's `node-postgres` driver. The pool is lazy, reused per warm process, and capped at one connection. Queries are unnamed (no named prepared statements), making them suitable for transaction pooling. Connection timeout is 8 seconds, statement timeout 8 seconds and query timeout 10 seconds. Migration limits are longer and use a dedicated single client. No Postgres.js pipelining is introduced.

For this run, the owner's existing `DATABASE_URL` is a **direct connection on port 5432** and works for the local persistent Node process. It was not replaced by tooling. `DATABASE_MIGRATION_URL` uses the **session pooler on port 5432**, with matching project identity. Use the transaction-pooler application URI before a future serverless deployment; the adapter already supports its unnamed-query, small-pool and TLS requirements. No serverless deployment is part of Phase 1.

Download the public CA through **Database Settings → SSL Configuration → Download Certificate** and save it as `config/prod-ca-2021.crt`. This is a public trust anchor, not a private key. Certificate and hostname verification stay enabled; SSL parameters that could override driver settings are stripped from copied URIs. The certificate supplied for this run has DER SHA-256 `807025ad50d4ed219d2c9c7d299c004f824eb00cf7f65afef607d07b72e6cafa` and expires 2031-04-26. Replace it from the dashboard when Supabase rotates its CA. Do not obtain a trust anchor from an unverified server handshake or disable TLS validation.

Official guidance: [Supabase connection modes](https://supabase.com/docs/guides/database/connecting-to-postgres), [SSL verification](https://supabase.com/docs/guides/platform/ssl-enforcement), [pg TLS configuration](https://node-postgres.com/features/ssl).

## Reviewed migrations

```sh
npm run db:generate
npm run db:inspect
# Read pending drizzle/*.sql locally before applying.
npm run db:migrate -- --apply
npm run db:verify
```

Generation is offline and does not load a database credential. `drizzle.config.ts` deliberately has no `dbCredentials`; use the guarded runner, not `drizzle-kit push` or a reset. The runner verifies both connection targets match the configured Auth project and `postgres` database, rejects transaction-pool migration connections, refuses unmanaged existing Phase 1 table names, and checks recorded migration hashes. An advisory lock serializes migration runners. SQL execution uses Drizzle's transactional migrator. Failures print only whitelisted diagnostics.

- `0000_phase1_foundation.sql`: creates `profiles`, `workspaces`, `workspace_memberships`, `audit_events`, their constraints/indexes, and enables RLS. `auth.users` is referenced via a foreign key; it is neither created nor altered.
- `0001_phase1_privileges_and_owner.sql`: revokes ordinary Data API table privileges, adds deferred ownership constraint triggers, immutable workspace/membership identity triggers, and restricted trigger functions.
- `0002_phase2_workspace_invitations.sql`: adds nullable workspace `deleted_at` and the invitations table with hashed-token uniqueness, restricted roles, bounded counters/expiry, foreign keys/indexes, RLS, revoked ordinary grants, and an immutable invitation identity/monotonic-use trigger. It creates no Auth objects and alters no existing identity data.
- `0003_phase3_work_items.sql`: adds projects, tasks and task_comments, composite scoped/assignee foreign keys, role/status/content/completion checks, listing/FK indexes, RLS/revoked grants and immutable work-item identity triggers. The reviewed SQL places referenced unique indexes before composite FKs. No existing table/data or Auth relation is recreated, reset or rewritten.

The first two files were applied on 2026-11-05; reviewed Phase 2 and Phase 3 migrations were applied on 2026-11-06. Four migrations are applied with zero pending. The verifier checks effective inherited table/function privileges for `anon` and `authenticated`, RLS/no-policy state for all eight tables, required constraints/indexes, and preservation of the existing `auth.users` relation identity. It does not assert external AI readiness or inspect personal Auth data.

## Integrity and authorization

All timestamps are `timestamptz`; keys are UUIDs. Memberships are unique per workspace/user. SQL checks constrain roles to owner/admin/member/viewer. A partial unique index permits at most one owner; deferred triggers require the creator's owner membership at transaction completion. Removing/demoting that owner, committing an orphan workspace, or changing immutable identity columns fails. Workspace insertion, owner membership, optional first profile and audit insertion occur in one transaction.

Phase 2's owner-only DELETE endpoint **soft-deletes** the workspace and revokes its invitations transactionally. It preserves memberships/owner, invitations and audit events; there is no restore or purge endpoint. Lists, `/me`, membership guards, reads and mutation locks require `deleted_at IS NULL`. Repeated delete returns 404 without another mutation/audit. Future services must use the active workspace boundary. The old physical membership/audit cascades remain for database maintenance only; invitations now restrict physical workspace deletion. No application path hard-deletes a workspace. Profile references to Auth identities, workspace creators and invitation creators remain restrictive until an explicit lifecycle policy exists. Audit actors can become null if an otherwise unreferenced profile is deliberately removed. Ordinary users have no audit write/update/delete access.

For management operations, lock the active workspace `FOR UPDATE`, re-read actor membership/permission, then lock the target member or invitation. Redemption locates a candidate only by SHA-256 hash, locks the active workspace and candidate invitation, validates revocation/remaining uses and expiry against `clock_timestamp()`, creates the profile/membership, conditionally increments uses with a second wall-clock expiry check, and appends audit in the same transaction. Any failure rolls back everything. The workspace lock serializes member removal/demotion, revocation and deactivation with admissions; do not authorize outside a transaction then mutate under stale authority. Database owner constraints remain an independent safeguard.

Invitation limits: 32 random bytes, base64url transport, unique 64-character hex SHA-256 hash; roles admin/member/viewer, 1–168-hour lifetime, 1–10 uses (defaults 48 hours/one use). Issuance identity/role/expiry/max-use fields are immutable; uses cannot decrease and revocation cannot be undone. Only creation returns plaintext, after commit. No hash/raw token is returned by history/revocation or put in audit metadata.

**Data API:** RLS enabled with no policies, and table privileges revoked from PUBLIC/anon/authenticated. Browser and user-JWT Data API requests cannot read these tables or elevate roles. Trigger functions use fixed qualified names/search paths and are not executable by ordinary API roles.

**Backend Drizzle:** the configured database role can bypass RLS. Verified actor context, membership guards, and SQL predicates are the tenant boundary. A workspace role is never global. Inaccessible and absent resource IDs both return `NOT_FOUND`; insufficient permission for an actual member returns `FORBIDDEN`. Do not replace these checks with an RLS-only claim.

## Isolated integration tests

On Windows x64:

```sh
npm run test:integration:local
```

The optional runner downloads pinned portable PostgreSQL 17.11 binaries to ignored `.tmp/pg-tools` from `@embedded-postgres/windows-x64@17.11.0-beta.19`. It starts a new loopback-only cluster on port 55432 with a random password, creates `ai_work_os_test`, runs all real integration cases and stops the server in `finally`. It installs no system service and never uses `DATABASE_URL`. Generated cluster files/logs remain ignored under `.tmp`. Keep port 55432 free. No portable PostgreSQL dependency is added to application installation or production.

Alternatively, provision a dedicated local database yourself and put this placeholder-shaped setting in ignored `.env.test.local`:

```dotenv
TEST_DATABASE_URL=postgresql://postgres:local-test-password@127.0.0.1:5433/ai_work_os_test
```

Then run `npm run test:integration`. The guard accepts only localhost/loopback and database names ending in `_test`, refuses the application URL, and never resets schemas or deletes unrelated data. A minimal `auth.users` reference table and ordinary roles are bootstrapped only in this isolated database. Normal fixtures and temporary privilege changes roll back. Concurrency cases need committed fixtures visible to independent connections; they clean only their generated workspace/user IDs in `finally`. Migrations remain for reuse. Without a test URL, the separate command explicitly reports NOT RUN rather than presenting unit mocks as PostgreSQL proof.

Cases cover owner/audit creation, tenant scoping, duplicate/role/FK constraints, orphan/owner rejection, rollback after audit failure, actual ordinary-role read/elevation denial, RLS default-deny with temporary SELECT privileges inside rollback, account deletion restrictions and scoped cascades. Unit tests mock external boundaries separately; live Supabase tests exercise genuine identities without destructive cleanup.

Phase 2 extends this with invitation issuance/valid redemption, all unavailable states, no role replacement or duplicate membership, pagination, owner/member permissions, all tenant administration surfaces, soft deletion, independent invitation RLS and injected audit failure for every mutation. Concurrency tests use a four-connection pool and explicit workspace-lock barriers; they inspect actual waiting PostgreSQL backends before release. They also test role-update/removal races, revoke/deactivate versus redemption and real expiry while waiting. A refreshed statistics snapshot is required when polling `pg_stat_activity` inside the barrier transaction.

Security advisor review: the RLS/no-policy notices (eight at Phase 3, nine at Phase 4) are expected and do not justify public grants. The leaked-password-protection warning remains a documented Free-plan limitation ([official plan requirement](https://supabase.com/docs/guides/auth/password-security)); no paid upgrade or global Auth change was made.

## Phase 3 work-item integrity and lifecycle

- A project references one real workspace and a profile creator. `(workspace_id, id)` is unique. A task references `(workspace_id, project_id)`; a comment references `(workspace_id, project_id, task_id)`. These composite foreign keys reject incorrect tenant/project/task combinations even in privileged SQL. Scope, IDs, creators/authors and creation times are immutable; moving a task between projects is not supported.
- Assignments reference `(workspace_id, assignee_id)` against unique membership keys, with nullable assignee IDs for unassigned tasks. Service validation occurs after the workspace lock and accepts any current role, including viewers. A raw membership delete with assignments is rejected by the FK. The authorized removal transaction first unassigns all matching scoped tasks using a set-based CTE and writes each `task.assigned` audit, then deletes membership and records `membership.removed`. Completion time is preserved; task updated_at changes. Audit failure rolls back the entire cleanup/removal, and assignments in other workspaces are untouched.
- Projects/tasks use hard deletion. Project deletion cascades only its tasks and comments; task deletion cascades only its comments. Workspace audits survive because their entity IDs are intentionally independent of work-item foreign keys. Physical workspace deletion is restricted by project/invitation references and is not an application operation. Owner-only workspace deactivation continues to retain projects/tasks/comments while every service requires an active workspace. There is no restore or purge API.
- Status/priority values have SQL CHECKs. Descriptions are bounded to 4000 characters; nonempty project names/task titles/comment bodies are constrained to 160/200/2000. API bounds count UTF-16 units, at least as strict as PostgreSQL character counts; API text rejects NUL. `tasks_completion_valid` requires status done exactly when completed_at is present. The service sets completion with the DB clock when entering done, preserves it on repeated done/unrelated edits, and clears it on reopening. Dependency rules remain Phase 4 work.
- Existing per-workspace lock ordering extends to project/task operations, then locks scoped rows. This prevents stale-role/assignee checks racing with member changes and serializes conflicting updates/deletes. It is deliberately coarse, with no high-throughput claim. Concurrent independent partial patches preserve unspecified fields; last committed value wins for overlapping ordinary fields, while repeated done does not reset completion. No optimistic version/ETag API is implemented.
- Project/task lists use immutable UUID keys. Comments and audits require chronological time cursors: PostgreSQL timestamps retain microseconds but JavaScript Date truncates to milliseconds. SQL `to_char(...US...)` supplies the full cursor timestamp, which is validated and parameterized on continuation. Tests use timestamps separated by one microsecond and exact ties to prove no missing/repeated rows.
- All domain writes and safe audits share the transaction. No-op project/task changes produce no extra event. New audit-reading access is admin/owner only, with current workspace checks and no mutation route. New default-deny tables have no policies, no public token RPC and no ordinary table grants; RLS protection is tested independently of the backend's privileged isolation checks.

The Phase 3 isolated suite adds 28 cases to the unchanged 31 prior cases. It covers real constraints/CRUD/lifecycle, member/viewer/admin roles, every nested scope, assignment cleanup, deletion retention/cascades, microsecond pagination, ten audit-failure paths and actual database races. Committed race fixtures are local-only and remove only their generated IDs after tests; no integration cleanup targets Supabase. At the Phase 3 boundary security advisors showed eight expected RLS/no-policy notices and the unchanged leaked-password warning.

## Phase 4 dependency integrity, snapshots and locking

`0004_phase4_dependency_graph.sql` adds only task_dependencies: UUID identity, immutable workspace/project/endpoints/creator/creation time, profile FK, self-edge CHECK, unique (project_id, prerequisite_task_id, dependent_task_id), and two composite FKs to tasks(workspace_id, project_id, id). Both endpoints must be in the same project/workspace even in privileged SQL. Five indexes support direction uniqueness, outgoing/incoming traversal, scoped UUID pagination and creator FKs. Existing task unique indexes already precede this migration; old SQL files and Auth objects are unchanged.

Task hard deletion cascades incoming/outgoing edges; project deletion cascades its graph through tasks. Explicit mutations append task.dependency_added/removed with project and endpoint IDs. Parent deletion audits retain dependenciesDeleted counts. Audit entities have no FK to deleted edges, so history remains. Workspace soft deletion retains graph/history but every graph service denies access.

**One synchronization protocol:** verified actor -> transaction -> active workspace FOR UPDATE -> fresh membership/permission -> scoped project FOR UPDATE -> scoped task rows (UUID order for two endpoints) -> graph read -> validation/write -> safe audit -> commit. Existing status/member/deletion paths share the workspace lock. Graph/risk reads acquire it too, giving a consistent multi-query snapshot against cooperating writes. Do not add a project/advisory lock before the workspace. Coarse serialization deliberately covers unrelated projects in the same workspace; no throughput claim is made.

For insertion A->B, pure iterative BFS checks whether A is reachable from B while holding the insertion transaction. Kahn validation rejects inconsistent stored cycles. Completing a task requires every direct prerequisite done. An incomplete prerequisite cannot be attached to a done dependent; a done prerequisite cannot reopen while any direct dependent is done. Reopen downstream first. No automatic state change occurs. SQL's existing status/completed_at CHECK preserves timestamp shape; the service enforces multirow DAG/completion invariants. CHECK/FKs alone do **not** protect arbitrary administrator SQL from cycles or contradictory statuses. Such mutations must use the same service/locking protocol, including future proposal approval. Invalid snapshots fail closed rather than repair data.

Analysis reads only task IDs/status/dueAt and edge endpoint IDs, at most 1001/5001 rows, rejecting more than 1000 tasks/5000 edges. Complete risk output permits 2000 source/affected pairs and 20000 path task IDs; overflow returns a safe 422 without partial findings. Paginated edges, task/edge deletion and project deletion remain available above analysis bounds. Completion uses scoped EXISTS joins independent of snapshot size. Algorithms are iterative and read-only; [API usage](API_USAGE.md#phase-4-dependencies-and-deterministic-risks) defines exact rules and deterministic shortest-path tie-breaking.

The ninth table has RLS/no policies and all privileges revoked from PUBLIC/anon/authenticated. Its immutable-edge invoker function uses a fixed pg_catalog search_path and revoked ordinary EXECUTE. No public RPC or Auth Admin key is used. [Current Supabase guidance](https://supabase.com/docs/guides/api/securing-your-api) distinguishes grants from RLS; local tests temporarily grant access inside rollback to verify RLS independently. The guarded verifier now requires nine tables, 24 named indexes, new constraints and six restricted functions, plus matching migration history and preserved Auth relation identity. Nine no-policy advisor notices are intentional; the unchanged [Free-plan password-protection limitation](https://supabase.com/docs/guides/auth/password-security) does not authorize a paid upgrade.

Real integration coverage includes raw CHECK/unique/composite FK and all immutable-field cases, scoped pagination/roles, completion/no-op/assignment regressions, persisted risk evidence, snapshot overflow, cascades and five graph/status/deletion audit-failure rollback paths. Concurrency fixtures hold a workspace row until pg_stat_activity shows every distinct competing backend waiting, then release it and inspect committed rows/audit counts. Tests include two-way and three-way cycles, duplicate insertion/deletion, completion versus insertion, reopening versus completion, and three-way insertion/risk-read versus task/project/workspace deletion. Query and test deadlines bound waits. No mock or sequential-only operation is counted as concurrency proof. All existing Phase 0?3 tests remain unchanged.
