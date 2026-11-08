# AI Work OS — Landing Page Redesign Brief

**Status:** Owner-authored visual direction for Phase 9A-R (landing-page redesign).  
**Scope:** The public landing page **below the existing hero only**.  
**Priority:** This file plus the owner's reference screenshots govern visual decisions. Backend and hero preservation override everything else.

## 1. The brief in one sentence

Keep the existing grayscale mountain hero **exactly as it is**; replace everything beneath it with a sophisticated, predominantly black, editorial, product-led SaaS landing page whose quality, restraint, typography, and detail are comparable to the supplied Polar, Linear, and EasyUI screenshots.

This is a **redesign**, not a polish pass on the existing below-the-fold sections. The current lower page is an anti-reference for typography, section rhythm, and light-background treatment. Preserve product truth and useful functionality; rebuild the visual language.

## 2. What is already approved — DO NOT CHANGE

The current hero is approved. Its visual composition and behavior are **frozen** on desktop, tablet, and mobile:

- Floating white pill navigation, brand, links, GitHub/Explore actions, mobile disclosure.
- Announcement pill, exact H1 text, subtitle, CTAs, typography and their wrapping.
- Hero height, top spacing, white/soft-gray background, alignment, shadows, and all responsive rules.
- Original layered mountain SVG artwork, positioning, tone, scaling, transition into the next section.
- Existing hero semantics, accessibility, and interaction behavior.

This freeze includes `Hero`, its header, all hero/header CSS rules, and `/mountains.svg`. **Do not change global fonts, reset rules, colors, tokens, buttons, or layout rules if doing so changes the hero.** Scope new styling within a below-the-fold wrapper. The only permitted code-level changes near the hero are nonvisual composition changes that keep it **pixel-equivalent**; document these if unavoidable.

Before editing: capture baseline desktop/mobile hero screenshots and the current Git diff. After editing: compare the same viewport sizes and verify the hero remains visually unchanged. A better-looking revised hero is still a failure.

## 3. Source-of-truth hierarchy

1. **Explicit user direction**, especially hero preservation and black background below the hero.
2. **Owner-supplied full-page screenshots** of `polar.sh`, `linear.app`, and `easyui.site`, placed in the repository root. Inspect the actual images; filenames/extensions may vary.
3. **The existing approved hero** as a preserved boundary and brand transition.
4. **Live rendered reference websites**, inspected in a browser for layout, pacing, behavior, mobile treatment, and detail. Their current pages may differ from the supplied screenshots; do not silently substitute today's live site for the owner's chosen screenshot.
5. **This design.md** for product framing, constraints, design principles, and acceptance criteria.
6. Existing Phase 9A components as product/implementation evidence, **not** as a required lower-page layout.

The additional image labeled or identifiable as a SaaS landing-page **anatomy diagram** is an optional *structural diagnostic*, not a mandatory section list or art direction. We do **not** need pricing, partners, testimonials, FAQs, customer counters, or a newsletter because the diagram includes them. Use only sections justified by this product.

If references conflict, preserve the nonnegotiable brief and document one intentional design decision. Do not combine conflicting reference styles into a generic compromise.

## 4. Product truth and audience

**Product:** AI Work OS, an AI-assisted operating system for small product/engineering teams.

**Audience:** Technical founders, software builders, startup teams, engineering/product leads, and portfolio reviewers who want to understand a complex capability quickly.

**Actual capabilities:**

- Authenticated multi-tenant team workspaces and role-managed collaboration.
- Projects, tasks, priorities, assignments, comments, due dates, and dependencies.
- An AI plan proposed from a brief, **explicitly reviewed and approved by a human** before creating tasks.
- Deterministic blocked/overdue/dependency-path risk computation, plus grounded health statements.
- Markdown/plain-text team documents, manual embedding/reindexing, tenant-scoped semantic search, and cited/quoted answers.
- Transactional audit history and permission enforcement.

**What is NOT available:** paid plans, active customer logos/testimonials, public production hosting, autonomous AI task execution, predictive risk percentages, chat/video, PDF import, built-in notifications, enterprise compliance certifications, automatic background indexing, unlimited usage, real-time collaborative editing.

