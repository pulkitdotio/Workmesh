# Authenticated application — Phase 9C

Kind: software application. Mode: **Operate**. Small product and engineering teams work with real projects, tasks, dependency evidence, human plan decisions and source-grounded knowledge. Phase 9B completed these workflows; Phase 9C refines only their existing presentation and interaction details. The entire public landing page and root `design.md` remain frozen at `94db194bf37c582a7525ba0120377f16f3e22c08`. [Phase 9C critique, decisions, skills and verification](APP_POLISH_REVIEW.md) records the current polish evidence; the Phase 9B research below remains historical provenance.

## Visual authority and research

**Modern dark from Shadcn Dashboard is the primary visual authority**, with the same shell family as SaaS + AI and its boxed authentication composition. Direct Chromium research covered the [gallery](https://shadcndashboard.dev/), [SaaS + AI](https://demos.shadcndashboard.dev/dashboards/saas-ai), [Modern](https://demos.shadcndashboard.dev/dashboards/modern), Analytics, tables, Kanban, account settings, forms catalog and authentication at desktop/mobile sizes. Interacted with real dark-theme, desktop collapse, mobile drawer and table-filter controls. Repeated browser inspection after the owner's design correction. Actual demo measurements: 256px expanded sidebar, about 56px header, 14px navigation and neutral, near-zero-chroma dark surfaces. Reference captures are ignored under `.local/phase9b/research/` and `.local/phase9b/steer/`.

Inspected the free [Next.js source](https://github.com/shadcndashboard/next-shadcn-dashboard) and [React source](https://github.com/shadcndashboard/shadcndashboard), including MIT licenses, sidebar, navigation and dialog anatomy. Revisited Next source at `91deb10215bc6b567d881c608a9ad794e894994f`; its dark background/card/text tokens have zero chroma. Its current dialog uses Base UI. This app uses original scoped CSS and accessible Radix primitives, not a template clone. Commercial demos are visual research, not permission to copy premium source. Attribution is in `THIRD_PARTY_NOTICES.md`.

Adapt the shell, density, grouping and table/form patterns into one coherent product. Use actual authorized projects and task/risk state. Do not import revenue, growth, billing, notifications, unsupported identity providers, model pickers or the landing dashboard illustration.

## Corrected visual system

The owner rejected the first app iteration's blue-gray palette and sparse generic composition. Every ordinary background, border, hover, selected state, skeleton, field, avatar, navigation and text color now uses **equal RGB channels**. No general blue accent, tinted secondary text or lavender selection. Color is reserved for meaningful task/index/proposal/error states.

| Role                               | Value                                       |
| ---------------------------------- | ------------------------------------------- |
| Main work surface                  | `#0A0A0A`                                   |
| Sidebar / fields / dialogs         | `#141414`                                   |
| Panels                             | `#121212`                                   |
| Raised / hover surface             | `#1C1C1C` / `#202020`                       |
| Separators / stronger boundaries   | `#262626` / `#404040`                       |
| Form boundary                      | `#626262`, stronger than passive separators |
| Primary / secondary text           | `#FAFAFA` / `#B0B0B0`; metadata `#A3A3A3`   |
| Primary button / active navigation | `#E5E5E5` with `#171717` text               |
| Focus / caret / selection          | Neutral silver, immediate 2px outline       |

Use existing self-hosted Inter only. Fixed operational role scale: 26px/600 page heading; 20px/600 auth/dialog heading; 16px/600 panel heading; 16px input/prose; 15px page descriptions; 14px navigation, controls and rows; 13px metadata, table headers and badges. Body measure at most 72ch. Tabular numerals for dates/counts/identifiers. Automatic optical sizing and no synthetic weights; no global font/loading change. Compact spacing stays on the existing four-unit rhythm. Rounded fallback radii: 6px labels, 10px controls, 14px panels and 18px dialogs; native squircle support progressively uses optically comparable 14/20/26px control/panel/dialog corners. Full-height drawers remain flush at viewport edges.

Primary actions remain neutral. Danger entry controls use a restrained outline; final destructive confirmation retains a filled danger surface. Semantic badges are quieter but keep meaningful labels. Success notices use neutral graphite with a restrained check icon, pause expiry during hover/focus, and remain manually dismissible. Touch/narrow selects retain 16px input text; hover is capability-gated and pressed feedback is immediate. No new decorative motion.

Desktop shell: 256px sidebar, 76px collapsed, 56px header and 24px content gutters. Compact workspace identity/role switcher, grouped destinations, light active navigation, footer account menu. One switcher menu supplies the all-workspaces path; remove repeated role/helper blocks. Breadcrumb divides from the sidebar control. At mobile sizes, a 280px named modal drawer keeps the same hierarchy, with one title/close row, switcher, grouped links and account area. Preserve keyboard focus return and Escape.

Login uses a 440px neutral black box against graphite, centered mark/title/intro, coherent labels, 16px input text, clear neutral field boundaries and one actual email/password submit action. Preserve password visibility and real auth errors. Do not add unsupported OAuth, SSO or password reset.

Overview starts with useful real work. Zero projects gets a deliberate empty state and a genuine role-aware Create Project action. Populated state shows bounded project status summaries, project entry rows and recent work. Loaded counts are labeled and partial lists are explicit. Workspace creation metadata does not occupy a large dashboard panel. Skeletons appear only during actual loading, and settled screenshots wait for actual content rather than a vanished status that never appeared.

All tokens, resets, type and components are scoped to `.aw-scope`; portals get that boundary too. No global font, marketing CSS, root layout, landing source or artwork changes. No Tailwind preflight. Motion is limited to useful state feedback, with reduced-motion alternatives.

## Workflow and components

- Auth → verified identity → workspace create/select or opaque-token redemption → overview. Switching clears outgoing tenant cache and transient state.
- Global destinations: Overview, Projects, AI Plan Studio, Knowledge, Team, Activity, Settings. Role-sensitive actions are server-authorized. Add navigation only with working screens.
- Projects: details, tasks/list/board, dependencies, deterministic risks and explicit health summary. Deep-linked task detail/comments. No invented ordering or analytics.
- Plan Studio: brief → stored pending proposal → read-only review → explicit human approve/reject → actual resource map. No automatic generation/retry/approval or JSON editing.
- Knowledge: plain text/Markdown CRUD, versioned manual indexing, search and exact cited Q&A. Current authorized source is checked before presenting old evidence. No fabricated excerpts or upload support.
- Team/invitations/activity/settings map only to supported APIs. Invitation token is displayed once in memory, never a URL. Owner deletion requires explicit confirmation. No owner transfer, billing or invented profile editing.
- Shared primitives: buttons, labeled fields, named dialogs/drawers, menus, panels, tables/mobile lists, pagination, skeletons, empty/error/permission states and textual semantic badges.

## Accessibility and verification

Visible labels, useful input types/autocomplete, 44px touch targets, immediate focus rings, semantic landmarks/headings and announced state feedback. Graphs include directed edges and a linked task/evidence alternative; large/partial datasets are labeled. Forms stack, tables adapt, tabs remain scrollable and boards retain keyboard status changes. Color never carries meaning alone.

Inspect 1440/1280/768/390/360px, 320px stress, zoom/reflow, keyboard and reduced motion. Chromium viewport/touch emulation is not physical iOS/Android proof; report that distinction. Test actual authorization, role changes, expired sessions, conflicts, long content, empty/error states and pagination. No traces/storage-state files containing credentials. Entire landing screenshots must retain zero pixel changes at all five baseline widths.

## Skills and review

Voice card: plain operational language; headings name the work, controls use a verb and object, and evidence/provider/status wording states what actually happened. No promotional claims, fake proof or invented metrics. Inter and the existing icon family carry the interface; no generated bitmap or marketing choreography is needed.

Taste Skill **2.5.1** informs factual copy, equal edges, consistent components/spacing, readable forms and rendered comparison. Owner's explicit app compatibility boundary overrides static export, kit replacement, one-section-per-screen, random palette/hero/moment dealers and marketing choreography/gate assumptions. Those would break this authenticated Next app. No incompatible rewriting script is run, and no unsupported full Taste gate pass is claimed.

Impeccable **4.8.1** context ran once for the app layout. Operate, shaping/new-work, typeset, layout, distill, adapt, harden, critique, audit and polish guide work; craft-floor is read before UI edits. Owner-pinned references settle the visual world. Only bounded read-only reviewers are delegated; main implements. A dual-agent correction critique scored the previous foundation **25/40**, with five priorities: palette, actionable overview, duplicate navigation, auth composition and settled evidence. Deterministic source scan returned **0 findings**; it did not establish visual quality. Main consolidated findings and corrected the system. User's steer explicitly supplies priorities and authorizes immediate fixes, so no new approval interview interrupts implementation.

Historical PRODUCT/landing records are not app visual authority. Root `design.md` and marketing Impeccable sidecar remain untouched. Existing missing Persuade build-path metadata is unrelated drift and is not repaired as a side effect. App record lives here and in `.impeccable/surfaces/app-app-app-layout-tsx.md`.

## Evidence checkpoints

Final independent review used two isolated read-only agents. Both directly inspected the gallery, Modern, SaaS + AI, boxed auth and public source repository, then current safe app screenshots/source. Assessment A finished before B released its detector findings. Nielsen score **28/40**, up from 25/40; technical audit **15/20**, source detector exact`[]`/exit 0. These scores describe that checkpoint, not an invented post-polish rescore. No visual P0/P1 was established. No overlay or critique-only server was started under the read-only boundary.

Run notes: slug `app-app-app-layout-tsx`; no critique ignore file; independent A/B scopes and source scan recorded; direct public browser/reference evidence used fresh isolated contexts, with safe PNGs for authenticated review. Native browser/Node initialization failed, so reviewers used read-only in-memory Playwright fallback. All reviewer browsers closed. No overlay/server cleanup was required. Snapshot write/trend succeeded (25→28/40), both processed snapshots were closed through the helper, and the temporary body was removed. Main's ordinary loopback preview is separate from critique tooling.

Main resolved all five consolidated priorities: mobile project views now have a labeled selector; valid long project names have a three-line presentation with full-name disclosure; plan decisions follow task/dependency/milestone evidence; failed reads use loading recovery rather than uncertain-write copy; mobile auth has one 20px/16px-gutter rule and 44px account links. Task details also resolve available authorized display names and verified self, with paged stable fallbacks. Both reviewers checked the fixes: A returned **ship this refinement batch**, B confirmed its three P2s resolved. No new whole-surface score was assigned. Repeated literal neutral colors remain a minor maintenance opportunity, without a current visual inconsistency.

Graph touch is intentional: scroll the page by default, explicitly enable 2D panning, then return to page scrolling. Mouse pan/zoom/fit, actual synthesized Chromium touch and linked task/list alternatives were exercised. The complete app uses all seven destinations and the same neutral surface/type/spacing family. No imagery or marketing-style motion is needed.

Taste's actual copy checker inspected **48 rendered text captures**: **0 FAIL, 8 WARN**, with informational triads. Warnings classify real per-status task counts and selectable source limits(1/3/5 or 5/10/20) as marketing stat strips; these remain because they communicate actual work and supported bounds. Document triads are literal synthetic source content; plan/deletion triads enumerate actual resources. No checker was edited or full marketing-gate pass claimed. Hook suppression after repeated file edits was supplemented by the explicit independent audit, real axe checks and rendered follow-up. Context was not rerun.

Foundation: five-width entire-landing/hero baseline plus source SHA-256 manifest; generated DTOs from the 45-operation contract; pinned compatible MIT dependencies; no backend changes. Correction: fresh reference captures, real-session settled dashboard/mobile drawer/login captures under `.local/phase9b/auth/`, public auth browser checks and accessibility reports. Final workflow, screenshot and regression evidence is recorded only after execution in `docs/PROGRESS.md` and `docs/FRONTEND_IMPLEMENTATION.md`.
