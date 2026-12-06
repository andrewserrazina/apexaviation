# Stage 1 Production Deployment Report — Project Takeoff + Approved Pricing

**Prepared:** 2026-12-06. Covers execution of the "Apex Aviation — Project Takeoff / Stage 1
Production Deployment Directive v1.0."

**Final status: Stage 1 deployed to production.** Database migrations applied, Edge Function
deployed, PR #361 merged, Cloudflare production deployment confirmed, public pricing live,
controlled smoke test executed and passed. The 24–48 hour observation period begins at this
report's publication and is not yet complete. Stage 2 (PR #360) remains explicitly on hold, per
directive §12 — not merged, not deployed.

Status labels used throughout: **Authorized** · **Executed** · **Verified** · **Failed** · **Not
tested** · **Awaiting observation**.

---

## 1. Explicit owner authorization record

**Authorized.** The "Apex Aviation — Project Takeoff / Stage 1 Production Deployment Directive
v1.0" message recorded the owner's confirmation of: Cloudflare production rollback capture, a
recent restorable Supabase recovery point, acceptance of the disclosed isolated-testing limitation,
authorization for controlled production smoke testing, authorization for migrations v169–171,
authorization for the `capture-waitlist-lead` Edge Function deployment, and authorization for
merging PR #361 and its associated production rollout. Authorization explicitly excluded PR #360,
additional migrations, destructive SQL, and advertising activation.

## 2. Exact tested implementation commit

**Verified.** `claude/project-takeoff-pricing-fix` at `5cb6473d5b33bf79b817175371b17cce77351066` —
the commit `STAGE_1_RELEASE_PREFLIGHT.md` was tested against. Confirmed (§3 of that preflight, and
re-confirmed at the start of this execution) that every commit added since then
(`281fd61` preflight doc, `6bb40b5` evidence file) touched documentation only — zero code,
configuration, schema, or security-policy changes — via `git diff --stat` between `5cb6473` and
the actual merged head.

## 3. Actual merged commit