Do not suggest the product is publicly hosted or available to customers. Static, clearly synthetic demo previews are acceptable. Functional CTAs must link to existing anchors or the real GitHub repository until authentication UI exists.

## 5. Visual identity — after the hero

**Core direction:** Black, precise, cinematic, product-first, technical but not cyberpunk. The dark world should feel designed, not like default `background: #000` with cards pasted over it.

**Ground:** near-black `#090A0C` or `#0B0C0E`; very dark graphite sections such as `#101114`, with occasional slightly raised panels `#15171B`. The page background stays black/dark all the way through the final CTA and footer. No large white, cream, light gray, or off-white **section** backgrounds after the hero.

**Text:** principal near-white `#F5F5F3`; supporting silver-gray around `#B1B5BE`; restrained tertiary gray only for truly tertiary roles. Maintain WCAG contrast on actual rendered surfaces; these are starting points, not blind hardcoded values.

**Borders:** 1px low-contrast graphite (`#27292E`), used only to define meaningful surfaces. Avoid an all-cards page and excess outlines.

**Accent:** primarily monochrome. Use a tiny controlled neutral-white/silver highlight or carefully justified status colors **inside illustrative product UI only**. Do not introduce a trendy purple gradient, fluorescent palette, or a different brand accent in every section.

**Depth:** layering through controlled lighting, image crops, fine borders, overlap, background falloff, and content scale. No stacks of glowing cards or ubiquitous blurry halos.

**Hero handoff:** the hero ends in dark mountain terrain. Continue that darkness into the first post-hero section as a deliberate, seamless transition. Do not replace, recolor, clip, or overlay the mountains; solve the transition in the content that follows.

All new colors and tokens must be **scoped to the post-hero marketing content**, e.g. `.landing-dark`. Do not reset root tokens, global text sizes, or selectors shared with the approved hero.

## 6. Typography: a primary design problem to solve

The current lower page feels templated partly because it repeats small eyebrow labels, soft-weight headlines, gray second-line spans, muted explanations, and tiny dashboard text. Break those habits.

- Use an intentional, excellent-quality open-license sans family for below-the-fold editorial typography. **Instrument Sans** is a candidate, subject to real font/metric inspection; another coherent face chosen from reference study is acceptable. One primary family is preferred. Keep the hero's existing Inter and metrics **unchanged**.
- Treat type as a compositional element: decisive large headings, strong but not over-heavy weight, clear line lengths, simple rhythm, and expressive sizing where earned.
- Avoid arbitrary `font-weight: 560/580` as the default headline look. Establish a few purposeful roles (display / section / product title / body / UI label / metadata).
- Example desktop section headline range: `clamp(2.75rem, 4.8vw, 4.75rem)`; adjust optically to actual family and content. Mobile scales must preserve word shapes and line lengths.
- Use purposeful negative letter spacing for large type only; start near `-0.035em` and tune to the face. Do not over-tighten paragraph or small UI text.
- Body prose typically `16–18px`, comfortable leading, roughly 48–72 characters per line; important interface text must not be unreadably small.
- Product preview hierarchy must remain legible at common laptop widths, not only when zoomed into a full-page screenshot. No wall of 9–11px labels.
- Do not build every section heading from a black/white line followed by a faded-gray line. Use one strong readable headline and let the composition create contrast.
- **Delete most eyebrow/kicker labels.** Do not add a micro-label above every headline. Only use a label when it is real UI metadata or an essential accessibility/organizational cue.
- Avoid gratuitous all caps, faux-terminal/monospaced labels, excessive tracking, decorative italics, forced line breaks, and gradient type.
- Verify typography at 200% browser zoom and narrow widths; check fallback behavior and webfont loading. Avoid layout shifts.

## 7. Visual storytelling and structure

This is **not** a landing-page template checklist. Each section must demonstrate a different product truth and justify the vertical space it occupies.

### 0. Existing hero — LOCKED

