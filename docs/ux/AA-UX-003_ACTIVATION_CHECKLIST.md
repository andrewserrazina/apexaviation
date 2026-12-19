# AA-UX-003: Staged activation checklist for engagement tracking

Issue #404, deliverable 5. **Both switches stay OFF.**
- web: `ENGAGEMENT_MODE = 'off'` in `site/engagement-events.js`;
- native: `EXPO_PUBLIC_ENGAGEMENT_TRACKING` unset.

Nothing below is authorized yet. Each gate needs a separate, explicit owner approval, and each lists its own rollback.

| PR | What | State (2026-12-19) |
|---|---|---|
| #403 | AA-UX-002 instrumentation (switched off), dictionary, cohort queries; **#408 merged in** (duplicate handling, Daily Drill semantics, this checklist, dry run) | draft |
| #405 | v187 `analytics_events` ingestion hardening, verify script, deployment plan | draft, **not applied** |
| #406 | v188 QA/staff exclusion registry (applies empty) | draft, **not applied** |
| #407 | mobile npm 11 `decode-uri-component` override fix | **merged** |
| #409 | stop forwarding identifiers to Google/Meta; Clarity masking on account pages; U.S. disclosure drafts | draft |
| #410 | v189 automated 14-month analytics retention | draft, **not applied** |

## Gate 0: decisions (owner, issue #404 comment 7873578121)

