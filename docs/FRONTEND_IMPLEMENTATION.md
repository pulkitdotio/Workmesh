# Application integration and verification

Phase 9B implements every requested authenticated screen group against the existing backend. [Application design](APP_DESIGN.md) records the selected references and visual system; [progress](PROGRESS.md) records final verification and commits. The backend handoff remains authoritative for business contracts. No deployment is authorized.

Phase 9C refines shared typography, geometry, semantic weight, compact spacing, touch feedback and accessible completion announcements. It also preserves Unicode graphemes in identity marks. [Polish evidence](APP_POLISH_REVIEW.md) contains the initial critique, exact skill usage, before/after paths, browser results and limitations. Routes, API clients, role checks and business behavior remain unchanged.

## Run locally

Use Node 24 and the committed lockfile. Preserve the existing private environment files. A fresh setup uses placeholder names in `.env.example` and the existing [database guide](DATABASE.md); no privileged key belongs in browser configuration.

```sh
npm ci
npm run dev
```

Open `/login` or `/app` for the application. `/` remains the approved public landing. For repeatable zero-cost QA, start the server with `AI_PROVIDER=mock` and `EMBEDDING_PROVIDER=mock` in the process environment. PowerShell example:

```powershell
$env:AI_PROVIDER='mock'
$env:EMBEDDING_PROVIDER='mock'
npm.cmd run build
npm.cmd run start -- --hostname 127.0.0.1 --port 3000
```

Do not run dev and production against the same `.next` directory simultaneously. Builds, health and offline checks need no service credentials; authenticated workflows need the configured Supabase project/database.

## Routes

`W` below means `/app/w/:workspaceId` and `P` means `W/projects/:projectId`. These are real stable application URLs; controls for focused changes use dialogs/drawers.

| URL                                          | Behavior                                                                           |
| -------------------------------------------- | ---------------------------------------------------------------------------------- |
| `/login`, `/signup`                          | Official Supabase email/password forms, visibility toggle and errors               |
| `/check-email`, `/auth/callback`             | Confirmation instructions, PKCE exchange and recovery                              |
| `/app`                                       | Paged workspace selection/creation, manual invitation redemption and sign-out      |
| `W`                                          | Actual bounded project overview and project-scoped recent task/risk evidence       |
| `W/projects`                                 | Status-filtered, paged projects and create action                                  |
| `P`                                          | Project details, actual task preview, edit and admin deletion                      |
| `P/tasks?task=:id`                           | Server-filtered/paged tasks, creation/edit/deletion, deep-linked discussion drawer |
| `P/board`                                    | Four actual statuses with server-confirmed status controls                         |
| `P/dependencies`                             | Directed graph, list, task/edge pagination and real edge mutations                 |
| `P/risks`                                    | Full-project deterministic evidence, downstream paths and explicit health summary  |
| `W/plan-studio`, `W/plan-studio/:proposalId` | Admin composition/history and focused human review/receipt                         |
| `W/knowledge`, `/new`, `/documents/:id`      | Document CRUD, project links and explicit indexing lifecycle                       |
| `W/knowledge/search`, `/ask`                 | Semantic excerpts, grounded answers and fresh source verification                  |
| `W/team`                                     | Members, role changes/removal and invitation lifecycle                             |
| `W/activity`                                 | Admin audit history, cursor pagination and disclosed metadata                      |
| `W/settings`                                 | Metadata, admin rename, member navigation and owner-only deletion                  |
| `W/account`                                  | Verified identity and sign-out; no unsupported profile form                        |

Unknown paths provide a workspace return action. Unknown/foreign/deactivated workspaces fail closed without private content.

## Session, API and cache boundaries

Direct visits to `/login` and `/signup` always show their forms. A saved session is checked without blocking the form; only a successful `/api/me` check adds an explicit “Continue to workspace” link to the validated internal destination. There is no automatic redirect on arrival. Failed checks leave the form usable, and the protected application still independently verifies identity.

