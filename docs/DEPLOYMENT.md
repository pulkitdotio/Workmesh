# Vercel deployment

Status: **REAL GEMINI ACTIVATION PASS**, verified 2026-11-15.
The original mock hosted acceptance record below is retained as historical evidence.

Public origin: <https://ai-work-os-pulkit-4084.vercel.app>.
Additional project alias: <https://ai-work-os-seven.vercel.app>.
The full hosted walkthrough passed on application commit
`9d5acdc9122ef1816d986fda4c5053e44c27979a`, production deployment
`dpl_CruVHrZx6zWjPHewgAgrNd5UMZfh` (READY, `bom1`, branch `main`). The final
documentation-only release is also rebuilt from `origin/main`; its exact SHA and
deployment ID are recorded in Vercel Git metadata and the completion report.

Earlier deployments correctly returned safe 503 configuration errors. The owner
corrected the sensitive dashboard value, a new deployment picked it up, and real
authenticated reads/writes then passed. No TLS or tenant checks were weakened.

Deployment phase authorized on 2026-11-15. This is a free-tier personal portfolio
with no production SLA. The existing visual UI and business services are unchanged.

## Real Gemini activation PASS - 2026-11-15

Real generation and embeddings are active on the existing public origin. Vercel
connector deployment `dpl_7LSHfa5EV6w2ec5vNm45Gn3Jj3vR` reached READY in Mumbai
`bom1`, using the verified GitHub main commit
`fe59653debdd0412839d7e4fe5f732837dfc26fe`. No application-source change was needed.
The final documentation-only commit preserves those application bytes; its SHA,
READY deployment and public alias are verified at completion and in Vercel metadata.

The owner explicitly confirmed the key's Google project is **Free** with **no
linked billing account** before `GEMINI_FREE_TIER_CONFIRMED=true` was set. This is
owner-confirmed dashboard evidence, not an independent Google management API
inspection. Browser inspection was unavailable because the Windows sandbox could
not start. No billing, subscription, payment method or paid feature was enabled.
The owner entered `GEMINI_API_KEY` directly in Vercel; connector metadata verifies
it is sensitive and Production-only. Its value was never retrieved or displayed.
The owner believes it is a Standard key. Its exact type/restrictions were not
independently inspected; successful real generation and embedding calls establish
that the saved credential is currently accepted for both operations.

Official Google documentation checked on 2026-11-15:

