# HeroUI middle-section reference audit

Research date: 2026-11-17. Scope: the public landing page between `Hero` and the unchanged `FooterTransition`. The current owner request supersedes only the historical middle-page freeze and older Polar/Linear/EasyUI art direction. No deployment or remote write is authorized.

## Observed reference

Opened https://heroui.com/ and https://getaiworkos.vercel.app/ in actual local Chromium using the installed Playwright package. HeroUI was inspected at 1440×900, 768×1024, 390×844 and 360×800, including full-page captures and the Products, Open Source/device, Pro, templates, Agents, HeroSpace and MCP compositions. An initial light-mode inspection was followed by explicit dark-mode capture to match the owner's screenshot. HeroUI's transient Pro promotion can cover part of the product showcase; it is not part of the composition being adapted.

Local evidence (ignored, retained on this machine): `.local/heroui-middle/reference-full-{width}.png`, `reference-section-{1..8}-{width}.png`, `reference-dark-measurements.json`. Live AI Work OS baseline: `live-before-full-{1440,390}.png`. Clean local protected baselines: `before-hero-*`, `before-hero-hover-*`, `before-footer-*`, `before-transition-*` at 1440/1280/768/390/360/320. Development controls are excluded from clean local captures. Historical reference images and source digest manifest are retained.

| Measured item                    | Desktop, 1440px                                                                              | Phone, 390px                                            |
| -------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Outer container / actual content | 1200px / 1152px, content begins x=144                                                        | 390px / 350px, 20px gutters                             |
| Major section interval           | 160px                                                                                        | 72px                                                    |
| Display type                     | `heroSans`, 48px, weight 500, −0.72px tracking; actual two-line box 96px                     | 32–34px, 36–38px leading, −0.64/−0.68px tracking        |
| Body family                      | Inter, 16px/24px                                                                             | Inter, 16px/24px                                        |
| Heading/description relationship | left display, right paragraph; 48px gap, aligned at bottom                                   | stacked with 16px gap                                   |
| Heading → major visual           | 48px                                                                                         | 32px                                                    |
| Device presentation              | 1152×700, 40px corners                                                                       | 350×500, 28px corners; reart-directed crop              |
| Pro capability grid              | 3 columns; 24px gaps; 2 rows, total 640px                                                    | horizontal rail, 12px gaps; not a shrunken desktop grid |
| Templates immersion              | near full viewport (1408px at 1440), 48px corners, centered heading, nested app, bottom mask | 350px wide, 620px visual, 28px corners, no bottom mask  |
| HeroSpace image                  | 1152×700; 40px corners                                                                       | 350×400; 28px corners                                   |
| MCP diagram                      | 1152×500                                                                                     | 350×404                                                 |

The Products composition uses a row of four independently framed product crops, one expanded panel, narrow companions, 12–16px-class corner treatments and descriptive tabs beneath. It changes the active crop on pointer interaction. The Agents composition puts a tall answer panel over a full product view, followed by four unboxed capability descriptions. HeroSpace is an immersive, rounded landscape with the application rising from the bottom. The MCP section is a centered connector diagram with intentional empty space; it is studied but not implemented because adding integration logos would imply unsupported capabilities.

Typography/behavior: solid white and muted neutral headlines (no gradient text); restrained blue/purple lighting belongs to image frames rather than all chrome. Public library controls use separate hover/pressed colors, capability-gated hover, scale(0.97) press and explicit reduced-motion overrides. Site sections are ordinary document flow; preview-specific sticky/overlaid layers do not require scroll-jacking. The implementation will use static server-rendered examples and immediate keyboard focus, with motion only on actual links. No blanket reveal or simulated live approval.

## Verified public code and provenance

Inspected the public `v3` repository through GitHub's connector and primary raw sources. An official marketing-source search did not establish a public repository matching the current homepage. Do not mistake documentation source for marketing source.

