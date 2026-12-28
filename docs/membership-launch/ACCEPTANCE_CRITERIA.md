# Acceptance criteria

## Repository (this branch)

| Criterion | Status |
|---|---|
| Converted pages show $19.99/month and no $29 offer | completed/verified (static test) |
| Priority pages disclose renewal and cancellation | completed/verified (static test) |
| Join CTAs go to the portal or membership page, never standalone checkout | completed/verified (static test) |
| UTMs carried; no Purchase event from acquisition pages | completed/verified (unit and static tests) |
| Excluded products stated; Systems Lab included in All-Access; instruction prices preserved | pending this PR's entitlement tests |
| Portal test suite, lint and build pass | completed/verified |
| Root static-site build passes | completed/verified |
| Responsive, keyboard and visual check of changed pages | blocked (no browser) |

## Production (before launch)

All of the following are **not-started** unless marked otherwise.

1. Deployed checkout and billing-portal functions match the repository (blocked: drift).
2. A test-mode purchase creates one subscription and one applied event.
3. A member can open Checkride Prep, ACS Mastery, AI DPE Practice and the Binder.
4. A member cannot open Instrument, Commercial or inactive Study Packs.
5. Cancel keeps access to period end; refund or dispute revokes membership access only.
6. A standalone purchaser keeps access with no membership, and after cancelling one.
7. Signed-out CTA click survives signup and lands on the membership account view with UTMs.
8. Auto-renewal terms are published and approved.
9. No console errors on the converted pages in desktop and mobile browsers (blocked: no browser).