**Executed and verified.**
- PR #361 head at merge time: `6bb40b515604da974cf3ab3b2bdc7cf278c21494`
- Merge commit: `39b628251576f6387eae914485f88c318c7e5044`
- Merge method: **merge commit** (GitHub `merge_method: "merge"`), not squash or rebase — confirmed
  via `git log --format="%H %P"`: the merge commit has exactly two parents, `e01a3376d8...`
  (previous `main`) and `6bb40b5156...` (PR #361's head), preserving all 16 original commits as
  direct ancestors.
- Merged at: `2026-12-06T01:38:31Z` (GitHub API `merged_at`).
- PR #361 state: `closed`, `merged: true`.

## 4. Previous production deployment identifier

**Partially verified, one limitation disclosed.**
- **Application commit:** `e01a3376d82c2eed000c862376aaa229987de307` — confirmed both via git
  (`main`'s tip, unmoved throughout this entire initiative) and empirically via a live fetch of
  `https://apexaviationtx.com/pricing` immediately before any Stage 1 change, which showed the
  unique pre-Stage-1 "Announced Soon" placeholder text.
- **Cloudflare Pages/Workers deployment identifiers:** **not independently captured by this
  session** — no Cloudflare dashboard/API tool is available here. Per the directive's §1, the owner
  had already confirmed this rollback target was captured; this session could not re-verify it
  directly and discloses that plainly rather than asserting it.
- **Edge Function:** `capture-waitlist-lead`, version **23**, `verify_jwt: true`. Full source
  fetched directly from the live production function and preserved byte-for-byte (confirmed via
  `diff` and SHA-256 `c11b4e6ea1fbc2fd92e6ebb0c7cf04ad419b20297f1ca831fd4974612e92dfa4`) at
  `docs/project-takeoff/evidence/capture-waitlist-lead-v23-prestage1.ts` on the
  `claude/project-takeoff-pricing-fix` branch — independent of `origin/main`'s own pointer moving
  forward after this merge.

## 5. New production deployment identifier

**Executed and verified.**
- Edge Function: `capture-waitlist-lead` redeployed to **version 24** (confirmed via
  `get_edge_function`, `status: ACTIVE`, same `verify_jwt: true` and no import map, matching the
  prior configuration exactly except for the source itself).
- Cloudflare: the GitHub check-run for `Cloudflare Pages: apexaviation` against merge commit
  `39b6282` completed with `conclusion: success`; its `details_url` names deployment
  `d59c4df3-a29e-42cf-a1f8-aae65d9c7401`. `Cloudflare Pages: apexadvantage` and
  `Workers Builds: apexaviationgroup` also completed `success` against the same commit.
- Confirmed live: `https://apexaviationtx.com/pricing` now serves `$185/hr + $70/hr` /
  `$255/hr combined`, replacing the prior "Announced Soon" placeholder.

## 6. Recovery readiness confirmation

**Owner-attested, not independently re-verified by this session.** Per directive §1, the owner
confirmed a recent, restorable Supabase recovery point exists. This session has no tool that lists
Supabase PITR/backup configuration or retention and could not independently confirm this — the same
disclosed limitation carried from the preflight. Migrations applied were additive-only (§9), which
limits the actual need for a destructive-rollback recovery point in practice.

## 7. Migration execution results

**Executed and verified**, applied in order via `apply_migration`:

| Migration | Applied as (server-assigned version) | Result |
|---|---|---|
| v169 — `waitlist_submission_failure_log` | `20261206012411` | `{"success":true}` |
| v170 — `flight_training_funnel_stats` | `20261206012433` | `{"success":true}` |
| v171 — `geographic_qualification` | `20261206012441` | `{"success":true}` |

No migration failed. No partial-apply state was ever encountered, so no recovery decision was
needed.

## 8. Migration history verification

**Verified.** `list_migrations` immediately after application shows all three new entries appended,
in the correct order, with distinct timestamps, directly after the pre-existing
`v168_systems_lab_attempts` — confirmed via a fresh call, not inferred from the apply calls'
own success responses alone.

## 9. Schema and access-policy validation

**Verified**, by direct inspection of the live post-migration schema (not by re-reading the
migration files and assuming they applied as written):

- `public.waitlist_submission_failures`: all 11 columns match the migration exactly (types,
  nullability, defaults); both indexes present (`_pkey`, `_unresolved_idx` with its partial `WHERE
  resolved_at IS NULL` clause intact); RLS enabled (`relrowsecurity = true`); exactly one policy,
  `"Staff can view and manage waitlist submission failures"`, gated by `is_staff()`.
- `public.get_flight_training_funnel_stats`: `SECURITY DEFINER` confirmed, `SET search_path TO
  'public'` confirmed (search-path-injection hardening in place), function body byte-identical to
  what was reviewed, `is_admin(auth.uid())` gate present and is the first statement executed.
  **Finding:** the function's Postgres-level `EXECUTE` grant includes `anon` and `PUBLIC`, not only
  `authenticated` as the migration's own `GRANT` statement specified — standard PostgreSQL
  default-privilege behavior for newly created functions, not something the migration's SQL caused
  directly. This does **not** expose data: an anonymous caller still gets rejected by the function's
  own `is_admin()` check before any data is read. This project already carries 56 other functions
  with the identical `anon_security_definer_function_executable` advisory finding (confirmed via
  `get_advisors`, security category), so this is consistent with — not a deviation from — existing
  project norms, though tighter than ideal. **Recorded as a finding, not remediated in this pass**,
  since doing so would mean running SQL beyond the exact tested migration content during a live
  production deployment; recommend a future `REVOKE EXECUTE ... FROM anon, PUBLIC` as routine
  hardening, consistent with this project's own prior `revoke_public_execute_on_*` migrations.
- `public.leads.geographic_qualification`: column confirmed `text not null default 'unclassified'`;
  `leads_geographic_qualification_check` constraint confirmed with the exact five allowed values;
  `leads_geographic_qualification_idx` index confirmed present.
- **Existing data compatibility:** all 4 pre-existing `leads` rows (the project's entire real
  production lead count at this time) received the correct default value — `0` NULLs, `4/4`
  correctly set to `'unclassified'`. The two pre-existing `leads` RLS policies (`"Staff can manage
  leads"`, `"Office managers can manage leads"`) are byte-identical to their pre-migration state —
  confirmed by direct comparison, not assumed unaffected.
- **No existing customer data was lost, overwritten, or exposed** at any point in this process.

## 10. Edge Function deployment evidence

**Executed and verified.** Deployed via `deploy_edge_function` with the exact source from the
tested PR #361 branch, `verify_jwt: true` preserved (matching the pre-existing configuration — not
weakened), no import map (matching prior configuration). Result: version 24, `status: ACTIVE`.
Fetched the deployed source back and confirmed it is character-for-character identical to what was
submitted.

## 11. Live endpoint authentication verification

**Verified**, empirically, not assumed:

```
POST /functions/v1/capture-waitlist-lead
apikey / Authorization: Bearer sb_publishable_8mFbiW9M0dkIv9K2fcwDxQ_oRJnlBUo   (the real, public,
                                                                                 non-secret key the
                                                                                 live frontend uses)
body: {"email": "not-a-valid-email", ...}

→ HTTP/2 400, body {"error":"A valid email is required"}
```

This confirms: the gateway accepts the project's publishable key as a valid JWT (not assumed — the
directive explicitly warned not to assume this); the request reached the real application code
(confirmed via response headers `x-served-by: supabase-edge-runtime`, `sb-gateway-version: 1`,
`x-deno-execution-id`, not a gateway-level rejection); the response is the function's own
validation logic, not an unexpected failure; and the request was non-mutating (an invalid email
returns before any database write). Function logs for this invocation show a clean boot
(`"booted (time: 31ms)"`) with no initialization, authorization, or exception errors.

