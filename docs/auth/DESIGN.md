# Authentication design

Authority: the owner's request for a sharper generated background almost exactly matching the original supplied JPEG (2026-11-14), following the earlier liquid-glass panel, centered card and faded join requests. Auth routes only. Preserve the original's distant small tower, flat grayscale silhouettes, mountain/moon positions and large black foreground rather than the previous detailed close-up interpretation.

## Composition

- One 820px-wide frame: brand artwork LEFT, existing form RIGHT. Minimum desktop height 430px; signup grows to fit its hint.
- Header sits outside layout flow. Main uses `100svh` and symmetric `88px 40px` padding, placing the card at the viewport center.
- At 700px and below, artwork stacks above the form. Symmetric `96px 20px` padding centers the card when it fits; short viewports scroll naturally without covering the header or clipping controls. Narrow gutters remain 16px.
- A fixed, full-viewport landscape uses `/images/auth-watchtower.webp`, centered with `cover` and no repeating, mask, added blur or page-wide overlay. Aspect ratio is preserved; narrow screens crop the sides around the central watchtower. The background stays viewport-sized when short pages scroll.
- The built-in image-generation tool used the original JPEG as an explicit composition reference for a faithful new rendering. Actual native output is **1774 by 887px**, with the original's 2:1 proportions and about 5.8 times its pixel count, saved as **708,008-byte lossless WebP**. Decoded pixels match the generated PNG exactly. No upscaling or sharpening is applied. [Exact prompt and provenance](../AUTH_ARTWORK.md).
- Header branding/navigation use near-white text, with matching focus and translucent hover/active states against the darker sky.

## Liquid material

- The shared shell is transparent and has no backdrop filter. Outer corners use the supplied 28px radius. The shared shell has no shadow and allows the right-panel glow to extend outside it.
- The single inline SVG definition uses the supplied fractal noise: frequency `0.001 0.001`, two octaves, seed 92, noise blur 2px, displacement 18, R/G channels.
- Only `.aw-auth-form-panel::after` uses the SVG filter, with a 30px-blur backdrop, negative layer order, isolation and no pointer events. The form content sits above it and is never displaced.
- Prefixed filter declarations precede the standard declarations: production CSS deduplication must retain the standard backdrop property for Chromium.
- The form tint is 64% black to keep the light form text readable over the new scenery. Its inset reflection is `0 0 13px -10px rgba(255,255,255,0.7)` and its outer glow is `0 0 21px -8px rgba(255,255,255,0.3)`. There is no white wash over the scenery.
- The artwork is opaque pure black, with no backdrop filter, displacement or scenery transmission. A narrow black-to-transparent fade lives on the form side: 28px desktop, 16px stacked, ending before the form text.
- A dark `#171717` form fallback applies when backdrop filtering is unavailable. No new motion or runtime library.

## Form and artwork

- Local Inter, heading 24px/500, existing copy, field rhythm, 16px input text and at least 44px controls remain.
- Normal form text and focus use `#FAFAFA`, with `#E0E0E0` secondary text. Inputs use 8% white fill, 55% white borders and pill corners. The primary action is near-white with charcoal text. Autofill uses dark fill and a light caret/text; hover and focus remain visible.
- Labels, autocomplete, password visibility, validation, pending/errors, confirmation, session and safe redirect logic are unchanged.
- Original mark and legacy mountain SVG bytes are unchanged; the legacy mountain is no longer used by auth. Desktop mark uses 4% insets; mobile uses a 92px art strip and 136 by 152px image; short phones use 64px / 96 by 108px.

Current background visual evidence: `.local/auth-original-match/`; earlier generated-background evidence: `.local/auth-generated/`; earlier material evidence: `.local/auth-literal/verified/`. Current verification and Git handoff: `docs/PROGRESS.md`.
