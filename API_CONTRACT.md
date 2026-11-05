# Backend REST API Contract — AI Work OS MVP

**Base path:** `/api`. JSON over HTTPS. All non-health endpoints require a verified Supabase-authenticated session. `:workspaceId`, `:projectId`, `:taskId` etc. are UUID path variables. Every workspace-scoped route must re-check membership and requested resource ownership; don't rely on the URL alone.

This specifies expected behavior, not a rigid auto-generated OpenAPI spec. Codex should implement and then publish an OpenAPI document or equivalent API usage guide; route details may be refined if documented with tests.

## Response conventions

Success (single):

```json
{ "data": { "id": "uuid", "name": "Example" } }
```

Success (list):

```json
{ "data": [ { "id": "uuid" } ], "pagination": { "limit": 20, "nextCursor": null } }
```

Error:

```json
{ "error": { "code": "FORBIDDEN", "message": "You do not have access to this resource.", "details": null }, "requestId": "opaque-id" }
```

Return suitable HTTP statuses: `400` invalid request, `401` unauthenticated, `403` forbidden (or `404` to hide unauthorized resource existence), `404` missing, `409` conflict/cycle/duplicate invalid state, `422` semantic validation, `429` rate limit, `503` Gemini/model/quota temporarily unavailable. No SQL stack traces, API keys, model prompt dumps, or DB credentials in responses.

## 1. System / identity

| Method | Route | Role | Function |
| --- | --- | --- | --- |
| GET | `/health` | Public | Build/service health; no secret values; don't claim DB healthy without checking it |
| GET | `/me` | Any signed-in user | Authenticated user ID/profile and list of basic accessible workspace IDs/roles |

**Authentication:** use official Supabase Auth signup/login/session. Backend-only clients should use documented auth cookies or supported bearer token validation. No custom password store, no user-id header override.

## 2. Workspaces, members and invitations

| Method | Route | Role | Function |
| --- | --- | --- | --- |
| GET | `/workspaces` | Signed in | List only workspaces where actor is member |
| POST | `/workspaces` | Signed in | Create workspace + owner membership atomically |
| GET | `/workspaces/:workspaceId` | Viewer+ | Workspace metadata |
| PATCH | `/workspaces/:workspaceId` | Admin+ | Rename/update workspace |
| DELETE | `/workspaces/:workspaceId` | Owner | Carefully delete or mark deleted, with dependent data safe |
| GET | `/workspaces/:workspaceId/members` | Viewer+ | Members and roles |
| PATCH | `/workspaces/:workspaceId/members/:userId` | Admin+ | Change allowed roles; can't demote/remove owner |
| DELETE | `/workspaces/:workspaceId/members/:userId` | Admin+ | Remove member; protect owner invariant |
| POST | `/workspaces/:workspaceId/invitations` | Admin+ | Create expiring invite; raw token returned **once** |
| GET | `/workspaces/:workspaceId/invitations` | Admin+ | List safe invite metadata, never token plaintext |
| DELETE | `/workspaces/:workspaceId/invitations/:invitationId` | Admin+ | Revoke invite |
| POST | `/invitations/accept` | Signed in | Redeem supplied opaque token transactionally |

Example create workspace:

```json
{ "name": "Launch Team" }
```

Example invite:

```json
{ "role": "member", "expiresInHours": 48 }
```

Example redeem:

```json
{ "token": "opaque-token-from-shareable-link" }
```

Invite edge cases to test: expired, revoked, exhausted, existing member, race between two redeemers, invalid role. Do not send email in MVP.

## 3. Projects, tasks, comments and dependencies

| Method | Route | Role | Function |
| --- | --- | --- | --- |
| GET | `/workspaces/:workspaceId/projects` | Viewer+ | Cursor-paginated workspace projects |
| POST | `/workspaces/:workspaceId/projects` | Member+ | Create project |
| GET | `/workspaces/:workspaceId/projects/:projectId` | Viewer+ | Project details |
| PATCH | `/workspaces/:workspaceId/projects/:projectId` | Member+ | Update project |
| DELETE | `/workspaces/:workspaceId/projects/:projectId` | Admin+ | Delete project and its scoped records safely |
| GET | `/workspaces/:workspaceId/projects/:projectId/tasks` | Viewer+ | Filters (`status`, `assigneeId`, etc.), pagination |
| POST | `/workspaces/:workspaceId/projects/:projectId/tasks` | Member+ | Create task |
| GET | `/workspaces/:workspaceId/projects/:projectId/tasks/:taskId` | Viewer+ | Task detail, optional blockers |
| PATCH | `/workspaces/:workspaceId/projects/:projectId/tasks/:taskId` | Member+ | Update task/status/assignee |
| DELETE | `/workspaces/:workspaceId/projects/:projectId/tasks/:taskId` | Member+ | Remove task and valid related dependency edges |
| GET | `/workspaces/:workspaceId/projects/:projectId/tasks/:taskId/comments` | Viewer+ | Read comments |
| POST | `/workspaces/:workspaceId/projects/:projectId/tasks/:taskId/comments` | Member+ | Add comment |
| GET | `/workspaces/:workspaceId/projects/:projectId/dependencies` | Viewer+ | List directed edges |
| POST | `/workspaces/:workspaceId/projects/:projectId/dependencies` | Member+ | Create edge, reject cycles/cross-project |
| DELETE | `/workspaces/:workspaceId/projects/:projectId/dependencies/:dependencyId` | Member+ | Remove edge |
| GET | `/workspaces/:workspaceId/projects/:projectId/risks` | Viewer+ | **Deterministic** blockers/deadline impacts |