## 12. Public website validation

**Verified**, via a live, real desktop + mobile Playwright sweep of the production domain
(`https://apexaviationtx.com`) after deployment — homepage, pricing, Austin/Taylor/Hutto
flight-training pages, programs, and contact, at both 1280×900 and 390×844: **14/14 page loads,
status 200, zero console/runtime errors.** Conditional launch language confirmed intact
("targeting March 2027," "pending airport approval," "proposed rates," "subject to") — no
misleading "available now" claims were introduced. The Taylor page's waitlist form element is
present and unchanged. Navigation and page loads are functional across every page checked.

**Note on a side effect of this validation step:** these real page loads (via a real browser, to
genuinely verify production rendering) fired the pages' own first-party `landing_page_viewed`
analytics event 12 times, the same as any real visitor browsing those pages would — see §16 for the
full accounting of this alongside the smoke test's own analytics footprint.

## 13. Pricing verification

**Verified**, live, on every page Stage 1 touches: `pricing.html`, `flight-training-austin.html`,
`flight-training-hutto.html`, and `flight-training-taylor.html` all serve `$185/hr`/`$185/hour`
aircraft, `$70/hr`/`$70/hour` instruction, and (on `pricing.html` and `flight-training-taylor.html`,
the two pages that state a combined figure) `$255` combined — fetched fresh from the live domain
after deployment, not read from the repository alone. No Apex Advantage product pricing was touched.

## 14. CRM and Marketing Funnel validation

**Partially verified; authenticated-session limitation disclosed, not papered over.** This session
has no staff/admin login credentials for the production portal and cannot exercise the authenticated
`/portal` CRM or Marketing Funnel UI directly. What **was** verified:
- The underlying data those views read is correct: a direct query confirms `total_leads_all_time`
  correctly reflects the smoke-test lead (4 → 5, see §15), and the new `geographic_qualification`
  column and its index are present and populated correctly for every row.
- `public/portal` itself loads (`200`, after its standard `/portal.html` → `/portal` clean-URL
  redirect), confirming the SPA shell that hosts the CRM/Marketing Funnel is reachable post-deploy.
- The existing `leads` RLS policies are unchanged (§9), so staff/admin access that worked before
  this deployment is structurally unaffected.

**Owner-side verification still required:** log into the production portal as a staff/admin user
and visually confirm the CRM list shows the test lead with the correct geographic-qualification
badge, and that the Marketing Funnel page's new flight-training section renders without an error
banner. This is not marked as verified here because it was not actually observed by this session.

## 15. Smoke-test procedure and results

**Executed, both tests passed.** Per the directive's explicit marketing-isolation instruction, this
session first checked what a real browser-driven form submission would trigger: `site/script.js`
and `site/analytics-events.js` fire real third-party ad-conversion events on a successful waitlist
submission (`window.fbq('track', 'Lead', ...)` and `window.gtag('event',
'flight_training_interest_submitted', ...)`) — genuine Meta/Google conversion signals this session
cannot retract once sent, and the codebase has no test-exclusion flag for them. **To avoid polluting
real ad-platform conversion data, this session submitted directly to the Edge Function's public API
endpoint** (the exact request shape a real form submission sends, including the real
`"Taylor Flight Training Page (flight-training-taylor.html)"` source string) rather than driving a
real browser through the actual page — this exercises the entire backend path the directive asked
to verify, while deliberately not executing the client-side script that would fire those pixels.
This choice, and the reasoning behind it, is disclosed here rather than decided silently.