- [Pricing](https://ai.google.dev/gemini-api/docs/pricing): standard Free-tier
  generation input/output for `gemini-3.5-flash-lite`, and standard Free-tier text
  embedding input for `gemini-embedding-001`. Free content may be used to improve
  Google's products; verification used only synthetic/nonconfidential content.
- [Generation model](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite)
  supports structured text output; the
  [embedding model](https://ai.google.dev/gemini-api/docs/models/gemini-embedding-001)
  supports 768 dimensions. Existing `generateContent`/`embedContent` adapters reused.
- [Key documentation](https://ai.google.dev/gemini-api/docs/api-key): new AI Studio
  keys default to Auth keys; restricted Standard keys remain supported and
  unrestricted Standard keys are rejected. A future rejection requires checking
  key restrictions or replacing it securely, not enabling billing.
- [Billing](https://ai.google.dev/gemini-api/docs/billing) and
  [rate limits](https://ai.google.dev/gemini-api/docs/rate-limits): project tier and
  model-specific quotas require project-level evidence. Successful calls establish
  capacity at verification time, not the remaining quota or a guaranteed allowance.

Verified Production configuration: `AI_PROVIDER=gemini`,
`EMBEDDING_PROVIDER=gemini`, `GEMINI_MODEL=gemini-3.5-flash-lite`,
`GEMINI_EMBEDDING_MODEL=gemini-embedding-001`, `GEMINI_EMBEDDING_DIMENSIONS=768`,
`GEMINI_FREE_TIER_CONFIRMED=true`, `AI_PROVIDER_DIAGNOSTICS=false`; all names and
nonsecret values read back through the connector. The API key remains server-only.
DB/pooler/TLS/Auth, Node24, Fluid and Mumbai configuration were preserved.

### Minimal real hosted evidence

One labeled workspace, `Synthetic real Gemini activation 2026-11-15`, belongs to an
existing marked synthetic Owner. Its retained IDs are workspace
`9daedd85-f51f-48ca-865d-50f395e3677b`, pending proposal
`6fff3650-7191-435e-94a0-6648e8219cf0`, and synthetic document
`c07084ab-34f1-4f9b-b6ef-62aea65ccc6b`.

- **Proposal PASS:** one Gemini proposal, four tasks/three dependencies accepted by
  the original strict plan/DAG validator and persisted pending. Readback and scoped
  read-only SQL prove no approval/resource mapping and zero projects/tasks/edges.
- **Index PASS:** one small document, one real `gemini-embedding-001` chunk,
  indexed status. SQL verifies provider/model and actual `vector_dims=768`.
- **Semantic search PASS:** one explicit search returned the current synthetic
  document, cosine score approximately 0.8016, real Gemini query embedding.
- **Grounded answer PASS:** one `gemini-3.5-flash-lite` response, validated-extractive
  mode, one citation quoting current source text exactly. Document ID, version,
  hash and excerpt match. No unsupported external claims or automatic action.
- Persisted attempts prove exactly **two succeeded generations** (one plan/one ask)
  and **three succeeded embedding operations** (one index/two query embeddings,
  including the retrieval inside ask). No retry, extra generation or bulk reindex.
- Authenticated hosted identity, existing project and task reads pass. Preflight
  homepage/health200 and anonymous me401 pass. Deployment-scoped warning/error/fatal
  runtime-log count scan returned no entries. No new browser layout suite needed.
- Preflight gates remain valid on unchanged application source: 74 focused offline
  tests, lint and typecheck passed. Final documentation formatting/diff checks pass.
  No migration, schema/Auth/UI change, historic suite rerun or business-data reset.

Result-only evidence and guarded one-run harnesses are ignored under `.local/`;
`.local/deployment/gemini-activation-result.json` stores no credentials. Passwords
and sessions remained in process memory. Synthetic records/audits are retained.
No proposal was approved and no unrelated business data was changed.

Both providers retain 45-second deadlines, 90-second durable reservations, actor/
workspace limits, strict authorization and no automatic retries/model fallback.
Open signup without email confirmation enables multi-account quota abuse despite
those budgets. Shared Free quota/capacity and availability are not guaranteed.
Mock vectors are incompatible with Gemini vectors and are excluded by embedding
space; older documents require explicit individual reindexing when desired.

### Recovery to mock

Pre-activation known-good mock deployment: `dpl_5pQ7xYy7zrnUKrMszuKdu3jGjuJq`,
commit `fe59653debdd0412839d7e4fe5f732837dfc26fe`, READY. Baseline nonsecret
settings: `AI_PROVIDER=mock`, `EMBEDDING_PROVIDER=mock`, diagnostics false.
To revert, set both Production providers to `mock`, keep diagnostics false and
valid existing secrets, redeploy the reviewed main commit and verify Auth/data
reads plus provider metadata on an explicitly authorized synthetic test. Restoring
that known-good deployment is another recovery option; verify the public alias.
Neither method resets business data. No recovery was needed during activation.

## Infrastructure

- Vercel: Pulkit (`pulkit-4084`), Hobby (API and owner confirmed), project
  `ai-work-os` (`prj_7QMwIsI6gtT2Mf5Y3wmTfUJ0AkuL`).
- Git: private `pulkitdotio/AI-Work-OS`, production branch `main`, repository root.
- Native Next.js, Node 24, `npm ci`, `npm run build`, Fluid Compute, Mumbai `bom1`,
  300-second API maximum. No paid runtime/build machine/add-on, worker or Redis.
- Supabase: existing `AI-Work-OS`, `jkaggrarkvcjwvhuvirg`, Mumbai `ap-south-1`;
  organization independently verified Free. Local Auth/database association matches.
- Guarded `db:inspect`: eight applied/zero pending migrations. The connector's empty
  migration history is separate from this app's Drizzle history. No migration,
  reset, RLS or existing business-data change is needed for hosting.

## Runtime environment and pool

Production only: `NEXT_PUBLIC_SUPABASE_URL`,
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `DATABASE_URL`, and the real Gemini
configuration listed above. `GEMINI_API_KEY` and `DATABASE_URL` are sensitive.
`AI_PROVIDER_DIAGNOSTICS=false` remains configured.

Only the two `NEXT_PUBLIC_` settings are public. The owner enters `DATABASE_URL`
directly as a sensitive Production-only value, copying the exact existing project's
Transaction Pooler URI from Supabase Connect, port 6543. Never derive a hostname,
upload local environment files, or add test/admin/migration credentials.
The separately authorized Gemini secret is Production-only and server-only.
Previews are disabled and receive no production secrets. Local config is preserved.

The lazy warm-process pool remains `max:1`, with unchanged Drizzle transactions,
TLS certificate/hostname verification, public CA, query timeouts and transaction
advisory locks. Pinned `@vercel/functions` attaches once when creating the pool on
Vercel to manage idle clients before Fluid suspension. One connection per process
is not a fleet-wide connection limit. Migrations never run during startup/requests.

The runtime now rejects non-6543 or different-project Vercel database configuration.
Safe server diagnostics emit only a connection category/code, never the driver
message, URI, SQL, credentials or error cause. Sensitive Vercel values cannot be
read back through the connector; hosted checks remain necessary.

## Authentication and demo exposure

Email/password and signup remain enabled. Public Auth settings independently verify
`mailer_autoconfirm=true` after the owner's dashboard change. The owner confirmed
Custom SMTP and Send Email Hook disabled (dashboard action confirmed by the owner;
the connector cannot inspect these management settings). No email provider was
added. Actual ordinary signup returned an immediate authenticated session.

**Email ownership is not verified.** Auto-confirmed Auth metadata does not prove
mailbox control. Authorization uses the verified Supabase user ID and current
workspace membership, never email ownership. Invitations are manually shared
opaque capabilities. No password-reset email, OTP, magic-link or OAuth flow is added.

Open signup can be automated and consume Free Auth/database capacity. Per-actor AI
limits do not prevent multi-account abuse; no global signup/workspace cap or CAPTCHA
is claimed. An unlisted URL alone is not access control. The owner explicitly
accepted **open registration for this portfolio demo** after these risks were
explained. Limit distribution and monitor Free capacity; no controlled-registration
mechanism is claimed.

The owner saved the exact primary production origin as Supabase Site URL and
`https://ai-work-os-pulkit-4084.vercel.app/auth/callback` as an allowed redirect,
retaining localhost entries without broad wildcards. This dashboard setting is
owner-confirmed; connector management readback is unavailable. The existing callback
is preserved. Email/password sessions use the current origin successfully.

## AI, limits and verification

Generation and embeddings now use **Gemini**, with real hosted evidence above.
The original infrastructure acceptance used mock. No retries, model switching,
paid tools or billing were introduced. The owner confirmed Free/no linked billing;
successful live operations verify current key/model access.

Local gates passed: lint, explicit typecheck, production build, **543 offline tests
in 33 files**, **18 focused DB lifecycle/configuration tests**, changed-file
formatting and zero-vulnerability install audit. Six new tests cover import
laziness/pool reuse/local safety, hosted pooler restrictions and sanitized logging.
Read-only `db:verify` confirms all fourteen tables, vector(768), required
constraints/indexes, RLS/default-deny and effective ordinary-role privileges;
eight migrations remain applied with zero pending. No migration was executed.

## Hosted acceptance evidence

These are actual HTTPS/Auth/PostgreSQL/browser checks, with generation and
embeddings explicitly mock. No historical Phase 1–9 live suite was rerun.

| Area                | Result                                                                                                                                                                                                                          |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public website      | Desktop1440 and mobile390 layouts, hero/landscape/footer artwork, fonts, and no horizontal overflow passed in installed Chrome.                                                                                                 |
| Backend/pool        | Health200, anonymous me401, real-session me200 and persisted reads/writes passed. Vercel-only validation enforces matching project/transaction pooler6543 before opening a connection; TLS/CA verification is retained.         |
| Authentication      | Ordinary signup without confirmation returns a session; actual browser signup/login/reload/logout/protected navigation and separate real refresh → hosted me200 passed.                                                         |
| Workspaces          | Three labeled synthetic workspaces, real browser creation/selection/switching, old-content clearing, mobile fit and unrelated-tenant404 passed.                                                                                 |
| Work                | Project/task create/read/update and status persistence, comments, dependency creation, cycle/completion conflict denial and downstream deterministic risks passed.                                                              |
| AI planning         | Mock pending proposal created no project before explicit authorized approval; approved tasks persisted, repeat approval returned the same mapping and exactly one materialization.                                              |
| Knowledge           | Document creation, explicit mock indexing, search, quoted current-source citations and cross-tenant denial passed. Body revision invalidated old chunks; later reads retained the new version.                                  |
| Roles/security      | Viewer writes denied, Member work allowed, Member/Viewer privileged planning/invitation denied, tenant boundaries/safe errors/private responses retained.                                                                       |
| Client secrets      | 24 emitted local client JS files and 15 downloaded hosted chunks from landing/auth/app navigation scanned with zero known-private-value/connection-URI/private-key findings. This is not a scan of every possible remote asset. |
| Final service state | Saved project/proposal/document remained readable in a later session. Successful-deployment runtime error/warning scan returned no entries. Earlier superseded configuration errors remain historical.                          |

The combined browser/SDK test reached workspace switching, then failed during
shared-session refresh/logout handling. Remaining login/logout/refresh checks
passed in a focused follow-up using independent sessions, without replaying
successful feature writes. No application change was needed for that test issue.

Only bounded synthetic fixtures were added: three workspaces, their test work,
and two ordinary-signup accounts (one provider-only, one browser). Two existing
marked users were reused. No unrelated existing business data or user was
modified/deleted; fixture data and audit history are retained. Passwords/session
tokens stayed in memory; no browser storageState or trace was saved. Nonsecret
result/checkpoint evidence and desktop/mobile screenshots are ignored under
`.local/deployment/`; local harnesses are intentionally not deployed.

Official documentation reviewed:
[Node versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions),
[Fluid limits](https://vercel.com/docs/functions/limitations),
[regions](https://vercel.com/docs/functions/configuring-functions/region),
[Mumbai identifier](https://vercel.com/docs/regions),
[pool lifecycle](https://vercel.com/docs/functions/functions-api-reference/vercel-functions-package),
[Supabase password Auth](https://supabase.com/docs/guides/auth/passwords).
Hobby Fluid duration: 300s; payload: 4.5 MB; ordinary Node bundle: 250 MB
uncompressed; Hobby permits one chosen function region. Actual deployed bundle
size and cold-start latency are not separately measured; successful platform builds
passed the bundle limit, and actual complete mock requests passed on the host.
No production load, physical-device/Safari, worst-case Gemini duration or SLA claim.

## Redeploy, logs and rollback

Push reviewed, tested changes to `origin/main`; inspect the resulting Vercel
deployment and verify its Git SHA. A connector Git deployment can target an exact
reviewed SHA. Build logs: Project → Deployments → build; runtime errors: Logs.
Never log passwords, tokens, config or request bodies. No log drain is required.

Rollback: select a previously verified production deployment and use Instant
Rollback; verify Auth/API/database compatibility afterward. This does not revert
database state. Re-promote a tested production deployment to restore automatic
domain assignment if rollback disabled it. Never reset the database.

## Limits and remaining operator work

Real Gemini activation is complete. Free tier/no linked billing is owner-confirmed,
not independently inspected through Google management APIs. Live calls validate
current model/key access; remaining quota is not independently measured.
Free quotas/pausing, unverified email ownership, open-signup abuse risk, no email
password recovery, manual indexing and bounded exact search remain limitations.
Supabase advisors retain fourteen intentional default-deny/no-policy INFO notices
and the existing disabled leaked-password-protection warning; no paid upgrade.

Automatic approval review rejected enabling `autoExposeSystemEnvs` as unnecessary
environment exposure during diagnosis. That setting was not changed; supported
runtime logs and the existing deployment variables were sufficient.

Preparation commit: `d7d92116bf8b58e3926cf14b53b23465db53a3d6`.
Hosted guard/diagnostics commit: `9d5acdc9122ef1816d986fda4c5053e44c27979a`.
Both were pushed without force and matched `origin/main` at their milestones.
The final release commit contains documentation only and preserves these tested
application bytes; verify the current production SHA with Vercel Git metadata.
