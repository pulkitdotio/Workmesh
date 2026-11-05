# Data Model — AI Work OS MVP

This is the logical relational schema. Codex will implement a consistent Drizzle schema plus versioned PostgreSQL migrations. Names may vary slightly if documented, but **tenant invariants and constraints are non-negotiable**.

## 1. Identity and tenancy

### `profiles`
- `user_id uuid primary key` referencing `auth.users(id)` where permitted by Supabase; lifecycle must handle Auth user deletion safely.
- `display_name text`, `created_at`, `updated_at`.
- Do not store passwords or copies of auth tokens.

### `workspaces`
- `id uuid pk`, `name varchar(120) not null`, `slug varchar(80)` (optional globally unique slug only if needed), `created_by uuid not null`, `created_at`, `updated_at`, optional `deleted_at`.
- Creation must atomically add an owner membership. Workspace ID, not guessed slug, is the canonical tenant boundary.

### `workspace_memberships`
- `id uuid pk`, `workspace_id uuid fk`, `user_id uuid`, `role enum/text check in (owner, admin, member, viewer)`, `created_at`.
- `unique(workspace_id, user_id)`. Index `(user_id, workspace_id)`.
- Enforce a single active owner per workspace for MVP if that is the explicit policy; at minimum no loss of last owner. Do not allow other members to alter owner membership. (If choosing a single-owner invariant, use a partial unique index.)

### `workspace_invitations`
- `id uuid pk`, `workspace_id uuid fk`, `token_hash text unique not null`, `role` restricted to admin/member/viewer unless the owner flow explicitly permits otherwise, `created_by uuid`, `expires_at`, `max_uses` (MVP default 1), `uses_count`, `revoked_at nullable`, `created_at`.
- Token is random and returned **once**, never stored plaintext. Redemption transaction checks expiry, use count, revocation and role and writes membership without race.

## 2. Work management

### `projects`
- `id uuid pk`, `workspace_id uuid not null fk`, `name varchar(160)`, `description text`, `status enum (planned, active, on_hold, completed)`, `created_by uuid`, `created_at`, `updated_at`.
- `index(workspace_id, updated_at)`; unique `(workspace_id, id)` where useful to support composite foreign keys.

### `tasks`
- `id uuid pk`, `workspace_id uuid`, `project_id uuid`, `title varchar(200)`, `description text`, `status enum (todo, in_progress, blocked, done)`, `priority enum (low, medium, high, urgent)`, `due_at timestamptz null`, `assignee_id uuid null`, `created_by uuid`, `created_at`, `updated_at`, optional `completed_at`.
- Project and workspace must match, enforced by composite FKs or transactional validation plus constraints. Assignee must be a current workspace member at assignment time. Index `(workspace_id, project_id, status, due_at)` and `(assignee_id, status)`.
- Do not allow a task to complete while it has incomplete predecessors, unless the documented policy explicitly defines a controlled override; MVP chooses **reject**.

### `task_dependencies`
- `id uuid pk`, `workspace_id uuid`, `project_id uuid`, `prerequisite_task_id uuid`, `dependent_task_id uuid`, `created_by uuid`, `created_at`.
- `unique(project_id, prerequisite_task_id, dependent_task_id)`; `CHECK(prerequisite_task_id <> dependent_task_id)`.
- Composite foreign keys or equivalent DB constraints prove both tasks belong to the same project/workspace; code rejects cycles transactionally.
- Edge direction: **prerequisite → dependent**. A task `B` depends on `A` means edge `A -> B`. Make this unambiguous in APIs and tests.

### `task_comments`
- `id uuid pk`, `workspace_id uuid`, `project_id uuid`, `task_id uuid`, `author_id uuid`, `body text`, `created_at`, optional `updated_at`.
- Comment length bounded. Only authorized workspace members can read; member+ can write.

## 3. AI proposals and auditability

### `plan_proposals`
- `id uuid pk`, `workspace_id uuid`, `target_project_id uuid null` (MVP may create a new project on approval), `created_by uuid`, `brief text`, `proposed_plan jsonb`, `status enum (pending, approved, rejected, failed)`, `model text`, `provider text`, `error_code text null`, `approved_by uuid null`, `approved_at timestamptz null`, `rejected_by uuid null`, `rejected_at timestamptz null`, `created_resource_map jsonb null`, `created_at`, `updated_at`.
- JSON must be validated against a versioned Zod schema on both generation and approval; no arbitrary actions or SQL in plan JSON.
- Approval in one DB transaction: lock pending proposal, verify permissions, create project/tasks/dependencies, record mapping and audit, change status. Second approval may return the existing mapping without duplicate creations.
- Optional `approval_idempotency_key` unique per proposal/actor if adopted, but DB proposal status/lock correctness is essential independently.

