# Landing middle refinement

Owner request: the supplied “Landing Page Design Refinement & Anti-AI-Slop Audit,” with full-page, Dependencies and Knowledge screenshots. Scope is only between the protected hero/header and footer/transition. The current request supersedes stale frozen-middle and dark-footer language in historical design context. Root design.md, global CSS, fonts, assets and protected components are not rewritten.

## Research applied

- [NN/G: Good Visual Design](https://www.nngroup.com/articles/good-visual-design/): related content needs a shared grid and a coherent typographic system. Apply this to the graph/evidence and source/answer boundaries rather than hiding their spill.
- [NN/G: Visual Design Principles](https://www.nngroup.com/articles/principles-visual-design/): use relative scale, balance and proximity to guide attention. Give each capability a distinct hierarchy; keep the evidence adjacent to its cause.
- [web.dev: Responsive Design Basics](https://web.dev/articles/responsive-web-design-basics): let content determine reflow. Shared panes become meaningful stacks; never shrink desktop columns until the UI is illegible.
- [SlopFix checklist](https://slopfix.getbags.app/checklist): repeated scaffolding and unsupported copy are diagnostics, not proof of AI authorship or universal bans. Remove the actual five repeated descriptions and redundant containers; retain justified product structure.
- [Morphic’s 17-homepage evaluation](https://www.getmorphic.com/resources/ai-creative-intelligence/why-ai-generated-websites-look-the-same/): surface variation can hide structural convergence. This is one studio’s bounded experiment, not a universal claim. Vary what each section demonstrates, not its decorative treatment.
- [Butterick: Headings](https://practicaltypography.com/headings.html): fewer structural levels and subtler emphasis reduce typographic escalation. Use compact chapter titles where the product already tells the story.
- [Linear](https://linear.app/) provides a secondary example of software mechanics carrying the page. HeroUI remains the primary visual authority; no Linear asset, copy or source is reused.

## HeroUI evidence and provenance

Fresh real Chromium inspection at 1440/768/390, with its dark color scheme and promotional popup dismissed through the real control. Raw computed styles and full-page captures: `.local/landing-refinement/reference/`. Native browser tooling failed its Windows sandbox startup; Playwright Chromium was the necessary fallback.

- Display face is `heroSans`, generally 48px/500 with -0.72px tracking for desktop chapter headings, and 32px/36px on phone. The live page also uses smaller 30–34px mobile chapter roles and a 40px closing role. UI/body uses Inter 400/500, generally 14–16px; product headings 20px/600 appear within examples. This is a role hierarchy, not a blanket H2 style.
- Content edges are 144/1296 at 1440px, a 1152px wrap; phone content has 20px gutters. Keep those measured edges and the reference’s calm dividers, clear view labels and readable product panes.
- Specific patterns: Products’ dominant preview with narrower related proof; Open Source’s continuous product surface; Pro Templates’ centered statement versus product UI hierarchy; AI Tooling’s open composition; HeroSpace’s controlled blue frame. Adapt their framing and pacing without copying the repetitive introduction pattern the owner rejected.
- Public source inspected on `heroui-inc/heroui` branch `v3`: `apps/docs/src/app/[lang]/(home)/page.tsx` explicitly states the marketing root lives in a separate website and redirects this app to docs. The public docs homepage is **not** the live marketing implementation.
- Consulted `packages/styles/components/card.css` (surface steps, transparent variant, 14px medium titles), `typography.css` (reading hierarchy) and repository `LICENSE` (Apache 2.0). No HeroUI source or font/media file is copied into the shipping code; these layouts are independently authored. [Repository](https://github.com/heroui-inc/heroui), [docs root source](https://github.com/heroui-inc/heroui/blob/v3/apps/docs/src/app/%5Blang%5D/%28home%29/page.tsx), [card source](https://github.com/heroui-inc/heroui/blob/v3/packages/styles/components/card.css).

## Direction and initial critique

Kind: software; Persuade surface for small engineering/product teams. Main action: Start a workspace.

- Product: review proposed plans, execute assigned tasks, trace prerequisites and verify document evidence.
- Character: exact, composed, accountable.
- World: project records, handoffs, review decisions and source passages.
- Moment: one controlled blue product frame; all operational panes remain neutral.
- Signature: Backend API → Frontend Integration → QA → Launch, consistently reused as evidence rather than decorative copy.

Voice: technical-dry; factual product nouns, short headings, no invented proof or humorous slogans. Let UI state carry the explanation. No new introductory prose replacing the five removed paragraphs. No new font, asset, library, motion scene or global kit is justified.

Impeccable Method: dual-agent (A: `/root/design_assessment`; B: `/root/mechanical_assessment`). A completed before B findings entered the parent synthesis. Independent A report and captures are under `.local/landing-refinement/critique-a/`; B evidence under `critique-b/`.

Initial A: product-specific evidence within interchangeable SaaS scaffolding. Nielsen 19/28; seven applicable Persuade heuristics, not a score for app/backend behavior. Visibility 3, real-world match 3, control 3, consistency 3, error prevention 3, recognition 2, minimalism 2; efficiency, error recovery and help n/a. Five extraneous-load failures under the skill’s checklist. Strengths: truthful examples and working citation/focus. First-time and mobile readers need less repetition; tablet readers need evidence that stays visible.

| Priority      | Before                                                                                | Required result                                                                                |
| ------------- | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| P1 geometry   | Inspector starts 68px below graph and extends beyond stage; tablet uses -24px overlap | One shared frame and toolbar; wide graph plus aligned inspector, content-driven height         |
| P1 provenance | Answer overlaps source frame by 192px desktop/212px tablet                            | Genuine 62/38 split, common top/bottom edges, answer first on phone                            |
| P1 hierarchy  | Four 48px/500 two-line heading/right-prose grids, 160px intervals                     | Distinct editorial roles, no forced marketing breaks, purposeful intervals                     |
| P2 proof      | 165px companion previews with 12–14px substantive text                                | One readable opening project; no squeezed decorative miniatures                                |
| P2 ending     | Same workspace is enlarged a second time                                              | Assigned task and discussion demonstrate shared execution, followed by a deliberate invitation |

Questions skipped: the owner already fixed priorities, scope, reference and preferred split-view direction, and explicitly requested implementation without another proposal. This current authorization overrides the critique playbook’s standalone interview step.

## Skill application and implementation record

Impeccable B: source detector all/type/layout each returned `[]` (exit 0). The real browser overlay found 4 nested-card groups at desktop, 6 at tablet and 7 at phone. These are diagnostics; the source detector did not catch the visible geometry or repetitive composition. Quotation stragglers, desktop DOM/visual-order mismatch and 23–44px phone caption misalignment were confirmed separately. Overlay helper stopped with `--keep-inject`, port 8400 closed; temporary browsers/scripts cleaned up. No shipping source injection.

Planned Unslop passes, in order, applied as one source rewrite because most of the middle scaffolding changes: spacing → neutral color roles/one product frame → purposeful 16px icons → factual copy/removal → role-specific type → structural layout → restrained details → readable product proof → interaction-only feedback. Unslop methodology by Damir Sokolovsky ([@heydamir](https://x.com/heydamir)), CC BY 4.0.

| Emil review: Before                | After                                                                   | Why                                                   |
| ---------------------------------- | ----------------------------------------------------------------------- | ----------------------------------------------------- |
| Detached, static overlay panels    | In-flow shared panes; no new entrance or scroll animation               | Evidence needs spatial stability and immediate access |
| Existing short link feedback       | Retained 150ms color feedback; pointer-only press feedback on real CTAs | Confirm interaction without moving reading content    |
| Existing immediate focus scrolling | Preserved scoped focus behavior and visible outlines                    | Keyboard actions should not wait for decoration       |

Taste is armed with its real `gate.mjs --start` for the local software page. Its global starter, random hero/palette dealer, mandatory loops, static export and shared font reset conflict with the pinned existing app/hero and the owner's no-decoration brief, so they are not transplanted. Applicable composition, equal-edge, copy, readability and finish checks remain active. Actual checker/gate results follow after implementation.

The source rewrite applies the planned passes across the complete middle:

- **Spacing/layout:** one 1152px measured wrap, content-driven panes, 128/112/96/128px desktop chapter intervals and tighter phone intervals. Planning and the final discussion put compact editorial content beside the product; Dependencies and Knowledge use compact titles over integrated reading surfaces. No marketing H2 contains a forced line break.
- **Color/icons/details:** one neutral ramp, three text roles, semantic overdue amber, one blue opening frame, purposeful 16px Phosphor icons and fewer nested containers. No floating evidence, glow, box-shadow, loop or decorative entrance remains. Selected-row initials retain their badge contrast.
- **Copy/type:** all five specified descriptions are removed without paraphrase replacements. Heading roles are 48/500, 40/400, 36/500, 36/400 and 32/400 on desktop. Product titles are 20–24px, reading text 16px, UI 14–16px, true metadata 13px. Instrument Sans remains scoped; protected fonts are untouched. One synthetic disclosure identifies the shared example.
- **Visuals:** the opening shows all four tasks, with status/owner/due dates; the ending shows the task discussion rather than repeating a full workspace. Risk evidence remains visible at tablet and phone. Knowledge is 62/38 at wide widths, answer then source below 980px; exact quotation and working citation remain.
- **Motion:** no added animation. Real CTAs have restrained pointer feedback; keyboard focus scrolls immediately; reduced-motion users receive a still, visible state.

Second independent A critique inspected 20 after-section captures and the whole page. All five initial priorities were resolved or materially resolved; score 22/28 with the same applicability, a qualitative review rather than a detector/quality benchmark. Its three refinements were all applied: distinct opening headline, selected-avatar contrast, and removal of the redundant overdue-note band. The final source scans all/type/layout each returned `[]`; empty detector output is not used as proof of visual quality.

Final middle tests assert shared top/bottom boundaries and containment, the 60–65% source proportion, natural mobile stacking, all four task names/three affected records, exact quotation/citation/focus, text-range containment and removal of the five specified paragraphs.

## Final verification

- `npm run lint`, `npm run typecheck`, `npm run build`: pass on final source. Scoped Prettier and `git diff --check`: pass.
- `npm test`: 543 offline tests in 33 files pass. `npm run api:check`: all 45 implemented operations/28 paths exactly covered, no network service required.
- `npm run test:landing`: **49/49 pass** on the production build, including nine viewport/reflow axe checks with zero violations; geometry, real anchors, keyboard navigation, reduced motion, no unexpected API/network requests or runtime errors.
- `npm run test:frontend -- landing-transition.spec.ts`: **5/5 pass** in sequence after the landing suite. No rerun needed for this final build.
- Header/hero/footer/transition/font/global/asset preservation: all 15 pre-edit protected source hashes match. Existing original-control hero and normalized footer/transition screenshots compare exactly with their unchanged assertions. Historical controls and the original manifest remain intact; established raster-lifecycle baseline overrides are documented in [the previous verification](HEROUI_MIDDLE_VERIFICATION.md).
- Nine final widths: **1672, 1440, 1280, 1024, 768, 390, 360, 320 and 720px**; the last is a 200% reflow-equivalent viewport. In addition, **genuine browser tab zoom 2.0** passed using Chromium’s documented `tabs.setZoom` API in an isolated temporary extension/profile: outer width 1440, inner width 1422 → 711, devicePixelRatio 1 → 2. No page overflow, both interfaces inside the viewport, working citation and visible source focus. Evidence: `.local/landing-refinement/zoom-200.json`, `zoom-200.png`.
- Final B browser overlay: meaningful nesting advisories fall to 3 desktop / 2 tablet / 2 phone groups. These are product panes/task records, not repeated marketing feature cards. No stragglers, overflow, page errors or failed requests. Mobile AX retains the table, four unignored column headers and sixteen cells; selected-avatar text contrast is 11.28:1. Actual axe coverage is reported separately above. Helper port 8400 is closed; temporary browsers/scripts are cleaned up.
- Final full-page and five-section captures at every requested size are in `.local/landing-refinement/final/`, with `measurements.json`. Before/after evidence remains separate. Three implementation render rounds; independent detector and zoom captures are verification evidence. Matched section-content heights fall from 4988px to 3417px at desktop and 8074px to 5722px at 390px, excluding inter-section margins; these are geometry measurements, not performance claims.

### Taste findings retained honestly

The real full `consistency.mjs` run reports 181 FAIL / 33 WARN across its detailed passes. The real final `gate.mjs` reports **`GATE: FAIL 58 (round 1 of 3)`**, 20 WARN, after consolidating repeated findings. It is **not** reported as a pass. Exact JSON/text, selectors and source messages are archived as `.local/landing-refinement/taste-consistency.json`, `taste-consistency.txt`, `taste-gate.json` and `taste-gate.txt`. No kit file, production markup, detector behavior or blanket waiver was changed to improve its score.

The owner's explicit instruction to treat checklists as diagnostics, with varied typography and exact protected boundaries, overrides incompatible kit house rules. Repeating identical gate runs would not resolve these conflicts:

| Gate categories                                                                                   | Why retained / independent check                                                                                                                                                                                                                    |
| ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| nav, buttons, hero-screen/enter, copy-headline/fact, brand link, footer CTA/empty area/right-edge | Demand changes to the frozen header, hero, footer or transition. These sources and pixels pass regression guards. The transition intentionally has no button; the real closing action precedes it.                                                  |
| section-height/air, one-section/heading, container/edges/row-lines, section-gaps                  | Assume kit `.wrap` markup, direct child sections and fixed one/two-screen tiles. The protected wrapper stays; real sections use measured equal edges and content-driven responsive height.                                                          |
| heading-scale, copy-headings                                                                      | Ask for one H2 scale and category-keyword headings. The owner explicitly rejects one repeated H2 style; project, task, evidence and document titles are factual.                                                                                    |
| no-visual, text-only, caption                                                                     | Do not recognize these semantic product interfaces as kit mocks, and classify essential human-approval reassurance as a caption to remove. Rendered task/graph/document/discussion evidence and approval truth remain.                              |
| split-pair, off-grid, flush                                                                       | Compare text starts/marker indentation and transparent section boxes rather than pane edges. Grid boundaries, text containment, shared top/bottom edges and natural stacks pass at all nine widths. No panel uses clipping to conceal misalignment. |
| focus-ring, moment-none                                                                           | Global scan does not model actual `:focus-visible`/source target outlines; keyboard/citation checks pass. A dealt decorative scene contradicts the requested restraint.                                                                             |

The full checker reports collision, viewport overflow, text overlap, contrast, body size, reduced motion and script-off visible content **PASS**. Cut-text and tap-size warnings point only to the frozen hero actions/brand. `copy-lint.mjs` on rendered final content: **0 FAIL, 1 WARN** for numbered workflow/task/affected-work sequences; retain them because order is meaningful, not a fabricated statistics strip. No invented proof, assumptions, contacts, photographic stand-ins or image prompt.

`perf.mjs` was also genuinely run at desktop and phone: **1 FAIL, 7 WARN**, retained in `.local/landing-refinement/taste-perf.txt`. The failure counts Next’s generated `instrument Fallback` as a fourth family at phone size; there are three real self-hosted font files/families, including the frozen hero/footer faces, and no added font. Warnings include existing shared JS/font bytes and an SVG mountain’s “upscale” classification. Measured transfer 415.5KiB, CSS 8.8KiB, zero broken requests, WebGL contexts, long tasks or blocking time, and layout shift 0.000 across the checker’s three CPU-relative runs. These are local-tool measurements, not field performance guarantees. No protected asset or font configuration was changed to satisfy the kit.

Impeccable’s actual context, surface-brief, baseline/final detector, live overlay and critique-storage helpers ran. Snapshot `2026-11-17T13-13-27Z__app-page-tsx.md` was retrieved with `latest` and closed with `close` after its five priorities were addressed. The historical root design authority was read and preserved; no context repair or global kit transplant was performed.

## Files and delivery

- `src/components/landing/features.tsx`: integrated dependency/provenance interfaces, open planning and task-discussion ending.
- `src/components/landing/product-preview.tsx`, `product-scenes.tsx`: one legible full task project, selected details and useful section links.
- `src/components/landing/dark.css`: replaced obsolete layered/scaffold rules with scoped type, surfaces, spacing and responsive structure.
- `src/tests/browser/landing-middle.spec.ts`, `landing.spec.ts`: geometry/traceability/accessibility expectations and updated middle copy.
- `docs/LANDING_REFINEMENT.md`, `docs/PROGRESS.md`: research, critiques, actual skill results, delivery evidence and limits.

No dependency, global font/style/asset change, migration, backend/auth/database/infrastructure edit, live AI call, paid service, push or deployment. `.env.local` remains ignored, untracked and untouched. Owner's pre-existing `next.config.ts` and pnpm files remain excluded. Local preview: `http://127.0.0.1:3000`. Physical devices, non-Chromium engines and exhaustive screen-reader operation remain untested. Native browser startup failed; real Chromium succeeded. Next scope is owner visual review or a specific refinement; publication requires separate instruction.
