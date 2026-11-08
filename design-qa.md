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
