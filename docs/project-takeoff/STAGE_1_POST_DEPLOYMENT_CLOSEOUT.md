# Stage 1 Post-Deployment Closeout

**Prepared:** 2026-12-06, per the post-deployment closeout directive following
`STAGE_1_DEPLOYMENT_REPORT.md`. This document adds to that report rather than replacing it — the
deployment report's own record of what happened during deployment is preserved exactly as written.
This closeout covers only what the directive asked for in this pass: preservation confirmation,
smoke-test scope clarification, the test-lead exclusion investigation, notification-delivery
confirmation, a read-only monitoring procedure, and a fresh Stage 2 revalidation.

**No production change was made in this pass.** No feature was added, no record was modified, no
advertising was activated, PR #360 was not merged, and Stage 2 was not deployed.

---

## 1. Stage 1 preservation — confirmed intact

Re-verified directly, not assumed from the deployment report alone:

- `origin/main` is still exactly `39b628251576f6387eae914485f88c318c7e5044` — the Stage 1 merge
  commit, unmoved since deployment.
- `capture-waitlist-lead` is still deployed at **version 24**, `status: ACTIVE`, same SHA-256
  (`6877c36e4b8b7bea4125b619c6992f423f2b92186eeffa54c5c70ddd51edfa18`) as recorded at deployment
  time.
- The preserved pre-Stage-1 Edge Function source
  (`docs/project-takeoff/evidence/capture-waitlist-lead-v23-prestage1.ts`) still hashes to
  `c11b4e6ea1fbc2fd92e6ebb0c7cf04ad419b20297f1ca831fd4974612e92dfa4`, matching the recorded value.
- Test lead `0c7f2408-4712-4890-ae91-9e9aa3430e4e` still exists, untouched, with its original
  values (`full_name`, `email`, `stage`, `geographic_qualification`, `created_at` all unchanged).

## 2. API-based smoke test — explicit scope clarification

**Recorded status: PASSED, as an API-level test. This was not, and should not be read as, a
complete browser-form end-to-end test.**

What the smoke test in `STAGE_1_DEPLOYMENT_REPORT.md` §15 actually exercised: an HTTP request sent
directly to `capture-waitlist-lead`'s public endpoint, with the exact JSON body shape the real
Taylor-page form sends. This verified the **entire backend path** — gateway authentication, the
function's validation/dedup/insert/notification/geographic-qualification logic, and the database
writes that result. It did **not** exercise: the real HTML form's own client-side validation, the
`submitWaitlistForm()`/retry logic in `site/script.js` as actually triggered by a DOM form `submit`
event, the page's visible success/error UI state, or the Formspree-parallel-submission path. It
also deliberately did **not** execute `site/analytics-events.js`'s real conversion-tracking calls
(`fbq('track', 'Lead', ...)`, `gtag('event', 'flight_training_interest_submitted', ...)`) — that
omission was intentional, to avoid sending a real conversion signal to Meta/Google for a fake lead,
and is the direct reason this was an API-level test rather than a browser-driven one.

**What this means in practice:** the server-side system that actually persists a lead and notifies
staff is verified working. The client-side form experience itself — what a real visitor sees and
clicks through — was not independently re-verified by this test (it was covered earlier, before
Stage 1, by this initiative's existing mocked-`fetch` test suite — `submitWaitlistForm.test.js` —
which tests the DOM/retry logic with the network layer mocked, a different and narrower kind of
verification than either the smoke test or a true end-to-end pass). A true, complete end-to-end
test (real browser, real form, real submit click) was not performed and remains the one gap neither
this pass nor the prior one closed — any future attempt at that specific test carries the same
ad-pixel-pollution consideration described above and would need the same kind of explicit
owner sign-off on that trade-off before being run.

## 3. Test-lead exclusion investigation (read-only — no change made)

**Question:** can `0c7f2408-4712-4890-ae91-9e9aa3430e4e` be excluded from acquisition reporting and
marketing workflows using infrastructure that already exists, without any production change?

