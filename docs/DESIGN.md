---
name: AI Work OS — post-hero landing system
description: Inspectable product stories on a continuous black ground
colors:
  ground: "#090a0c"
  surface: "#101114"
  raised: "#15171b"
  ink: "#f5f5f3"
  silver: "#b1b5be"
  muted: "#9399a4"
  separator: "#27292e"
  overdue: "#dfbd91"
typography:
  display:
    fontFamily: "Instrument Sans, Arial, sans-serif"
    fontSize: "clamp(2.5rem, 4.45vw, 4rem)"
    fontWeight: 500
    lineHeight: 1.08
    letterSpacing: "-0.035em"
  headline:
    fontFamily: "Instrument Sans, Arial, sans-serif"
    fontSize: "clamp(2.125rem, 3.65vw, 3.25rem)"
    fontWeight: 500
    lineHeight: 1.08
    letterSpacing: "-0.035em"
  body:
    fontFamily: "Instrument Sans, Arial, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "Instrument Sans, Arial, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.6
rounded:
  action: "8px"
  workspace: "14px"
spacing:
  inline: "8px"
  control: "16px"
  detail: "24px"
  paragraph: "32px"
components:
  repository-action:
    backgroundColor: "#e8eaee"
    textColor: "#121417"
    rounded: "{rounded.action}"
    padding: "12px 20px"
    height: "50px"
  repository-action-hover:
    backgroundColor: "#ffffff"
  workspace:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.workspace}"
---

# Design system: content below the frozen hero

## Overview

**Creative North Star: "Inspectable work"**

The product is explained through readable task records, an explicit approval boundary, a causal dependency path and a verifiable source quotation. Each story has its own composition within one restrained dark world.

This is a derived implementation record, not a replacement brief. The owner-authored [root design.md](../design.md) remains authoritative and byte-identical. These tokens apply only inside `.landing-dark`. The approved header, hero, Inter typography, mountains, shared controls and global styles remain frozen.

**Key Characteristics:**

- Continuous black ground and quiet graphite working surfaces.
- Clear white headings and readable silver interface text.
- Distinct layouts serving actual product evidence.

## Colors

Near-black ground, two graphite surface levels and neutral text establish depth. Muted amber identifies overdue source work inside the illustrative UI only. Borders define meaningful document/workspace boundaries rather than wrapping every paragraph.

**The Scope Rule.** New colors and typography belong inside `.landing-dark`; never change root tokens to restyle this surface.

## Typography

Instrument Sans is self-hosted under SIL OFL, with Next's metric-adjusted Arial fallback. The normal-width variable subset weighs 38,708 bytes. Editorial roles use 400/500; selected UI headings and the repository action use 600. The original hero's Inter file and font loading remain unchanged.

Display reaches 64px; section headings reach 52px, dependency heading 56px and knowledge heading 48px. Body is 18px desktop/16px phone. Important UI and metadata are 14px throughout. Large headings use -0.035em tracking; body/labels use normal tracking. Phone headings range 34–42px; do not impose desktop line breaks there.

**The Reading Rule.** Demonstrations must remain inspectable at their displayed size. Do not shrink screenshots or labels to fit a denser scene.

## Layout

1248px maximum content width; 64px desktop side gutters, then 40px at 1180px, 32px at 900px, 20px at 700px and 16px at 370px. Section padding follows content rather than one universal spacer.

The reveal leads into a three-column workspace; its task detail disappears below 1180px and secondary sidebar below 900px. The collapsed workspace retains a visible overdue label. Planning and knowledge become single-column stories below 900px; the review sheet keeps a modest rightward offset on tablets. Below 700px, task rows expose titles before status/date and the dependency path changes from horizontal to vertical with directional arrows preserved.

## Elevation & Depth

Tonal surfaces and fine borders provide depth, without panel shadows or decorative glows. A short gradient **below** the hero continues its final terrain color into the black ground. No overlay enters the hero. Required content is visible at rest.

## Shapes

14px outer workspace/review/document corners, 8px repository action and circular dependency nodes. Internal sections use separators instead of nested rounded cards. No pill-shaped marketing card system.

## Components

Repository action: real GitHub destination, 50px minimum height, restrained background feedback and 600 weight. Citation: real source anchor, underlined text, 44px minimum height, visible focus and a target-highlighted source passage. Focus is a 2px light outline with 5px offset.

The proposal's lock and pending-review state communicate that approval has not occurred. All examples are static and labeled illustrative. Workspace navigation rows are presentation content, not fake buttons. Header navigation is outside this system.

Hover/target transitions are 150–180ms; reduced motion disables them. There are no entrance animations, scroll reveals or animation dependencies.

## Do's and Don'ts

- Do show product evidence at readable size.
- Do keep human approval and source provenance explicit.
- Do preserve directed relationships on phones.
- Don't change the approved hero through shared styles.
- Don't add repeated eyebrows, faded headline halves or feature-card filler.
- Don't invent customer proof, pricing, risk probabilities or operational demo controls.
