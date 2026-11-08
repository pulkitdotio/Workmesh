# Phase 9A — Public landing page

Implemented 2026-11-08 in the existing Next.js App Router app. The public `/` route is prerendered; only the responsive header needs client state. This milestone adds no authenticated routes, data operations, migrations, hosting, analytics or provider calls.

## Direction and reference research

The owner-supplied `hero-section-reference.png` (1672 × 941) is the hero's composition target. It stays untouched and ignored; no part of that screenshot or its company's artwork is shipped. The mark and ten-layer mountain SVG are original. Real text, links and semantic HTML render above the landscape.

Direct Chromium/Playwright inspection covered desktop 1440 × 900 and mobile 390 × 844 views, major scrolled sections, menus, and the EasyUI demo/docs. The in-app browser failed at startup because of the Windows sandbox; actual browser research and QA used the already-installed local Chromium instead. Screenshots and observation records are under ignored `.local/ui-review/`.

| Reference                     | Actual observation                                                                                                                                                                                                                  | Application here                                                                                                                         |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| [Polar](https://polar.sh)     | The current site is dark: left-aligned typography, large product panels, generous spacing, thin section dividers and split feature explanations. Mobile stacks the narrative and product crop. Its navigation opens a compact list. | A spacious dark product section, a dominant software preview and short explanatory copy. No billing, pricing or customer content reused. |
| [Linear](https://linear.app)  | Restrained dark contrast, broad product previews, quiet borders, large headings and generous gaps. Desktop Product hover exposes a menu; mobile condenses the header.                                                               | Quiet panel borders, a legible synthetic workspace and alternating visual density. No agents, autonomous execution or copied product UI. |
| [EasyUI](https://easyui.site) | Light surfaces, pill controls and contained live component demos. The Pill Navigation demo changes selected state by click/keyboard; its mobile menu opens as a separate disclosure.                                                | Modest press feedback, rounded navigation, explicit focus and reduced-motion behavior. No spring or magnetic motion in the hero.         |

Also inspected [introduction](https://easyui.site/docs/introduction), [Quick Start](https://easyui.site/docs/quick-start), [catalog](https://easyui.site/components), [Pill Navigation demo](https://easyui.site/components/pill-navigation), official `registry.json` and component source in [the MIT repository](https://github.com/Surajmaurya1/easyui).

### EasyUI evaluation

**No EasyUI component was installed or copied.** Evaluated Button, GlassNavbar, AnimatedTabs and PillNavigation. Their official supported install is `npx shadcn@latest init` followed by `npx shadcn@latest add Surajmaurya1/easyui/<component>`, which copies source/utilities and adds dependencies. Candidates use Tailwind classes, shared motion tokens, Framer Motion and in several cases Lucide. PillNavigation explicitly uses reduced-motion checks; the reviewed Button/GlassNavbar/AnimatedTabs do not provide the same explicit component-level check. AnimatedTabs would also need keyboard/ARIA adaptation. Our static preview has no need for tab state, and the marketing nav requires anchor destinations rather than tab selection. None offered enough benefit to justify a styling/motion stack. Original CSS and the small header disclosure fulfill the actual interactions.

## Page and visual foundation

- Hero, workspace preview, AI planning, dependency impact, cited knowledge, closing GitHub CTA, and minimal footer. All preview data is labeled synthetic/illustrative; every apparent control is either a working link/button or plain presentation content.
- Inter Variable, self-hosted under SIL OFL; Latin subset **109,872 bytes**, down from 352,240. Original SVG landscape **9,015 bytes**. MIT Phosphor icons chosen for consistent thin geometry, with server-rendering imports for static sections.
- CSS variables cover foreground/background/muted/surface/border, spacing, panel/pill radii, width and shadow. The main container is 1160px. No Tailwind, animation dependency, state store or duplicate design system.
- At the reference size: 720 × 64px floating nav at 22px; announcement near 162px; roughly 78px heavy headline; subtitle and CTA row follow the source's vertical rhythm. Mountains occupy the bottom 45%, with light distant ridges and dark foreground. Mobile uses a broader terrain crop and smaller type.
- Intentional differences: balanced line breaks for the owner's longer headline, original brand and terrain, working Explore/GitHub actions, and removal of all unrelated social proof. Vector terrain has smoother texture than the supplied raster. This is a close composition match, not a claim of pixel-identical artwork.

## Verification and reproduction

```sh
npm ci
npm run dev
# http://localhost:3000

# Browser QA against a production build (port 3000 must be free,
# or an already-running production server can be reused):
npm run build
npx playwright install chromium
npm run test:landing
```

An optional `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` selects an existing local Chromium. No machine-specific browser path is committed. Browser installation is free and local. No credentials are required by the marketing page or its browser tests; the API smoke checks use only liveness and unauthenticated denial.

- **9 production-browser tests PASS** at 1672 × 941, 1440 × 900, 1280 × 800, 768 × 1024, 390 × 844 and 360 × 800. Full-page and hero captures exist for each width. Tested navigation targets, GitHub destinations, source citation, Enter/Tab/Escape/outside dismissal/resize, skip link and reduced motion.
- **0 axe WCAG 2/2.1 A/AA violations** in all six layouts and the open mobile menu. No horizontal overflow, console/page errors, failed client requests or marketing API requests. Focus remains visible; static content stays readable without animation. Automated checks supplement visual/keyboard review; they are not an accessibility certification.
- Lighthouse 13.6.0, local production, one standard simulated mobile run: **97 performance / 100 accessibility / 100 best practices / 100 SEO**, FCP 0.8s, LCP 2.4s, TBT 100ms, CLS 0. Desktop preset: **100 / 100 / 100 / 100**, FCP 0.2s, LCP 0.5s, TBT 0ms, CLS 0. Local lab measurements, not hosted performance or field Core Web Vitals. Small upstream framework JS/render-blocking/discovery diagnostics remain; no performance score guarantee.
- Required lint, typecheck, unit tests (**499 / 28 files**), production build and formatting pass. OpenAPI freshness verifies **45 operations / 28 paths**; actual local HTTP health is 200 and unauthenticated identity is 401. Backend source, migrations and environment files are unchanged. Live Supabase/Gemini and isolated SQL suites were not rerun for this static frontend change.

Evidence: `.local/ui-review/landing-<width>-hero.png`, `landing-<width>-full.png`, `landing-mobile-menu.png`, `hero-comparison.png`, `hero-type-comparison.png`, `<section>-1440.png`, `<section>-390.png`, `browser-production.log`, `lighthouse-mobile.json`, `lighthouse-desktop.json`, plus the three sites' research captures. The root [design QA report](../design-qa.md) records the source comparison and fixes. These local review assets are intentionally excluded from Git.

## Remaining frontend scope

Next recommended milestone: Phase 9B, real Supabase authentication/session UI and a minimal authenticated entry, only when requested. Workspace onboarding, dashboards, projects, tasks, proposal review and knowledge screens are later milestones. No production domain or canonical URL is invented. The repository is private; visitors need GitHub permission to view its source.