**Marketing workflows: not at risk at all, independent of any exclusion mechanism.** Direct
inspection of `send-lifecycle-emails` (the only Edge Function in this project that sends automated,
non-transactional email sequences) shows it reads exclusively from `public.readiness_assessment_leads`
— a different table entirely, tied to a different product funnel. It has no code path that reads
`public.leads` at all. The test lead is therefore structurally incapable of being enrolled in any
existing automated marketing sequence, regardless of its `stage`, `pipeline_stage`, or any other
field value. There is nothing to exclude it from on this front because it was never reachable by
that system in the first place.

**Acquisition reporting: no existing exclusion mechanism found.** `get_flight_training_funnel_stats`
(the RPC `MarketingFunnel.jsx` calls) computes `total_leads_all_time` as an unconditional
`count(*) from public.leads` and `pipeline_breakdown` as a `group by` over every row with no
`WHERE` clause excluding any category — confirmed by reading the function body directly, not
inferred. `PIPELINE_STAGE_OPTIONS` (`new`, `contacted`, `qualified`, `offer_sent`, `won`, `lost`,
`nurture`) contains no "test"/"internal"/"disqualified-exclude-from-stats" value, and even if the
test lead were set to `lost`, the current RPC would still count it in `total_leads_all_time` — that
figure has no stage-based filter at all. **Conclusion: no, existing infrastructure cannot exclude
this lead from the funnel's reported figures without an actual code or schema change** (e.g., a new
boolean column such as `is_test`, or a `WHERE` clause added to the RPC) — which is exactly the kind
of production change this pass is not authorized to make. The lead remains correctly preserved,
untouched, and its presence in `total_leads_all_time` (currently inflating that one figure by
`+1`) is disclosed here rather than quietly left for the owner to discover.

## 4. Administrative notification delivery — confirmed as far as this session can verify

`send-email`'s own function logs for the invocation tied to the smoke test show a clean boot and no
error output. The edge gateway log for that same invocation records **`POST | 200 |
.../functions/v1/send-email`** — and `send-email`'s own code (read directly) passes through
Resend's actual HTTP response status verbatim (`new Response(JSON.stringify(data), { status:
res.status, ... })`), rather than always returning 200 regardless of outcome. A 200 here therefore
reflects Resend's own API having accepted the request, not merely that the Supabase function
executed without crashing. **This confirms the message was successfully handed to Resend for
delivery.** This session has no access to the destination mailbox or to Resend's own delivery/bounce
dashboard, so **actual inbox delivery to `info@apexaviationtx.com` is not independently
confirmable from here** — the owner is the only one who can close that last step, by checking the
inbox (including spam/junk) for a message titled "New flight training lead — APEX STAGE 1 SMOKE
TEST," sent at `2026-12-06T01:41:40Z`.

## 5. Read-only monitoring procedure

All of the following are read-only checks — queries or log inspections, no writes. Anyone with
read access to the Supabase project (dashboard SQL editor, or an MCP session with the same
read-only tools this session used) can run them; none require elevated or write access.

**Waitlist submission failures**
```sql
select count(*), max(created_at) from public.waitlist_submission_failures;
-- Any count > 0 beyond what's already known and explained (there should be none at all right
-- now) warrants reading the specific row(s): select * from public.waitlist_submission_failures
-- order by created_at desc limit 20;
```

**Edge Function error rate** (`capture-waitlist-lead`)
```sql
-- Via query_logs against the unified logs stream, last 24h:
select
  countIf(event_message like 'POST | 5%') as server_errors,
  countIf(event_message like 'POST | 4%') as client_errors,
  countIf(event_message like 'POST | 2%') as successes
from logs
where source = 'function_edge_logs'
  and log_attributes['function_id'] = 'ec6f19fc-9bdd-43fb-a647-29b0ddb9ae65';
