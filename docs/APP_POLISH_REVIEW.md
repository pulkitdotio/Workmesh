# Phase 9C application polish evidence

Status: verification passed; Git publication is recorded in [PROGRESS.md](PROGRESS.md). Scope is the existing authenticated application only. Baseline is `0c71862fa122a339c947163d76fb4166f3d5223b` on `main`; the approved Modern dark shell, public landing and business backend are preserved. No deployment is authorized.

## Initial critique and correction

Method: independent read-only design assessment A (`polish_critique`) and detector/technical assessment B (`detector_audit`), plus a separate read-only motion assessment (`motion_audit`). A finished before detector findings entered the main synthesis. Main alone changed source. The fresh production browser baseline preceded edits.

| Priority | Screen and observed evidence                                                                                                    | Correction and effect                                                                                                                                     |
| -------- | ------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P2       | Team desktop/mobile: filled red Remove member competes with role management before confirmation.                                | Quiet danger outline at `app.css:196`; filled final confirmation remains explicit.                                                                        |
| P2       | Team mobile: full body-sized UUID wraps directly under the member label without context.                                        | Labeled, selectable User ID in a subordinate 13px role, with the full value preserved; `team.tsx:108`, `:141`.                                            |
| P2       | Settings/board: broad green success toast attracts more attention than the completed work and expires while being read.         | Neutral toast, restrained success icon, hover/focus expiry pause, manual dismissal and safe-area offsets; `providers.tsx:59`, `app.css:831`.              |
| P2       | Tasks mobile: back link, heading/action, metadata, view selection and filters separate related project controls too much.       | Selectively reduced heading, back-link, metadata and view gaps; retained filters, all fields and touch target sizes.                                      |
| P2       | Cross-screen typography: small headings, table labels, metadata and filled statuses compete at similar emphasis.                | Retained Inter; clarified fixed type roles and numeric alignment, softened badge fills and slightly increased supporting-text contrast.                   |
| P2       | Source audit: toolbar/board selects override the 16px input floor on mobile; touch hover and pressed feedback are inconsistent. | 16px compact selects on coarse pointers/narrow screens, capability-gated hover and immediate pressed colors.                                              |
| P2       | Knowledge source audit: pending retrieval is announced, completion has no concise corresponding announcement.                   | Persistent polite status region announces results, source count or no evidence; full evidence remains ordinary navigable content.                         |
| P3       | Overview: loaded project count/list ending and workspace/role footer duplicate the summary and shell.                           | Suppressed only completed overview-preview pagination/context. Partial lists, errors and Load more remain.                                                |
| P2       | Worst-case identity review: `slice(0, 1)` splits emoji and combining sequences in account/workspace marks.                      | Shared grapheme-aware initial; eight regression cases cover whitespace, short names, CJK, combining marks, emoji, joined emoji, flags and empty fallback. |

No initial P0/P1 visual defect was established. Baseline Nielsen scores: status 3, real-world match 3, user control 3, consistency 3, prevention 3, recognition 3, efficiency 2, aesthetic/minimalism 3, recovery 3, help 2: **28/40**. This is an image/source assessment, not a claim of newly exercised screen-reader behavior. Independent technical baseline: **15/20**, with 3/4 for each of accessibility, performance, theming, responsive design and implementation integrity. No invented post-polish whole-app score is assigned.

The familiar shell is appropriate to an operational tool. Dependency evidence, explicit plan decisions and current document citations supply product identity. Navigation is already grouped 4+3; the five project views remain useful navigation alternatives. The two main cognitive-load concerns were identifier interpretation and competing emphasis. Power users benefit from less project preamble; first-time users benefit from labeled IDs and clear confirmation; low-vision/touch users benefit from readable secondary text and input sizes.

## Decisions verified in the representative slice

Compared full-size fresh Overview, Team, project form, login and mobile navigation captures before extending the shared system. Compared the selected local Modern desktop/mobile and boxed-auth reference images under `.local/phase9b/steer/`. Independent follow-up found a refinement, not a redesign, and no concrete visual regression in this slice.

