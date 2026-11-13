# Precision seascape footer redesign

## 2026-11-13 — compact footer and Portfolio hover refinement

**Status: PASS for the requested refinement, with the explicitly permitted pre-existing repository-formatting exception.** The owner approved the artistic direction and requested only a shorter ending, smaller complementary typography and Codrops' seventh Portfolio hover. This entry supersedes the original sizing/interaction decisions below; the original artwork and its provenance are unchanged. No hero, product section, page composition, authentication/app, backend, database, dependency or font asset changed.

### Height and composition

The previous fixed minimum heights and large padding made the footer and fade taller than the reference viewport. The refined footer uses normal-flow content and a bounded illustration allowance: `clamp(280px, 24vw, 380px)` below the content on desktop/tablet, 200px below 700px. It has no fixed footer height or `min-height`. Tablet keeps the broad brand/navigation composition; phones stack the brand and navigation with a 28px gap. All links retain at least 44 × 44px targets.

Measurements are actual Chromium CSS pixels, fonts ready, with the same 1440 × 900 and 390 × 844 viewports before and after:

| Viewport / region      |   Before |   After | Reduction |
| ---------------------- | -------: | ------: | --------: |
| 1440px footer          |  816.2px | 641.6px |     21.4% |
| 1440px fade            |  259.2px |   144px |     44.4% |
| 1440px complete ending | 1075.4px | 785.6px |     26.9% |
| 390px footer           |   1000px | 665.1px |     33.5% |
| 390px fade             |    180px |   100px |     44.4% |
| 390px complete ending  |   1180px | 765.1px |     35.2% |

Other verified endings (fade + footer): 836px at 1672 × 941, 731.2px at 1280 × 800, 686px at 768 × 1024, and 765.1px at both 360 × 800 and 320 × 800. Each required framing fits one reference viewport, without forcing a viewport height in CSS. Reflow equivalent to 200% zoom at 720 × 450 remains readable; it is not forced to fit a 450px-tall screen.

The grayscale stops and `#FAF9F8` footer white are unchanged. Only transition height changes to `clamp(110px, 10vw, 160px)`, with 100px on phones. A static 160px white-to-transparent overlay blends the reframed paper's top into that endpoint, below the text and above the artwork; pointer events pass through. It adds no layout height or animation.

The original image keeps its intrinsic aspect ratio, width rule and 78% horizontal anchor. Its bottom shifts down by `clamp(-84px, calc(32px - 6.9vw), -24px)` (−67.4px at 1440px); phones use −16px. This removes excess bottom water while preserving the entire mast, sail, rigging and hull, cloud contours and some reflection. A browser geometry guard verifies the full known boat bounds remain inside the footer with more than 20px below the hull at all seven required viewports. No raster was regenerated, edited, resized or recompressed, and no arbitrary scale transform enlarged the boat. The asset and `FOOTER_ARTWORK.md` remain byte-identical to the approved previous implementation.

### Typography

No font was added. Existing STIX Two Text supplies brand, statement and group headings; existing Inter supplies navigation and copyright. The two roles now have a clear display/utility relationship.

| Role                | Face / weight     |            At 1440px |           At 390px |
| ------------------- | ----------------- | -------------------: | -----------------: |
| Wordmark            | STIX Two Text 400 | 43.2px / 47.5px line | 36px / 39.6px line |
| Statement           | STIX Two Text 400 |     20px / 28px line |   20px / 28px line |
| Navigation headings | STIX Two Text 600 |     20px / 24px line | 18px / 21.6px line |
| Navigation links    | Inter 400         |     16px / 24px line |   16px / 24px line |
| Copyright           | Inter 400         |   13px / 19.5px line | 13px / 19.5px line |

The desktop wordmark ranges from 38–48px; its tracking is −0.025em, and supporting type stays at −0.015em or looser. Heading rules are 24 × 1px. Copy, destinations, copyright and shared logo geometry are unchanged. Tap targets are independent of the smaller visible labels.

### Exact Portfolio effect and licensing