-- A small, steady client_error rate (bad/missing email) is normal and expected. Any
-- server_errors (5xx) at all is worth reading individually at this project's current traffic
-- volume -- cross-check against waitlist_submission_failures above, since every genuine 5xx
-- should also produce a best-effort row there.
```

**Duplicate leads** (same email, more than one row — should never happen)
```sql
select lower(email), count(*) from public.leads group by 1 having count(*) > 1;
-- Expect zero rows. Any result here means the dedup-by-email check did not work as designed.
```

**Geographic qualification sanity**
```sql
select geographic_qualification, count(*) from public.leads group by 1;
-- 'local_training_interest' should only ever appear on leads whose notes/source indicate the
-- Taylor page. A lead with that value from a different, non-Taylor source would indicate the
-- classifier regressed.
```

**Attribution / CRM data integrity**
```sql
select count(*) filter (where email is null or email = '') as missing_email,
       count(*) filter (where full_name is null or full_name = '') as missing_name,
       count(*) filter (where location_segment is null) as missing_segment
from public.leads;
-- The Edge Function always sets full_name (falling back to email) and email (validated
-- non-empty before insert), so missing_email/missing_name should stay at 0 for any row this
-- function created. location_segment can legitimately be null (no matching service selected).
```

**Suggested cadence:** once daily for the remainder of the 24–48 hour observation window named in
the prior directive, then weekly or as convenient afterward. This procedure does not run itself —
it is intended for the owner, or a future session asked to check in, to execute manually or on a
schedule.

## 6. Fresh Stage 2 revalidation (performed now, not reused from the prior pass)

- **Current commit:** `claude/content-quality-organic-growth` at
  `3da9244cc0565ba0e2469d6e1853ac52179860d3` (PR #360's current head, confirmed via a fresh GitHub
  API call, not the commit recorded in the earlier §8.7 revalidation).
- **PR #360 status:** `state: open`, `draft: true`, `mergeable: true`, `mergeable_state: "clean"` —
  confirmed against the actual current `main` (`39b6282`), re-checked fresh, not carried over from
  before.
- **CI status on this exact commit:** `lint-test-build` success, `Cloudflare Pages: apexadvantage`
  success, `Cloudflare Pages: apexaviation` success, `Workers Builds: apexaviationgroup` success,
  `physics-parity-and-content` success, `Supabase Preview` skipped (consistent with its behavior in
  every prior PR-context check this initiative has observed — it only fails outright on a direct
  push to `main`, for the pre-existing, unrelated reason recorded in the deployment report).
- **Incremental diff:** a real local merge of this exact commit into the real, current, live
  `main` (never pushed, deleted immediately after) completed with **zero conflicts** —
  re-confirmed via `git status` and a conflict-marker search, not assumed from the prior pass.
  `site/pricing.html` resolves correctly to `$185/hr + $70/hr` / `$255/hr combined`.
- **Test suite against the merged result:** `npx vitest run` — **1,538/1,538 passing, 52 files**.
  `npm run build` completed cleanly.
- **Pricing consistency:** confirmed correct in the merged result, matching live production.

## 7. Remaining Stage 2 release blockers

**None identified.** Every check performed — CI, mergeability, a real local merge simulation
against the live post-Stage-1 production baseline, the full test suite, and pricing consistency —
passed cleanly on this fresh pass, consistent with the prior revalidation in
`PROJECT_TAKEOFF_INTEGRATION.md` §8.7. This is not a deployment authorization or a recommendation
to proceed on any particular timeline — it is a record that no technical blocker currently exists,
pending the owner's own decision on when the Stage 1 observation window has been satisfied and
Stage 2 deployment is separately authorized.

## 8. PR #360 status

**Confirmed preserved in draft status.** `draft: true`, `state: open`, unmerged, unmodified beyond
the documentation commits this initiative itself has made to its own branch throughout. No merge,
deploy, or functional change was made to it in this pass.