| Role                           | Final treatment                                         |
| ------------------------------ | ------------------------------------------------------- |
| Page heading                   | Inter 26px/600, 1.3 leading, existing −0.025em tracking |
| Auth/dialog heading            | 20px/600; auth size preserved                           |
| Section heading                | 16px/600 with restrained −0.01em tracking               |
| Page description               | 15px with 1.65 leading, bounded measure                 |
| Navigation, controls, rows     | 14px; 500 weight for labels/titles                      |
| Metadata/table headings/badges | 13px; meaningful text never reduced below this floor    |
| Inputs and reading             | 16px; prose remains bounded to 72ch                     |
| Dates, counts and identifiers  | Tabular numerals; locale formatting preserved           |

Automatic optical sizing is explicit; font synthesis is disabled. No new font, font asset or global loading change. Inter already suits the reference and work density, so no alternative font was necessary. Headings balance progressively; meaningful long names still wrap or have existing full-name disclosure.

Canvas, panels, fields and selected navigation remain neutral black/graphite. Ordinary secondary text moves from `#A3A3A3` to `#B0B0B0`; tertiary metadata retains `#A3A3A3`. White/near-white remains the primary action. Task/index/proposal states retain text labels and restrained semantic colors. The muted active-status tint is confined to semantic badges; no blue palette or accent was introduced.

Rounded fallback radii are **6px small labels / 10px controls / 14px panels / 18px dialogs**. Under `@supports (corner-shape: squircle)`, 14/20/26px control/panel/dialog radii maintain comparable optical softness with native continuous corners. No clipping simulation, canvas, shape library or new dependency. Flush full-height drawers remain square at viewport edges; avatars remain circular. Chromium reported support; Firefox reported no support and rendered the rounded fallback. Both were inspected at normal size. The [CSS property reference](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/corner-shape) confirms that support remains limited; the feature is decorative enhancement only.

Spacing remains compact: 24px desktop gutters/panel bodies, 20px phone panel bodies and 16px narrow-phone outer gutters. Page-heading separation is 24px; panel headings use a shared 64px minimum and compact padding. Toolbar padding and related project gaps are tightened selectively. Mobile panel heading actions wrap with descriptions rather than squeezing them. Tables, boards, graph direction and evidence content retain their structure.

## Motion and interaction

| Before                                              | After                                                            | Why                                                   |
| --------------------------------------------------- | ---------------------------------------------------------------- | ----------------------------------------------------- |
| Hover styles apply to touch                         | Hover gated by actual pointer/hover capability                   | Prevent sticky desktop hover treatment after a tap.   |
| Only primary button has deliberate pressed feedback | Immediate pressed surfaces across variants                       | Acknowledge input without movement.                   |
| Scrollable overlays lack containment                | Dialog/menu scroll containment                                   | Bound inner scrolling without changing page gestures. |
| Toast expires during interaction                    | Pause on hover or focus; resume with five seconds after both end | Keep feedback readable and dismissible.               |

Kept explicit 150ms background/border transitions, the transform-only 850ms linear pending spinner, immediate keyboard focus and existing reduced-motion behavior. Menus, overlays, navigation, tabs, tables and data changes remain instant. No decorative motion was removed because none was found; desktop hover behavior was removed from touch contexts. No entrance, scale, bounce, layout animation, blur or motion dependency was introduced. Owner-requested final Emil standards review: **approve, no motion blocker**. Color feedback is a deliberate low-cost exception to a blanket compositor-only rule.

## Skill execution and boundaries

