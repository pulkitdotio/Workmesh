# Authentication background

`auth-watchtower.webp` is a faithful new rendering of the owner's original grayscale lookout-tower/forest reference, generated with the built-in image-generation tool on 2026-11-14. It is **1774 × 887 pixels / 708,008 bytes**. The original JPEG was supplied directly as a composition reference to preserve its small distant tower, moon, flat mountain/forest silhouettes, 2:1 aspect ratio and dark foreground. It replaces the earlier generated close-up interpretation.

Sharp encoded the generated PNG as lossless WebP at effort 6. Decoded RGB pixels were verified identical; no resizing, upscaling, sharpening or scene edit was applied. Auth-only CSS serves it locally, centered with `cover` across the viewport, without a background filter or overlay. See [auth design](../../docs/auth/DESIGN.md) and [exact generation prompt/provenance](../../docs/AUTH_ARTWORK.md).

# Footer artwork

`footer-seascape.webp` is an original illustration generated for AI Work OS with the built-in image-generation tool on 2026-11-13. It is **1672 × 941 pixels / 116,294 bytes**. Sharp encoded the generated PNG as WebP at quality 88, effort 6, without resizing, recoloring, cropping, or adding content. Source metadata is not retained.

The owner-provided Driftline screenshot was a composition/style reference only. None of its pixels, logo, text, or artwork was extracted into this asset. The original generated PNG and both owner references remain outside the shipping assets. [Exact generation prompt and provenance](../../docs/FOOTER_ARTWORK.md).

The footer uses Next Image with explicit dimensions, responsive sources, default quality 75, lazy loading, an empty alt, and a decorative `aria-hidden` wrapper. The image is served locally. No external image host, UI animation, or new runtime dependency is required.
