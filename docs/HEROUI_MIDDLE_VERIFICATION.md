# HeroUI middle rebuild: implementation and verification

Scope: only the marketing middle, its composition in `app/page.tsx`, and landing tests. The 2026-11-17 owner request governs this run. [Reference audit](HEROUI_MIDDLE_REFERENCE_AUDIT.md) records measurements, section mapping, original sources, licensing and the design contract.

## Shipped anatomy

| Section             | HeroUI reference              | Result                                                                                                                                                                                                               |
| ------------------- | ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Connected work      | Products showcase             | Four unequal desktop panels with one dominant project view, cropped task/proposal/document details and linked captions. The readable project view leads the phone layout; supporting task and proposal views follow. |
| Plan Studio         | Pro templates immersion       | A near-viewport rounded stage with a large proposed-work review. Brief, four proposed tasks, directed prerequisites and an explicit human-approval boundary. No simulated approval button.                           |
| Dependency evidence | Open Source paired displays   | Wide graph display plus a narrower evidence inspector. Every edge is prerequisite → dependent. Phone layout uses a vertical causal path followed by its evidence.                                                    |
| Workspace knowledge | Agents product/answer overlay | An answer panel in front of the source document; citation focuses the exact highlighted passage. The two views stack on phones. Four unboxed supporting facts follow.                                                |
| Team execution      | HeroSpace immersion           | An original workspace view inside a large blue landscape frame, with owners, statuses, due dates and selected-task discussion. Existing signup/login routes close the narrative.                                     |

All product examples reuse the fixed synthetic Onboarding launch data. No existing user data, native-app claim, integrations, financial analytics, social proof, pricing or unsupported feature was added. The reference's MCP graphic and Pro capability catalog were studied but not recreated because the product does not support those catalogs/integrations.

## Critique and refinements

Final side-by-side refinement: increased the dominant product panel from about 44% to about 55% of the desktop panels' combined width, matching the expanded HeroUI product's emphasis. Phone and tablet compositions retain their independently designed grid rules.