Example task creation:

```json
{
  "title": "Integrate authentication frontend",
  "description": "Consume the auth service API",
  "priority": "high",
  "status": "todo",
  "dueAt": "2026-12-03T18:00:00Z",
  "assigneeId": null
}
```

Example edge creation (A must finish before B):

```json
{ "prerequisiteTaskId": "uuid-A", "dependentTaskId": "uuid-B" }
```

`/risks` must provide a structure similar to:

```json
{
  "data": {
    "projectId": "uuid",
    "computedAt": "2026-11-05T12:00:00Z",
    "overdueTaskIds": ["uuid-A"],
    "blockedTasks": [
      { "taskId": "uuid-B", "incompletePrerequisiteIds": ["uuid-A"], "reason": "prerequisite_incomplete" }
    ],
    "downstreamImpact": [
      { "sourceTaskId": "uuid-A", "affectedTaskId": "uuid-C", "pathTaskIds": ["uuid-A", "uuid-B", "uuid-C"] }
    ]
  }
}
```

No LLM is needed for this endpoint. Define and unit-test the exact rules for overdue/incomplete/blocked, including cycles impossible by invariant, graph with disconnected components and no tasks.

## 4. Documents and semantic search

| Method | Route | Role | Function |
| --- | --- | --- | --- |
| GET | `/workspaces/:workspaceId/documents` | Viewer+ | List documents scoped to workspace |
| POST | `/workspaces/:workspaceId/documents` | Member+ | Create Markdown/plain-text doc |
| GET | `/workspaces/:workspaceId/documents/:documentId` | Viewer+ | Fetch content + index status |
| PATCH | `/workspaces/:workspaceId/documents/:documentId` | Member+ | Update doc, invalidate stale chunks |
| DELETE | `/workspaces/:workspaceId/documents/:documentId` | Member+ | Remove doc/chunks safely |
| POST | `/workspaces/:workspaceId/documents/:documentId/reindex` | Member+ | Retry failed/pending indexing (rate-limited) |
| POST | `/workspaces/:workspaceId/search` | Viewer+ | Embed query + vector similarity within authorized workspace |
| POST | `/workspaces/:workspaceId/ai/ask` | Viewer+ | Optional RAG answer with actual source citations |

Example doc:

```json
{ "title": "Launch brief", "body": "# Milestones\nWe need authentication by Friday..." }
```

Example search:

```json
{ "query": "What is blocking onboarding?", "limit": 5 }
```

Search results include `{ documentId, chunkId, title, excerpt, score }` and never contain unauthorized workspace content. If a document is `pending` or `failed`, its stale chunks are **not** returned.

## 5. AI plan proposals and project summaries

| Method | Route | Role | Function |
| --- | --- | --- | --- |
| POST | `/workspaces/:workspaceId/ai/plan-proposals` | Admin+ | Generate and store structured **draft**, no work items created |
| GET | `/workspaces/:workspaceId/ai/plan-proposals` | Admin+ | List proposal metadata/status |
| GET | `/workspaces/:workspaceId/ai/plan-proposals/:proposalId` | Admin+ | View draft plan |
| POST | `/workspaces/:workspaceId/ai/plan-proposals/:proposalId/approve` | Admin+ | Transactional, idempotent apply of a pending plan |
| POST | `/workspaces/:workspaceId/ai/plan-proposals/:proposalId/reject` | Admin+ | Mark pending draft rejected |
| POST | `/workspaces/:workspaceId/projects/:projectId/ai-summary` | Viewer+ | Optional text summary strictly grounded in computed project facts |

Example generate:

```json
{ "brief": "Ship onboarding with sign-in, billing mock and QA in four weeks.", "targetProjectId": null }
```

Example proposed plan (illustrative, not blindly trusted):

```json
{
  "project": { "name": "Onboarding launch", "description": "Four week project" },
  "tasks": [
    { "tempId": "t1", "title": "Auth API", "priority": "high", "dueAt": null },
    { "tempId": "t2", "title": "Frontend integration", "priority": "high", "dueAt": null }
  ],
  "dependencies": [ { "prerequisiteTempId": "t1", "dependentTempId": "t2" } ]
}
```

Proposal validation limits (tune and document): <= 5,000 brief characters, <= 30 tasks, <= 60 edges, unique temp IDs, well-formed dates, no cycles, valid priorities/statuses. Approval response includes final UUID mapping and `alreadyApplied` indicator on repeat requests. Creating a proposal must never mutate project/task data.

## 6. Audit history

| Method | Route | Role | Function |
| --- | --- | --- | --- |
| GET | `/workspaces/:workspaceId/audit-events` | Admin+ | Paginated immutable event log |

Record workspace creation, membership changes, project/task edits, graph edge changes, invitation issuance/revocation/redemption, document changes, AI draft proposal/approve/reject. Raw secrets and tokens never appear in audit data.

## 7. API contract tests and docs

- Produce a concise machine-readable OpenAPI spec when possible or a working Postman/Bruno collection plus `docs/API_USAGE.md` including auth steps.
- Test both **happy paths and security denial paths** for every class of endpoint.
- Unit/integration tests should assert error codes, not just status codes.
- Keep API requests deterministic, bounded and within free-tier quota. Integration tests use mock AI and an isolated DB by default; a manually triggered live Gemini smoke test may be run separately if free quota is available.
