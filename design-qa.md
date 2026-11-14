# Authentication reference-card QA - 2026-11-14

Scope: replace the split login/signup card with the owner's two exact foreground references, apply the supplied glass material only, then incorporate the owner's neutral white/transparent tint and glass-input/transparent-eye-hover instructions. This section is the current auth QA; the preserved landing QA below is historical.

## Visual truth and normalization

- References: `C:/Users/pulki/Downloads/login-1440.png` (450 by 542px) and `signup-1440.png` (449 by 558px). These are desktop card crops, not whole-page viewport specifications.
- Reference cards normalized without scaling: login crop `(5, 7, 440, 520)`, signup `(4, 0, 440, 550)`. Production viewport is 1440 by 900 CSS px, DPR 1. Actual card bounds are 440 by 519.8px / 440 by 550.2px.
- Full-view evidence: `.local/auth-single-card/final-login-1440-900.png` and `final-signup-1440-900.png`; source/actual/control comparison evidence: `final-login-comparison.png` and `final-signup-comparison.png` in the same directory. Columns show the normalized source, actual glass card, and a temporary browser-only material/halo-off control. The control hides the page header and is not product UI.
- Responsive evidence covers both routes at 1440x900, 1280x800, 768x1024, 390x844, 360x800, 320x800 and 390x500. All fourteen captures and measured bounds are recorded in `final-evidence.json`; every capture reports no horizontal overflow and the browser reports no page errors. Fitting cards are exactly viewport-centered; short pages scroll naturally.
- Focused state evidence: `final-filled-inputs-eye-hover.png`, `final-reduced-motion.png`, and `final-zoom-200.png`. The hover screenshot uses synthetic input text and no Auth submission. Eye hover computes to fully transparent; keyboard focus remains outlined. CSS zoom is 200%, not a physical-device/browser-zoom claim.

## Required fidelity surfaces

- **Typography:** existing self-hosted Inter, 20px/600 centered headings, exact heading/introduction/hint/link copy, 44px StackSimple mark, 24px icon and existing arrow/eye icons. Labels, input sizing and reference vertical rhythm are preserved. Screenshot crops and actual foregrounds were compared together, not from memory.
- **Spacing/layout:** single maximum-440px card; 32px desktop / 24px narrow padding; 20px form gap, 8px field gap, reference control dimensions, 24px lower-link spacing. Removed the entire old split artwork panel, seam and SVG displacement layer.
- **Colors/material:** owner-requested intentional deviations are neutral white/transparent card and field glass instead of opaque reference backgrounds, 20px supplied material corners, neutral shadows, and transparent eye interaction backgrounds. Blur15/saturate180 survives production CSS. No blue/violet/slate material color remains. Primary button, field typography and text fills follow the references.
- **Images/assets:** the existing 1774 by 887px landscape and all marketing/font assets are unchanged. The mark uses the original matching Phosphor icon, not generated art or a handcrafted approximation. No image was generated for this task.
- **Copy/behavior:** source text is reproduced; real Supabase/session/verified redirect/signup-confirmation logic and all form attributes/handlers are unchanged. No sample profile/avatar/notification/demo-button content from the material snippet was imported.

## Review history and fixes

1. The first normalized comparison confirmed reference geometry and foreground fidelity. Rounded-corner shaping was explicitly restored so shared superellipse styling cannot alter the supplied round material.
2. The independent Impeccable finish review identified washed-out introduction/heading text over the bright transmitted sky. It correctly noted that axe cannot reliably evaluate image-backed text contrast. This was a material finding, not a passing initial review.
3. Added an eight-direction opaque 1px `#161616` text halo on headings, introductions and entered input text. It preserves text fills/geometry and the white glass surface while providing a continuous dark immediate background. Regenerated the desktop, narrow signup, filled-input/eye-hover and zoom captures.
4. The reviewer's scoring pass marked the contrast fix **resolved** and the new glass-input/transparent-eye-hover regression check **clear**, with disposition **ship** at that scope. Autofill was not visually exercised; its existing neutral opaque fill/text declarations remain.

## Functional and isolation verification

- Production build, full lint, explicit typecheck, formatting and whitespace checks pass.
- Ten auth browser checks cover seven-width geometry/touch controls, actual production backdrop layers on card and inputs, password visibility, fully transparent eye hover, validation, mocked signup confirmation, pending/errors, keyboard focus, safe returns, verified login handoff and seven axe audits with zero violations. One existing footer-to-login touch check also passes.
- Five auth-to-home full-page comparisons report zero differing pixels against a fresh direct landing view in each viewport. The transition test now defaults to paired current-browser captures so it tests auth-style isolation rather than stale browser raster/image-decoding differences. Optional `LANDING_BASELINE_DIR` still supports pinned goldens; independent landing-freeze tests and historical golden files are unchanged.
- Earlier runs against historical `.local/footer-mobile/verified` goldens differed even from a direct current landing view. A reused-page control also retained a larger responsive image source on smaller widths; fresh viewport-specific pages resolved that control defect. No historical golden was overwritten or tolerance relaxed. Landing source/styles/art/fonts are byte-unchanged in Git; no marketing code was repaired as part of this auth task.
- The in-app browser could not start due to the Windows sandbox helper failure; installed Chrome production captures and interaction checks were used. No Safari, physical-device, frame-rate or complete browser-autofill claim.

## Findings and completion

No open P0/P1/P2 finding remains in the reviewed auth-card scope. Preserve the intentional glass/halo/input-material differences above. Broader dashboard/marketing redesign and live service tests remain outside scope.