| # | Decision | Status |
|---|---|---|
| Scope | U.S. only (EU/UK not served or marketed) | **decided**; reassess if scope changes |
| D1 | Apply v187 first | approved in principle; owner applies it per `docs/analytics/AA-UX-003_V187_DEPLOYMENT_PLAN.md` (#405) |
| D2 | 15-min anonymous `registration_completed` window | **approved temporarily**; follow-up: server-side attribution |
| D3 | Office managers and mock oral | not decided; v187 allows instructors and admins only |
| Q1/Q2 | v188, accounts to exclude | **none known**: registry starts empty; don't assume history is all genuine students |
| D-P1 | Stop forwarding account ids and unneeded properties to Google/Meta | **decided**: done in #409 |
| D-P2 | Privacy wording | open: draft in #409 for owner and counsel (sale/sharing, minors) |
| D-P3 | Retention | **14 months**: automated job in #410; the policy promise depends on it being applied |
| D-P5 | Clarity | owner reports masking configured; verified as Balanced, so #409 masks account pages; post-deploy recording check by owner |
| D-P6 | App Store label | table in #409; owner updates App Store Connect |
| Activation | Engagement tracking | **stays OFF**: separate approval after Gates 1–3 |

## Gate 1: database (v187, then v188, then v189)

Apply each migration by hand, never by moving files into `supabase/migrations/`; the Supabase GitHub integration watches that path.

1. **v187:** follow `docs/analytics/AA-UX-003_V187_DEPLOYMENT_PLAN.md` (#405):
   - read-only pre-checks;
   - apply;
   - `…v187…verify.sql` (rolled back, writes nothing; expect "all 8 checks passed");
   - browser smoke test;
   - 7-day watch;
   - rollback if needed.
2. **v188:** `docs/analytics/AA-UX-003_QA_EXCLUSIONS.md` "Apply plan" (#406). It applies empty; read-only post-check.
3. **v189:** `docs/analytics/AA-UX-003_RETENTION.md` (#410). Check the cron job exists, and that a run-log row appears the next day.
4. After each one, add its tracked copy under the version production recorded (deployment plan §4).
5. **Not a prerequisite:** merging #403 (with `23505` handling). The switches are off and no client sends `client_event_id`.
6. **Rollback:** each migration's `.rollback.sql`. The v189 rollback can't restore rows already purged.

## Gate 2: disclosures (after D-P1 … D-P6)

1. Publish the approved privacy-policy text, with "Last updated" changed.
2. Update the App Store Connect privacy label; save a screenshot to the issue.
3. If D-P1 says stop forwarding: ship that `apexTrack` change first, as its own PR.
4. **Do not pass this gate until both are live.**

## Gate 3: preview dry run (no production writes)

0. **Done 2026-12-19 (automated):** `node scripts/engagement-dry-run.mjs` passed every check with 0 writes; results are in `AA-UX-003_DRY_RUN_RESULTS.md`, and CI re-runs it. The steps below are the signed-in browser part.
1. Open the Cloudflare preview of #403 with `?apx_engagement=dry_run`. Block `*/rest/v1/analytics_events*` in DevTools first: the existing `apexTrack` funnel events still write from previews.
   - It writes nothing; the URL cannot turn sending on.
   - The preview shares the production database, which is why `off` is the default and why no `on` override exists.
2. QA script, checked in the console log (`engagement dry_run: …`):
   - section navigation;
   - Home next action shown and clicked;
   - practice start and complete;
   - module workbook start and quiz save;
   - unlock modal;
   - reload: dedupe holds;
   - 200+ rapid actions: rate cap holds.
3. **Confirm:**
   - every payload matches the dictionary;
   - no answer text, score, email or name appears;
   - no network request to `analytics_events` is made (DevTools network tab).
4. Native: a dev build with `EXPO_PUBLIC_ENGAGEMENT_TRACKING=dry_run` gives console-only output for:
   - screen views;
   - drill shown, started (only once, even after resume) and completed;
   - paywall;
   - Ground School.

## Gate 4: staged web enablement (separate owner approval)

1. Flip `ENGAGEMENT_MODE` to `'on'` in one commit, with a cache-busting `?v=` on the script tag.
2. **First 48 h, check every few hours:**
   - Q9: duplicates should be 0 after v187; no rows without profile;
   - Q10: no session near the cap;
   - insert errors in the console.
3. **First 7 days:**
   - Q11 and Q12 produce sensible counts;
   - students' page performance is unchanged (the scripts are ~7 KB gzip and loaded before `portal-stable.js`).
4. **Rollback:** set `ENGAGEMENT_MODE = 'off'` (one-line revert). Rows already written stay and are filterable by `schema_version`.

## Gate 5: TestFlight (separate owner approval, after Gate 4 is stable)

1. EAS build with `EXPO_PUBLIC_ENGAGEMENT_TRACKING=on`, distributed to internal testers only.
2. **Verify:**
   - offline replay: airplane mode, act, reconnect;
   - each row arrives exactly once (Q9);
   - nothing is sent when signed out;
   - the app works normally when the insert fails (simulate by revoking network mid-session).
3. Only then, an App Store release, with the label already updated in Gate 2.
4. **Rollback:** a new build with the variable unset. Old builds keep sending until users update, so v187 policies are the server-side guard.

## Monitoring (ongoing)

Read-only SQL, all already in the repo:
- RLS doc §7: dropped claims;
- cohort Q9: duplicates and coverage;
- cohort Q10: volume guard;
- reporting filters F4: exclusion coverage.

**Alert** on:
- any non-zero `profile_claim_dropped` trend;
- `duplicate_deliveries > 0` after v187;
- a session over 150 events.

## Not in scope / unchanged

- SL-001 and Systems Lab code are untouched; a test asserts the engagement module isn't referenced there.
- Systems Lab self-checks are not readiness evidence.
- No entitlement, pricing, ACS scoring or readiness logic changes.
- No third-party trackers are added.

## Separate finding (issue #404 item 6): failing `dependencyCompat.queryString` locally

This is unrelated to analytics; see its own PR.
- CI (Node 22 / npm 10.9) passes.
- Locally, Node 26 / npm 11.20 fails. npm 11 resolves the relative override `file:../../vendor/...` from the project root, so the link points outside the repo; npm 10 resolved it from the package folder.
- **Fix:** declare the vendored package as a direct `file:vendor/...` dependency and override with `$decode-uri-component`. It was verified with a clean `npm ci` under both npm 10.9.11 and npm 11.20.0.