**Test identity:** full name `"APEX STAGE 1 SMOKE TEST"`, email
`stage1-smoke-test+2026-12-06@apexaviationtx.com` (the business's own domain, a `+`-tagged address
that receives no mail itself — the system never emails the submitter, only the admin — so no real
mailbox is involved on either side), zip `00000`, training-goal field containing
`"STAGE 1 SMOKE TEST -- DO NOT CONTACT, PLEASE DELETE"` as an extra, redundant safety marker.

- **Test A (new lead capture):** `{"ok":true}`. Database confirms exactly one new row: correct
  name, email, `stage: "inquiry"`, `referral_source: "Website"`,
  `location_segment: "austin_in_person"` (correct — "Private Pilot Training" is an in-person
  service), `geographic_qualification: "local_training_interest"` (correct — the Taylor-sourced
  submission auto-classification worked exactly as designed), notes field correctly assembled.
  `send-email` invoked once, returned `200` (admin notification sent to the configured recipient;
  actual inbox delivery was not and cannot be checked from this session). Zero
  `waitlist_submission_failures` rows — a clean, successful path start to finish.
- **Test B (duplicate submission):** resubmitted the identical payload. Response:
  `{"ok":true,"duplicate":true}`. Database confirms still exactly **one** row for this email (no
  duplicate created) — the same `id` as Test A. Function logs confirm `send-email` was **not**
  invoked a second time, matching the documented "never re-notify an already-known lead" behavior.
- **Test C (reporting verification):** direct inspection of the underlying data confirms
  `total_leads_all_time` is `5` (was `4` before the test — exactly `+1`, no inflation from the
  duplicate resubmission), and the one new row correctly carries `geographic_qualification =
  'local_training_interest'`. The authenticated Marketing Funnel UI itself was not independently
  observed — see §14's disclosed limitation.

## 16. Test record identifiers and reporting exclusions

- **Test lead identifier:** `0c7f2408-4712-4890-ae91-9e9aa3430e4e` (table `public.leads`).
- **Relevant test event identifiers:** none in `public.analytics_events` — because the smoke test
  was submitted directly to the API (§15) rather than through a real browser, it generated **zero**
  `waitlist_form_started` / `landing_page_lead_submitted` / `flight_training_lead_created` analytics
  rows, and correspondingly contributes nothing to those event-driven figures in
  `get_flight_training_funnel_stats`.
- **Observed analytics impact:**
  - From the smoke test itself: `public.leads` count `+1` (4 → 5); zero ad-platform conversion
    events (Meta `Lead`, Google Ads conversion) were fired, by design (§15).
  - From the separate live-application-validation step (§12), not the smoke test: 12
    `landing_page_viewed` events were recorded, one per real page load this session's own
    verification browser performed — the ordinary, low-stakes first-party page-view signal any
    genuine visit (including a QA pass) produces. No `Lead`/conversion-level event was generated by
    those page loads either.
- **Recommended archival/exclusion procedure:** the test lead (`0c7f2408-...`) should be either
  deleted or have its `stage` set to a value the CRM's own reporting already excludes from "real"
  pipeline figures, at the owner's discretion — this session did not delete it, per the directive's
  explicit instruction. The 12 incidental page-view events are not individually identifiable as
  "test" rows (they carry no special marker) and are recommended to simply be left alone — their
  volume is small enough, and their nature benign enough (a page view, not a lead or a sale), that
  manually excising them from `analytics_events` is very unlikely to be worth the data-integrity
  risk of hand-editing that table.

## 17. Unexpected findings