| Source                                                                                                                                                        | What was inspected                                                                | Use                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| [Docs home](<https://github.com/heroui-inc/heroui/blob/v3/apps/docs/src/app/%5Blang%5D/(home)/page.tsx>), blob `af6132b15f14bed353b32c0b24214112bbecedc7`     | Explicit separate-website comment and docs redirect                               | Provenance evidence; no homepage JSX available here                             |
| [Card component](https://github.com/heroui-inc/heroui/blob/v3/packages/react/src/components/card/card.tsx), blob `3f73fc5f751f54cbd9fedf3b6a01966ecfe4066b`   | Compound semantic title/content slots, surface context                            | Source-informed grouping; no code copied                                        |
| [Card styles](https://github.com/heroui-inc/heroui/blob/v3/packages/styles/components/card.css)                                                               | Surface variants, 4-unit padding, title/description hierarchy                     | Source-informed surface hierarchy; no code copied                               |
| [Button styles](https://github.com/heroui-inc/heroui/blob/v3/packages/styles/components/button.css)                                                           | Separate background/press states, focus, hover media and motion-reduce ordering   | Interaction principles independently implemented in scoped CSS                  |
| [Theme variables](https://github.com/heroui-inc/heroui/blob/v3/packages/styles/themes/default/variables.css), blob `a5e440c0750151ebe0be58b9f679d797171ef53f` | 0.25rem spacing, surface/overlay distinction, 1px boundaries, semantic text roles | Source-informed tokens; no global import                                        |
| [Docs styles directory](https://github.com/heroui-inc/heroui/tree/v3/apps/docs/src/styles)                                                                    | Contains `theme-presets.css`, not marketing homepage CSS                          | Confirms source boundary                                                        |
| [LICENSE](https://github.com/heroui-inc/heroui/blob/v3/LICENSE)                                                                                               | Apache-2.0                                                                        | Applies to covered library code, not assumed to cover separate marketing assets |

All shipped compositions are independently authored browser reconstructions. No HeroUI logos, fonts, customer marks, images, testimonials, financial figures, premium templates or source code are transplanted. No HeroUI dependency or Tailwind migration is needed. Existing licensed Instrument Sans and Phosphor icons remain. Unslop critique methodology: Damir Sokolovsky [@heydamir](https://x.com/heydamir), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## Section mapping and implementation contract

| AI Work OS section                   | Reference composition                                     | Concrete adaptation                                                                                                                                                                                                       |
| ------------------------------------ | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Connected project, `#product`        | Products: “All you need to ship…”                         | Unequal-width row with a dominant project view and close crops of tasks, a pending proposal and a source document; thin linked labels underneath. Mobile recomposes into a readable project panel and compact companions. |
| Human-reviewed plan, `#how-it-works` | Pro/templates: “Start closer to finished”                 | Large near-viewport rounded stage, centered editorial title, a prominent Plan Studio with a brief and proposed-task list. Explicit pending state; no apparent approval control that commits work.                         |
| Dependency evidence, `#features`     | Open Source: “One look, on web and mobile”                | One wide diagram display with an overlapping, narrower evidence inspector. These are project views, not a claim of a native phone app. Directed path reflows vertically on mobile.                                        |
| Document answers, `#knowledge`       | Agents: “Turn every product into an AI-native experience” | A large source document behind a tall foreground answer panel. Citation actually focuses the exact marked source passage. Unboxed supporting facts below.                                                                 |
| Team execution                       | HeroSpace: “Everything that matters, in one workspace”    | Large blue-framed workspace view with task ownership, due dates and a selected task discussion. Real signup/login links end the story above the original transition.                                                      |

Product truth checked against PRD, frontend implementation/routes, app design, Plan Studio code and existing landing fixtures. One synthetic Onboarding launch snapshot (Nov 15): Backend API → Frontend Integration → QA → Launch. API due Nov 14 remains in progress; successors are affected through actual illustrated edges. Proposed tasks are a separate pending example, not committed state. Knowledge repeats the exact supplied synthetic release-criteria passage. No live data or credentials are read.

## Design diagnosis and fixed direction

Existing middle evidence: four very wide black panels, oversized repeated type, sparse UI and weak separation between product information and illustrative scaffolding. The redesign replaces their structure.

- Product: an AI-assisted project workspace for small product and engineering teams.
- Character: exact, composed, accountable.
- World: a team's project, proposal, dependency map and source documents; HeroUI's measured display anatomy.
- Moments: the large review stage and immersive workspace frame carry restrained blue/violet light. Operational UI stays neutral.
- Signature: the same four-task chain connects proposal, work, risk and evidence.

Instrument Sans 400/500/600 is scoped to `.landing-dark`. Display 48px desktop and 32–36px phone, prose 16px/24–26px, product copy 13–16px with a readable mobile reflow. No global type changes. Equal 1152px content edges, 160px desktop and 72–88px phone section rhythm, 48/32px headline-to-visual gaps. UI fragments have tighter 4-unit spacing. Interaction purpose is navigation and source verification; content never depends on hover or animation.

Installed skills read: Impeccable 4.8.1 (context and existing surface brief loaded once, new-work, craft-floor, typeset/layout), Taste 2.5.1, Unslop and Emil Design Engineering. The owner's selected screenshot, protected boundaries and existing Next app override random direction selection, extra interviews, global kit replacement, photograph generation, forced animation and whole-page one-screen gates. Historical root `design.md` stays unchanged; this scoped document records the replacement direction.

## Verification plan

Keep the old full-page digest JSON as historical evidence. Check its protected-file subset, and replace obsolete full-page pixel comparison with independently cropped header/hero, footer and transition comparisons at identical widths. Add content, anchors, synthetic disclosure, citation, no-public-API-call, mobile/reflow, keyboard, reduced-motion and axe assertions. Run lint, types, build, offline tests and the landing suite; record actual results after execution. Leave pre-existing `next.config.ts` and pnpm changes untouched. No database/migrations/AI/deployment operations.