Used installed Impeccable context/surface brief, new-work, craft floor, typography/layout, polish and audit guidance; Taste copy review; Unslop's nine-pass/checklist approach; Emil's motion-purpose and press/focus principles. No concept generation or skill-driven global kit was introduced: the owner supplied the selected target and explicitly required implementation in this repository. Root `design.md`, its historical art direction and all protected files stay unchanged. Unslop methodology credit: Damir Sokolovsky [@heydamir](https://x.com/heydamir), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

| Before                                                    | After                                                                                              | Reason                                                                     |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Repetitive old broad black panels                         | Unequal showcase, immersive review, paired graph/inspector, source overlay and workspace landscape | Match the selected HeroUI section anatomy rather than recolor the old page |
| Phone planning explanation squeezed beside its CTA        | Explanation occupies a full reading column; CTA follows underneath                                 | Restore readable measure without dropping the approval boundary            |
| Board preview labeled as the Tasks view                   | Board is selected in the compact preview; Tasks in the full workspace                              | Make the illustrated state agree with its content                          |
| Product DOM order disagreed with the phone's visual order | Project view comes first in DOM; desktop columns place its companions deliberately                 | Keep keyboard and reading order coherent                                   |
| Risk metadata at 11px                                     | Key risk labels/details at 12px, task titles 16–17px                                               | Evidence remains readable at actual display size                           |
| Five two-fragment display headings                        | One, reserved for the AI/human decision; four complete product-specific phrases                    | Taste's real copy checker caught a repeated writing pattern                |
| Contrast/focus sampled during the existing hero entrance  | Tests wait for `data-opening-complete`                                                             | Verify the settled interface while retaining separate animation tests      |

Ordinary text remains visible at rest. The middle adds no client component, fetch, animation library, scroll reveal, perpetual loop, auto-indexing or simulated live mutation. Actual links use explicit color/background/transform transitions and reduced-motion alternatives. The existing Phosphor SSR icons and scoped Instrument Sans remain; no new fonts, dependencies or bitmap bundle.

## Protected-boundary evidence

Original control revision: `70b275dad4f0d1e34ed5e51ceb72298d2693edbf`. All raw pre-edit captures and isolated Git-original controls precede the redesign implementation commit. The two existing hero test groups intentionally use different capture lifecycles (350ms hover after a full-page capture versus 300ms without that capture); their control folders match those exact sequences, including the mobile menu.

The original complete digest JSON is retained. The source guard now exempts only four authorized middle/composition paths: `app/page.tsx`, `dark.css`, `features.tsx`, `product-preview.tsx`. Header, hero, headline, footer, footer CSS, shared sources, fonts, artwork, root layout and global CSS retain their exact original SHA-256 values. Unchanged `dark-surface.tsx` and `fixtures.ts` remain guarded too.

Before editing, captured the actual local hero, hero hover, footer and transition separately at 1440/1280/768/390/360/320. These raw captures remain under `.local/heroui-middle/before-*`. After comparisons save to `.local/heroui-middle/after/`.

Footer normalization: changing page height changes its fractional document origin and therefore Chromium's raster phase, even when source and local geometry are identical. Temporarily rendered the four Git-original middle/composition files to capture original footer and transition at a fixed common pixel origin, then restored every redesigned file byte-for-byte in `finally`. This capture procedure changes only test positioning. Comparisons assert exact width, height and all link/image/heading geometry, then compare every fully covered pixel row with zero changed pixels. A partially covered final row samples outside the protected element and is excluded; protected artwork/text is not masked or given a fuzzy threshold. The original raw captures remain.

Historical hero controls: the older `.local/hero-smooth/baseline` images render the terrain differently from the installed browser in this session. The initial unconfigured production suite records these failures. An isolated copy of the Git-original landing, with the same existing dependency directory and configuration, was rendered at port 3002 with **no environment files copied**. The same historical drift occurs on unchanged original code at every width. Its independent current-browser hero, hover and mobile-menu controls are saved under `.local/heroui-middle/git-original-hero/`; detailed counts are in `historical-control-results.json`. No historical baseline or original hero test assertion was changed to conceal this difference. Full-suite current-browser verification uses the tests' existing baseline-directory overrides.

## Commands and evidence

The installed Playwright package expects a newer bundled Chromium than is present. Used the already installed browser through the project's supported executable-path override. No browser download, paid service or global setting change was needed.

```powershell
$env:PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH='C:\Users\pulki\AppData\Local\ms-playwright\chromium-1248\chrome-win64\chrome.exe'
$env:CURRENT_HERO_BASELINE_DIR='.local/heroui-middle/git-original-hero'
$env:HERO_BASELINE_DIR='.local/heroui-middle/git-original-hero-legacy'
npm run test:landing
```

The new region test uses `.local/heroui-middle` by default; `MIDDLE_PROTECTED_BASELINE_DIR` may point at these reviewed captures on another machine. As in the existing project, private local screenshot baselines are ignored and absent on a fresh checkout; the corresponding screenshot tests clearly skip when unavailable, while source hashes and functional/layout/accessibility tests still run.

Completed checks:

- `npm run lint`: passed.
- `npm run typecheck`: passed.
- `npm run build`: passed; `/` is statically prerendered.
- `npm test`: 33 files, 543 offline tests passed.
- Impeccable's actual source detector: `[]`, exit 0.
- Taste copy checker on rendered middle: 0 FAIL, 2 WARN. Retained warnings concern the actual four proposed-task sequence and numbered workflow/path steps, not fabricated metrics.
- Six-width fresh protected-region suite: 7 tests passed, including the source guard.
- `git diff --check`: passed.

Final production landing suite: **47/47 passed, no skips**, after the final showcase-width refinement. This includes all nine responsive axe runs (zero violations), keyboard/citation/navigation tests, no unexpected landing API requests, both unchanged hero regression groups, motion stability, footer hover/touch/focus behavior, source hashes and the six-width fresh region comparisons. Default historical golden mismatches and the exact original-control overrides are documented above; no historical PNG or protected assertion was removed.

Public login → home stylesheet-isolation suite: **5/5 passed** at 1440/1280/768/390/360. Full-page pixels match direct visits after the existing login page returns home. No authenticated mutation, database operation or live AI request was performed.

Final clean screenshots: `after/full-{1440,1280,768,390,360,320}.png` and all five section captures at these widths. Four actual reference/result sheets are in `comparisons/{product,features,knowledge,team-work}-desktop.png`; reference is left, result is right. Final geometry/type readings are retained in `final-measurements.json`. The isolated original control server was stopped; the ordinary local production preview remains at `http://127.0.0.1:3000` for review.

## Artifacts and limits

Ignored local evidence is available in `.local/heroui-middle/`: initial renders (`first-*`), original raw baselines (`before-*`), clean HeroUI dark references (`reference-clean-*`), layout/style measurements, current original-code controls, and final section captures (`after/{section}-{width}.png`). Reference screenshots are research artifacts, not shipped assets. Clean section reference crops come from a real full-page screenshot after dismissing HeroUI's actual promotion, so its sticky header does not occlude each crop.

Widths: desktop 1672/1440/1280/1024, tablet 768, phones 390/360/320, plus 720×450 as a 200% reflow equivalent. Browser emulation is not physical iOS/Android or Safari/Firefox proof. No Lighthouse score, live AI result, production database test or deployment is claimed. Supabase/Gemini quota and configuration are untouched. The existing `next.config.ts` modification and untracked pnpm files predate this task and are excluded from the redesign commit.

## Changed files

| Path                                         | Change                                                                                                 |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `app/page.tsx`                               | Add the final middle-only team section inside the existing `DarkSurface`                               |
| `src/components/landing/product-preview.tsx` | Replace the old broad preview with the unequal product showcase                                        |
| `src/components/landing/product-scenes.tsx`  | New original static product views and synthetic-data disclosure                                        |
| `src/components/landing/features.tsx`        | Rebuild Plan Studio, risks and knowledge; add team execution                                           |
| `src/components/landing/dark.css`            | Replace only scoped marketing-middle composition and responsive styles                                 |
| `src/tests/browser/landing-freeze.spec.ts`   | Retain historical manifest; guard protected sources and independent regions                            |
| `src/tests/browser/landing-middle.spec.ts`   | New content-truth, graph direction, citation, layout and reduced-motion checks                         |
| `src/tests/browser/landing.spec.ts`          | Update obsolete middle assertions and wait for the existing hero entrance before focus/contrast checks |
| `docs/HEROUI_MIDDLE_REFERENCE_AUDIT.md`      | Reference measurements, composition mapping and source/license provenance                              |
| `docs/HEROUI_MIDDLE_VERIFICATION.md`         | Critique, refinements, exact verification and known limitations                                        |
| `docs/PROGRESS.md`                           | Phase boundary and local commit evidence                                                               |

No migration or database command is required. No source code, library or media was copied from HeroUI; the public Apache-2.0 component source informed independently authored patterns. The separate marketing page supplied measured composition evidence, not a presumed open-source implementation. Nothing was pushed or deployed. Next request: review this middle rebuild, then request any targeted refinements or separately authorize publishing; no other phase starts automatically.