At the owner's request on 2026-11-10, the hero's action pair now uses a dark “Sign up” link to `/signup` and outlined “Log in” link to `/login`. Existing button styling, header, typography, terrain and below-the-fold content are preserved. Product exploration remains in navigation and GitHub links elsewhere on the page. This is a narrow exception to the earlier landing freeze: original screenshots are retained, comparisons exclude only measured bounds around those actions and their hover shadows, and the updated hero source digest records the authorized change.

One official Supabase browser client uses public URL/publishable configuration, PKCE and SDK-managed persistent session/refresh. Application fetches use bearer JWTs with cookies omitted. The SDK session supplies transport credentials; `/api/me` verifies identity and every existing API independently authorizes current membership, role and nested IDs. No privileged config, business Data API access, custom password store or auth bypass is introduced. This supported bearer architecture needs no cookie/Proxy layer or confidential authenticated Server Component payload.

The typed client in `src/frontend/api/` covers all 44 authenticated operations; health is the 45th backend operation. DTOs in `src/types/api.d.ts` derive from `docs/openapi.yaml`. Success envelopes, nullable fields, flat cursor lists, errors/request IDs and exact approve/reject bodies follow that contract. GETs accept abort signals with 30s timeout; writes have 130s bounds. Same-origin encoded paths, omitted cookies and rejected redirects keep credentials out of other destinations. Infrastructure bodies become safe errors. A failed read asks the user to reload; uncertain writes retain reconciliation guidance. No automatic mutation/provider retry or optimistic business success.

After password sign-in or a signup that returns a session, the form still waits for `/api/me` verification, clears its password and uses a document replacement to the existing validated internal return path. The button remains busy with “Opening workspace…” until that handoff. This resets app-layout/session state across authentication even if a client-router transition is stale or interrupted; the protected app then verifies identity again. Confirmation-required signup and verification errors preserve their existing behavior. `auth-transition.spec.ts` covers the fresh-document handoff and failure boundary with isolated test responses; real marked-user localhost development/production checks are recorded separately in progress.

One TanStack cache is partitioned by workspace. Switching, actor changes, logout and 401 remove private state. Workspace identity gates every screen; nested 403 triggers current membership revalidation. A role change clears inactive scoped data and remounts private child state, including restricted drafts/token modals. Removal/deactivation hides private children and clears nested caches. UI roles are affordances, never authorization proof. Mutations invalidate relevant workspace reads; header refresh also rechecks verified identity and membership. Pending responses cannot report UI success after their component unmounts.

Validated app return paths retain only UUID task/path query parameters; arbitrary queries and credentials are dropped. Expiry clears old answers, offers explicit sign-in and never replays AI generation or approval.

## Work and evidence

List/board use the actual four task states and server lifecycle rules. No drag ordering is invented. Local date/time inputs become ISO timestamps; clocks refresh per minute/focus. Task details resolve available authorized member display names, use `You` for the verified actor when unnamed, and retain explicit stable fallbacks for missing/departed/unloaded identities. Member lookups are paged, with manual continuation.

Graph layout includes only loaded authorized nodes/edges, labels hidden-endpoint/partial data and offers a linked list above 150 nodes. Community XYFlow is lazy loaded. Mouse pan/zoom/fit and keyboard/task links work. Coarse-pointer default permits page scrolling; an explicit Pan graph/Stop panning switch enables 2D graph manipulation. Mobile project views use a labeled selector. Valid long project names have a three-line mobile presentation and explicit full-name disclosure while retaining the accessible title. Risk counts use the complete server computation; partial task labels fall back to IDs. Health is an explicit snapshot with provider/mode/fallback/grounding provenance.

Owner/Admin Plan Studio stores a pending proposal before any work exists. Tasks, dependencies and milestones precede the decision bar. Approve/reject requires explicit confirmation and submits no editable JSON. The receipt links the returned actual project/task map; Verify approval confirms idempotency. History is cursor/status-filtered, failed records remain visible, and generation is manual/bounded without automatic retries.

