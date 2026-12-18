# Implementation Status

**Last updated:** 2026-12-04
**Branch:** `claude/project-takeoff`, pushed to `origin/claude/project-takeoff` (14 commits ahead of `origin/main`). No pull request opened — commits are on the branch and ready for one on request. Nothing merged, nothing deployed.

This document covers **Phase B** (directive v1.1 — lead capture, conversion & sales readiness). Phase A's own audit/discovery summary (directive v1.0) is preserved below under "Phase A summary (prior pass)." Per the directive's §10 handoff-report requirement, this replaces the previous version of this file rather than sitting alongside a new one.

---

## 1. Completed work, by task ID

| Task | Description | Status |
|---|---|---|
| LEADS-01 | Homepage waitlist form missing name fields | `fixed` |
| LEADS-02 | Silent failure when Formspree→CRM secondary call fails | `fixed` |
| LEADS-03 | No admin notification on new lead creation | `fixed` |
| ANALYTICS-04 (B2.1) | Local flight-training event taxonomy | `fixed` (partial by design — see §3) |
| ANALYTICS-05 (B2.2) | Funnel reporting | `fixed` (frontend+SQL written; SQL not yet applied) |
| COPY-01 (B3.3) | `pricing.html` vs. landing-page rate inconsistency | `fixed` |
| COPY-02 (B3.1) | Homepage conversion hierarchy buries the local offer | `fixed` |
| COPY-03 (B3.2) | Founding-student offer not reflected in waitlist copy | `fixed` |
| GEO-01 (B4.1) | Geographic qualification tracking | `fixed` (SQL not yet applied) |
| CRM-02 (B4.2) | Lead qualification/follow-up UI review | `fixed` |
| GEO-02 (B4.3) | Historical reconciliation update | `fixed` (documentation only) |
| WS5-01 | External marketing dependencies documentation | `fixed` (documentation only) |
| SCHED-01 (B3.4) | Free consultation booking | `needs-approval` — delivered as an evidence-based design proposal, not an implementation (see §10 and `EXECUTION_BACKLOG.md`) |
| LEADS-04 | Anti-spam/rate-limiting on `capture-waitlist-lead` | `backlog`, not started |
| LEADS-05 | `leads` table UTM/click-id/referrer columns | `backlog`, not started |
| CRM-01 | Pipeline stage enum extension for flight-school lifecycle | `backlog`, not started |

Full per-task detail, evidence, and file citations live in `EXECUTION_BACKLOG.md` — this table is a pointer, not a duplicate.

## 2. Existing functionality reused (not rebuilt)

- `capture-waitlist-lead` Edge Function became the single authoritative lead-persistence path rather than building a new intake pipeline — Formspree was kept as a parallel, non-gating backup, per the directive's explicit "do not rebuild" instruction.
- `send-email` Edge Function + the `ADMIN_NOTIFICATION_EMAIL` convention from `stripe-webhook/index.ts` was reused as-is for the new admin lead-notification — no new email infrastructure, no 5th copy of the shared `template()`/`EMAIL_COLORS` code (deliberately used plain HTML for this internal-only email instead, avoiding that sync burden).
- `portal/src/pages/MarketingFunnel.jsx`'s existing date-range/RPC-per-section architecture was extended with one new section and one new RPC, modeled directly on the already-proven `get_readiness_funnel_stats()` pattern — not a new reporting page or dashboard.
- `portal/src/lib/leads.js`'s `PIPELINE_STAGE_OPTIONS`/`PIPELINE_STAGE_LABELS` array-of-`{value,label}` pattern was mirrored exactly for the new `GEOGRAPHIC_QUALIFICATION_OPTIONS`/`LABELS`, and `CRM.jsx`'s existing `location_segment` filter/badge pattern was mirrored for the new geographic-qualification filter/badge — no new UI patterns invented.
- `site/analytics-events.js`'s existing `EVENT_ALLOWLIST`/`utmProps()` mechanism was extended with two new allowlisted event names, not replaced.
- Taylor's landing page already had the `firstName`/`lastName`/`zip` field pattern and Formspree form ID (`xzdqylpz`) the homepage form was missing — copied field-by-field rather than inventing a new field naming scheme, so zero Formspree dashboard reconfiguration was needed (confirmed by precedent, not assumed).