final result: passed

---

# Historical landing QA (preserved)

# Phase 9A-R visual QA

Scope: replace the rejected design below the hero. Root `design.md` and owner screenshots are authority; the hero is frozen at commit `b8fb460307c32cb76e3a347304862f28efec4637`.

## Freeze evidence

Production Chromium, identical OS/browser/font readiness/DPR 1, before and after:

| Viewport | Idle changed pixels | Settled hover changed pixels |
| -------- | ------------------: | ---------------------------: |
| 1440×900 |                   0 |                            0 |
| 1280×800 |                   0 |                            0 |
| 768×1024 |                   0 |                            0 |
| 390×844  |                   0 |                            0 |
| 360×800  |                   0 |                            0 |

Header/Hero/shared mark, root layout, mountain SVG and Inter binary remain byte-identical. A normalized PostCSS comparison proves all 81 reset/token/base/hero/header/shared/responsive rules have identical declarations/order/context. Only retired lower-page CSS was removed globally. The root owner brief's SHA-256 remains `ec6d77ae6bcb82d0cb23b04573467c49eb327c7d8afb076169b78616b7b279e4`.

The initial menu comparison exposed 1,335 changed pixels at x47–215/y409–460 because its old baseline caught CTA hover exit mid-transition. No golden was refreshed. Entire header/menu y0–320 compares exactly; full idle and settled hover comparisons independently cover CTA geometry/color. Source and functional menu checks also pass.

## Batched visual review

Round 1 inspected normal-size desktop and phone crops of every lower section, plus full-page pacing. Confirmed unified black ground, directed arrows and question-first reading order. Remaining 12px supporting UI was too small; raised all new metadata/status/citation roles to 14px in one batch.

Round 2 uses the production build at all five required widths. Full pages and readable crops were opened; compared against owner Polar/Linear/EasyUI references. Reveal/workspace, asymmetric review sheet, open causal path and document/citation spread have distinct information structures. Tonal depth/borders replace white panels and decorative chrome. A short dark handoff follows the unchanged mountains. The close/footer remain dark. Product examples retain explicit approval, deterministic causality and exact source quotation.

Phone flow preserves task titles/status/due dates, visibly directed dependency edges and question/answer/source order. Tablet uses a simplified workspace and stacked editorial stories after the finish-review correction below. No repeated section eyebrows, gray headline halves, social proof, pricing, fake metrics or new routes were added. Synthetic project context is consistent across scenes.

Independent read-only finish review returned **fix**: planning was cramped at 768px and the collapsed task preview indicated overdue only by date/color. One main-context batch moved planning/knowledge stacking to 900px and added visible overdue wording in the collapsed workspace. Production was rebuilt and the same five screenshots recaptured. The reviewer scored **both material fixes resolved**, with no batch regressions observed, and returned **ship** for the scored fix list. No whole-surface reapproval is inferred from that bounded verdict. Readable tablet recaptures corroborate the corrected grouping.

## Detector and functional evidence

Impeccable 4.8.1 genuinely ran: context once, stored critique/surface brief, installed typography/layout/distill/polish/audit playbooks, source and unfiltered browser detector. [Independent pre-redesign findings and residuals](docs/FRONTEND_REDESIGN_CRITIQUE.md). Final source `[]`; rendered desktop 2 findings (1 scoped), phone 3 (1 scoped). Accepted scoped findings are useful repeated project context and a quotation line straggler. Frozen announcement/hero advice is recorded without changing owner-approved UI. No suppression.

15 production-browser tests pass. Axe WCAG 2/2.1 A/AA: 0 violations in six layouts/open menu. Real anchors, citation focus, GitHub destinations, mobile Enter/Tab/Escape/outside click/resize, skip link and reduced motion pass. No overflow, console/hydration errors, failed client requests or page-triggered API calls. Explicit health/unauthenticated identity checks return 200/401.

320px, blocked-font fallback and 200% desktop zoom-equivalent reflow (720×450 CSS px, DPR 2) also pass overflow/readability/citation-focus checks. Actual manual native zoom controls were not exercised; no Safari/Firefox or physical-device claim is made.

Lighthouse 13.6.0, final local production, single standard simulated mobile run: **96 performance / 100 accessibility / 100 best practices / 100 SEO**, FCP 1.0s, LCP 2.8s, TBT 60ms, CLS 0. Desktop preset: **100/100/100/100**, FCP 0.3s, LCP 0.6s, TBT 0ms, CLS 0. Lab variability and framework loading diagnostics remain; these are not deployed measurements, a score guarantee or visual-quality certification.

## Evidence paths

- `.local/phase9ar/baseline/`: approved captures, CSS and manifest.
- `.local/phase9ar/round-2/full-1440.png`, `full-390.png`: final full pages.
- Same folder: `<product|planning|dependencies|knowledge|closing|footer>-<1440|390>.png`, `hero-comparison-<width>.png`, `report.json`, `edge-qa.json`, font-fallback/zoom/narrow captures.
- `.local/phase9ar/hero-regression/`: exact idle/hover/menu test captures.
- `.local/phase9ar/references/`, `live-research.json`: owner slices and current live browser research.
- `.local/phase9ar/detector-final-{desktop,mobile}.json`, `lighthouse-{desktop,mobile}.json`.

All QA/reference images remain ignored and unshipped. ₹0; no migrations, backend changes, live AI/DB work, auth/dashboard or deployment. [Implementation and reproduction](docs/FRONTEND_DESIGN.md).