Documents are escaped plain text/Markdown, bounded to 20,000 UTF-16 units/40,000 bytes. Create/edit does not auto-index. Manual indexing displays actual state/provider/chunk/version/error/already-current outcomes. Saving invalidates old search evidence. Search and Ask use server endpoints and bounded limits, with no browser upload of a whole workspace. Source drawers wait for a fresh authorized GET, then compare document ID/title/version/hash/index state and literal quotation. Stale/conflicting/deleted evidence is withheld; discard removes old results. No evidence and provider/quota failures remain explicit.

Project/task/document editors retain drafts when a newer record is observed and require Load current values or Keep my draft reconciliation. A preflight GET also checks before writing. This improves conflict recovery; the existing PATCH contract has no atomic If-Match/revision condition, so a race after preflight remains possible. No backend concurrency guarantee is invented.

## Administration

All roles can read members. Admins can change/remove supported roles; the owner invariant remains server-protected. Invitations support actual role/expiry/max-use constraints and active/expired/exhausted/revoked metadata. The raw capability exists only in the creation dialog's React memory, with confirmed clipboard feedback/manual fallback, then clears on close. It is never written to a URL, query cache, trace or screenshot. Redemption is manual; no invitation email is claimed.

Audit history presents actual event/actor/resource/time/escaped metadata with cursor pagination, without unsupported filters. Admin rename persists; owner deletion has typed confirmation and deactivates the workspace through the existing API. No owner transfer, billing, SSO, upgrades or invented preferences.

## Dependencies and licensing

Pinned MIT dependencies: Query 5.107.1, Radix 1.8.1 and community React Flow 12.12.1, compatible with React 19. Existing Phosphor is MIT; self-hosted Inter is SIL OFL. Installation used `--ignore-scripts`; final `npm audit` reported zero vulnerabilities. No paid Pro feature or EasyUI code is used.

Reviewed both free Shadcn Dashboard repositories and MIT licenses on 2026-11-09. Their free source informed patterns; this implementation uses original scoped styling and official primitives. No premium source, reference branding, demo data or template Auth stack was incorporated. [Notices](../THIRD_PARTY_NOTICES.md) retain attribution.

OpenAPI TypeScript 7.13.0 declares TypeScript 5 peers, while this app uses 6.0.3. It stays isolated rather than forcing an incompatible root dependency:

```sh
npx --yes --package=openapi-typescript@7.13.0 --package=typescript@5.9.3 openapi-typescript docs/openapi.yaml -o src/types/api.d.ts
```

