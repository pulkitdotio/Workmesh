# Landing design record

## 2026-11-13 — illustrated seascape footer

The latest spacing/gradient correction is **PASS**: desktop footer height increases from 512 to 592px, the complete content grid moves up 32px, and the fade grows to 180–220px (128px on phones). At 1440px, the gap below Knowledge is 47 → 159px. Phones use a smaller 32px height increase and 12px content shift. Typography, horizontal layout, artwork, colors and the first The Fading effect remain unchanged. [Current measured balance, screenshots and verification](FOOTER_REDESIGN.md#2026-11-13--balanced-spacing-and-restored-gradual-fade). The entries below retain the earlier implementation history.

The preceding annotated-screenshot correction was **PASS** for its then-requested scope: column-to-cloud gaps were reduced, the desktop ending became 20–23% shorter, and the exact owner-supplied first **The Fading** background effect replaced Portfolio. [Historical composition, source validation and checks](FOOTER_REDESIGN.md#2026-11-13--final-whitespace-correction-and-first-the-fading-effect).

The subsequent owner-requested refinement is **PASS** within its focused scope: compact content-driven height, smaller STIX Two Text/Inter roles and the exact Codrops seventh Portfolio hover, with keyboard/reduced-motion support and MIT attribution. At 1440px the complete ending is 1075.4 → 785.6px; at 390px it is 1180 → 765.1px. The original illustration is unchanged. The known owner-file formatting exception remains permitted and reported. [Current measurements, motion review, screenshots and verification](FOOTER_REDESIGN.md#2026-11-13--compact-footer-and-portfolio-hover-refinement). The remainder of this entry describes the original implementation.

The owner's Driftline seascape reference replaces only the final closing CTA/footer and its immediate transition. The footer now returns to the hero's neutral `#FAF9F8`, with a local STIX Two Text editorial treatment, original monochrome cloud/ocean/sailboat artwork, truthful Product/Workspace links, and a smooth grayscale transition from `#090909`. The hero, four product sections and authenticated app are preserved. [Full design, artwork provenance, browser comparisons, tests, scope and verification exceptions](FOOTER_REDESIGN.md).

The footer is implemented for owner review; the all-checks status remains INCOMPLETE because the existing owner-file formatting failures and Taste whole-page gate are not clean. No deployment or backend change belongs to this milestone. Historical records below remain intact.

## Phase 9D — current lower-page reinvention

The owner's 2026-11-12 request supersedes the old lower-page freeze. The current hero remains fully frozen, including Sign up / Log in. The lower page now uses neutral black/graphite, a wide task workspace, full-width proposal review, an unframed dependency path and an answer/source document spread. Existing authentication destinations form the close. [Direction, independent reviews, skills, screenshots, regression evidence and limitations](LANDING_REDESIGN_V2.md).

Instrument Sans remains scoped below the hero. All four lower components and their scoped stylesheet were rebuilt; old compositions/styles were removed. The global CSS, root layout, Hero, LandingHeader, shared primitives, fonts and terrain remain byte-identical. The only app changes are the three `Any status` labels and shared native-select arrow treatment.

## Historical Phase 9A-R — landing page below the frozen hero

Phase 9B adds the complete authenticated application separately. Its visual authority, implementation and QA are in [APP_DESIGN.md](APP_DESIGN.md) and [FRONTEND_IMPLEMENTATION.md](FRONTEND_IMPLEMENTATION.md). This historical marketing record remains specific to the frozen public page.

Completed local implementation and QA on 2026-11-08–09. This supersedes the rejected lower-page design from Phase 9A. The public `/` remains prerendered; only the existing header uses client state. No backend, authenticated screen, deployment or provider work belongs to this milestone.

## Visual authority and research

The owner-authored [root design.md](../design.md) governs the redesign and is preserved verbatim. Actual supplied files were discovered and visually inspected through their entire vertical content:

| Input                        | Dimensions | Applied judgment                                                                                                     |
| ---------------------------- | ---------- | -------------------------------------------------------------------------------------------------------------------- |
| `polar.sh_.png`              | 1588×16384 | Continuous near-black, confident product scale, open editorial space and focused software scenes.                    |
| `linear.app_.png`            | 1588×12448 | Disciplined hierarchy, graphite depth, fine separators and varied product compositions.                              |
| `easyui.site_.png`           | 1600×2755  | Dark component finish and restrained controls. The supplied screenshot is dark; the live default is currently light. |
| `hero-section-reference.png` | 1672×941   | Historical approved hero reference; the existing implementation is the freeze baseline.                              |
| `anatomy_image.jpeg`         | 736×1238   | Structural diagnostic only. No pricing, social proof, FAQ or filler was inferred.                                    |

Fresh local Chromium research covered live [Polar](https://polar.sh), [Linear](https://linear.app) and [EasyUI](https://easyui.site): desktop/mobile, major scrolled sections, menus and EasyUI's dark toggle. Polar currently uses PP Neue Montreal with Inter fallback; Linear uses Inter Variable; EasyUI uses Geist. These observations inform proportions and restraint, not a font clone. The owner screenshots retain priority over current live differences. Research captures and readable full-height slices are ignored under `.local/phase9ar/references/`; `live-research.json` records observations.

No company artwork, logos, marketing text or component source was copied. Prior EasyUI source/license evaluation remains valid: adding its Tailwind/Framer Motion utility stack offers no benefit to these static stories. No dependency was added for this redesign.

## Implemented design

- A large dark workspace shows one synthetic project, readable task records, selected task context and the same dependency chain used later. Phone rows prioritize titles/status/date instead of shrinking a desktop screenshot.
- Open planning copy accompanies a brief and proposed task sheet. Pending review and the approval lock make the transaction boundary explicit; no pretend approve button or successful action appears.
- A directed path distinguishes overdue Backend API, directly dependent Frontend Integration and downstream QA/Launch. Arrows retain direction on phones. No predictive probability is invented.
- Question-first knowledge composition connects an exact answer quotation to its real source anchor, visible source passage and target highlight. It is a document retrieval example, not a chatbot.
- A restrained dark closing band links to the existing private GitHub repository; the dark footer keeps real destinations. Repository access still requires authorization.

Instrument Sans was selected after inspecting its actual metrics against the restrained grotesk references. Self-hosted SIL OFL subset: **38,708 bytes**; normal width, variable weights, Latin/punctuation/arrows. [Font provenance](../public/fonts/README.md). Scoped display 40–64px, section 34–52px (dependency up to 56px), 16–18px prose and 14px product UI/metadata. The original Inter and its loader remain untouched. Graphite surfaces, silver text, quiet separators and a small overdue amber accent all live within `.landing-dark`.

Derived implementation tokens live in [docs/DESIGN.md](DESIGN.md) and `.impeccable/design.json`. The main context performs documentation from the installed document playbook: the owner permits only read-only reviewers and explicitly protects root `design.md`. No root overwrite or new design interview was needed; the owner already supplied the direction. The token-bearing nested record is separate from the owner brief; no claim is made that Impeccable's root-only panel automatically loads that nested frontmatter.

## Exact hero freeze

Approved baseline commit: **`b8fb460307c32cb76e3a347304862f28efec4637`**. Before UI edits, captured production hero/hover/full-page screenshots at 1440×900, 1280×800, 768×1024, 390×844 and 360×800 with Chromium 156.0.8078.4, device scale factor 1 and fonts ready. Saved baseline CSS and SHA-256 manifest locally.

Final production idle comparisons: **0 changed RGBA pixels at every width**. Settled button-hover comparisons: **0 changed pixels at every width**. Hero, header, shared brand/control source, root layout, mountain SVG and Inter binary are byte-identical. All **81 frozen/shared CSS rules** retain identical declarations, order and media/layer context. `app/globals.css` only loses obsolete lower-page styles; new styles are scoped in `dark.css`. `app/page.tsx` adds lower-page composition wrappers outside Hero/Header.

The first open-menu comparison failed by 1,335 pixels, confined to x47–215/y409–460: the original baseline captured the hero CTA during hover exit. It was not refreshed. The regression compares the complete header/disclosure region y0–320 exactly (0 changed pixels); full-viewport idle and settled hover separately protect the CTA. No UI source was changed to resolve the test timing mismatch.

`hero-regression.spec.ts` commits source-digest protection and the exact local pixel checks. Baselines intentionally stay ignored. On a clean clone without approved images, pixel tests explicitly skip with a reason while the source guard still runs. Use `HERO_BASELINE_DIR` to supply approved PNGs generated from the baseline commit on the same browser/OS/DPR. Never regenerate goldens from the redesigned page to make a failure pass.

## Actual Impeccable use

Installed `C:/Users/pulki/.agents/skills/impeccable`, version **4.8.1**; no reinstall. Ran its documented `context --target app/page.tsx` once. Root `design.md` was found case-insensitively. Created `PRODUCT.md` from confirmed product facts and a persisted surface brief through `surface-brief write`. Recorded the pre-redesign critique through `critique-storage write` before implementing.

Read and applied `critique`, Persuade/new-work, `typeset`, `layout`, `distill`, `polish`, `audit`, `document`, and `craft-floor` immediately before UI edits. These are installed instruction playbooks, not imaginary CLI commands. Typography set the new hierarchy; layout varied story topology; distill removed recurring labels/filler; polish corrected supporting labels to 14px and refined scoped states; audit supplied accessibility/reflow/performance checks. `quieter` was unnecessary: no entrance/scroll animation was added.

Two independently bounded read-only reviewers assessed the original page and references. Their consolidated findings and actual detector counts appear in [FRONTEND_REDESIGN_CRITIQUE.md](FRONTEND_REDESIGN_CRITIQUE.md). Final source detector returned `[]`; actual rendered detector left 1 scoped desktop warning and 1 scoped mobile advisory, plus frozen hero findings. Nothing was blindly suppressed. Owner-pinned code-led design uses supplied references, not a new generated-comp/seed tournament. No unrestricted auto-apply mode ran.

The fresh read-only finish reviewer returned **fix** for two material issues: cramped 768px planning/knowledge composition and loss of explicit overdue wording when selected-task context collapsed. One main-context batch stacked editorial stories at 900px and retained the overdue label. The reviewer then scored **both fixes resolved**, observed no batch regressions across the five recaptured viewports, and returned **ship**. This final verdict covers those fixes, not a new whole-surface audit. See [design-qa.md](../design-qa.md).

## Verification and reproduction

```sh
npm ci
npm run build
# Install Chromium once if needed; free/local:
npx playwright install chromium
npm run test:landing
# Optional existing browser: PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
```

Port 3000 must be free, or already serve the production build. The browser suite starts/reuses that local server; it never signs in or calls AI. Its only explicit API smoke checks are health 200 and unauthenticated identity 401.

Final checks: lint, explicit typecheck, **499 offline tests / 28 files**, production build, formatting and OpenAPI freshness (**45 operations / 28 paths**). **15 production-browser tests pass**: six accessible layouts (1672/1440/1280/768/390/360), keyboard/mobile disclosure, citation, reduced motion, frozen source and five exact pixel/hover comparisons. **0 axe WCAG 2/2.1 A/AA violations**, including open menu; no console/hydration failures, failed client requests, horizontal overflow or marketing API requests.

Additional browser checks pass at 320px, with fonts deliberately unavailable, and at 720×450 CSS px/DPR 2 (the reflow equivalent of 200% desktop zoom from 1440×900). No overflow, essential UI remains at least 14px and citation focus works. This is zoom-equivalent emulation, not a manual native-browser zoom-control claim.

Final Lighthouse 13.6.0 local mobile: **96/100/100/100** (performance/accessibility/best practices/SEO), LCP 2.8s, TBT 60ms, CLS 0. Desktop: **100/100/100/100**, LCP 0.6s, TBT 0ms, CLS 0. [QA report](../design-qa.md) records the complete lab scope. These scores do not prove visual quality or hosted performance. Real SQL/Auth/Gemini suites were deliberately not rerun: backend files are unchanged. No migration, environment mutation, paid service, provider call or deployment occurred.

## Evidence and changed-file inventory

Ignored `.local/phase9ar/`: `baseline/manifest.json`, original CSS/hero PNGs, pre-redesign critique, live references, `round-1/` visual review, `round-2/` final full-page/section/hero comparison captures and JSON, edge-case screenshots, final detector JSON and Lighthouse reports. Final readable desktop/mobile captures were opened at actual section size, not only as thumbnails. `hero-regression/` contains exact interaction captures. These images are local QA, not shipping assets.

Changed application files: `app/page.tsx`, obsolete lower styles in `app/globals.css`; `src/components/landing/{dark-surface.tsx,dark.css,product-preview.tsx,features.tsx,fixtures.ts,footer.tsx}`; `src/tests/browser/hero-regression.spec.ts`; new Instrument Sans font/license and font README. Context/documentation: owner `design.md` preserved as supplied, `PRODUCT.md`, `.impeccable/surfaces/app-page-tsx.md`, `.impeccable/design.json`, this note, nested design system, critique report, `docs/{PROGRESS,DECISIONS}.md`, `design-qa.md`, README and precise ignore rules. No backend/spec file other than adding the unmodified owner design brief is changed.

Stop after Phase 9A-R. Next recommended request: owner review of this redesign, then Phase 9B authentication/session UI only when requested. Onboarding, dashboards and deployment remain separate work.
