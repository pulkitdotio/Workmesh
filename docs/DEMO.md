# Reproduce the backend acceptance demo

This is an API-level portfolio demonstration, with no designed UI, deployment, Redis or worker. It uses two existing synthetic Supabase Auth identities and two clearly labeled workspaces: Alpha is owned by User A, with User B as Viewer; Foreign (Workspace C) is owned by User B. Workspace membership does not permit using another workspace's resource IDs in its URLs.

## Setup and safety

Use Node 24 LTS, `npm ci`, and the existing Supabase Free development project. Follow [database setup](DATABASE.md) for private connection configuration, verified TLS and guarded migrations. Never reset the project. `.env.local`, `.env.test.local`, `.local/` and `.tmp/` must remain ignored. Only `.env.example` is committed.

If the two synthetic identities are not configured, use `npm.cmd run auth:test-setup` with this project's one-time local test-admin configuration, as described in [Auth setup](API_USAGE.md#authenticate-and-provision-synthetic-users). Provisioning alone uses an authorized Admin API key. The demo uses public-key sign-in and genuine bearer/cookie sessions; it never uses that admin key, creates SQL Auth users or trusts forged identity headers. Passwords/tokens stay in existing ignored storage or memory and are never printed.

Start the loopback production build in PowerShell:

```powershell
$env:AI_PROVIDER='mock'
$env:EMBEDDING_PROVIDER='mock'
npm.cmd run build
npm.cmd run start -- --hostname 127.0.0.1
```

In another terminal:

```powershell
npm.cmd run api:check
npm.cmd run demo:seed -- --apply
npm.cmd run demo:seed -- --apply
npm.cmd run demo:verify
npm.cmd run api:verify-live
```

`--apply` acknowledges writes to labeled fixtures in the existing development project. Without it, seeding refuses mutation. The script verifies local Git ignores, project/identity binding and loopback HTTP, takes a local process lock, and records only non-secret fixture references/stage flags in `.local/demo-fixtures.json`. Discovery is bounded and checks exact fixture names/ownership; unknown or ambiguous records fail closed. It never overwrites another workspace, resets a project or deletes unrelated data. A stale lock is recovered only after its recorded process is no longer running.

Repeating the seed reuses workspaces, invitation membership, the single mock proposal/resource mapping and documents. Approval is repeated safely; already-current mock indexes do not regenerate. An interrupted seed can discover its existing labeled records rather than generating uncontrolled duplicates. Invitation tokens exist only in memory; an interrupted unredeemed fixture invitation is revoked by its stored ID before replacement. Fixtures and audit history are retained; there is no destructive cleanup/reset command.

Every costly demo request sends `X-AI-Require-Mock: true`. The server rejects real configured generation/embedding providers before reservation/execution. This header can only restrict a request; it cannot change or enable a provider. Therefore an accidentally real server cannot consume Gemini quota to populate the demo.

## Demonstrated story

1. Genuine synthetic User A/B sign-in and workspace/member isolation.
2. Alpha creation, one-use Viewer invitation and acceptance by B.
3. Messy synthetic onboarding brief → mock structured pending proposal.
4. Assert zero projects before approval, review the proposal, then explicitly approve through the owner API.
5. Verify one project, four real tasks and three real edges; repeat approval with the same mapping and no duplicate application/audit.
6. Mark the predecessor blocked and overdue using the task PATCH API; obtain deterministic transitive paths through integration and QA.
7. Request the grounded project summary and verify its task/path facts.
8. Create a linked synthetic document, manually index with mock embeddings and run actual pgvector search.
9. Ask a document question and verify exact quotations/current chunk citations.
10. Verify B's allowed reads/search/summary/answer and denied task/document/index/planning writes.
11. Try foreign/nested IDs across Alpha/Workspace C; no Alpha project, proposal, document or citation becomes a C resource.
12. Edit the document; old chunks disappear immediately. Q&A returns insufficient evidence without invoking generation. Reindex and obtain only the new version's excerpts.
13. Verify linked-document project deletion and task-completion guards, cookie CSRF, invalid/expired/signed-out authentication and safe audits.
14. Verify anonymous/User A/User B Data API GET/POST/PATCH/DELETE denial for the extended generation ledger.

`demo:verify` exercises all 22 requested story steps through real HTTP and scoped SQL. The injected error/interleaving tests are separately in the isolated suite; no mocked response is counted as a live API check. `api:verify-live` validates live response bodies against the dereferenced OpenAPI schemas, including new AI responses and a safe authentication error. Seed/demo requests also validate response contracts after `openapi.yaml` is available.

## Results and reproduction costs

Historical Phase 7 demo passed59 HTTP/12 Data API checks. The **Phase 8 final production-build run passed64 actual HTTP checks (all64 OpenAPI-validated) plus 12 Data API denials**, including genuine expired-token provenance and signed-out rejection on all seven sensitive AI operations. Repeated seeds reused fixture IDs/application mapping (11 HTTP per reuse); a separate rerun of the Phase 5 live workflow freshly observed zero work before first approval. Separately21actual response bodies passed OpenAPI validation. Exact final evidence is in [PROGRESS.md](PROGRESS.md)/[ACCEPTANCE.md](ACCEPTANCE.md); existing safe filenames remain `.local/phase7-demo-result.json` and `.local/phase7-api-contract-result.json`.

Normal unit, isolated SQL, seeding and mandatory live demo use zero Gemini calls. Real Supabase Auth/database network access is required for the live demo, so its duration includes network latency. Application budgets persist across scripts: mock generation is limited to 20 attempts per actor/hour and 50/workspace/day; repeated demos do not bypass those limits. The script retains synthetic history instead of cleaning usage rows to evade limits.

## Optional real generation smoke

The Phase 7 run separately verified **exactly one real health generation and one real answer generation**, using synthetic tasks/documents and mock retrieval embeddings. Both upstream responses were 200; no live embeddings or planning calls were made. See [API behavior](API_USAGE.md#phase-7-grounded-health-and-document-answers) and the exact [verification evidence](PROGRESS.md).

For a newly authorized run, first reconfirm current official model pricing, existing-key model access and the owner's no-billing state. Stop the mock server, select the verified free model explicitly via `GEMINI_MODEL`, set `AI_PROVIDER=gemini`, keep `EMBEDDING_PROVIDER=mock`, acknowledge Free locally and start the server. In a matching local test terminal run `npm.cmd run test:live:grounded`. The script checks synthetic source content, makes at most one call per new generation endpoint, records checkpoints, never retries or switches models, and refuses an automatic repeat if `.local/phase7-gemini-result.json` already exists. Do not delete that checkpoint merely to rerun. No billing setup, paid fallback, external actions or plan approval occurs.

Phase 8 handoff and backend acceptance are complete; see [BACKEND_HANDOFF.md](BACKEND_HANDOFF.md). Deployment is NOT DEPLOYED and requires separate authorization/configuration checks. Frontend design/references and Phase 9 implementation also require the owner's separate request.