## Reproduce QA

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run format:check
npm run api:check
npm run test:integration:local
npm run test:landing
npm run test:frontend
npm run frontend:verify-live -- --apply
npm run demo:seed -- --apply
npm run demo:verify
npm run api:verify-live
npm run test:expiry
npm audit
```

Run browser/live commands against the loopback mock-provider production server. Optionally set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to an installed Chromium executable. Live commands require existing project-bound, marked synthetic users and privately loaded fixtures; they refuse unacknowledged writes and foreign hosts. The restrictive `X-AI-Require-Mock` header prevents accidental real-provider requests. No admin key, forged identity, quota reset, production reset or unrelated cleanup is used. Actual API setup, UI actions, fault injection and reused fixtures are distinguished in result text. Only marked temporary tasks/projects/documents/workspaces are deleted; audit/history and useful canonical fixtures remain.

`scripts/verify-frontend.ts` plus `scripts/lib/frontend-{work,intelligence,management,edges,graph-browser}.ts` exercise the complete browser→API→database path. They verify real sign-in/refresh/switch/logout, work CRUD/discussion/status/filter/graph/cycle/risk paths, explicit plan decisions/idempotency, document/index/search/current citations/stale recovery, roles/tenant denials, one-time invitations, audit/settings/deletion, actual pagination, retained drafts, real 401 recovery and no replay. A separate pending mock preview intentionally remains pending for review, with no resources. On repeat runs, already-approved/rejected/redeemed fixtures are explicitly identified rather than falsely counted as fresh actions.

The network-recovery test deliberately aborts one browser GET, then verifies an actual retry. Expiry recovery continues a visibly pending request using an unchanged, provenance-checked, naturally expired test token and observes the real backend 401; this is not a claim that the provider started before expiry. Normal sign-in then returns to an empty question with exactly one original request and no replay.

Screenshots, visible-copy text and non-secret ID references stay ignored under `.local/phase9b/`; no browser traces/storageState are saved. Visible-copy capture excludes scripts, input values and storage. Taste's actual copy checker runs on these rendered captures; application compatibility overrides its static-export/marketing choreography gates, so no unsupported full Taste gate pass is claimed.

For a separate phase's output, set `FRONTEND_QA_DIR=.local/phase9c/live-frontend` before `frontend:verify-live -- --apply`. The path is restricted to ignored local directories. Canonical intelligence fixture IDs deliberately stay in `.local/phase9b/live-frontend/intelligence-fixtures.json`; changing screenshot output must not generate another fixture set. Search tests identify the intended document by its exact path, rather than assuming unique titles. Added checks verify actual knowledge completion/no-evidence announcements and notification expiry during hover/focus. Failure diagnostics expose only source locations and safe UI status, never raw exceptions or credentials.

Original landing goldens require the renderer that captured them. This machine's Phase 9B scripts record `chromium_headless_shell-1248`; set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to that installed executable when reproducing the zero-pixel checks. Installed Chrome/Edge produced SVG raster differences with unchanged sources; do not refresh goldens or weaken assertions to conceal a renderer mismatch. Phase 9C additionally inspected installed Chrome and Playwright Firefox 159, including the rounded-corner fallback.

## Evidence and limits

Key local screenshots (intentionally ignored; paths are relative to the repository):

| Screen                     | PNG evidence                                                                                                                                                                   |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Login / signup             | `.local/phase9b/public/login-1440.png`, `login-390.png`, `login-320.png`, `signup-1440.png`                                                                                    |
| Onboarding                 | `.local/phase9b/auth/onboarding-desktop.png`                                                                                                                                   |
| Overview / mobile shell    | `.local/phase9b/live-frontend/overview-populated-desktop.png`, `overview-populated-mobile.png`, `navigation-mobile.png`                                                        |
| Tasks / comments           | `.local/phase9b/live-frontend/tasks-desktop.png`, `tasks-mobile.png`, `task-detail-desktop.png`                                                                                |
| Board                      | `.local/phase9b/live-frontend/board-desktop.png`, `board-mobile.png`                                                                                                           |
| Dependencies / risks       | `.local/phase9b/live-frontend/dependencies-desktop.png`, `dependencies-canvas.png`, `dependencies-touch-mobile.png`, `risks-desktop.png`                                       |
| Plan Studio                | `.local/phase9b/live-frontend/plan-studio-desktop.png`, `plan-review-pending-full.png`, `plan-review-pending-mobile.png`, `plan-approved-desktop.png`                          |
| Knowledge / cited answer   | `.local/phase9b/live-frontend/knowledge-documents-desktop.png`, `knowledge-search-desktop.png`, `knowledge-answer-current-desktop.png`, `knowledge-source-current-desktop.png` |
| Team / activity / settings | `.local/phase9b/live-frontend/team-desktop.png`, `team-mobile.png`, `activity-desktop.png`, `settings-desktop.png`, `settings-mobile.png`                                      |
| Stress / recovery          | `.local/phase9b/live-frontend/long-project-320.png`, `reflow-200-percent-equivalent.png`, `document-retained-draft.png`, `tasks-network-error.png`, `session-expired-ai.png`   |
| Frozen landing             | `.local/phase9b/landing-final/full-{1440,1280,768,390,360}.png` and `.local/phase9b/landing-transition/`                                                                       |

Final test counts, timestamps and commits are in [PROGRESS.md](PROGRESS.md). Public auth covers 1440/390/320px and axe; authenticated checks cover 1440×900, 1280×800, 1024×768, 768×1024, 390×844, 360×800 and 320px stress. A 720-CSS-pixel viewport at 2x scale emulates 200% desktop reflow. Synthesized Chromium touch exercises the actual graph gesture. These are Chromium emulation, not physical Safari/iOS/Android or screen-reader certification.

The full landing is frozen at `94db194bf37c582a7525ba0120377f16f3e22c08`. Original source/asset SHA 256 guards and five-width entire-page/hero/hover RGBA comparisons run without refreshing goldens. A further five tests navigate from styled login to home through the client router and require zero whole-page changed pixels, guarding CSS persistence. On clean clones, provide original `LANDING_BASELINE_DIR`/`HERO_BASELINE_DIR` PNGs with matching OS/browser/DPR; absent local goldens are explicitly skipped, never invented.

Known boundaries: actual email confirmation delivery was not tested with synthetic non-deliverable addresses; no real Gemini/embedding calls were made for frontend QA; no physical-device/assistive-technology certification, deployed hosting, arbitrary persisted plan editing, PDF uploads, background indexing, profile editing, OAuth/password reset, owner transfer, billing or drag-order persistence is claimed. Backend migrations, domain services, API schemas and tenant security remain unchanged. The integration-test config only excludes frontend units from its PostgreSQL selection; all 238 real SQL cases still run separately.

## Changed-file inventory

Exact Phase 9B paths relative to the approved landing baseline, including the final handoff documentation. Reproduce with `git diff --name-only 94db194bf37c582a7525ba0120377f16f3e22c08 HEAD`. No migration, backend business API/domain or approved landing source appears.

<details>
<summary>69 changed paths</summary>

```text
.gitignore
.impeccable/surfaces/app-app-app-layout-tsx.md
.prettierignore
PRODUCT.md
README.md
THIRD_PARTY_NOTICES.md
app/(app)/app/error.tsx
app/(app)/app/layout.tsx
app/(app)/app/loading.tsx
app/(app)/app/page.tsx
app/(app)/app/w/[workspaceId]/[[...segments]]/page.tsx
app/(auth)/auth/callback/page.tsx
app/(auth)/check-email/page.tsx
app/(auth)/layout.tsx
app/(auth)/login/page.tsx
app/(auth)/signup/page.tsx
docs/APP_DESIGN.md
docs/DECISIONS.md
docs/FRONTEND_DESIGN.md
docs/FRONTEND_IMPLEMENTATION.md
docs/PROGRESS.md
package-lock.json
package.json
playwright.frontend.config.ts
scripts/lib/frontend-copy.ts
scripts/lib/frontend-edges.ts
scripts/lib/frontend-graph-browser.ts
scripts/lib/frontend-intelligence.ts
scripts/lib/frontend-management.ts
scripts/lib/frontend-work.ts
scripts/verify-frontend.ts
src/components/workspace/app.css
src/components/workspace/application.tsx
src/components/workspace/auth-screen.tsx
src/components/workspace/basic-views.tsx
src/components/workspace/knowledge-documents.tsx
src/components/workspace/knowledge-explore.tsx
src/components/workspace/management.tsx
src/components/workspace/onboarding.tsx
src/components/workspace/plan-studio.tsx
src/components/workspace/project-form.tsx
src/components/workspace/providers.tsx
src/components/workspace/shell.tsx
src/components/workspace/task-detail.tsx
src/components/workspace/team.tsx
src/components/workspace/ui.tsx
src/components/workspace/work-dependencies.tsx
src/components/workspace/work-forms.tsx
src/components/workspace/work-graph.tsx
src/components/workspace/work-management.tsx
src/components/workspace/work-risks.tsx
src/frontend/api/client.ts
src/frontend/api/errors.ts
src/frontend/api/types.ts
src/frontend/auth/client.ts
src/frontend/evidence.ts
src/frontend/graph-layout.ts
src/frontend/hooks.ts
src/tests/browser/landing-freeze.spec.ts
src/tests/browser/landing-source-digests.json
src/tests/frontend-browser/landing-transition.spec.ts
src/tests/frontend-browser/pixels.ts
src/tests/frontend-browser/public.spec.ts
src/tests/frontend/client.test.ts
src/tests/frontend/evidence.test.ts
src/tests/frontend/graph-layout.test.ts
src/types/api.d.ts
vitest.config.ts
vitest.integration.config.ts
```

</details>
