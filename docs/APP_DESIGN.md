# Authenticated application — Phase 9B

Kind: software application. Visitor mode: **Operate**. Audience: small product/engineering teams working with real workspace, project, task and knowledge state. The owner authorizes all authenticated workflows in one run; implementation follows verified internal milestones. This document is application-specific. The entire public landing page and root `design.md` remain frozen at `94db194bf37c582a7525ba0120377f16f3e22c08`.

## Reference research and decisions

Direct local Chromium inspection began with [the gallery](https://shadcndashboard.dev/), [SaaS + AI](https://demos.shadcndashboard.dev/dashboards/saas-ai), [Analytics](https://demos.shadcndashboard.dev/) and [documentation](https://shadcndashboard.dev/docs). Inspected light/dark, desktop/mobile, scrolling, actual Modern navigation, customer/empty tables, Kanban, account-settings forms, side login, boxed registration and the actual forms catalog. Clicked the real header sidebar control at desktop/mobile and the Admin table filter. Recaptured the table after its entrance animations settled. Evidence is ignored under `.local/phase9b/research/`. The source gallery mixes free and commercial offerings; a publicly visible demo is visual research, not permission to copy premium source.

Chosen patterns: SaaS + AI's compact sidebar/header and inset working surface; Modern's restrained operational hierarchy; data-table filtering/pagination; focused boxed authentication; consistent labeled settings fields. Adapt them into one product with actual projects, task state, risk evidence and proposal decisions. Remove unrelated revenue, growth, billing, notifications, model-selection and customer widgets. Do not use the marketing workspace mockup as a dashboard reference.

The free [Next.js source](https://github.com/shadcndashboard/next-shadcn-dashboard) and [React source](https://github.com/shadcndashboard/shadcndashboard) carry MIT licenses, checked directly. Inspected the free Next sidebar, secondary navigation and current dialog implementation. The current dialog uses Base UI. This application uses original scoped CSS with accessible Radix primitives, familiar shadcn component anatomy, one query cache and community React Flow. No template is cloned over the project, no Clerk/database/mock business API is imported, and no paid asset is downloaded. Attribution and package licenses are recorded in the frontend implementation guide.

## Visual foundation

Professional dark default, based on the inspected dark demos. One operational Inter family (already self-hosted), fixed rem scale: 28px page title, 20px panel title, 16px form text/prose and 14px controls/data. Readable metadata never becomes a miniature screenshot. Neutral ground, subtly raised panels, fine separators, an unmistakable selected navigation state and semantic blue/amber/green/red only for actual states. Compact 8px controls, 12px panels, 4/8/12/16/24/32 spacing.

Sidebar around 240px, compact alternative around 72px, 64px header and 24–32px content gutters. Project tabs stay inside the project. Scope all tokens/type/components to the app; portals receive the same token boundary. No Tailwind preflight, root font/token/reset change or marketing edit. Reusable buttons, fields, dialogs, menus, pagination, tables, skeletons, error/empty states and status vocabulary. No ornamental hero, photography, WebGL or page-load choreography in operational screens.

## Workflow and information architecture

- Authentication → verified identity → workspace selection/creation or opaque-token redemption → workspace overview. Workspace switching resets tenant-scoped state.
- Global navigation: Overview, Projects, AI Plan Studio, Knowledge, Team, Activity, Settings. Admin-only planning/activity are permission-sensitive. Account identity/sign-out are always available.
- Projects: details, list, four-state board, dependencies and deterministic risks. Task details/comments are deep-linkable; forms and destructive decisions retain context.
- Plan Studio: brief → stored pending proposal → human review → explicit approve/reject → actual created-resource map. No proposal JSON editor or automatic approval.
- Knowledge: document CRUD/manual indexing → semantic search or exact grounded quotation → authorized current source. Index/provider/insufficient-evidence/stale-source states are visible.
- Team/invitations/activity/settings use only supported API operations. Raw invitation token is displayed once, held only in memory and never put in a URL. Owner deletion requires explicit confirmation; owner transfer/billing/profile fields are not invented.

## Responsiveness and accessibility

Desktop sidebar collapses; mobile uses a named keyboard-operable modal navigation sheet with focus return and Escape. Forms stack, tables expose a readable mobile presentation, boards preserve keyboard status controls and graphs have a linked task/evidence alternative. Graphs keep directed semantics, status text and zoom/pan; large/partial datasets are labeled and paginated. Color is never the sole state cue.

Visible labels, useful input types/autocomplete, 44px touch targets, immediate focus rings, proper landmarks/headings and announced loading/errors/success. No content is hidden by an entrance animation. Reduced motion removes incidental transitions. Check 1440/1280/768/390/360px, 320px stress and zoom/reflow. Test actual role changes and long content, not only populated owner screens.

## Skill application and compatibility

Taste Skill **2.5.1** supplies factual copy, equal content edges, consistent components/spacing, readable forms and browser comparison. Voice: technical and direct; labels name the task and errors explain recovery. The owner's app-specific compatibility boundary overrides its static export, kit replacement, one-section-per-screen, random palette/hero/moment dealers and mandatory company-site choreography/gate assumptions. Those would damage a data-dense authenticated Next application and the approved landing page. No such rewriting script is run. Applicable copy checks and real-browser quality checks will be recorded with their actual outcomes.

Impeccable **4.8.1**: context initialization ran once for the new app layout. Read Operate, workflow shaping and new-work guidance; the owner's comprehensive brief settles task/state/scope, so a new design interview/tournament does not replace their selected Shadcn reference. Relevant typography/layout/distill/clarify/adapt/harden/critique/audit/polish playbooks guide implementation and verification. Read craft-floor immediately before UI edits. Only bounded read-only review agents may inspect UI and evidence; main context implements. No unsafe live auto-apply.

The existing PRODUCT.md/landing design records are historical marketing context, not app visual authority. Preserve root `design.md`; app tokens and final component inventory belong here. Impeccable reports no persisted Persuade build-path preference; that pre-existing metadata drift does not affect this Operate build and is not repaired as a side effect.

## Foundation checkpoint

Before UI implementation, captured the **entire approved landing** and hero at five stable widths, recorded commit/browser/DPR and source SHA-256 manifest. Generated API types directly from the 45-operation OpenAPI contract. Typed client preserves flat pages, cursors, timestamps, errors and request IDs, uses a single verified bearer transport and never automatically retries costly writes. Runtime dependencies are pinned and React19-compatible. No backend schema/route/service changes.

Later checkpoint evidence, rendered refinements and final token values will be recorded from the implemented application, not claimed in advance.
