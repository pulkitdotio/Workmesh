# Authentication background

`auth-watchtower.webp` is new artwork generated for AI Work OS with the built-in image-generation tool on 2026-11-14, at the owner's request. It is **1672 × 941 pixels / 1,492,980 bytes**, replacing the earlier low-resolution owner-supplied JPEG. That JPEG was a scene/mood reference; its pixels are not used in the new asset.

Sharp encoded the generated PNG as lossless WebP at effort 6. Decoded RGB pixels were verified identical; no resizing, upscaling, sharpening or scene edit was applied. Auth-only CSS serves it locally, centered with `cover` across the viewport, without a background filter or overlay. See [auth design](../../docs/auth/DESIGN.md) and [exact generation prompt/provenance](../../docs/AUTH_ARTWORK.md).

# Footer artwork

`footer-seascape.webp` is an original illustration generated for AI Work OS with the built-in image-generation tool on 2026-11-13. It is **1672 × 941 pixels / 116,294 bytes**. Sharp encoded the generated PNG as WebP at quality 88, effort 6, without resizing, recoloring, cropping, or adding content. Source metadata is not retained.

The owner-provided Driftline screenshot was a composition/style reference only. None of its pixels, logo, text, or artwork was extracted into this asset. The original generated PNG and both owner references remain outside the shipping assets. [Exact generation prompt and provenance](../../docs/FOOTER_ARTWORK.md).

The footer uses Next Image with explicit dimensions, responsive sources, default quality 75, lazy loading, an empty alt, and a decorative `aria-hidden` wrapper. The image is served locally. No external image host, UI animation, or new runtime dependency is required.