## 3. Features determined unnecessary or deliberately not built

- Consultation-status and enrollment-pending pipeline stages were **not** added to `pipeline_stage` this pass (tracked as `backlog` CRM-01) — no consultation feature exists yet for a status to track against (depends on SCHED-01).
- A structured "start timeframe" column was **not** added — `targetStartMonth` stays inside the free-text `notes` field. Adding a column is a real schema decision (CRM-02 / GEO-02 both flag this) better bundled with LEADS-05's broader attribution-column migration than done in isolation.
- No monetary referral incentive, lead-scoring, paid discovery-flight booking, enrollment payment infrastructure, new lifecycle-email engine, or standalone acquisition dashboard was built — all explicitly out of scope per the directive's §6 deferred-work list, and nothing in this pass's findings changed that assessment.
- The `apex-advantage-private-instruction.html` fallback form was deliberately **not** routed through the new `submitWaitlistForm()` orchestrator (B1.3) — it's a different product with its own existing tracking event; it only picked up `capture-waitlist-lead`'s improved retry logic, nothing else.

## 4. Files modified

19 files, 953 insertions / 71 deletions (`git diff --stat 055acbb..HEAD`, excluding `docs/project-takeoff/`):

```
portal/src/lib/leads.js
portal/src/pages/CRM.jsx
portal/src/pages/MarketingFunnel.jsx
portal/supabase-portal-schema-v169-waitlist-submission-failure-log.sql   (new)
portal/supabase-portal-schema-v170-flight-training-funnel-stats.sql     (new)
portal/supabase-portal-schema-v171-geographic-qualification.sql        (new)
portal/supabase/functions/capture-waitlist-lead/index.ts
portal/test/captureWaitlistLead.test.js
portal/test/cityPagesSeoConsolidation.test.js
portal/test/seoPhase4Canonicalization.test.js
portal/test/submitWaitlistForm.test.js                                  (new)
site/analytics-events.js
site/apex-advantage-private-instruction.html
site/flight-training-austin.html
site/flight-training-hutto.html
site/flight-training-taylor.html
site/index.html
site/pricing.html
site/script.js
```

Plus 7 documentation files under `docs/project-takeoff/` (this file, `EXECUTION_BACKLOG.md`, `CRM_RECONCILIATION_REPORT.md`, `CAMPAIGN_ATTRIBUTION_SPEC.md` updated; the other Phase A deliverables unchanged).

## 5. Database migrations — none applied to production

| File | Purpose | Status |
|---|---|---|
| `supabase-portal-schema-v169-waitlist-submission-failure-log.sql` | New `waitlist_submission_failures` table for best-effort failure logging | Written, **not applied** |
| `supabase-portal-schema-v170-flight-training-funnel-stats.sql` | New `get_flight_training_funnel_stats()` RPC | Written, **not applied** |
| `supabase-portal-schema-v171-geographic-qualification.sql` | New `leads.geographic_qualification` column + index | Written, **not applied** |

All three are additive only (new table / new function / new column with default), reviewed and ready, pending the explicit migration approval the authorization boundary requires.

## 6. Before/after data flow

**Before:** Homepage waitlist submission → Formspree only (authoritative), with `capture-waitlist-lead` as a best-effort secondary call whose failure was silently swallowed (`console.warn`, never surfaced). No admin notification. `full_name` on homepage-sourced leads was always the visitor's email (no name fields existed). No way to tell a locally-qualified flight-training prospect apart from anyone else in `leads`.

