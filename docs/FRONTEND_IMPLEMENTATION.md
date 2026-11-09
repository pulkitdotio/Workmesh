# Application integration and verification

Phase 9B is in progress. This guide records actual integration boundaries and completed evidence; it is not a claim that unbuilt screens are finished. [Application design](APP_DESIGN.md) covers visual authority. The existing backend handoff remains authoritative for business contracts.

## Session and API transport

One official Supabase browser client uses public URL/publishable configuration, PKCE, SDK-managed persistent session and refresh. Application fetches use **bearer JWTs only** with cookies omitted. The browser's session object supplies transport credentials; it is never trusted as authorization. `/api/me` verifies identity and each existing API independently checks current membership/role/nested scope. No privileged config, custom password store, business Data API access or auth bypass is added.

Authenticated routes render no confidential server data before the client session/verified identity gate. A server-cookie/Proxy integration is unnecessary for this chosen supported bearer architecture; cookie transport remains available to existing backend clients without being mixed into the app. Auth changes, logout and expired-session rejection clear cached private state. No sensitive mutation is silently retried after a mid-operation session failure.

The API layer is `src/frontend/api/`; DTOs are generated in `src/types/api.d.ts` from `docs/openapi.yaml`. GET reads support AbortSignals; writes await server confirmation. Error codes/request IDs are retained and non-JSON infrastructure responses become safe recovery messages. Generation, reindexing and approval have no automatic retry. Same-origin paths are encoded and no token enters a URL.

## Dependency/tool compatibility

- `@tanstack/react-query` 5.107.1: MIT, one scoped query cache, React18/19 peer range.
- `radix-ui` 1.8.1: MIT, accessible dialog/menu primitives, React19 peer support.
- `@xyflow/react` 12.12.1: MIT community graph, React>=17 support; no paid Pro feature.
- Existing Phosphor icons MIT and self-hosted Inter SIL OFL remain available. No marketing asset or global CSS is replaced.

OpenAPI TypeScript 7.13.0 generates the committed client types but currently declares TypeScript5 peers; the project uses6.0.3. Its attempted root dev install was refused, without force/legacy overrides. Generation succeeded through an isolated npm tool invocation. Reproduce without adding an incompatible root peer:

```sh
npx --yes --package=openapi-typescript@7.13.0 --package=typescript@5.9.3 openapi-typescript docs/openapi.yaml -o src/types/api.d.ts
```

Dependency installation used `--ignore-scripts`; initial runtime install audit reported zero vulnerabilities. Final audit/results will be recorded after the full app is verified.

## Reference-source licensing

Reviewed free `shadcndashboard/next-shadcn-dashboard` and `shadcndashboard/shadcndashboard` MIT licenses on 2026-11-09, including current free sidebar/navigation/dialog source. Their source is used to understand component patterns; implementation stays in this repository with original scoped styling and selected official primitives. No paid bundle, proprietary branding, demo business data or template Auth/database stack is included. Preserve package licenses; any incorporated source/notice will be identified here and in `THIRD_PARTY_NOTICES.md`.

## Verification ledger

AI/Knowledge: Plan Studio history is admin-scoped; focused review is a separate stable URL. Provider/schema/plan state comes from stored records. Approval/rejection sends exact empty bodies, never edited JSON; repeated approval explicitly verifies the same created-resource map. Generation is manual, bounded and never retried automatically. Resource links use returned IDs.

Document forms accept plain text/Markdown as escaped text, enforce20,000 UTF-16 units/40,000 bytes, preserve supported project links and expose actual content/index metadata. Saving does not auto-index. Reindexing is explicit and shows actual pending/indexing/indexed/failed/provider/already-current outcomes. Search/Ask uses current APIs and bounded limits (Ask at most5 sources). Source drawers wait for a fresh authorized GET before showing an old excerpt; ID, version, hash, indexed state and literal quotation must match. Failure withholds the excerpt; dismiss/discard removes old results. No upload/PDF/HTML execution or guessed storage URL.

