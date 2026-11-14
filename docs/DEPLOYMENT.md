# Vercel deployment

Status: **HOSTED ACCEPTANCE PASS**, verified 2026-11-15.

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

## Real Gemini activation preflight - 2026-11-15

**INCOMPLETE: production remains on mock.** No production environment variable,
Google billing setting, application source, schema or business record was changed
by this preflight. No Google API call or migration was run.

Recovery baseline independently inspected through the Vercel connector:
`dpl_7a54ebUDnLdfpinSPgX4xddE1CMQ`, READY, production, Mumbai `bom1`, Git `main`
at `3356fea02c18a55733e8bb43b3ca95bea59cd5e8`. GitHub main matches that SHA.
Nonsecret Production configuration: `AI_PROVIDER=mock`,
`EMBEDDING_PROVIDER=mock`, `AI_PROVIDER_DIAGNOSTICS=false`. Node 24 remains
configured; no infrastructure settings were changed. The existing sensitive
`DATABASE_URL` and public Supabase configuration remain present. At inspection,
no Production `GEMINI_API_KEY` or `GEMINI_FREE_TIER_CONFIRMED` was configured.
The owner was asked to enter the key directly as a Production-only Secret in
Vercel; it must never appear in chat, source control or `NEXT_PUBLIC_` variables.

Current official Google documentation was checked on 2026-11-15:

- [Pricing](https://ai.google.dev/gemini-api/docs/pricing) lists standard Free-tier
  input/output for `gemini-3.5-flash-lite` and standard Free-tier text embedding
  input for `gemini-embedding-001`. This does not prove project eligibility or
  available quota. Free-tier content may be used to improve Google products.
- The [generation model](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite)
  supports structured text output. The
  [embedding model](https://ai.google.dev/gemini-api/docs/models/gemini-embedding-001)
  supports 768 dimensions. Existing adapters use `generateContent` and
  `embedContent`; no model replacement or adapter change is needed from this review.
- [Rate limits](https://ai.google.dev/gemini-api/docs/rate-limits) are project/model
  specific, shown in AI Studio, and do not guarantee available capacity.
- [Billing](https://ai.google.dev/gemini-api/docs/billing) and
  [key documentation](https://ai.google.dev/gemini-api/docs/api-key) distinguish
  project billing from credentials. New AI Studio keys default to Auth keys;
  explicitly restricted Standard keys remain supported, unrestricted Standard
  keys are rejected. The actual key's type/access is not yet verified.

The Google project identity, current Free tier, disabled/unlinked billing, remaining
model quotas and key type could not be independently inspected. Browser access
failed to start because of a Windows sandbox infrastructure error. Owner
confirmation in AI Studio is required before setting
`GEMINI_FREE_TIER_CONFIRMED=true`, enabling providers, or making live Google calls.
No inference about billing is made from local credentials or earlier test success.

Preflight verification: homepage 200, health 200, anonymous me 401; an existing
marked synthetic user signs in and reads hosted me/workspace/project/tasks 200.
No feature writes. Focused offline AI-provider/embedding tests: **74 passed in two
files**. No historical suite rerun. Result-only local evidence is ignored under
`.local/deployment/gemini-preflight.json`; no tokens/passwords were saved there.
Real proposal, indexing, semantic retrieval and grounded Q&A: **NOT RUN** while
Free/billing/key verification is pending. No new deployment was requested through
the connector during preflight; a documentation push may trigger the existing Git
integration, retaining mock configuration.

Once the owner confirms the same project's Free/no-billing/quota/key checks and
saves the Production secret, configure only the requested Gemini variables,
redeploy the exact reviewed main SHA, and verify one clearly labeled synthetic
workspace: one pending real proposal without approval/work materialization, one
small real document index, one retrieval and one cited real answer. Keep both
providers' 45-second deadlines, 90-second durable reservations, per-user/workspace
budgets, no retries/fallbacks and existing permissions. No global reindex.
Open signup without email confirmation permits multi-account quota abuse despite
these budgets; neither abuse resistance nor uninterrupted Free quota is guaranteed.
Only synthetic/nonconfidential content should be sent to the Free tier.

Rollback after any future failed activation: set Production `AI_PROVIDER=mock`
and `EMBEDDING_PROVIDER=mock`, retain `AI_PROVIDER_DIAGNOSTICS=false` and existing
valid secrets, then redeploy the reviewed commit. Alternatively restore the
verified mock deployment above and verify the alias, Auth and data reads. Confirm
mock metadata on any authorized synthetic provider test; never reset business data.
Existing mock embeddings cannot be searched as Gemini vectors: the app filters by
embedding space. Documents need explicit individual reindexing when desired;
changing providers does not reindex them automatically.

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
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `DATABASE_URL`, `AI_PROVIDER=mock`,
`EMBEDDING_PROVIDER=mock`, `AI_PROVIDER_DIAGNOSTICS=false`.

Only the two `NEXT_PUBLIC_` settings are public. The owner enters `DATABASE_URL`
directly as a sensitive Production-only value, copying the exact existing project's
Transaction Pooler URI from Supabase Connect, port 6543. Never derive a hostname,
upload local environment files, or add test/admin/migration/Gemini credentials.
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

Generation and embeddings use clearly labeled **mock** mode. Real Gemini stays off
until current model access, free pricing/quota, key permission and disabled Google
billing can all be verified. No fallback, retries, billing or Google call is needed
for infrastructure release.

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

No manual configuration action remains for mock-mode hosting. Real Gemini is
deliberately **not activated**: the Google project's current billing/key/model
eligibility was not independently verified. Its billing state is not asserted.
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
