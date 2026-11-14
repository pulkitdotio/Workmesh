# Vercel deployment

Status: **INCOMPLETE — HTTPS deployment ready; authenticated database check fails.**

Public origin: <https://ai-work-os-pulkit-4084.vercel.app>. Vercel READY deployment
`dpl_941synUP525Qay8zPDkcVd7RMwTw` uses preparation commit
`d7d92116bf8b58e3926cf14b53b23465db53a3d6`. Health is 200, anonymous `/api/me`
is 401, but a real authenticated `/api/me` returns safe 503 DATABASE_UNAVAILABLE.
No feature acceptance or release PASS is claimed yet.

Deployment phase authorized on 2026-11-15. This is a free-tier personal portfolio
with no production SLA. The existing visual UI and business services are unchanged.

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
Custom SMTP and Send Email Hook disabled. No email provider was added. Hosted
signup/session verification is still pending.

**Email ownership is not verified.** Auto-confirmed Auth metadata does not prove
mailbox control. Authorization uses the verified Supabase user ID and current
workspace membership, never email ownership. Invitations are manually shared
opaque capabilities. No password-reset email, OTP, magic-link or OAuth flow is added.

Open signup can be automated and consume Free Auth/database capacity. Per-actor AI
limits do not prevent multi-account abuse; no global signup/workspace cap or CAPTCHA
is claimed. Prefer a controlled, limited-audience demo; an unlisted URL alone is not
access control. Do not promote unrestricted registration without accepting this
limitation, or silently disable the application's signup.

Once assigned, enter the exact production origin as Supabase Site URL and allow
its `/auth/callback`, preserving localhost URLs without broad wildcards.

## AI, limits and verification

Generation and embeddings use clearly labeled **mock** mode. Real Gemini stays off
until current model access, free pricing/quota, key permission and disabled Google
billing can all be verified. No fallback, retries, billing or Google call is needed
for infrastructure release.

Local gates passed: lint, typecheck, production build, 541 offline tests (four new
lazy-pool cases), 16 focused DB lifecycle/configuration tests, zero-vulnerability
install audit. Hosted feature/Auth/browser/security acceptance remains pending.
A build or health 200 alone is not deployment PASS.

Official documentation reviewed:
[Node versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions),
[Fluid limits](https://vercel.com/docs/functions/limitations),
[regions](https://vercel.com/docs/functions/configuring-functions/region),
[Mumbai identifier](https://vercel.com/docs/regions),
[pool lifecycle](https://vercel.com/docs/functions/functions-api-reference/vercel-functions-package),
[Supabase password Auth](https://supabase.com/docs/guides/auth/passwords).
Hobby Fluid duration: 300s; payload: 4.5 MB; ordinary Node bundle: 250 MB
uncompressed; Hobby permits one chosen function region. Actual deployed bundle
size, cold start and whole-request latency are not yet measured.

## Redeploy, logs and rollback

Push reviewed, tested changes to `origin/main`; inspect the resulting Vercel
deployment and verify its Git SHA. A connector Git deployment can target an exact
reviewed SHA. Build logs: Project → Deployments → build; runtime errors: Logs.
Never log passwords, tokens, config or request bodies. No log drain is required.

Rollback: select a previously verified production deployment and use Instant
Rollback; verify Auth/API/database compatibility afterward. This does not revert
database state. Re-promote a tested production deployment to restore automatic
domain assignment if rollback disabled it. Never reset the database.

## Pending release work

- Verify sensitive transaction-pooler configuration; deploy reviewed source.
- Record exact HTTPS origin/Git SHA; configure Supabase Site URL/callback.
- Verify hosted signup, sessions/refresh/logout, persistence, role/tenant denials,
  work management and mock proposal/index/search/citations; inspect client bundles.
- Record final status and pushed/deployed commit correspondence.