`scripts/lib/frontend-intelligence.ts` verifies actual mock proposal generation/human decisions/idempotency, Unicode bounds, manual indexing, real semantic/grounded evidence, inert literal markup, concurrent-edit stale recovery, new version/reindex, no evidence across tenants and deletion. Local fixture artifacts store only workspace/proposal/document IDs, never auth or invitation tokens. Repeats distinguish existing reviewed records from fresh creation. `--only-intelligence` narrows debugging without replaying work-management provider calls; final acceptance uses the full walkthrough.

Work management: client list/board use the actual four states and server lifecycle constraints. No drag ordering is invented. Task due fields translate local date/time to ISO; display clocks refresh per minute/focus. Graph layout only includes loaded authorized nodes/edges, marks hidden endpoint connections, and switches to a linked list above150 nodes. XYFlow CSS is confined to its class namespace and loaded with the graph; app-specific overrides remain scoped. Risk counts come from the full server computation, while task labels can be partial and fall back to explicit task IDs. The risk path opens real task deep links. Health summary is an explicit snapshot, with provider/mode/fallback/grounding information and no automatic replay.

`scripts/lib/frontend-work.ts` extends the actual opt-in browser walkthrough through projects, task forms/discussion/filters, graph/cycle checks, health/risk evidence, ordered board transitions and deletion. Setup, API assertions and actual UI actions are named separately. The final successful fixture remains in an intentionally useful blocked/in-progress/todo state; only explicitly named temporary deletion fixtures are removed. Quota ledgers are not reset. Screenshots capture actual settled content and reset scroll to the top; there is no fabricated task/metric state.

Authentication/shell checkpoint: actual official SDK forms, confirmation/callback recovery, verified protected entry, workspace creation/selection/token redemption, account identity and logout are implemented. The owner-directed neutral Shadcn Modern correction is in `APP_DESIGN.md`. Public auth browser tests cover desktop/mobile, keyboard password visibility, native invalid-form prevention, safe return paths and callback recovery. Actual email delivery is not claimed; marked synthetic addresses cannot receive mail. No unsupported OAuth/reset screen.

Run `npm run frontend:verify-live -- --apply` against the local mock-provider server with `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` if needed. It validates existing project-bound marked users, creates/reuses uniquely named test workspaces, creates a project through UI, verifies tenant switching, redeems an API-issued invitation through a second browser, and checks logout. No auth traces/storageState are saved. Raw capabilities stay in memory. Repeat runs distinguish already-redeemed membership from a fresh redemption. Results/screenshots are ignored under `.local/phase9b/live-frontend/`. Private fixture/environment files are neither modified nor printed.

- Baseline: clean `main`, origin correct, commit `94db194bf37c582a7525ba0120377f16f3e22c08`.
- Ignored `.local/phase9b/baseline/`: whole landing/hero at 1440×900,1280×800,768×1024,390×844,360×800; original hashes, browser version and DPR1.
- Ignored `.local/phase9b/research/`: actual gallery/demos/docs, dark/light/mobile/screens and DOM observations. An initial guessed form demo URL returned404; it is not counted as successful form research.
- Foundation lint/typecheck/build/format/OpenAPI checks pass. **518 offline tests /29 files** include19 new API/session/permission-boundary cases and all499 backend units. **21 production-browser tests pass**, with entire approved marketing-page source/asset guards and0-pixel full-page differences at all five baseline sizes. A JSON-fixture ESM import incompatibility in the new test was corrected with explicit file loading; approved images were not refreshed. Authenticated screen checks remain pending until their milestones are built.

Real E2E uses only existing project-bound marked synthetic Auth users, loaded privately in process. Do not log passwords/JWTs or write authenticated browser traces. Screenshots must not retain one-time invitation tokens. Mock generation/embeddings and the restrictive mock-only request header prevent consuming Gemini quota. SQL tests retain their separate guarded local database; no production reset or unrelated cleanup.