No changes. Same appearance and behavior at every breakpoint.

### 1. Product in context — the immersive reveal

First dark section directly beneath the mountains. Use one large, genuinely legible **dark-theme software preview** occupying much of the visual field, composed with precise browser chrome and believable task/project data. Pair it with one exceptionally concise editorial headline and minimal copy.

Do not put a huge white dashboard window onto a black section. Rework the preview design into a dark software interface. Prefer authentic information architecture, task hierarchy, meaningful status states, and substantial negative space over card-shaped placeholders or decorative numbers. This preview should be the strongest piece of evidence that the product exists.

### 2. Plan with AI, decide as a team

Show the actual **brief → proposed structured tasks/dependencies → explicit approval** workflow. A sophisticated dual-pane or progressive composition is appropriate, but it must not repeat Section 1's giant screenshot layout. Reveal the transaction's meaning: nothing becomes a real work item until an authorized human approves.

Keep it calm, legible, and accurate. Use no fake interactive buttons unless they genuinely work; static visual previews must not masquerade as operational app controls.

### 3. Dependencies and execution risks

Give the dependency relationship its own distinct visual grammar. A clear directed path such as **Backend API → Frontend Integration → QA → Launch** is appropriate. Show why a delayed prerequisite matters through an emphasized path and concise explanation. Use actual dependency edges and directional semantics, not a generic vertical stack of identical rounded cards. No synthetic 'AI risk score' or predictive percentages.

### 4. Knowledge, with provenance

A precise document-search and answer/citation visual. Show a realistic snippet, a well-formed query, and a traceable source reference. Feature the citation relationship rather than decorative chat bubbles. This is source-grounded retrieval, not an omniscient AI chatbot.

### 5. Final invitation and footer

End with one short, confident closing statement and one **real** primary action, usually linking to GitHub until a legitimate sign-in route is available. Keep the final band and footer dark. Use a purposeful ending, not a giant generic gradient CTA card.

**Editorial discretion:** You may combine or trim sections if the finished page is stronger and each actual core capability is still communicated. Do not add new sections to fill a template. No pricing, logos, testimonials, FAQ, fictitious metrics, compliance badges, blog, or newsletter.

## 8. Layout and pacing

- The first post-hero section may be more immersive and asymmetrical than the old page. Do not default to identical `heading left / helper text right / giant card below` on every section.
- Create a recognizable rhythm of **open space → one dominant product visual → closely related explanatory detail → next visual story**.
- Each section should have a distinct information hierarchy: product reveal, transaction/workflow, causal dependency story, document/evidence story, close.
- Use a stable max-width grid (approximately 1180–1280px depending on browser research) but allow purposeful bleed, asymmetric cropping and offsets.
- Vertical space is deliberate, not an excuse for underdeveloped content. Avoid enormous empty gaps and uniform 128px padding everywhere.
- Full-bleed or large product visuals may anchor dark sections; do not repeat screenshot-in-rounded-white-card presentations.
- Avoid nested cards, tiled feature grids, repetitive icon boxes, gradient blobs, random floating chips, synthetic metrics, and status-badge soup.
- Keep main reading paths obvious at a glance. Every visual should serve a product claim.

## 9. Motion and components

- Motion should communicate entrance, change, or spatial relationship; use few purposeful moments, not an identical scroll animation in every section.
- Prefer CSS for simple hover/focus and reveal behavior. Use EasyUI components only after examining actual source/license/dependencies and when they tangibly improve the specific interaction. Do not install a large animation stack just to satisfy a component-library name.
- Honor reduced motion and keyboard navigation. Never hide required content behind interaction or animation.
- Product mockups can be static, but apparent controls must be clearly illustrative or actually functional.
- Every live CTA/anchor works. Preserve existing Product/Features/How it Works navigation targets or remap section IDs **without altering the approved nav's markup or visual appearance**.

## 10. Impeccable skill — required workflow

The owner has installed **pbakaus/impeccable** in VS Code. It must be **used**, not merely cited.

