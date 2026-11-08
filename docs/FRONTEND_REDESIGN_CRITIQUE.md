# Phase 9A-R critique record

The owner rejected the lower page's visual design, while approving and freezing the hero. This review predates implementation, at commit `b8fb460307c32cb76e3a347304862f28efec4637`. Both independently assigned reviewers were bounded to read-only browser/source/reference inspection. Neither edited files, accessed secrets, committed or touched the backend.

## Independent assessment A: visual hierarchy and product comprehension

- P1: dark opening followed by a white preview and pale sections fractured the page into unrelated visual worlds.
- P1: product evidence was miniature: task text 10px desktop/9px phone, status 8px/7px and approval/citation 10px/9px.
- P1: repeated eyebrow, two-tone heading, left-title/right-helper and bordered-panel templates made unrelated product stories feel interchangeable.
- P2: a vertical stack with dashed lines did not clearly distinguish the delayed prerequisite from downstream impact.
- P2: phone knowledge content presented the document before the question, requiring recall and an excessive scroll to connect evidence and answer.

Strengths to keep: truthful synthetic data, conditional approval, deterministic risks, exact source quotations and real destinations. The reviewer scored applicable Nielsen heuristics 18/28; help, error recovery and efficiency were not applicable to this static page. This is a diagnostic, not a product usability study.

## Independent assessment B: actual Impeccable detector

Installed version: 4.8.1. The source detector returned `[]` for class-based TSX, illustrating why source-only checks were insufficient. The rendered URL detector ran unfiltered at 1440×900 and 390×844 with no consent/overlay hiding.

Original whole-page findings: 79 desktop / 76 phone. After identifying frozen hero findings, the relevant lower-page counts were **78 desktop (33 primary, 45 advisory)** and **74 phone (45 primary, 29 advisory)**. Most were tiny/undersized UI text. Other findings included repeated project-context text, overused font styling, a line straggler and contrast advice. Repeated navigation context and a font-style signal were evaluated as contextual, not equivalent to accessibility failures.

No overflow at 320/390/768/1280/1440; no browser errors. Those good technical metrics did not address visual inconsistency, repetitive composition or unreadable evidence.

## Consolidated changes

The main context replaced the rejected visual structures: one dark workspace; open editorial copy beside a review sheet; an actual directed cause/effect path; and a question-first answer/source document. Removed eyebrow repetition, faded headline halves, decorative browser dots and filler principles. Kept all required product truth.

Instrument Sans provides a scoped editorial system. Product labels, statuses, approval boundary and citation are now at least 14px. The first visual batch found remaining 12px supporting labels; the second batch raised them to 14px before final review.

## Final detector, without rule suppression

Source: `[]`. Rendered desktop: **2 findings**, one relevant warning (the project name occurs in breadcrumb/sidebar/title) plus the frozen hero subtitle's analytic-gradient contrast advisory. Repetition preserves useful information architecture.

Rendered phone: **3 findings**, one relevant advisory (`complete.` ends the exact source quotation), plus the frozen announcement's 11px warning and frozen hero subtitle advisory. Preserve exact quoted words; this wrapping advisory is accepted. Full axe A/AA testing reports zero violations. The detector's gradient estimate and axe differ; neither authorizes changing the owner's frozen hero.

No rule was disabled or hidden to obtain these counts. No live auto-apply or unrestricted secondary coding process ran. Mechanical output is evidence, not proof of premium design. [Visual QA](../design-qa.md) records screenshot judgment and the separate finish review.

The final detector preceded the finish-review correction batch. Per the installed finish workflow it was not rerun after that batch; the changed breakpoint/overdue label were verified through recaptured screenshots, axe and browser regressions. Counts describe that actual detector capture, not a fabricated post-correction scan.

## Independent finish assessment

Fresh read-only reviewer: **fix** for the cramped tablet planning/knowledge layout and color-only overdue indication in collapsed previews. Main-context corrections: stack both editorial stories at 900px, keep a deliberate review-sheet offset, and show explicit overdue text when selected-task detail disappears. Rebuilt/replaced the same five viewport captures.

Verdict pass: **both fixes resolved**, no observed batch regressions, **ship** for those scored fixes. Preserve the frozen hero, varied product grammar, approval boundary, attributed quotation and restrained palette. This bounded verdict is not described as a fresh full-surface audit.
