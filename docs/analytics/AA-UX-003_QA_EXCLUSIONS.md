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

## Apply plan (owner action; not applied)

v188 is independent of v187. Apply it **after** v187, the same way: by hand, not through the GitHub integration (see `AA-UX-003_V187_DEPLOYMENT_PLAN.md` §0 and §4 in #405).

1. **Pre-check (read-only):** `select to_regclass('public.analytics_excluded_profiles')` returns `null`, and `public.is_admin()` is still admin-only.
2. Run `portal/supabase-portal-schema-v188-analytics-excluded-profiles.sql` in the SQL editor. It is one transaction and **adds no rows**.
3. **Post-check (read-only):**

   ```sql
   select
     (select count(*) from public.analytics_excluded_profiles) as rows_expected_0,
     (select relrowsecurity from pg_class where oid = 'public.analytics_excluded_profiles'::regclass) as rls_on,
     (select json_agg(polname order by polname) from pg_policy where polrelid = 'public.analytics_excluded_profiles'::regclass) as policies,
     has_table_privilege('anon', 'public.analytics_excluded_profiles', 'SELECT') as anon_select_expected_false,
     has_table_privilege('authenticated', 'public.analytics_excluded_profiles', 'UPDATE') as update_expected_false,
     has_function_privilege('authenticated', 'public.analytics_is_excluded(uuid)', 'EXECUTE') as probe_expected_false;
   ```

4. **Do not run the backfill template:** the owner confirmed there are no known QA-only student accounts. Staff roles (admin, instructor, office manager) are excluded automatically by role.
5. **Rollback:** `…v188…rollback.sql`. Nothing else depends on the table yet.

## Owner decisions (issue #404, comment 7873578121)

- **Q1, apply v188:** recommended after v187. Not applied.
- **Q2, accounts to exclude:** **none known.** The registry starts empty and nothing is guessed. The owner also asked that historical events **not** be assumed to be genuine students:
  - report early cohorts with that caveat;
  - add an account to the registry, via an admin insert, the moment a test account is identified.
- **Q3, office managers:** excluded by role (the default). Not separately decided.
- **Q4, tester sign-in:** not decided. The non-writing `?apx_engagement=dry_run` flow avoids the question for QA of the new instrumentation.

## Tests

`portal/test/analyticsExclusions.pglite.test.js`, 13 tests. Among them:
- v188 applies empty;
- students, instructors and office managers can't read, add, update or remove exclusions, and no one can edit a row in place;
- anon can't probe the helpers.
