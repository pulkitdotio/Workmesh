# Authentication design

Authority: the owner's supplied liquid-glass code and request to affect only the right panel, center the card and fade the join. Auth routes only.

## Composition

- One 820px-wide frame: brand artwork LEFT, existing form RIGHT. Minimum desktop height 430px; signup grows to fit its hint.
- Header sits outside layout flow. Main uses `100svh` and symmetric `88px 40px` padding, placing the card at the viewport center.
- At 700px and below, artwork stacks above the form. Symmetric `96px 20px` padding centers the card when it fits; short viewports scroll naturally without covering the header or clipping controls. Narrow gutters remain 16px.
- Mountain asset, positioning, colors and upper 45% soft-white sky remain unchanged.

## Liquid material

- The shared shell is transparent and has no backdrop filter. Outer corners use the supplied 28px radius. The shared shell has no shadow and allows the right-panel glow to extend outside it.
- The single inline SVG definition uses the supplied fractal noise: frequency `0.012 0.012`, two octaves, seed 92, noise blur 2px, displacement 85, R/G channels.
- Only `.aw-auth-form-panel::after` uses the SVG filter, with a zero-blur backdrop, negative layer order, isolation and no pointer events. The form content sits above it and is never displaced.
- Prefixed filter declarations precede the standard declarations: production CSS deduplication must retain the standard backdrop property for Chromium.
- The form tint is exactly transparent, matching the supplied code. Its inset reflection is `0 0 5px -2px rgba(255,255,255,0.7)` and its outer glow is `0 0 21px -8px rgba(255,255,255,0.3)`. There is no white wash over the scenery.
- The artwork has no backdrop filter or displacement. Its static dark tint fades to transparent over its last 96px (32px when stacked), leaving the right material unmodified.
- A light `#F1F1EF` form fallback applies when backdrop filtering is unavailable. No new motion, runtime library or asset.

## Form and artwork

- Local Inter, heading 24px/500, existing copy, field rhythm, 16px input text and at least 44px controls remain.
- Normal form text and focus use charcoal (`#171B1B` / `#343737`) for the now-clear backdrop; inputs use translucent white, `#606666` borders and pill corners. Primary action stays dark with white text.
- Labels, autocomplete, password visibility, validation, pending/errors, confirmation, session and safe redirect logic are unchanged.
- Original mark and mountain SVG bytes are unchanged. Desktop mark uses 4% insets; mobile uses a 92px art strip and 136 by 152px image; short phones use 64px / 96 by 108px.

Evidence: `.local/auth-literal/verified/`; current verification and Git handoff: `docs/PROGRESS.md`.
