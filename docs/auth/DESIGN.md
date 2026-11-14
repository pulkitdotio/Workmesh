# Authentication design - original UI restored

Authority: the owner's request to restore the original login/signup UI shown in `.local/auth-redesign/before/login-1440.png` and `signup-1440.png`.

Restoration source: **`da89b6f193abe553ed92cc962fa71d8a3a365906`**, the commit immediately preceding the first auth redesign (`30c2635`), verified in `origin/main` history.

- `app/(auth)/layout.tsx` is restored byte-for-byte from that version. The form component (`src/components/workspace/auth-screen.tsx`) and shared styles (`src/components/workspace/app.css`) were already identical to it and are left unchanged.
- Removed the later auth-only override stylesheet and its import. The original shared styles now provide the solid `#171717` page, `#0A0A0A` card, opaque `#141414` inputs, original corners, typography, controls, header flow and responsive spacing.
- No landscape, glass/backdrop effects, text halos, split artwork or new layout wrapper appears on auth pages. Existing unused artwork assets are retained to avoid unrelated cleanup.
- Authentication/session handling, signup confirmation, callbacks, validation, password visibility and safe return behavior are unchanged.

Current restoration captures, side-by-side comparisons and raw pixel metrics are under ignored `.local/auth-restore/`. The historical screenshot renders have small raster differences in the current browser; pixel-identical image output is not claimed. The source layout/form/shared stylesheet exactly match the historical version. Earlier glass-card QA records are historical and superseded by this restoration.

Scope is limited to the auth layout/removed override, obsolete glass-only test expectations, this design record and `docs/PROGRESS.md`. No shared application/marketing source, assets, backend, dependencies or private environment files change. Latest checks and Git handoff are in `docs/PROGRESS.md`.
