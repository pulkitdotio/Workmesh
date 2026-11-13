# Authentication design

Authority: the owner's 2026-11-14 glass-reference correction. Auth routes only;
no global theme, landscape, brand geometry or authentication behavior changes.

## Compact glass object

- One frame, artwork LEFT / form RIGHT. Desktop width `820px`, minimum height `430px`; signup may grow to fit its hint. Equal columns remain through tablet.
- Main padding `64px 40px 48px` places the smaller object slightly lower over the existing scenery.
- Base tint `#0D101014` (8% alpha), directional smoke `#0C0E0ECC` to `#151818B8` at 43% to `#171B1B99` at 58%. The form end retains about 37% backdrop contribution.
- Backdrop blur `12px`, border `1px #FFFFFF30`, radius `16px`.
- Shadow `0 12px 32px #0000001A`; inset upper-edge highlight `0 1px 0 #FFFFFF24`. A fading divider joins both halves.
- Solid `#343737` fallback when backdrop filtering is unavailable.

## Form

- Existing local Inter; heading `24px/500`, line-height 1.2, tracking -0.025em.
- Intro 14px; labels 13px; inputs 16px; helper text 12px.
- Supporting text `#F2F3F2`; labels `#FAFAFA` for readable glass contrast.
- Form padding `32px 34px`, field gap 6px, form gap 14px, account-navigation margin 14px.
- Inputs: `#0E12121F` translucent fill, `#BABEBE` outline, true pill corners; primary `#0B0E0EE6`.
- Inputs/buttons remain at least 44px tall; navigation/toggle targets retain 44px minimums. Autofill, focus, labels and existing behavior are preserved.

## Responsive and artwork

- At 1000px and below: form padding `30px 28px`, card minimum height 430px.
- At 700px and below: artwork above form, no card minimum height, 24px form padding, 92px art strip; page gutters 20px (16px at 360px and below).
- Mobile logo image: 136 by 152px, centered with a 4px downward optical offset to retain its complete silhouette. Short mobile viewports use a 64px art strip and 96 by 108px image with a 3px offset.
- Desktop image occupies absolute 4% insets, so its intrinsic aspect no longer forces an oversized card. Brightness 1.12 and a restrained internal reflection integrate the points with the smoke.
- Mark and landscape asset bytes are unchanged: `public/images/auth-mark.svg` is the deterministic 2726-point shared brand; `auth-mountains.svg` is the existing grayscale derivative of unchanged `public/mountains.svg`.
- Background keeps its `#FAF9F8` upper 45% and fixed mountain composition. No motion, new assets or libraries.
- Regeneration remains `node scripts/generate-auth-art.mjs`; reference JPEGs are never shipped.

Evidence: `.local/auth-glass/{before,after}/`. Functional auth code is untouched;
see `docs/PROGRESS.md` for scoped checks and Git handoff.
