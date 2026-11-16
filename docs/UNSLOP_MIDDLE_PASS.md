# Unslop correction pass

Owner request: “use them properly” after the HeroUI middle rebuild. This pass uses the actual installed `C:/Users/pulki/.codex/skills/unslop/SKILL.md`, its `references/signs.md`, `tokens.md`, `visuals.md` and `refs.md`. The finished hero/dashboard examples were viewed. Unslop is a nine-pass design workflow; no fictitious `unslop` CLI or detector score is claimed.

Methodology credit: Unslop by Damir Sokolovsky ([@heydamir](https://x.com/heydamir)), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). No reference image or example code is shipped.

## Scope and direction, before edits

The owner already selected HeroUI compositions and requested implementation. Proceed within that established direction without a second design approval. The header, mountain hero, footer transition, seascape footer, global styling, application, backend and credentials remain protected. No push or deployment.

- **Product:** reviewable plans and connected project work for small product/engineering teams.
- **Character:** exact, composed, accountable.
- **World:** task chains, proposal reviews and source documents.
- **Moments:** retain color in two reference-backed product frames; neutral operational chrome elsewhere.
- **Signature:** Backend API → Frontend Integration → QA → Launch across proposal, work, risk and source.

This needs all nine passes inside the selected compositions. The earlier checklist pass did not sufficiently address the visible defects below. It is not evidence that these defects were fixed previously.

Classification: substantial craft drift across color, type, icons, copy and the compact product layout. Run all nine passes while retaining the owner's selected composition and product story.

## Initial rendered audit

Fresh production Chromium captures at 1440/1280/768/390/360/320 are saved under `.local/unslop-middle/before/`; computed measurements are in `audit.json`. Batched render round 1 of at most 3.

| Signs checklist group | Observed finding and location                                                                                                        | Action                                                                                                                        |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| Surfaces/color        | 24 computed text colors, many almost-identical lavender/gray values across `.mm-plan-*`, `.mm-risk-*`, `.mm-answer-*` and app chrome | Three neutral text roles, inverse CTA text and meaningful overdue color                                                       |
| Surfaces/color        | Every showcase companion, planning stage and graph display has separate purple/blue framing                                          | Keep two pinned reference moments; quiet the remaining surfaces                                                               |
| Type                  | 12 text sizes at desktop, 14 on phone, including 10/11px miniature UI; inconsistent pane titles and metadata                         | Consolidate role sizes and raise tiny text                                                                                    |
| Icons                 | Existing Phosphor family is consistent, but 12/13/14/15/16/18px icons and redundant summary icons drift                              | Use 16px UI icons; remove decorative duplication                                                                              |
| Spacing               | Metadata/card/footer padding varies; card bottoms do not align and narrow fragments are cramped                                      | Establish 4-unit spacing and aligned rows/bottom metadata                                                                     |
| Copy                  | Generic phrases, redundant mini-preview slogans, long repeated demo captions and padded workflow ordinals                            | Short factual labels, one sequence format and concise synthetic disclosure                                                    |
| Components            | The compact board depicts an entire project inside a 460px frame; QA and Launch are clipped at 1440, 1280 and 768                    | Show one explicit two-task prerequisite moment; disclose partial preview, retain all four tasks in the full project and graph |
| Landing hierarchy     | Every headline repeats white lead + gray continuation; copy lengths feel interchangeable                                             | Keep selective emphasis for the two lead stories; make dependency/document/team headings read as complete statements          |
| Layout                | Narrow side panels contain full mini-app detail; phone board repeats a tall desktop-derived view                                     | Reduce each preview to one meaningful product fact; preserve reading and focus order                                          |
| Details               | Operational surfaces/radii/shadows have small inconsistencies; source answer is lavender-tinted                                      | Match neutral app material, radius hierarchy and restrained depth                                                             |
| Visuals               | Product views are original, but too much repeated chrome competes with the content                                                   | Show the task relationship, proposal boundary and exact citation at a readable scale                                          |
| Motion                | No loops or blanket reveals; link easing differs by property and hover moves even under reduced motion                               | One curve, useful feedback only, fully still reduced-motion state                                                             |
| Truth                 | No fake social proof, metrics, customer names, native apps, integrations or autonomous mutation found                                | Preserve all claim and synthetic-data boundaries                                                                              |
| RTL                   | English-only marketing surface; no RTL requirement supplied                                                                          | No invented localization scope                                                                                                |
| Protected boundaries  | Hero/header/footer remain outside the correction                                                                                     | Retain source-hash and independent screenshot guards                                                                          |

The two retained colored frames are an explicit application of the owner's pinned HeroUI reference, which permits selective blue/purple image framing where central to the borrowed composition. Unslop's generic no-hue-gradient default does not override that specific brief. It does apply to the unnecessary gradients and lavender operational chrome identified above.

## Ordered implementation record

1. **Spacing.** Aligned board-card bottoms and metadata; standardized 8px icon gaps, 24px panel/title padding and 44px action targets. Tight labels keep 2px nudges where needed; sections retain the measured HeroUI rhythm.
2. **Color.** Replaced individual lavender/gray text values with three neutral text roles. Added one neutral surface ramp, inverse CTA text and semantic amber for overdue work. Removed colored companion tiles, planning backdrop, graph backdrop and answer chrome; retained the two pinned product frames.
3. **Icons.** Kept the existing Phosphor set at 16px. Removed redundant introductory, approval-summary and citation icons; retained icons that explain status, navigation, dependencies or an action.
4. **Copy.** Shortened captions to factual product labels, removed generic mini-preview slogans, simplified synthetic snapshot disclosures and changed padded ordinals to 1–4. Headlines no longer end in periods. Proposal approval and exact source quotations retain their factual boundaries.
5. **Type.** Raised 10/11px UI text to a 12px minimum, consolidated operational text at 14/16px and pane titles at 20/24px. Small text has no negative tracking; numeric data uses tabular figures. Phone section headings use 32px.
6. **Layout.** Replaced the clipped four-task miniature board with two complete tasks and a visible prerequisite statement. “2 of 4 tasks shown” makes the partial view explicit; the graph, proposal and full workspace still contain all four tasks. The full desktop workspace has a 240px rail and fluid content. Three operational stories use complete primary-color headings rather than repeating the gray continuation treatment.
7. **Details.** Applied consistent nested panel/card radii and neutral borders. Removed decorative shadows from flat operational panels; kept restrained neutral depth only on the foreground source-backed answer. Active view labels, selected task rows, overdue data and keyboard focus remain distinct.
8. **Visuals.** Put the product evidence at readable scale: a prerequisite pair, human-reviewed proposal, full dependency chain and exact cited passage. The document fragment now lists concrete release criteria. Existing original UI serves as the visual; no generated image, stock filler, paid call or protected hero edit was needed.
9. **Motion.** Unified link feedback at 150ms with `cubic-bezier(0.22, 1, 0.36, 1)`, removed decorative hover translation and added explicit reduced-motion overrides. No loops, reveals or animated layout properties were introduced.

## Verification

Three batched visual rounds total: initial audit, after-pass inspection, final inspection. The second round caught phone task-detail clipping after the text-size increase; final phone panels grow with their content. Final renders were inspected directly, including 320px product/source/workspace and 768px source-answer overlap. No image-generation prompt was needed.

| Measured text-leaf styles        | Before                      | Final                         |
| -------------------------------- | --------------------------- | ----------------------------- |
| Desktop/tablet type sizes        | 12–13                       | 8                             |
| Phone type sizes                 | 14                          | 7                             |
| Distinct text-leaf colors        | 24                          | 4                             |
| Clipped selected preview content | QA/Launch at desktop/tablet | None at all six review widths |
| Horizontal page overflow         | None                        | None                          |

The four measured leaf colors are primary/secondary/muted neutrals and semantic overdue amber. Inverse text on the primary action is a fifth intentional role; links containing an SVG are not leaves in this measurement. These are browser measurements, not a design quality score.

- `npm run lint`, `npm run typecheck`, `npm run build`: pass.
- `npm test`: 543 tests pass in 33 files; offline, no live AI or database mutation.
- `npm run test:landing`: all 47 pass, with zero axe violations at nine viewport/reflow sizes. Includes preserved source hashes, original hero/footer/transition pixel comparisons, source passage visibility, citation focus, keyboard scrolling, reduced motion and seven-width preview clipping/disclosure checks.
- Existing original-control environment overrides were used for historical hero raster checks, exactly as documented in [the original verification](HEROUI_MIDDLE_VERIFICATION.md). Neither golden images nor pixel tolerances were changed.
- `npm run test:frontend -- landing-transition.spec.ts`: four widths passed on the first run; 1440px initially had 236,678 differing full-page pixels during concurrent browser checks. The unchanged 1440px test passed on one isolated rerun (`--grep 1440px`). Initial screenshots remain under `.local/unslop-middle/navigation-first-attempt/`. No proven CSS leakage was found; a transient raster difference remains a test caveat rather than an assertion silently weakened or a failure hidden.
- Scoped Prettier and `git diff --check`: pass. React review: these remain static server components, stable fixture keys, semantic lists/table/citation, no new client state/effects, requests or dependency.
- `.env.local` remains ignored, untracked and untouched. No secret file was opened, edited or staged.

Before, intermediate and final captures plus `audit.json` live in ignored `.local/unslop-middle/{before,after,final}/`. Browser-test artifacts use `.local/unslop-middle/browser-checks/`. These records do not replace the previous HeroUI evidence.

## Changed files and delivery boundary

- `src/components/landing/dark.css`: scoped nine-pass visual correction.
- `src/components/landing/features.tsx`: copy, heading hierarchy and redundant icon removal.
- `src/components/landing/product-preview.tsx`: concise preview content and release criteria.
- `src/components/landing/product-scenes.tsx`: readable prerequisite pair and explicit partial-preview disclosure.
- `src/tests/browser/landing.spec.ts`, `landing-middle.spec.ts`: revised copy expectations, full/partial task evidence, clipping regression and reduced-motion hover check.
- `docs/UNSLOP_MIDDLE_PASS.md`, `docs/PROGRESS.md`: audit, pass record, results and commit evidence.

No migration or infrastructure command. No application/backend/auth/database changes, live AI requests, paid tools, new assets or dependencies. Protected header/hero/global/font/terrain/footer sources and behavior pass their existing guards. Pre-existing `next.config.ts` and untracked pnpm files remain outside this work.

Delivery is a tested local commit and production preview at `http://127.0.0.1:3000`; no push or deployment. Physical devices and non-Chromium engines were not tested. Next requested scope is the owner's visual review or a specific refinement; publication requires a separate instruction. No next phase begins automatically.
