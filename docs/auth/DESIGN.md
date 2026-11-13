# Authentication design

Authority: the owner's 2026-11-14 auth redesign brief. This record applies only to
the `app/(auth)` routes and `.aw-auth-surface` styles; it defines no app-wide theme.

## Composition

- A clean `#FAF9F8` sky occupies the upper `45svh`; grayscale mountains fill below.
- One unified dark frosted-glass card contains static silver halftone artwork on
  the left and the existing account form on the right, with equal desktop columns.
- The card is at most `1000px` wide, at least `560px` tall, with a `22px` radius.
- Desktop form padding is `56px`; form gaps are `20px`, with `8px` label gaps.
- The header keeps the existing brand and home link; the main content is centered.

## Material and type

- Glass base: `#1E2121D6`, `20px` backdrop blur, `1px #FFFFFF45` border.
- The `110deg` overlay runs from `#0009` through `#00000019` at 46% to `#FFFFFF1F`.
- Shadow: `0 24px 64px #00000026`, plus an inset `0 1px 0 #FFFFFF16` highlight.
- Without backdrop-filter support, the card uses the solid `#343737` fallback.
- Local Inter remains the typeface, served from `public/fonts/InterVariable-latin.woff2`.
- Headings: `28px`, weight `550`, line-height `1.2`, tracking `-0.035em`.
- Labels: `13px/500`; inputs: `16px`; intro: `14px/1.6`; hints: `12px`.
- Main text is `#FAFAFA`; supporting text is `#DEDFDF`; labels use `#F1F3F1`.
- Inputs use `#1D202078` fill, `#929898` border and pill corners; primary action is `#101313`.

## Responsive behavior

- At `1000px` and below: card minimum height `530px`; form padding `44px 36px`.
- At `700px` and below: artwork stacks above the form; card radius `20px`, with no minimum height.
- Mobile artwork occupies `132px`, cropping a centered `210 × 235px` image; its divider becomes horizontal.
- Mobile form padding is `28px 28px 32px`; headings reduce to `26px`; page gutters are `20px`.
- At `360px` and below: page gutters become `16px`, form side padding `22px`.
- At mobile widths and heights of `650px` or less: artwork reduces to `72px` with a `120 × 134px` image.

## Functional constraints

- Keep existing Supabase sign-in, sign-up, confirmation, session, redirect and error behavior intact.
- Retain visible labels, autocomplete, password visibility, pending states, keyboard focus and the skip link.
- Inputs and primary actions are at least `48px` tall; other action targets retain `44px` minimums.
- Account navigation links have a `44px` minimum width and height; artwork is decorative and aria-hidden.
- Artwork stays static. This redesign adds no motion, libraries, providers or backend/API changes.

## Assets and evidence

- `public/images/auth-mountains.svg` is a grayscale derivative of unchanged `public/mountains.svg`.
- `public/images/auth-mark.svg` uses 2,726 deterministic sampled points from the exact brand rectangles
  and strokes in `src/components/landing/shared.tsx`, with depth and surrounding point texture.
- Regenerate both assets with `node scripts/generate-auth-art.mjs`; reference JPEGs are not shipped.
- Implementation: `src/components/workspace/auth.css`, `auth-artwork.tsx`, and `app/(auth)/layout.tsx`.
- Capture evidence: `.local/auth-redesign/after/`. Final check results belong in the run's completion report.
