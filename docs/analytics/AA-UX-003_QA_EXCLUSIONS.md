# AA-UX-003: protected QA / staff exclusions for analytics (v188)

Issue #404, deliverable 3. **Status: prepared and tested. Not applied, and no accounts are listed.**

## Problem

Cohort and funnel numbers (AA-UX-002, PR #403) can't separate real students from the owner, staff, QA, demo and family test accounts:
- there is no `is_test` flag;
- the AA-UX-002 cohort SQL had to rely on an inline `VALUES` list, which would put profile ids in git if anyone filled it in.

Production today has 4 non-student profiles (1 admin, 2 instructors, 1 office manager) and 308 student-role profiles. That is an aggregate count only; nobody has identified which student-role accounts are tests, and this work does not try to.

## Design

| Piece | Where | Who can use it |
|---|---|---|
| `public.analytics_excluded_profiles` (profile_id, reason, note ≤ 200, added_by, added_at) | database only | admins via RLS (read/add/remove); anon has no grant; students see nothing |
| `public.analytics_is_excluded(profile_id)` | SECURITY DEFINER | owner SQL, SECURITY DEFINER reporting RPCs, service_role. **Not** anon/authenticated, so nobody can probe whether an account is flagged. |
| `public.analytics_is_excluded_anon(anon_id)` | SECURITY DEFINER | same as above |

- **Non-student roles are excluded automatically.** Only student-role test accounts need a registry row.
- **Signed-out browsing is linked through `analytics_identity_map`.** Once a tester signs in on a browser, that browser's earlier and later anonymous page views are excluded too.
- **No emails or names.** The registry stores the profile id and a reason category (`owner`, `staff`, `qa_test`, `demo`, `family_test`, `other`).
- **Deleting a profile removes its row** (`on delete cascade`).
- **No client code references the registry.** A test scans `site/`, `portal/src/`, `mobile-expo/` and `shared/` and fails if any file mentions it, so no id list can reach a bundle.

## Backfill: owner-confirmed ids only

1. The owner decides which student-role accounts are tests. How they identify them is their call: their own accounts, accounts created for QA, family members who tested.
2. The owner fills in a **private copy** of `docs/analytics/AA-UX-003_QA_EXCLUSION_BACKFILL.template.sql` and runs it in the SQL editor. The filled copy is not committed.
3. The template refuses to run:
   - while the placeholder remains (the placeholder isn't a valid uuid);
   - if any id is not an existing profile.
4. It prints only counts per reason.

An engineer, or an agent, never proposes candidates by looking at names, emails or activity patterns.

## Reporting

`docs/analytics/AA-UX-003_REPORTING_FILTERS.sql` holds the standard filters:
- **F1:** real students;
- **F2:** countable client events;
- **F3:** server-truth tables;
- **F4:** coverage check showing how many rows each filter removes.

Every statement is exercised against real Postgres in `portal/test/analyticsExclusions.pglite.test.js`. Until v188 is applied, the AA-UX-002 cohort queries keep their inline-exclusion fallback. After it is applied they switch to `analytics_is_excluded()` (follow-up PR on #403).

## Tests

`portal/test/analyticsExclusions.pglite.test.js` checks:
- **anon:** no read, write or probe.
- **student:** sees nothing and can't add or remove rows; probing the helper is denied.
- **admin:** can list, add (rows are attributed to the admin) and remove.
- **constraints:** reason, note length, foreign key and cascade.
- **helpers:** registry, every staff role, and linked browsers excluded; an unlinked browser counts.
- **filters:** F1–F4 return the expected counts on a seeded dataset.
- **backfill guard:** placeholder and unknown-id refusal.
- **re-run and rollback:** idempotent re-run; full rollback.
- **no leaks:** no client references; no uuid or email literal in any committed exclusion file.

## Apply (owner approval required; not authorized)

1. Apply `portal/supabase-portal-schema-v188-analytics-excluded-profiles.sql`. It's independent of v187.
2. Run the private backfill.
3. Run F4 and record the aggregate counts in the issue.
4. **Rollback:** `...v188...rollback.sql`. Export the list first if you want to keep it.

## Owner decisions

- **Q1:** approve applying v188.
- **Q2:** provide, privately, the student-role accounts to exclude, or confirm there are none.
- **Q3:** should office managers be excluded? The default is yes, since every non-student role is excluded.
- **Q4:** should testers sign in once on each test device/browser so their anonymous browsing is linked? The alternative is the `?apx_engagement=dry_run` preview flow, which writes nothing.