**After:** Homepage/Taylor/Austin waitlist submission → `capture-waitlist-lead` is now authoritative (3-attempt retry/backoff; a genuine failure shows the visitor an honest message and is logged to `waitlist_submission_failures` for manual recovery) → on confirmed success, an admin notification email fires via `send-email`, and the page fires `flight_training_lead_created` (not gated on Formspree). Formspree still receives the same submission in parallel, independently, as a non-gating backup. New leads from the Taylor page are auto-tagged `geographic_qualification = 'local_training_interest'`; every other lead defaults to `unclassified` until a staff member sets it in the CRM after an actual conversation.

## 7. Test baseline

- Start of Phase A: 1495 tests (per prior `IMPLEMENTATION_STATUS.md`).
- Current: **50 test files / 1511 tests, all passing** (`cd portal && npx vitest run`), re-confirmed after every commit in this pass.
- New test files: `submitWaitlistForm.test.js` (10 tests). New test cases added to `captureWaitlistLead.test.js`: `shouldUpgradeName()` (4 tests), `classifyGeographicQualification()` (2 tests). 2 pre-existing tests updated for the intentional `submitWaitlistForm()` architecture change (not regressions — see `EXECUTION_BACKLOG.md` LEADS-02).
- Production build (`npm run build`) verified clean after every commit that touched `portal/src/`.

## 8. Manual verification evidence

- Playwright screenshot + console-error checks at desktop (1440px) and mobile (390px) for: the new homepage flight-training banner (`#flight-training-cta`), the updated founding-member waitlist perks list (`#waitlist`). Zero console errors in either viewport.
- Live Supabase queries during Phase A confirmed the 164/413 unclassified landing-page event root cause and the exact shape of `leads`/`analytics_events` before any code was written — not just code-reading.
- `is_admin()`/`is_staff()`/`resolve_analytics_identity()` existence and signatures were confirmed directly against live `pg_proc`, not assumed.

## 9. Formspree / external configuration changes needed

**None.** Taylor's existing form already proved that `firstName`/`lastName`/`zip` field names post successfully to Formspree form ID `xzdqylpz` with zero dashboard reconfiguration — the homepage form was changed to use the same field names and the same form ID. No Formspree-side action is required before this ships.

## 10. Remaining blockers

- **Migrations v169/v170/v171 are not applied** — the failure-log table, funnel RPC, and geographic-qualification column/index all need approval + application before their corresponding features show real data instead of erroring gracefully or silently no-op'ing.
- **`capture-waitlist-lead`/`send-email` are not redeployed** — the new admin-notification and failure-logging code paths exist in the repo but aren't live until deployed.
- **SCHED-01 (consultation booking) has no implementation** — delivered as a design proposal only (schema sketch, Edge Function flow, abuse-prevention approach) in `EXECUTION_BACKLOG.md`, pending a product decision on where the booking surface should live and sign-off on the proposed schema.
- **LEADS-04 (rate-limiting) and LEADS-05 (UTM columns on `leads`) remain `backlog`**, not started this pass — both require a migration-approval decision before work begins.
- **GEO-02's recommended one-time manual reconciliation** (staff reviewing the 4 existing leads' `notes` text against the new geographic policy) has not been performed — it's a staff action, not a code task, and depends on v171 being applied first.

## 11. Release A / Release B readiness

- **Release A (reliable lead capture): ready for review and deploy.** B1.1-B1.4 complete; the only gaps (LEADS-04, LEADS-05) are explicitly non-blocking additions, not defects in the core capture path.
- **Release B (customer conversion): ready for review, partially implemented.** B2.x, B3.1-B3.3, B4.1-B4.3, and Workstream 5 are complete. B3.4 is a proposal awaiting approval, not an implementation — Release B can ship without it and pick it up as a follow-on once approved.

## 12. Commit hashes (chronological, `origin/main..HEAD`)

