# Authentication design

Authority: the owner's `login-1440.png` and `signup-1440.png` screenshots for the complete card composition, with only the glass material taken from the supplied CSS. The follow-up instruction removes all blue/purple tint in favor of white/transparent glass. This replaces the earlier split artwork/form card and SVG distortion treatment. Scope: authentication routes only.

## Reference composition

- One centered card, maximum width **440px**, with **32px** desktop padding. Normal login is **440 by 519.8px** and signup **440 by 550.2px**, matching the reference crops' approximately 440 by 520/550px frames.
- A **44 by 44px** outlined mark, **14px** rounded corners, centered above the heading with **24px** bottom margin. Use the existing Phosphor **StackSimple**, 24px, bold, exactly as in the references; no large artwork panel.
- Self-hosted Inter. Centered heading: **20px / 600 / 1.3**, with an **8px** gap before the introduction. Introduction: **14px / 1.7**, muted foreground, **28px** bottom margin.
- Login copy: **Sign in to AI Work OS** and **Enter your email and password to continue.** Signup copy: **Create your account** and **Start a workspace or join your team with an invitation.**
- Form gap **20px**; label/input gap **8px**. Inputs retain the reference's approximately **46px** height, **10px** round corners, 16px input text and existing eye toggle. The owner's follow-up replaces their opaque fill with **8% white glass**, **15px blur / 180% saturation**, **40% white border** and a neutral inset reflection. The primary action is **44px** tall, with `#E5E5E5` fill, dark text, 10px round corners and an 18px arrow.
- Preserve the signup hint, **Use at least 8 characters.** Bottom account-navigation text sits **24px** after the submit button; its underlined link retains a 44px touch target. All normal copy, icons and controls follow the supplied screenshots. No sample profile/avatar/notification/content/button styles were imported.

## Neutral glass material

The supplied `.glass-card` owns only the material and its **20px round corners**; the sample's unrelated 400 by 300px dimensions and demo content are excluded.

```css
background: rgba(255, 255, 255, 0.08);
backdrop-filter: blur(15px) saturate(180%);
border: 0px solid rgba(255, 255, 255, 0.2);
box-shadow:
  0px 12px 40px 0 rgba(0, 0, 0, 0.3),
  inset 0 0 120px rgba(255, 255, 255, 0.08),
  inset 0px 0px 4px 2px rgba(255, 255, 255, 0.1);
overflow: hidden;
```

- The latest white/transparent instruction supersedes the sample's slate background, violet inset and navy shadow; every material color is now neutral.
- The newer input-bar instruction applies the same neutral glass fill/blur to the fields. Eye-button hover, active and keyboard-focus backgrounds remain fully transparent; its existing focus outline remains visible.
- Bright scenery made the reference's introductory gray text unreadable. A continuous 1px neutral `#161616` text halo surrounds headings, introductions and entered field text, preserving their fill, font and geometry without adding a backing panel or changing the clear card. The independent finish reviewer scored this contrast fix resolved and the new glass-input/eye-hover regression check clear.
- Standard backdrop declaration follows the WebKit declaration so production CSS preserves the supported property. No extra dark wash, gradient fade, left art panel, SVG displacement filter or pseudo-element material layer remains.
- Unsupported-backdrop fallback uses neutral `#171717` for readable controls. Form autofill also uses a neutral fill and light text/caret.

## Positioning and responsive behavior

- Main uses `100svh`, grid centering and symmetric `88px 40px` padding. The header is absolute/out of flow, so it does not offset the card from the viewport center.
- At 700px and below, use symmetric `96px 16px` main padding. At 480px and below, card padding becomes 24px to accommodate narrow screens. Both cards stay single-column at every width.
- Fitting cards remain centered horizontally and vertically; short viewports grow and scroll naturally below the header, preserving access to every field and action. Existing focus rings, touch targets, reduced motion and validation states remain.
- The fixed `/images/auth-watchtower.webp` landscape, its bytes, centered `cover` crop, page header and all marketing/dashboard surfaces are preserved. [Artwork provenance](../AUTH_ARTWORK.md).

## Behavior and evidence

Auth session verification, safe redirects, signup confirmation, password visibility, input attributes, pending/error states and all submit/callback logic remain unchanged. Confirmation/callback routes share the new material and compact frame.

Reference-normalized comparisons, production captures across seven viewport sizes, reduced-motion and 200% CSS-zoom evidence are under ignored `.local/auth-single-card/`. Glass-on captures are the actual product; temporary material/halo-off captures isolate foreground/reference fidelity only. Browser autofill was not visually automated; its existing neutral opaque fill is retained. Current QA is recorded in root `design-qa.md`; current tests and Git handoff are in `docs/PROGRESS.md`.