- Discover the installed version and read the actual `SKILL.md`. For Codex, the entry point is normally **`$impeccable`**, not an assumed Claude-style slash command.
- From the project root, run the skill's **context setup once per session**, using its own installed launcher and OS-specific instructions. On Windows the skill describes `scripts/impeccable.cmd` as a fallback when `sh` is unavailable.
- Explicitly read this **root `design.md`** and the supplied screenshots before planning. Impeccable commonly uses uppercase `DESIGN.md` and `PRODUCT.md`: if the installed version requires uppercase files, safely supply this user-owned brief as its durable visual authority. Never auto-generate a conflicting old-design `DESIGN.md` over this direction; do not overwrite the user-provided `design.md`.
- Use the **Persuade** visitor mode for this landing page. The brief clearly calls for a **replacement visual world below the hero**, not a whole-site redesign.
- Run a real **critique** of the current **below-the-fold** page using browser and detector evidence; keep the hero out of redesign scope.
- Work through typography (`typeset`) and composition/spacing (`layout`) with the relevant installed playbooks. Read `craft-floor.md` immediately before UI edits as the skill directs.
- Use `distill` to remove redundant copy, labels, card scaffolding and gratuitous sections; `quieter` only where visual noise remains; `polish` for finish; and `audit` for responsiveness, accessibility and performance. Run skills according to their instructions and target paths, not by simulating command names in the final report.
- Run Impeccable's deterministic anti-slop detector on the changed UI files and, where supported, the rendered local URL. Act on real findings, recording narrow intentional exceptions only with reason.
- Avoid Impeccable live-mode auto-apply or other workflows that launch a second unrestricted coding agent; normal Codex browser inspection is sufficient. Do not relax repository permissions or transmit secrets to browser/skill tooling.
- Verification must include a **hero before/after screenshot comparison** and at least one batched post-hero desktop/mobile review.

## 11. Implementation and quality boundaries

- Next.js App Router, existing React/TypeScript stack. Keep static marketing rendering server-first.
- No backend changes: 45 existing API operations, Auth, Drizzle, migrations, Gemini, and Supabase remain untouched.
- Avoid modifying the original hero, navbar, shared global tokens or SVG. Isolate new typography and dark surfaces under a new wrapper.
- Use the minimum viable component structure with clear responsibilities; do not overengineer or add unnecessary dependencies.
- No new authenticated frontend screens; no fake auth or dashboard links.
- No real Gemini calls, Supabase mutations, or billing changes for this redesign.
- All preview data remains synthetic and clearly presented as such.
- Accessibility: WCAG AA text contrast, proper landmarks, keyboard/focus, no hidden product content, reduced-motion, zoom and touch responsiveness.
- Performance: responsive vector/images, stable dimensions, minimal client JS, no layout shift, sensible text loading.
- QA desktop 1440x900 and 1280x800, tablet 768x1024, phone 390x844 and a narrow phone; inspect the hero separately at identical viewport size pre/post.
- Run lint, typecheck, offline tests (existing baseline 499), build, formatting, relevant browser/accessibility tests and OpenAPI route checks. Do not claim unchanged hero without visual proof.
- Record actual reference screenshot filenames, chosen design decisions, Impeccable invocation/results, visual QA evidence, and any remaining gaps in documentation.

## 12. Approval gate

This redesign is acceptable when a reviewer sees:

1. **The hero is visually unchanged**, including header/navigation, mountain landscape, typography, desktop and mobile composition.
2. **Everything below the hero is consistently black/dark**, through the footer, with no large light sections or white dashboard preview.
3. Typography reads like a deliberate editorial brand, not generic stacked AI template sections.
4. Each product capability is shown through a different, credible, well-composed product visual.
5. Reference screenshots visibly inform hierarchy, spacing, crops and details, without copied logos/assets or irrelevant sections.
6. Impeccable was genuinely run, and its critique, typography, layout, distillation and audit findings were applied where relevant.
7. The site works, remains accessible and fast, and the **completed backend is untouched**.

**A Lighthouse score is not proof of visual quality. Visual judgment and side-by-side reference comparison are mandatory.**