- **PR #362 migration-number collision (pre-execution, informational, not blocking):** a separate,
  still-draft, unrelated PR (#362, "Systems Lab v0.2") contains its own
  `portal-supabase-portal-schema-v169-systems-lab-progress.sql`, reusing the "v169" label Project
  Takeoff's own migration also uses. Confirmed this does not affect Stage 1: Supabase's own
  migration-version key is a server-assigned timestamp, not this informal label, and PR #362 has
  not been merged or applied to production. Whoever reviews PR #362 should renumber its migration
  before merging to avoid future confusion.
- **"Supabase Preview" GitHub check failing (pre-existing, confirmed unrelated to Stage 1):** this
  check failed on the Stage 1 merge commit with `"Remote migration versions not found in local
  migrations directory."` Confirmed via the exact same check already showing `failure` on the
  pre-Stage-1 baseline commit (`e01a337`) — this project's hand-rolled, flat-file migration
  convention (confirmed in the preflight) has never matched what this check expects, independent of
  anything in this deployment.
- **Function grant broader than its own migration's explicit `GRANT` statement (§9):** recorded
  above as a security finding, assessed as consistent with 56 existing instances of the same
  pattern project-wide and not a data-exposure risk, not remediated in this pass.

## 18. Rollback actions, if any

**None.** No rollback trigger (as defined in `STAGE_1_RELEASE_PREFLIGHT.md` §6.4 and the directive's
§8) was observed at any point. Every verification step in this report passed. No migration failed,
no unauthorized data exposure was found, no Edge Function initialization failure occurred, no
public lead-capture failure occurred, no duplicate lead was created, no existing lead information
was lost, no unexpected notification behavior occurred, no CRM/Marketing Funnel application failure
was observed (within this session's ability to check), the Cloudflare deployment succeeded, pricing
is correct, and both smoke-test criteria passed.

## 19. Production monitoring plan

**Awaiting observation.** The directive's 24–48 hour monitoring window begins now
(`2026-12-06T01:4x UTC`, immediately following deployment and the smoke test) and has not elapsed —
this report does not claim it as complete. This session cannot perform continuous monitoring across
that window (no persistent process runs between turns). Owner-operated checklist for the window:

- [ ] `capture-waitlist-lead` error rate (Supabase Edge Function logs) — watch for any 5xx spike.
- [ ] `public.waitlist_submission_failures` row count — any entry beyond the one expected zero
  (the smoke test produced none) warrants a look; at this project's current low real-traffic
  volume, inspect individual entries rather than a percentage threshold.
- [ ] Any support/customer report of a waitlist submission that didn't go through.
- [ ] CRM and Marketing Funnel pages, checked by an actual staff login (this session's own
  disclosed gap, §14).
- [ ] General production uptime/error monitoring already in place for the site.
- No paid advertising was activated as part of this deployment, consistent with the directive.

## 20. Remaining owner actions

1. Confirm/record the Cloudflare production deployment identifier directly from the dashboard, for
   a precise rollback target (this session's own tooling cannot reach it — §4).
2. Log into the production CRM/Marketing Funnel as staff and visually confirm the smoke-test lead
   and the new funnel section render correctly (§14).
3. Decide and execute the disposition of the test lead `0c7f2408-4712-4890-ae91-9e9aa3430e4e`
   (delete, or mark excluded) — not performed by this session (§16).
4. Carry out the 24–48 hour monitoring checklist above (§19).
5. Consider tightening `get_flight_training_funnel_stats`'s `EXECUTE` grant to `authenticated` only,
   consistent with this project's own prior `revoke_public_execute_on_*` precedent (§9/§17) — a
   future, separately-authorized hardening pass, not blocking.
6. When ready to proceed with Stage 2, review `PROJECT_TAKEOFF_INTEGRATION.md` §8.7 (the read-only
   revalidation performed after this deployment) and `FINAL_REMEDIATION_REPORT.md` before issuing a
   separate Stage 2 deployment authorization.

## 21. Final deployment status

**Stage 1: deployed to production.** Migrations v169–171 applied and verified; `capture-waitlist-lead`
redeployed to version 24 and verified operational; PR #361 merged via a standard merge commit
(`39b6282`) and closed; Cloudflare production deployment confirmed live with correct pricing;
public-website validation passed (14/14 page loads, zero errors); controlled smoke test passed
(Tests A and B fully verified; Test C verified at the data level, with the authenticated-UI portion
disclosed as not independently observed). No rollback was triggered or performed. The post-deploy
observation period is **awaiting completion**, not yet closed out. **Stage 2 (PR #360) remains
explicitly not authorized, not merged, and not deployed**, per directive §12 — only a read-only
revalidation was performed and recorded.
