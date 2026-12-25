# APEX-MEM-014 verification (2026-12-25)

| Check | Result |
|---|---|
| New + membership UI tests (`test/membershipOnlyCommercial.test.js`, `src/components/membership`) | 40 passed |
| Full portal suite (`npx vitest run`) | 2288 passed, 1 failed: `centralTexasConversionSprint` "lower(trim(email))", the known CRLF-sensitive baseline failure recorded in `docs/mem-001/BASELINE_FAILURE_CLASSIFICATION.md`; unrelated to this change |
| Lint (`npm run lint`, oxlint) | passes; warnings only, none in new files |
| Build (`vite build`) | passes |
| Not run | Deno type-check of the edge function (no Deno here); mobile Jest (no mobile files touched); hosted RLS/Deno checks; Stripe flows |

## Responsive and accessibility (fixture adapter, membership-only flags on, placeholder Supabase env, no network)

Screenshots: `screenshots/membership-only-desktop.png` (1280 px), `screenshots/membership-only-mobile.png` (390 px).
- No horizontal overflow at either width; no console errors; table stacks on mobile.
- axe-core: one finding, `color-contrast` (serious), 4.37:1 vs 4.5:1 on the row-header cells `th[scope=row]` of the existing comparison table. **Pre-existing styling from PR #432, not changed here** (AGENTS.md forbids colour changes without instruction). Needs a design-owner decision.
- Not covered: signed-in views, keyboard-walk of the new `ProductAccessNotice` beyond semantic markup (single link, `role=status` banners), screen-reader pass.