The [official HTML](https://github.com/codrops/LineHoverStyles/blob/main/index.html) identifies **example 07, Portfolio**, as `link--dia`. The [official effect source](https://github.com/codrops/LineHoverStyles/blob/main/css/base.css) was inspected. Direct live-browser access to the demo returned a Cloudflare HTTP 403; this is not claimed as a successful live demo inspection. The official HTML and unmodified `base.css` were rendered in a real local Chromium page instead, omitting only the unrelated external Adobe font. Captured computed idle/hover/exit values establish the exact seventh effect, rather than another example or an approximation.

Only six footer navigation labels receive `::before` / `::after` strokes. Each stroke is 1px tall, the first is 100% text width, and the second is 70% wide with 15% left offset, 4px below the first. Idle opacity is zero with a 3px Y translation. Both properties transition for 300ms. Entry uses `cubic-bezier(0.2, 0, 0.3, 1)`, with the first line immediate and the second delayed 100ms. Exit uses `cubic-bezier(0.2, 1, 0.8, 1)`, with the first delayed 100ms and the second immediate. Interrupted transitions retarget gracefully. These geometry, timing and easing values match the official local render's computed CSS.

Pseudo-elements belong to a text span inside each real anchor, so the lines track text width and do not sit at the bottom of the larger tap area. Competing text-decoration rules are removed. The effect is scoped to the footer navigation, gated to fine hover-capable pointers, and not applied to the wordmark, headings or other product UI. No JavaScript or animation package is added.

Keyboard `:focus-visible` shows both lines immediately with the existing 2px outline and 5px offset. Reduced-motion hover/focus keeps the line state visible with no movement, transition or delay. Touch navigation is verified by an actual emulated tap with hover unavailable.

[THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md) now attributes **Copyright (c) 2009 - 2021 Codrops**, links the source and [MIT license](https://github.com/codrops/LineHoverStyles/blob/main/LICENSE), and includes the complete MIT permission/disclaimer. The demo HTML/CSS used for review remain ignored local research artifacts and are not bundled into the product.

### Review and tests

Installed Impeccable typeset/layout/polish/adapt/audit guidance, Taste's editorial composition guidance, Emil design/motion review and animation-performance rules, and current official Web Interface Guidelines informed this limited refinement. No skill was reinstalled, no broad app audit or concept round was run, and no independent-agent review is claimed. The exact footer detector returns `[]` / exit 0. The historical whole-page Taste starter gate below was not rerun or claimed clean; the owner specifically requested selective footer work.

| Motion comparison         | Refined behavior                                                | Reason                                                   |
| ------------------------- | --------------------------------------------------------------- | -------------------------------------------------------- |
| Ordinary footer underline | Original Codrops two-line effect, 300ms + 100ms stagger         | Exact owner-selected occasional marketing feedback       |
| Focus outline only        | Outline plus immediate two-line state                           | Equivalent feedback without delaying keyboard navigation |
| No previous motion        | Only opacity/transform transitions; static reduced-motion state | Bounded CSS effect with no layout animation or JS loop   |

**Motion verdict: Approve.** Exact reference timing is intentionally retained at the owner's request; keyboard interaction is immediate, rapid re-entry is verified, pointer gating and reduced motion work. Code review confirms only opacity/transform animate. No physical-device frame-rate or guaranteed GPU-performance claim is made.

- `npm.cmd run lint`, `typecheck`, `test` (**537 /32 files**) and `build`: PASS.
- `npm.cmd run test:landing`: **36 PASS**, including four new footer tests for seven-width height/boat/target bounds, exact hover/reverse timing and geometry, keyboard/reduced motion, and synthesized touch. Existing full hero idle/hover/disclosure comparisons and source guards pass unchanged. No old hero image was refreshed.
- `npm.cmd run test:frontend`: **12 PASS**, including five exact app/auth-to-home full-page comparisons. The application/auth source is unchanged.
- Landing axe A/AA checks: zero violations at nine responsive/reflow sizes. No horizontal overflow or footer text/artwork overlap was seen in the required desktop, tablet and phone captures. All six navigation destinations and the brand's home destination are retained.
- Additional pre/post review: 49 region captures. Hero, product, planning and dependency regions match exactly at eight widths. Knowledge interiors also match: only the 390px screenshot's fractional final clip row samples the newly shortened adjacent transition (97 pixels); its interior has zero changes. `app/globals.css`, `dark.css`, middle component/fixture source, hero/header/shared source, mountains, artwork, all fonts and protected application/backend source remain unchanged.
- Full-page footer expectations now use `.local/footer-refinement/verified/`; previous footer and all hero baselines remain intact. Waiting for the lazy image still precedes full-page comparisons. No unrelated assertion was weakened.
- `npm.cmd run format:check` retains only the previously documented owner-file failures: `next.config.ts` and untracked `pnpm-lock.yaml`. These and `pnpm-workspace.yaml` remain untouched and excluded. All refinement-owned files pass targeted formatting.

Current-brief attachments contained the pasted text only, despite its mention of two current screenshots; the original supplied visual reference plus fresh full-resolution before/after browser captures supplied the framing evidence. Browser evidence uses Chromium 156.0.8078.4 and viewport/touch emulation; physical phones, Safari, native zoom and screen-reader operation remain untested. No external AI call, database operation, migration, API change, deployment or new dependency was used. `.env.local` remains ignored and unstaged.

Current artifact paths, all ignored:

- `.local/footer-refinement/{before,after}/measurements.json` — actual CSS heights and font metrics.
- `.local/footer-refinement/after/footer-{1672,1440,1280,768,390,360,320}.png` — final complete footer captures.
- `.local/footer-refinement/after/transition-{1440,390}.png` — final boundary.
- `.local/footer-refinement/after/full-{1440,390}.png` — full landing.
- `.local/footer-refinement/interaction/{rest,hover,focus,reduced-motion}.png` — label states.
- `.local/footer-refinement/codrops/{portfolio-idle,portfolio-hover}.png` and `report.json` — official source rendered locally.
- `.local/footer-refinement/{pixel-comparison,boundary-evidence}.json` — regression evidence.

Changed paths: `src/components/landing/{footer.tsx,footer.css}`, `src/tests/browser/{footer-refinement.spec.ts,landing-freeze.spec.ts,landing-source-digests.json}`, `src/tests/frontend-browser/landing-transition.spec.ts`, `THIRD_PARTY_NOTICES.md`, `docs/{FOOTER_REDESIGN.md,FRONTEND_DESIGN.md,PROGRESS.md}`. Commit identities and push verification are recorded in Git history, the progress record and the completion response. **Stop after this footer refinement; next step is owner visual review.**

## Original illustrated footer implementation — historical record

2026-11-13. **Status: INCOMPLETE against an unconditional all-checks gate; the footer is implemented, browser-verified, and ready for owner visual review.** Repository formatting and the whole-page Taste gate retain the explicit exceptions below. No further section redesign or deployment is authorized by this milestone.

## Authority and scope

The owner's pasted Precision Footer Redesign brief and `Driftline’s Paper-Textured Seascape Footer.png` (1672 × 941) govern this change. The second image is the visual specification; Driftline's content and assets are not product content. Both supplied images were visually inspected, then the current production page was captured before editing. This request supersedes the historical requirement for a black footer, while preserving the hero and all four middle sections.

Replaced `ClosingCTA` and the old footer with `FooterTransition` and `LandingFooter`. The footer now sits outside `DarkSurface`. `footer.css` owns the light theme; `dark.css` loses only 117 lines of retired footer/closing rules. All remaining dark declarations are unchanged. No global CSS, root layout, hero/header/shared mark, middle component, authenticated application, API, provider, database, migration, package manifest or dependency changed. Pre-existing owner changes to `next.config.ts`, `pnpm-lock.yaml`, and `pnpm-workspace.yaml` remain untouched.

## Visual adaptation

At the reference's 1672 × 941 aspect ratio, the footer uses approximately 75px equal side margins, a large 64px serif wordmark with the existing interlocking mark, a short 33px statement, a subtle copyright line, and two broadly spaced groups beginning near x722 and x1183. Bold serif headings have 32px rules; readable links retain 44px minimum targets. The open lower scene is integral to the composition, with a low horizon, intricate pencil clouds rising toward the right, finely lined water and a modest, fully drawn sailboat near the lower right.

This closely follows the reference's geometry and editorial character, with intentional changes for truthful content: two navigation groups rather than four, no social row, no fictitious legal/company pages, and no link that suggests public access to the private repository. The cloud shapes, hull and rigging are original, so this is a close visual adaptation rather than a pixel replica.

Actual footer content:

- **AI Work OS**, using the original shared mark.
- **Plan together. / See what depends on what.**
- **Product:** Overview (`#product`), How it works (`#how-it-works`), Dependencies (`#features`), Knowledge (`#knowledge`).
- **Workspace:** Sign up (`/signup`), Log in (`/login`).
- **© 2026 AI Work OS**; the wordmark links to `#main`.

STIX Two Text is self-hosted under SIL OFL, 28,544 bytes, variable 400–700, scoped only to this footer. `display: swap`, no preload, and a Times fallback avoid a new external font service. Hero Inter and middle-section Instrument Sans remain unchanged. [Font source/license](../public/fonts/README.md).

The hero's computed radial gradient remains `#FAF9F8 → #F3F2F1 → #E9E8E7`. The footer returns to `#FAF9F8`, with the illustration's subtle graphite/paper texture blended into that neutral white. A static 180–280px transition begins at the actual product black `#090909`, passes through restrained neutral gray stops, and finishes at the footer white. Black text begins after the transition. No spotlight, accent hue, animated haze or unrelated surface is introduced.

The built-in image generator created original artwork, compressed locally as **1672 × 941 / 116,294-byte WebP**. Next Image provides lazy loading, explicit dimensions and responsive sources using its default quality. The upper image fade and multiply blend integrate the paper without a rectangular top seam. [Exact prompt/provenance](FOOTER_ARTWORK.md). No supplied reference pixels ship.

## Responsive and interaction evidence

Desktop retains the broad left-brand/right-navigation composition. Below 900px, brand and navigation stack while the navigation keeps two readable columns. Phone margins are 24px; the 900px scene is cropped around its 78% horizontal anchor, keeping the boat visible. Space reserved below normal-flow content prevents the illustration from covering text as the content grows. Tablet and 320px phone captures were visually inspected alongside desktop and 390px captures.

Real-browser checks cover 1672, 1440, 1280, 1024, 768, 390, 360, 320 and 720 CSS pixels (the last is reflow equivalent to 200% zoom from 1440px). All footer links are real anchors; all six destinations were clicked at 1440px and 390px. Sign up and Log in reach the existing forms and return home correctly. Every footer target is at least 44px tall; keyboard focus is visible, and focus scrolling is immediate. The illustration has empty alt, `aria-hidden`, and no pointer events. No motion was added.

Nine runtime viewports show no horizontal overflow, text/cloud collisions, page errors, landing API requests, or external-origin requests. Observed cumulative layout shift was **0** in this local Chromium run. This is a bounded measurement, not a Lighthouse or real-device performance claim. The font and image are local, and the footer adds no client-state component or runtime package.

## Verification

| Check                        | Result                                                                   |
| ---------------------------- | ------------------------------------------------------------------------ |
| `npm.cmd run lint`           | PASS, zero warnings                                                      |
| `npm.cmd run typecheck`      | PASS                                                                     |
| `npm.cmd run test`           | PASS, 537 tests / 32 files                                               |
| `npm.cmd run build`          | PASS, public `/` remains prerendered                                     |
| `npm.cmd run test:landing`   | PASS, 32 tests; no skipped tests                                         |
| `npm.cmd run test:frontend`  | PASS, 12 tests; no skipped tests                                         |
| Axe WCAG A/AA browser checks | Zero violations across the landing test viewports                        |
| `npm.cmd run format:check`   | Existing `next.config.ts` and untracked `pnpm-lock.yaml` fail; preserved |
| Changed-file Prettier        | PASS                                                                     |
| Impeccable exact footer scan | `[]`, exit 0                                                             |
| Taste whole-page gate        | `GATE: OPEN 46 (rounds used up)`; exceptions below                       |

Original hero pixel tests remain intact. Entire current-hero idle/hover pixels and the mobile disclosure are unchanged at seven established widths; the additional pre/post capture also covers 1672px. No hero golden was regenerated. Protected source digests for the hero/header/shared mark, global CSS/layout, fonts and terrain remain unchanged.

Additional pre/post screenshots compare all four middle sections at eight widths. Product, planning and dependencies match exactly. Knowledge matches internally at every width: its 1440px and 390px element screenshots include a single fractional bottom clip row that samples the newly authorized adjacent transition (357 and 98 pixels respectively); every interior pixel matches. A source comparison confirms **all non-footer `dark.css` rules are unchanged**. No unrelated test was relaxed.

Full-page expectations were updated only for the authorized footer/transition. Their new local files live under `.local/footer-redesign/approved/`, separate from every historical and hero baseline. Tests explicitly wait for the lazy decorative image before comparing complete pages. Returning from the app/auth stylesheet boundary produces the same full-page pixels at five widths. Existing auth tests cover session-transition handling, public form behavior, redirects and recovery; no new live authenticated database walkthrough was needed or claimed.

The ordinary sandbox's shell, Node REPL and desktop automation failed with `helper_unknown_error: setup refresh had errors`. The approved working shell and project Playwright Chromium 156.0.8078.4 provided actual production-browser verification. There was no simulated browser result. Direct element captures can clip a blended layer while smooth scrolling settles; final footer deliverables are crops of fully rendered full-page browser screenshots, after image decoding, without altering image content.

## Design tools and remaining limits

Applied installed Taste 2.5.1, Impeccable 4.8.1 context/typeset/layout/distill/polish/adapt/audit/craft-floor guidance, Emil typography/optical alignment/interaction principles, the built-in imagegen skill, and freshly fetched [official Web Interface Guidelines](https://raw.githubusercontent.com/vercel-labs/web-interface-guidelines/main/command.md). Impeccable `context --target src/components/landing/footer.tsx` and `surface-brief read app/page.tsx` actually ran; source scans and edit hooks reported no new footer findings. This was a primary-agent visual review, not an independent two-agent critique or invented certification. No skill was reinstalled and no decorative animation workflow was needed.

Taste's raw report is retained in `.local/footer-redesign/taste-gate.txt`: **46 open FAIL findings and 18 WARNs**. The footer-related heuristics ask for a closing button, content in the empty gradient, exact viewport-height sections, one h2 per footer, navigation aligned to the page's far-left edge, and a shared 20px phone margin. Those conflict with the owner's editorial two-column headings, explicit CTA replacement, compact atmospheric transition, reference aspect ratio and comfortable 24px margins. Other findings concern the frozen hero/middle or starter-specific `.wrap`/motion assumptions. No checker was modified, no blanket waiver was added, and no protected section changed to appease it. The gate is not claimed clean.

Physical iOS/Android, Safari, screen-reader operation and actual native browser zoom remain untested. Mobile/reflow evidence is Chromium emulation. The original artwork has finite native resolution and differs intentionally in cloud/boat contours. Repo-wide formatting cannot be clean without changing the owner's pre-existing files. The final worktree therefore retains those three owner changes even after this task's files are committed. No paid service, Gemini call, database command, migration, deployment or unrelated frontend feature was used.

## Local review artifacts and next step

Exact changed paths, excluding the owner's three pre-existing changes:

| Area                     | Paths                                                                                                                                                                                     |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Composition and footer   | `app/page.tsx`, `src/components/landing/footer.tsx`, `src/components/landing/footer.css`, `src/components/landing/dark.css`                                                               |
| Browser protection       | `src/tests/browser/landing.spec.ts`, `src/tests/browser/landing-freeze.spec.ts`, `src/tests/browser/landing-source-digests.json`, `src/tests/frontend-browser/landing-transition.spec.ts` |
| Local assets and notices | `public/images/footer-seascape.webp`, `public/images/README.md`, `public/fonts/STIXTwoText-latin.woff2`, `public/fonts/STIXTwoText-OFL.txt`, `public/fonts/README.md`                     |
| Design and handoff       | `docs/FOOTER_ARTWORK.md`, `docs/FOOTER_REDESIGN.md`, `docs/FRONTEND_DESIGN.md`, `docs/PROGRESS.md`                                                                                        |

Before/after, full-page and detail captures remain ignored under `.local/footer-redesign/`:

- Desktop footer: `after/final-footer-1672.png`.
- Phone footer: `after/final-footer-390.png` and `after/final-footer-320.png`.
- Full landing: `after/full-1440.png`, `after/full-390.png`.
- Transition: `after/transition-1440.png`, `after/transition-390.png`.
- Detail: `after/typography.png`, `after/clouds-ocean.png`, `after/sailboat.png`.
- Evidence: `pixel-comparison.json`, `boundary-evidence.json`, `runtime-review.json`.

Implementation and documentation commit identities are recorded in Git history, `PROGRESS.md` and the completion response. **Stop here. Next request: owner visual review of this footer.** Do not begin another design phase or deploy.
