# AA-UX-003: Staged activation checklist for engagement tracking

Issue #404, deliverable 5. **Both switches stay OFF.**
- web: `ENGAGEMENT_MODE = 'off'` in `site/engagement-events.js`;
- native: `EXPO_PUBLIC_ENGAGEMENT_TRACKING` unset.

Nothing below is authorized yet. Each gate needs a separate, explicit owner approval, and each lists its own rollback.

| PR | What | State |
|---|---|---|
| #403 | AA-UX-002 instrumentation (switched off), dictionary, cohort queries | draft |
| #405 | v187 `analytics_events` ingestion hardening (not applied) | draft |
| #406 | v188 QA/staff exclusion registry (not applied) | draft |
| stacked on #403 (this PR) | duplicate handling, Daily Drill semantics, privacy/App Store draft, this checklist | draft |
| separate | mobile npm 11 `decode-uri-component` override fix (unrelated to analytics) | draft |

## Gate 0: decisions (owner)

| # | Decision | Recommendation | Doc |
|---|---|---|---|
| D1 | Apply v187 (impression-proof ingestion) | Yes, before any enablement | `docs/analytics/AA-UX-003_ANALYTICS_RLS.md` |
| D2 | Keep the 15-min anonymous `registration_completed` claim, or move that event server-side | Keep for now; revisit with SEO-01 | same |
| D3 | Office managers may log mock oral events? | No (instructors and admins only) | same |
| Q1/Q2 | Apply v188; privately supply student-role test accounts (or confirm none) | Yes | `docs/analytics/AA-UX-003_QA_EXCLUSIONS.md` |
| Q3/Q4 | Exclude office managers; testers sign in once per test browser | Yes / Yes | same |
| D-P1 | Stop forwarding `profile_id` (and click ids/referrer) to GA4 and Meta, or disclose it | Stop forwarding `profile_id` | `AA-UX-003_PRIVACY_AND_APP_STORE.md` |
| D-P2 | Approve the privacy-policy wording (counsel?) | Owner review | same |
| D-P3 | Analytics retention (25 months proposed) and the retention job | Approve a period before enablement | same |
| D-P4 | EU/UK users? Add opt-out if yes | Confirm | same |
| D-P5 | Clarity masking on portal pages, or remove Clarity from the portal | Confirm masking | same |
| D-P6 | Update the App Store privacy label | Yes: "Product Interaction → Analytics" is already true via Systems Lab | same |

## Gate 1: database (after D1, Q1)

1. Re-run the read-only pre-checks (RLS doc §7). Confirm the policy and grants are unchanged since 2026-12-19.
2. Merge #403 together with this PR, so clients treat `23505` as delivered. This has no runtime effect while the switches are off.
3. Apply v187, then v188 (either order), in the SQL editor. Add the tracked copies to `supabase/migrations/` in the same approved change.
4. **Post-checks:**
   - signed-out page view lands;
   - student event lands with its profile;
   - forged `profile_id` lands as `null` with `profile_claim_dropped`;
   - server-only names are refused;
   - F4 coverage counts recorded (aggregates only).
5. **Monitor for 7 days:**
   - dropped claims per day (expect about 0);
   - `apexTrack: analytics_events insert failed` in the browser console during QA;
   - `registration_completed` rows with a profile, compared with free signups.
6. **Rollback:** the v187 / v188 rollback files.

## Gate 2: disclosures (after D-P1 … D-P6)

1. Publish the approved privacy-policy text, with "Last updated" changed.
2. Update the App Store Connect privacy label; save a screenshot to the issue.
3. If D-P1 says stop forwarding: ship that `apexTrack` change first, as its own PR.
4. **Do not pass this gate until both are live.**

## Gate 3: preview dry run (no production writes)

1. Open the Cloudflare preview of #403 with `?apx_engagement=dry_run`.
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
