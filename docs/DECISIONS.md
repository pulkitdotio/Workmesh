# Engineering decisions

## 2026-11-05 — Phase 0 scope and tooling

- Scaffold directly into the nonempty root using minimal Next.js files. Preserve the six owner specifications and `.env.local` verbatim; avoid a nested repository or starter assets.
- Use the npm stable versions resolved at setup and a committed lockfile. Target Node.js 24 LTS, matching the installed runtime and current test/lint tool requirements. Use the ESLint CLI independently of the Next.js build.
- Use TypeScript 6.0.3 and ESLint 9.39.5, the newest stable versions within all Next.js lint-plugin peer ranges at setup. TypeScript 7 and ESLint 10 exceed transitive plugin ranges. ESLint 9 emits an upstream end-of-support notice; revisit when these plugins support ESLint 10. Apply a scoped `@typescript-eslint/typescript-estree` override to `minimatch` 11.0.1 for the moderate glob amplification advisory reported by npm (`GHSA-g3hv-75wg-m249`); verify the full suite after this transitive major upgrade rather than downgrading Next.js through `npm audit fix --force`.
- Keep App Router routes in `app/` and backend helpers/domains/tests in `src/`, following `ARCHITECTURE.md`; `@/*` maps to `src/*`. Reserve only immediately useful future boundaries with `.gitkeep`. Add domain services and repositories with real features, not placeholder implementations.
- Keep the root page and layout as server components with semantic HTML; add no styling, client state, fonts, dashboard, or component system.
- Adopt the contract's `{ data }` success envelope and `{ error, requestId }` failure envelope. Generate per-request IDs server-side and return them in headers. Use a closed safe error catalog and discard unknown error contents and raw Zod issues. No application logging exists yet.
- Keep `/api/health` dynamic on Node, unauthenticated and independent of external state. `status: ok` means this handler ran; it makes no readiness claims.
- Make environment validation service-specific, lazy, server-only, and free of external calls. Mock selection is the default. A generation model must be configured explicitly; Phase 0 does not claim to verify Gemini availability/quota or implement a provider. Fix planned embeddings at 768 dimensions.
- Vitest replaces only the `server-only` marker with a test-local empty module because Node tests run outside React's server bundler. Production bundling retains the real marker. Tests use explicit fake environment records; no dotenv loader is configured.
- Do not enable GitHub Actions on this private repository until free allowance and billing controls are confirmed. This avoids potential spending under the owner's zero-budget constraint. All requested quality commands run locally without live services. No paid CI service is used.
- Windows sandbox Git ownership mismatch is handled with per-command `git -c safe.directory=C:/Main/Code/AI-Work-OS`; do not change global trust or execution-policy settings. Use `npm.cmd` when PowerShell blocks `npm.ps1`.