```
8639e2c  Phase A P0-A4: instrument 12 marketing pages for landing-page classification
055acbb  Phase A: discovery audit + 11 deliverables
b8dabe1  Phase B Release A: reliable lead capture (B1.2-B1.4, B2.1 partial)
6d761f6  Phase B B2.2: flight training funnel reporting
8f892b5  Phase B: update execution ledger for Release A completion
960ca54  Phase B B3.3: pricing consistency
e80872a  B4.1: geographic qualification tracking
2fd051e  Update execution backlog with B4.1 entry
b618c0a  B3.1/B3.2: homepage flight training conversion path and founding offer
6a194b1  Update execution backlog for B3.1/B3.2/B3.3 completion
31b96a5  Document B3.4 consultation booking as an evidence-based design proposal
9cf7eef  B4.2: geographic qualification filter and badge in CRM
1cc8594  Update execution backlog with B4.2 entry
160cc26  Update reconciliation report and campaign attribution spec (B4.3, WS5)
```

## 13. Pull request links

None. Per standing instruction, a pull request is opened only when explicitly requested — ask and one will be prepared from this branch against `main`, with a summary drawn from the commits above.

## 14. Deployment and rollback instructions

**Deployment, in order (nothing below has been performed by this session):**
1. Review and apply migrations v169, v170, v171 (additive only — no data loss risk; each can be applied independently and in any order relative to each other).
2. Deploy the updated `capture-waitlist-lead` and (unchanged, but confirm) `send-email` Edge Functions.
3. Deploy the updated `portal/` frontend build (`CRM.jsx`, `MarketingFunnel.jsx`, `lib/leads.js`).
4. Publish the updated `site/` static pages.
5. Merge `claude/project-takeoff` into `main` only after the above are verified in whatever staging process the team uses — this session did not deploy or merge anything.

**Rollback:** every change this pass is additive (new columns/tables/functions, new UI sections, new event names) — nothing existing was removed or renamed. Rolling back is reverting the relevant commit(s); a migration already applied can be rolled back by dropping the added column/table/function (each migration's `if not exists`/`if exists` guards make this safe to re-run either direction). No destructive or irreversible step exists anywhere in this pass's changes.

## 15. Business decisions still required

1. Approve migrations v169, v170, v171.
2. Approve deployment of `capture-waitlist-lead` (and redeploy `send-email` if not already current).
3. Decide where the free consultation booking surface should live (own page vs. embedded in Taylor/Austin landing pages) and approve the SCHED-01 schema design before implementation starts.
4. Decide whether to proceed with LEADS-04 (rate-limiting) and LEADS-05 (UTM columns on `leads`) and approve their migrations.
5. Decide whether/when to extend `pipeline_stage` for consultation/enrollment states (CRM-01) — likely bundled with SCHED-01's approval.
6. Perform the GEO-02 one-time manual reconciliation of existing leads' `notes` against the geographic-qualification policy, once v171 is applied.
7. Carried over from Phase A, still open: `pricing.html` vs. landing-page rate consistency is now resolved by COPY-01 (both show the same hedged figures) — no further decision needed there. RA01/RT01 and Windsor/GSC access are now explicitly documented as business-side-only (Workstream 5) — no engineering decision needed, but the business owner's own confirmation of those external accounts remains outstanding if/when FT01-03 campaigns are activated.

---

## Phase A summary (prior pass)

- Full Phase A discovery audit across lead capture, CRM, analytics/attribution, scheduling, lifecycle email, referrals, audience broadcast, and website messaging — see `CURRENT_STATE_AUDIT.md`.
- Live-database verification of every point-in-time figure in the directive's §4/§5 — all confirmed accurate, no stale numbers.
- Root-caused the 164/413 unclassified November landing-page events down to the exact missing call sites, with direct database confirmation (not just code reading).
- Implemented and verified one isolated P0 correction: `landing_page_viewed` instrumentation added to 12 pages (commit `8639e2c`).
- All 11 deliverable documents listed in directive §10 produced (this directory).