- **Taste 2.5.1:** read installed instructions and applicable system/copy guidance; used consistent edges, one type/shape family, factual operational labels and actual rendered comparison. Its real copy checker inspected **39 safe rendered text captures: 0 FAIL, 6 WARN, 5 INFO**, exit 0. All six warnings are `copy-stat-strip`, on actual task-status counts and supported query/source limits; those operational facts remain. Static export, template copying, random palette/hero dealers, one-section-per-screen rules and marketing motion/gate are incompatible with the owner's explicit app brief and were deliberately not run. No full Taste gate pass is claimed.
- **Impeccable 4.8.1:** context ran once against the app source; read the existing app surface brief once. Operate mode; critique, typeset, layout, distill, clarify, adapt, harden, polish and audit playbooks informed the changes above. Craft-floor read immediately before UI editing. Actual independent CLI detector returned exact `[]`, exit 0; editor hooks also reported no deterministic findings on edited UI. B used fresh public-login browser inspection and full-size app screenshots; no mutable overlay was injected under the read-only boundary. No critique-only server started. Native CUA startup failed, so safe isolated Playwright browsers provided visual evidence. The main loopback server was separate QA infrastructure.
- **Emil:** `emil-design-eng` provided component finish/type/feedback judgment; `improve-animations` and its audit reference were used only by the read-only survey; `review-animations` standards were applied as the owner's explicit read-only review, respecting its disabled automatic invocation. `mobile-native` informed touch/input/scroll review. `break-ui` and its catalog informed the isolated response-fixture toggle and Unicode regression. No claim of a nonexistent animation CLI.
- **Deliberate non-use:** `animate`, `remove-animations`, `animation-performance`, `choreograph`, `gestures`, `apple-design`, `find-animation-opportunities`, `prototype` and `pick-ui-library` had no demonstrated need. No motion jank, missing gesture, new library choice or alternate design world justified them.
- **Vercel:** fetched current [Web Interface Guidelines](https://raw.githubusercontent.com/vercel-labs/web-interface-guidelines/main/command.md), inspected actual auth/app source and checked focus, forms, names, navigation, feedback, motion and reflow. React best-practices checklist applied after TSX changes: hook ordering, timer cleanup, stable callback/ref use, names, semantics and no extra fetching/dependencies.

Questions skipped: the owner's detailed brief already sets priority, palette, scope and authority to implement the complete refinement; the integrated implementation request takes precedence over a standalone critique's interview/stop step.

### Concrete guideline findings

| File/location               | Finding and disposition                                                                                              |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `knowledge-explore.tsx:114` | Added persistent result/no-evidence status announcement; source-review gap, not a screen-reader certification claim. |
| `app.css:739`, `:796`       | Added scroll containment to dialogs and menus.                                                                       |
| `app.css:2095`              | Gated hover by actual capability; immediate focus retained.                                                          |
| `app.css:2164`              | Restored 16px compact selects for touch/narrow layouts.                                                              |
| `providers.tsx:83`          | Notification timeout now pauses during reading/interaction.                                                          |
| `team.tsx:108`, `:141`      | IDs remain complete, selectable and labeled; no color-only identity/state.                                           |

Intentional exceptions: controlled forms retain their existing API submission model; no global theme-color, HTML color-scheme or root overscroll change can cross the landing boundary. Dense 13–14px operational roles remain readable. Existing sentence-case product copy is preserved. No new URL-state, unsaved-navigation or feature flow was introduced for a generic checklist preference.

## Browser, accessibility and stress evidence

All PNGs and fixture artifacts remain ignored under `.local/phase9c/`. Original `.local/phase9b/live-frontend/` screenshots were retained. Fresh baseline and comparison use the same real marked accounts/data before mutation tests.

| Evidence                       | Actual result                                                                                                                                                                              |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Fresh baseline                 | `before-chromium/`: 62 captures, zero page overflow/errors                                                                                                                                 |
| Representative slice           | `slice-chromium/`: 12 captures, no reported axe violation or overflow                                                                                                                      |
| Complete Chrome render review  | `after-chromium/`: 62 captures, 17 route axe audits, zero violations/overflow/page errors                                                                                                  |
| Complete Firefox render review | `after-firefox/`: 62 captures, 17 route axe audits, zero violations/overflow/page errors; rounded fallback exercised                                                                       |
| Widths                         | 1440, 1280, 768, 390, 360, 320 and 720 CSS px reflow; representative states also in actual workflow harness                                                                                |
| Worst-case matrix              | `stress/`: 16 cases at 1440/390/360/320, zero runtime errors/overflow; compact visible selects ≥16px; emoji mark intact                                                                    |
| Stress states                  | Long 120-unit workspace name, CJK/diacritics/emoji titles, missing description/assignee/date, four priorities, empty/one/50-item bounded list, long-name navigation and dialog containment |
| Contrast                       | Supporting text 8.49:1, metadata 7.30:1 on fields/panels; changed semantic badge text pairs 8.82–9.62:1; danger text 11.67:1; field boundary 3.02:1                                        |

Reviewed auth/signup/confirmation/recovery, onboarding, sidebar/header/collapse/switcher/account/mobile drawer, overview/projects/project details, tasks/discussion/board, dependencies/risks, plan composition/history/review/receipt, documents/editor/index state/search/answer/source/no-evidence, team/invitations/activity/settings/account. Shared primitives propagate the same type, geometry and state system. Functional screenshot states and fault recovery also come from the real workflow verifier.

The worst-case data enters only an isolated browser's intercepted display responses. The QA-only Demo data / Worst case / Empty / One toggle exists in that test tab, never in application source or production output. No synthetic value is written by this stress harness. It is distinct from real authenticated workflow evidence. There is no unpaginated 1,000-item surface to stress; the actual API/list bounds are preserved.

Representative paths: `before-chromium/overview-1440.png` versus `after-chromium/overview-1440.png`; corresponding `team-1440.png`, `team-390.png`, `tasks-390.png`, `project-dialog-1440.png`, `danger-confirmation-1440.png`, `navigation-390.png`; Firefox equivalents show fallback geometry. Full-state evidence is under `live-frontend/`.

## Functional gates and protected scope

- `npm.cmd run lint`, `typecheck`, `test`, `build`, `api:check`: pass; **537 offline tests /32 files**, including eight new Unicode cases.
- `npm.cmd run test:integration:local`: **238 actual isolated PostgreSQL/pgvector cases /8 files pass**; cluster stopped. No migration or live schema operation.
- `npm.cmd run test:landing`: **21 pass**. Existing hero, settled hover, mobile disclosure and entire-page RGBA comparisons report **zero changed pixels at all five original widths**. No assertion or golden refreshed.
- `npm.cmd run test:frontend`: **10 pass**, including five zero-pixel app-to-home transitions and accessible auth/recovery behavior.
- `npm.cmd audit`: **zero vulnerabilities**; no dependency/lockfile change.
- `npm.cmd run format:check`: pass. Installed redacted Gitleaks 8.30.1 history scan: **zero leaks**; staged scans run before each commit.
- Complete `frontend:verify-live -- --apply`: **PASS, 32 recorded checks, zero page errors**. Uses actual Supabase sign-in and browser→API→database, mock-only guard, stable fixture references and no auth traces/storageState. Includes exact knowledge completion/no-evidence announcements, hover/focus pause/resume, roles/tenant denial, task/graph/approval/source lifecycles, network recovery, natural expired-token rejection, no replay and logout. Existing terminal/redeemed fixtures are explicitly reused rather than misreported as new actions; the first attempt did exercise fresh proposal approval/rejection before the harness issue.

The first pixel run used installed Chrome rather than Phase 9B's recorded headless Chromium, producing SVG raster differences despite unchanged sources. The exact recorded `chromium_headless_shell-1248` executable restored all original zero-pixel comparisons. Installed Chrome is used for additional UI review; original-golden regression uses the matching renderer. No landing source, CSS, assets, fonts, root layout or approved root `design.md` changed.

A first workflow attempt revealed QA output-directory coupling to fixture identity and duplicate-title selectors. Fixed stable fixture storage separately from configurable screenshot output; tightened source verification to the exact relative document link. Removed only the duplicate marked synthetic document and approval project created by that attempt after checking workspace/creator/content and exact resource maps. Newly exercised proposal decisions remain truthful audit history; no unrelated sample data or existing resources were purged. Subsequent failed exact-link assertion was an absolute-versus-relative URL error in the test selector, corrected without weakening the intended-document assertion.

## Limits and deliberate exclusions

This is Chromium/Firefox viewport and synthesized-input verification, not physical iOS/Android/Safari, real software-keyboard, notched-device or screen-reader certification. The 720px/DPR check is equivalent reflow, not native browser zoom. No new Lighthouse score, load benchmark or hardware-motion performance claim. Headings/labels remain the approved operational vocabulary; no unsupported profile/name field, new business feature, backend/API/auth/tenant/approval/graph/RAG change, live Gemini call, paid service, global font change or deployment. The next step is owner visual review; deployment requires a separate request.