### `audit_events`
- `id uuid pk`, `workspace_id uuid`, `actor_user_id uuid null`, `actor_type enum (user, system, ai_proposal)`, `action text`, `entity_type text`, `entity_id uuid`, `metadata jsonb` containing **non-sensitive** change details, `created_at`.
- Append-only to ordinary API users. Index `(workspace_id, created_at desc)`.
- Write audit in same transaction as domain mutation when possible. Never store raw invite tokens, secrets, access tokens, connection strings, or unnecessary private model prompts in audit metadata.

## 4. Documents and embeddings

### `documents`
- `id uuid pk`, `workspace_id uuid`, `project_id uuid null`, `title varchar(180)`, `body text` (Markdown/plain text only), `created_by uuid`, `updated_by uuid`, `index_status enum (pending, indexing, indexed, failed)`, `index_error_code text null`, `content_hash text`, `created_at`, `updated_at`, `indexed_at null`.
- Limit body size in API and backend. On update, mark index pending; replace old chunks safely. Search must avoid returning stale chunks for changed content (filter by matching index version/hash, or remove old versions atomically).

### `document_chunks`
- `id uuid pk`, `workspace_id uuid`, `document_id uuid`, `chunk_index integer >= 0`, `chunk_text text`, `content_hash text`, `embedding vector(768)`, `embedding_model text`, `created_at`.
- `unique(document_id, chunk_index, content_hash)` or a versioned replacement strategy; index `(workspace_id, document_id)`; use a pgvector index if dataset size/extension settings warrant it, otherwise exact similarity on a strictly scoped subset for MVP.
- Ensure Postgres `vector` extension migration is reproducible, and check Supabase permissions.
- The SAME configured embedding dimensionality must be used on create/search. Keep chunk metadata for reproducible citations.
- No embeddings generated from other tenant data should appear in any retrieval response or model context.

## 5. Relationship overview

```mermaid
erDiagram
  profiles ||--o{ workspace_memberships : joins
  workspaces ||--o{ workspace_memberships : has
  workspaces ||--o{ workspace_invitations : issues
  workspaces ||--o{ projects : has
  projects ||--o{ tasks : contains
  tasks ||--o{ task_comments : has
  tasks ||--o{ task_dependencies : prerequisite_or_dependent
  workspaces ||--o{ plan_proposals : reviews
  workspaces ||--o{ audit_events : tracks
  workspaces ||--o{ documents : owns
  documents ||--o{ document_chunks : splits
```

## 6. Security / integrity requirements at DB level

1. Every user-content entity includes an immutable workspace scope. Cross-workspace composite FK constraints are strongly preferred over relying only on route validation.
2. RLS should deny raw Supabase Data API access by default until explicit authenticated membership policies are tested. Direct privileged Drizzle connections can bypass RLS, requiring mandatory service-layer checks.
3. Foreign keys, unique constraints, `CHECK` values and indexes are created by migrations and tested, not just TypeScript.
4. Safe deletion: decide cascade vs soft delete explicitly. A deleted workspace/project may not leave orphaned indexed text or cross-tenant references.
5. Migrations must be repeatable and versioned. Never manually click-create production tables as the only schema source.
6. Multi-table operations (approval, invite redemption, workspace owner creation, dependency insertion) require transactions, row locks/advisory locks as appropriate.
7. Use `timestamptz` and ISO 8601 transport; don't depend on server-local timezone.

## 7. Sample seed data (synthetic only)

- `Workspace Alpha` with owner and member; `Workspace Beta` with a different owner.
- Alpha project `Launch an onboarding flow`: 6–12 tasks with a chain `Auth API -> Frontend Integration -> QA -> Launch`, plus parallel marketing work.
- Two docs per workspace with intentionally distinctive tokens, enabling automatic verification that Alpha's search never includes Beta's text.
- At least one `pending` AI proposal generated by mock provider and one approved proposal with audit history.

The seed script must be opt-in, idempotent where practical, clearly tagged as demo content, and never run automatically against a non-test database.
