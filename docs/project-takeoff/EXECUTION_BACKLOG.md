# Project Takeoff — Execution Backlog

Structured implementation ledger per Implementation Directive v1.0 §9. Full evidence for every row is in `CURRENT_STATE_AUDIT.md`; this file is the trackable task list derived from it.

Legend — Status: `verified` (existing functionality satisfies the requirement, no change made) · `fixed` (implemented on this branch, uncommitted to main) · `backlog` (not started, ready to implement) · `needs-approval` (blocked on a business/user decision before implementation can start).

---

### ANALYTICS-01 — Landing-page classification gap
- **Priority:** P0
- **Description:** 164/413 November landing-page events had no `landing_page` property.
- **Existing implementation discovered:** `landing_page_viewed` event + allowlist entry already existed; the call was just never wired into most pages.
- **Defect:** 12 flight-training-relevant pages fired no classified pageview event at all.
- **Correction:** Added the identical `apexTrack('landing_page_viewed', {landing_page:'<slug>'})` call (+ missing `analytics-events.js` include) to: about, contact, fleet, instructors, service-areas, programs, flight-time-building-austin, flight-training-{elgin,georgetown,hutto,pflugerville,round-rock}.
- **Files affected:** 12 files under `site/`.
- **Database changes:** None.
- **Test coverage:** Playwright console-error spot-check on 4 of the 12 pages (zero errors); no automated regression test added (static inline script, low future-regression risk; flagged below as ANALYTICS-03 if stronger coverage is wanted).
- **Status:** `fixed` — committed `8639e2c` on `claude/project-takeoff`. Not merged, not deployed.
- **Remaining risk:** Low. Purely additive script tags; verified zero console errors; full portal test suite unaffected and still green.
- **Approval required:** Merge/deploy only (per directive's authorization boundary).

### ANALYTICS-02 — Historical backfill of the 164 already-null November events
- **Priority:** P2
- **Description:** The 164 events that already happened before the fix above can't be reclassified by the fix itself.
- **Existing implementation discovered:** None — no backfill mechanism exists.
- **Opportunity:** `referrer`, `click_ids`, and session-adjacent event sequencing *might* allow a confidence-graded backfill proposal, similar in spirit to `attribution_backfill_proposals` (v156).
- **Proposed correction:** Write a propose-only backfill script (never auto-writes), modeled on v156's confidence-graded pattern.
- **Status:** `backlog`, not started.
- **Approval required:** Yes — any historical-data proposal needs review before even a propose-only script runs against production data, per directive §P0-A4 ("prepare an evidence-based backfill proposal", not "backfill").

### ANALYTICS-03 — Regression test for `landing_page_viewed` wiring
- **Priority:** P2
- **Description:** No automated test asserts the 12 newly-instrumented pages actually fire the event.
- **Status:** `backlog`.
- **Proposed correction:** A lightweight static-HTML check (grep-based or Playwright) per page; low cost, not launch-blocking.

### ANALYTICS-04 — Local flight-training event taxonomy (B2.1)
- **Priority:** P0
- **Description:** Directive required: landing page viewed, CTA clicked, waitlist started/submitted, lead created, consultation requested/booked/completed, enrollment commitment/completed.
- **Existing implementation discovered:** `landing_page_viewed` and `landing_page_lead_submitted` already existed and are reused as-is (not duplicated). `austin_cta_click` on `flight-training-austin.html` already covers "CTA clicked" for that page.
- **Correction:** Added `waitlist_form_started` (fires once per form on first field interaction, via new `wireWaitlistFormStarted()`) and `flight_training_lead_created` (the backend-confirmed counterpart to `landing_page_lead_submitted`, only fires when the CRM write actually succeeds) to `EVENT_ALLOWLIST`.
- **Deliberately not built:** Consultation requested/booked/completed and enrollment commitment/completed event names were **not added** — no premature stub events for features that don't exist yet (consultation booking is Release B's SCHED-01, still backlog; enrollment has no flow at all). Adding dead event names now would violate "do not create duplicate analytics systems or redundant events."
- **Files affected:** `site/analytics-events.js`, `site/script.js`.
- **Status:** `fixed` — committed `b8dabe1`.

### ANALYTICS-05 — Funnel reporting (B2.2)
- **Priority:** P1
- **Description:** Need visibility into flight-training page traffic, waitlist submissions, confirmed leads, consultations, enrollments, source/campaign attribution.
- **Existing implementation discovered:** `portal/src/pages/MarketingFunnel.jsx` already exists as the purpose-built, RPC-per-section funnel reporting page (Executive/Readiness/Checkride Prep/Ground School/UTM/Channel/Activation/Revenue/Data Quality sections), with a proven date-range-picker + `FunnelRows` + security-definer-RPC architecture. An ad-hoc first attempt was mistakenly added to `Analytics.jsx` (a different, DPE/retention-focused reporting page) before this was found — **reverted** in favor of the correct home.
- **Correction:** Added a new "Flight Training Lead Funnel" section (section 9) to `MarketingFunnel.jsx`, backed by a new `get_flight_training_funnel_stats()` RPC modeled directly on `get_readiness_funnel_stats()`'s pattern (same `is_admin()` gate, same `resolve_analytics_identity()`-deduped cohort). Reports landing-page views, waitlist started/submitted, leads created (from `analytics_events`, filtered to rows carrying a `landing_page` property so Apex Advantage's differently-shaped use of the same event name can't inflate it), plus total-leads/pipeline-stage/location-segment breakdowns (from `leads`, all-time, not range-filtered).
- **Files affected:** `portal/src/pages/MarketingFunnel.jsx`.
- **Database changes:** New function `get_flight_training_funnel_stats()` (migration v170) — **NOT applied to production**, needs-approval.
- **Known limitation:** Consultation/enrollment metrics and cost-per-lead are explicitly shown as "N/A — not yet tracked," never 0, per the directive's explicit instruction. The new RPC's SQL has **not been executed against a live database** in this pass (applying it requires the migration to be approved first) — it is modeled closely on an already-proven sibling function, but this is an unverified-by-execution gap, not a tested one.
- **Status:** `fixed` (frontend + SQL written) / `needs-approval` (migration not applied, so the section currently reads an RPC that doesn't exist yet in production — it will error gracefully into the page's existing `error` state until the migration lands).
- **Approval required:** Apply migration v170 before this section can show real data.

---

### LEADS-01 — Homepage waitlist form missing name fields
- **Priority:** P0
- **Description:** Homepage form (`site/index.html:598-625`) had only email + service-select; no first/last name.
- **Existing implementation discovered:** Taylor's form already had `firstName`/`lastName`/`zip` fields feeding the same shared `captureWaitlistLead()`, posting to the same Formspree form ID — confirmed field-by-field in Phase B, not just the shared JS path.
- **Defect:** Every homepage-sourced lead got `full_name = email` in `leads` (`capture-waitlist-lead/index.ts`).
- **Correction:** Added `wlFirstName`/`wlLastName` fields to the homepage form matching Taylor's exact field names (`firstName`/`lastName`), so Formspree needs zero dashboard reconfiguration — proven by precedent, not guessed. Also added `shouldUpgradeName()` server-side: a duplicate-by-email resubmission now upgrades a placeholder name (one that fell back to the email) to a real one if it arrives later, never downgrading an existing real name.
- **Files affected:** `site/index.html`, `portal/supabase/functions/capture-waitlist-lead/index.ts`.
- **Database changes:** None.
- **Test coverage:** 4 new tests for `shouldUpgradeName()` in `captureWaitlistLead.test.js`; Playwright screenshot verification desktop+mobile.
- **Status:** `fixed` — committed `b8dabe1` on `claude/project-takeoff`. Not merged, not deployed.
- **Approval required:** None — Formspree needs no dashboard change (confirmed by precedent).

### LEADS-02 — Silent failure when the Formspree→CRM secondary call fails
- **Priority:** P0
- **Description:** `script.js` only `console.warn`ed on failure; no admin ever saw it; Formspree record existed with no CRM counterpart.
- **Correction:** Flipped the authority model entirely — `capture-waitlist-lead`'s CRM write is now the single authoritative persistence path (script.js's new `submitWaitlistForm()`), with 3-attempt client-side retry/backoff. Formspree still runs in parallel as an independent backup destination but no longer gates the UI success state or any conversion event. A genuine failure after retries shows an honest message to the customer (not a false success) and is logged server-side to the new `waitlist_submission_failures` table (migration v169) for manual admin recovery — nothing is silently lost.
- **Files affected:** `site/script.js`, `portal/supabase/functions/capture-waitlist-lead/index.ts`, `site/flight-training-taylor.html`, `site/flight-training-austin.html`, `site/apex-advantage-private-instruction.html`.
- **Database changes:** New table `waitlist_submission_failures` (migration v169) — **NOT applied to production**, needs-approval per authorization boundary.
- **Test coverage:** New `submitWaitlistForm.test.js` (10 tests: retry count, success/failure gating, Formspree-independence, button re-enable). Updated 2 pre-existing tests whose assertions were tied to the old implementation pattern by name.
- **Status:** `fixed` — committed `b8dabe1`. Migration not applied.
- **Known limitation:** No unique constraint on `leads.email` — a true race (two near-simultaneous submissions of the same email within milliseconds) could theoretically still create two rows. Pre-existing condition, not worsened by this change; not addressed here since adding a unique constraint has broader blast radius on existing data and was judged out of scope for this pass.
- **Approval required:** Apply migration v169 to production before this failure-logging path can actually write anywhere live.

### LEADS-03 — No admin notification on new lead creation
- **Priority:** P0
- **Description:** No notify/email/Slack call existed anywhere in the capture path; staff discovered leads only by opening the CRM.
- **Correction:** `capture-waitlist-lead` now sends an admin notification via the existing `send-email` Edge Function + the `ADMIN_NOTIFICATION_EMAIL` env var convention already established in `stripe-webhook/index.ts` (defaults to `info@apexaviationtx.com`, same as that function) — no new email-sending infrastructure built. Fires only on confirmed new-lead creation (after the insert succeeds), never for a duplicate resubmission, and is wrapped so a notification failure can never invalidate or appear to undo the already-saved lead.
- **Files affected:** `portal/supabase/functions/capture-waitlist-lead/index.ts`.
- **Status:** `fixed` — committed `b8dabe1`. Not yet sent in production (function not deployed).
- **Known limitation:** The notification's "View in CRM" link points to the general `https://apexaviationtx.com/portal.html` entry point, not a per-lead deep link — no such route exists in the CRM today (only a flat `/crm` list), and inventing one was judged out of scope here.
- **Approval required:** None beyond the standard deploy gate — recipient already defaults to the same address other admin alerts in this codebase use.

### LEADS-04 — No anti-spam/rate-limiting on `capture-waitlist-lead`
- **Priority:** P1
- **Status:** `backlog`, not addressed this pass.
- **Proposed correction:** Edge Function-level rate limit by IP/email, same pattern as `mock_oral_giveaway_rate_limits` if applicable.

### LEADS-05 — `leads` table lacks UTM/click-id/referrer columns
- **Priority:** P0
- **Description:** `checkout_session_attempts` has `utm_source/medium/campaign/content/term`, `click_ids` jsonb, `referrer`; `leads` only has `source_campaign`/`source_content`.
- **Status:** `backlog`, not addressed this pass — B2.1/B2.2 (event taxonomy + funnel reporting) were prioritized within Release A instead, since they didn't require a schema change the user hasn't yet approved.
- **Proposed correction:** Additive migration mirroring `checkout_session_attempts`'s attribution columns onto `leads`; wire `capture-waitlist-lead` to populate them from the same `utmProps()`/`getUtm()` client payload already sent elsewhere.
- **Database changes:** New migration, additive only, no backfill of historical rows.
- **Approval required:** Migration approval per authorization boundary.

### GEO-01 — Geographic qualification tracking (B4.1)
- **Priority:** P1
- **Description:** No way to distinguish a genuinely local (Central Texas) flight-training prospect from a nonlocal one, or to record relocation plans — needed so staff can prioritize follow-up toward people who can actually train at Taylor.
- **Existing implementation discovered:** `location_segment` (`austin_in_person` | `virtual` | `both`) already exists on `leads`, but tracks a *different* thing — which service type the visitor selected on the waitlist form, not whether they're actually local. Overloading it with a second meaning would silently break `CRM.jsx`'s segment filter and `Broadcast.jsx`'s attribution filters, both already reading it as a service-type field. `PIPELINE_STAGE_OPTIONS`/`PIPELINE_STAGE_LABELS` (`lib/leads.js`) provided the established array-of-`{value,label}` + editable-`<select>` pattern to mirror for a new enum field.
- **Correction:** Added a new `geographic_qualification` column (migration v171) with the directive's exact five-value policy (`local`, `local_training_interest`, `future_local`, `nonlocal`, `unclassified`, default `unclassified`). `capture-waitlist-lead` auto-sets only `local_training_interest`, and only when the submission's page source is the Taylor landing page specifically — the one signal in the policy that's explicit rather than inferred. Every other value (`local`, `future_local`, `nonlocal`) is staff-set in the CRM after an actual conversation, per the directive's explicit prohibition on inferring residency from zip codes, social engagement, email domains, or landing-page visits alone. The auto-set path is upgrade-only on duplicate resubmission — it never overwrites a value staff already set.
- **Files affected:** `portal/supabase/functions/capture-waitlist-lead/index.ts`, `portal/src/lib/leads.js` (new `GEOGRAPHIC_QUALIFICATION_OPTIONS`/`GEOGRAPHIC_QUALIFICATION_LABELS`), `portal/src/pages/CRM.jsx` (new editable select in the lead detail drawer, next to the existing read-only `location_segment` row).
- **Database changes:** New column + index on `leads` (migration v171) — **NOT applied to production**, needs-approval.
- **Test coverage:** 2 new tests for `classifyGeographicQualification()` in `captureWaitlistLead.test.js` (Taylor source → `local_training_interest`; every other source, including empty, → `unclassified`). Full suite re-run green (50 files / 1511 tests) and production build verified after the `lib/leads.js`/`CRM.jsx` changes.
- **Status:** `fixed` — committed `e80872a` on `claude/project-takeoff`. Migration not applied, not deployed, not merged.
- **Approval required:** Apply migration v171 before the new column/UI reflects real data (the CRM dropdown will otherwise read/write a column that doesn't exist yet in production).

### CRM-01 — Pipeline stage enum can't represent the flight-school lifecycle
- **Priority:** P0
- **Description:** Current `pipeline_stage` values (`new, contacted, qualified, offer_sent, won, lost, nurture`) have no Consultation-scheduled/completed, Discovery-flight-pending/completed, or Enrollment-pending-vs-Enrolled distinction.
- **Existing implementation discovered:** `mapLegacyStageToPipeline()` (`portal/src/lib/leads.js`) already shows the precedent for additive stage mapping.
- **Proposed correction:** Extend the enum additively (new allowed values, no renames/removals of existing ones), update the CRM UI's stage dropdown and `Broadcast.jsx`'s filterable fields (already wired to read whatever's in `leads` via `admin_distinct_attribution_values` — no new UI plumbing needed there).
- **Status:** `backlog`, `needs-approval` for the migration.

### CRM-02 — Lead qualification/follow-up UI review (B4.2)
- **Priority:** P1
- **Description:** Directive asks admins to be able to identify new inquiries, leads awaiting contact, leads with no follow-up date, overdue follow-ups, local training interest, program interest, start timeframe, consultation status, and enrollment readiness — reusing existing CRM functionality, adding only genuinely missing capability.
- **Existing implementation discovered (fresh pass against current `CRM.jsx`):** Already covers all but two of the above with no code changes needed — pipeline-stage filter (`new`/`contacted` = inquiries awaiting contact), a dedicated Follow-Ups board (overdue/today/upcoming columns, `groupFollowUps()`), a `followUp` filter including `none` (no date set), a training-interest filter, and enrollment readiness via the existing `qualified`/`offer_sent`/`won` pipeline stages.
- **Correction:** The one filterable gap was the new `geographic_qualification` field (B4.1, this field didn't exist before this pass) — added a list-level filter (mirroring the existing `location_segment` filter's exact local-filter pattern) and an at-a-glance badge on pipeline-board cards, so "local training interest" is now answerable without opening every lead's detail drawer.
- **Files affected:** `portal/src/pages/CRM.jsx`.
- **Known limitations (not addressed this pass, judged genuinely out of scope):** "Start timeframe" (the waitlist form's `targetStartMonth` field) is captured only as free text inside the `notes` blob (`buildNotes()` in `capture-waitlist-lead/index.ts`), not a structured, filterable column — filtering on it would require a schema change beyond this pass's scope. "Consultation status" has no backing feature yet (depends on SCHED-01 landing first).
- **Status:** `fixed` — committed `9cf7eef` on `claude/project-takeoff`.

### GEO-02 — Historical reconciliation update against the geographic policy (B4.3)
- **Priority:** P2
- **Description:** `CRM_RECONCILIATION_REPORT.md` (Phase A) needed updating against B4.1's new `geographic_qualification` field and policy.
- **Correction:** Added an update section to that report clarifying that no retroactive auto-classification is possible (the migration's `default 'unclassified'` applies to every existing row identically to new ones; the classifier only runs at submission time, keyed off a page-source value that's never persisted as its own column), and recommending a one-time manual staff review of existing leads' `notes` text once the migration is approved — the same staff-judgment standard the policy already requires for live submissions, not a new inference. Confirmed this doesn't change or resolve the report's existing external-source blockers (ManyChat, email inbox, contact-form tracing), which are unrelated to geographic qualification.
- **Files affected:** `docs/project-takeoff/CRM_RECONCILIATION_REPORT.md`.
- **Status:** `fixed` — documentation only, no code/schema change.

### WS5-01 — External marketing dependencies documentation (Workstream 5)
- **Priority:** P2
- **Description:** Directive clarifies RA01/RT01 do not need to exist in this repository, Windsor/GSC access is the business owner's responsibility, and FT01/FT02 conventions should be prepared while FT03 is deferred — resolving `CAMPAIGN_ATTRIBUTION_SPEC.md`'s Phase A open question about RA01/RT01.
- **Correction:** Added a "Workstream 5" section to `CAMPAIGN_ATTRIBUTION_SPEC.md` documenting all four points, plus noted that B1.2/B1.3's work this pass already closed that doc's previously-flagged conversion-event integrity gap — `flight_training_lead_created` (fires only on confirmed CRM write, not Formspree) is the event any future FT01/FT02 campaign reporting should be built on, and it already flows into `get_flight_training_funnel_stats()` with no further plumbing needed.
- **Files affected:** `docs/project-takeoff/CAMPAIGN_ATTRIBUTION_SPEC.md`.
- **Status:** `fixed` — documentation only, no code/schema change, no external account access performed or assumed.

---

### SCHED-01 — Free consultation booking (B3.4)
- **Priority:** P1
- **Description:** No public/anonymous booking surface exists; `Schedule.jsx` is an internal, authenticated-student-only tool. Directive asks for a free 20-minute consultation booking flow (no paid checkout) with double-booking protection, CRM association, attribution, confirmation, admin notification, cancel/reschedule, and abuse prevention — reusing existing scheduling primitives where possible, or, if not feasible as a simple extension, an evidence-based proposal instead.
- **Existing implementation discovered (re-verified this pass):** `mock_oral_availability` + `create-checkout-session`/`stripe-webhook` (`portal/supabase/functions/create-checkout-session/index.ts:727-742`, `:807-822`) is the only existing booking primitive, and timezone handling (IANA + IANA `Intl.DateTimeFormat` + CT/ET/MT/PT abbreviation map, `portal/src/pages/MockOralAvailability.jsx`) is correct and directly reusable. But on closer inspection this pass, the flow is **not actually payment-agnostic in the way it matters here**: the atomic claim that prevents double-booking happens *inside Stripe's webhook*, after a successful charge (`stripe-webhook/index.ts`), and the checkout-session path creates a portal **user account** for the booker as part of the same transaction (`supabase.auth.admin.createUser`, `create-checkout-session/index.ts:814-822`). A free consultation aimed at pre-lead prospects has neither of those anchors: there's no payment event to hang the atomic claim on, and the directive wants this tied to the `leads`/CRM table, not to portal auth profiles (most visitors booking a free call won't have, and shouldn't need, a portal account).
- **Conclusion — not a simple extension, delivering the evidence-based proposal the directive permits instead:** Building this correctly needs its own claim mechanism (a unique constraint + conditional update doing the equivalent of the webhook's post-payment claim, but synchronously in the booking request itself), its own public-facing booking surface (unauthenticated, like `capture-waitlist-lead`, not the internal authenticated `Schedule.jsx`), and a cancel/reschedule mechanism with no login to gate it behind (needs a signed/opaque per-booking token in the confirmation email/link, since there's no account to authenticate against). That's a new, small subsystem — not a clone-and-edit of the existing one.
- **Proposed design (for review before any implementation):**
  - **New table** `consultation_availability`: `id, instructor_id, class_date, start_time, end_time, timezone, status ('open'|'booked'|'cancelled'), buffer_minutes, created_at` — same shape as `mock_oral_availability` minus payment fields, so `MockOralAvailability.jsx`'s slot-management UI (create/bulk-create/edit) is directly cloneable for staff to publish open consultation times.
  - **New table** `consultation_bookings`: `id, availability_id (fk, unique — enforces one booking per slot at the DB level), lead_id (fk to leads, nullable), full_name, email, phone, notes, utm/attribution columns (mirroring `checkout_session_attempts`'s columns per LEADS-05, if that lands first — otherwise plain `source_campaign`/`source_content` to match `leads`), cancel_token (unique, random), status ('confirmed'|'cancelled'|'completed'), created_at, cancelled_at`.
  - **New Edge Function** `book-consultation` (public, unauthenticated, service-role — same trust model as `capture-waitlist-lead`): validates the slot is still `open`, does the claim as one atomic `update ... where status = 'open'` (returns 0 rows updated = someone else just took it, same race-safe pattern Postgres gives for free that the existing flow gets from Stripe's webhook serialization), inserts the booking row with a generated `cancel_token`, upserts/creates the associated `leads` row (reusing `capture-waitlist-lead`'s existing dedupe-by-email + `shouldUpgradeName` logic rather than duplicating it), sends the requester a confirmation email (via the existing generic `send-email` function) with a `/consultation-cancel.html?token=...` link, and sends the admin notification (reusing the `ADMIN_NOTIFICATION_EMAIL` convention).
  - **New Edge Function** `cancel-consultation`: takes `{ cancel_token }`, flips the booking to `cancelled` and its slot back to `open` — no login required, matching the email-link pattern already proven in Formspree/the lifecycle-email unsubscribe links.
  - **Abuse prevention:** reuse whatever rate-limiting pattern LEADS-04 lands with (same risk profile — a public, unauthenticated POST endpoint); until then, a minimum floor is a unique-index-backed "one active (confirmed, uncancelled) booking per email at a time" constraint, which also happens to be good product behavior, not just anti-abuse.
  - **New public page** `consultation-booking.html` (static, same stack as the rest of `site/`), showing open slots grouped by date/timezone (read via a public, slot-list-only RPC — no auth needed to browse availability) and the booking form.
- **Database changes:** Two new additive tables + one new RPC — **none written yet**, this is a design proposal pending approval, not a drafted migration.
- **Status:** `needs-approval` — both the migration/schema design above and the product decision of where this booking surface should live (its own page vs. embedded in the Taylor/Austin landing pages) need sign-off before implementation starts.

---

### MKT-01 — 5-touch nurture sequence (day 0/2/5/9/14)
- **Priority:** P1
- **Existing implementation discovered:** `send-lifecycle-emails/index.ts` already has layered dedup (per-campaign windows + `marketing_recipient_cooldown` cross-campaign guard, v160) and opt-out enforcement (`profiles.email_marketing_opt_out`, v141).
- **Proposed correction:** One additional campaign branch in the existing `serve()`, triggered off lead-creation timestamp, reusing the existing cooldown/opt-out machinery — not new plumbing.
- **Status:** `backlog`. Per directive: build as dry-run-capable, do not activate sends without authorization.

### MKT-02 — Referral reward for physical flight-training enrollment
- **Priority:** P2
- **Existing implementation discovered:** `redeem_referral_reward_checkride_prep()` (v164) is the template pattern — add a sibling `redeem_referral_reward_<x>()`, never modify the existing ones.
- **Status:** `backlog`. Reward design (what the referrer/referee actually get) needs a business decision before writing the function.

### MKT-03 — Flight-training audience segment for existing Apex Advantage members
- **Priority:** P1
- **Existing implementation discovered:** `Broadcast.jsx` + `admin_match_broadcast_audience`/`admin_preview_broadcast_audience` RPCs (v145) already provide exactly this UI; needs no new UI work, only confirms the right filterable fields exist (depends on CRM-01/LEADS-05 landing first for location_segment-on-leads type filters; Apex Advantage member filtering likely already works via existing `profiles` fields).
- **Status:** `backlog`. Per directive: prepare as a draft campaign only, do not send.

### MKT-04 — Community/referral partnership tracking conventions
- **Priority:** P2
- **Status:** `backlog`, documentation/convention only — see `MARKETING_ACTIVATION_PLAN.md`. No external outreach without separate approval.

---

### COPY-01 — `pricing.html` vs. landing-page rate inconsistency (B3.3)
- **Priority:** P1
- **Description:** `flight-training-austin.html`, `flight-training-hutto.html`, `flight-training-taylor.html` publish $185/hr aircraft + $75/hr instructor (hedged); `pricing.html` said rates "will be announced."
- **Correction:** `pricing.html`'s "Aircraft rates announced before we open" section was rewritten to "Proposed aircraft rates, pending final confirmation," and its stat card now shows the same hedged $185/hr + $75/hr figures as the landing pages, with matching hedge language. IPC/Flight Review cards and the pre-existing Founding Member rate-lock commitment box were left untouched.
- **Files affected:** `site/pricing.html`.
- **Status:** `fixed` — committed `960ca54` on `claude/project-takeoff`.

### COPY-02 — Homepage conversion hierarchy buries the local in-person offer (B3.1)
- **Priority:** P1
- **Description:** Entire hero was Apex-Advantage-only; the in-person flight-school mention was one small italic text line, no CTA button, below the fold of visual attention.
- **Correction:** Added a bordered, visually distinct banner section directly below the hero (before "Apex Advantage Live"), giving the in-person flight-training offer its own headline, supporting copy, and two CTA buttons ("Explore Flight Training" → `flight-training-taylor.html`, "Join the Founding Waitlist" → `#waitlist`). The hero itself, its national-audience CTAs, and the Apex Advantage funnel immediately after are unchanged — this is an additional section, not a redesign.
- **Files affected:** `site/index.html`.
- **Test coverage:** Playwright screenshot verification desktop (1440px) + mobile (390px), console-error check (none).
- **Status:** `fixed` — committed `b618c0a` on `claude/project-takeoff`.

### COPY-03 — Founding-student offer not reflected in waitlist copy (B3.2)
- **Priority:** P1
- **Description:** The homepage's existing "Founding Member Waitlist" perk list (`Priority scheduling for all programs`, `Founding Member pricing (locked in at launch rates)`, `Direct access to Andrew during inaugural year`, `A real say in how the schedule gets built`) didn't state the directive's approved founding-student offer.
- **Correction:** Rewrote the same `<ul class="waitlist__perks">` bullets to state the approved offer plainly: complimentary 20-minute consultation, personalized training roadmap, early access before public enrollment, priority scheduling (subject to availability), no flying experience or payment required to join. No new signup flow — same form, same section.
- **Files affected:** `site/index.html`.
- **Known limitation:** Only the homepage's waitlist section was updated. `flight-training-taylor.html`/`flight-training-austin.html` have their own waitlist forms but no equivalent perks bullet list to update — judged out of scope rather than inventing a new list there.
- **Status:** `fixed` — committed `b618c0a` on `claude/project-takeoff`.

---

## Summary by status

| Status | Count |
|---|---:|
| `fixed` (this pass) | 1 (ANALYTICS-01) |
| `backlog`, ready, no approval blocker | 5 (LEADS-01, LEADS-02, LEADS-04, ANALYTICS-03, MKT-04 convention-only part) |
| `backlog`, `needs-approval` (migration or business decision) | 9 |
| `verified` (no code gap, infra already sufficient) | Documented inline in CURRENT_STATE_AUDIT.md §6-§8 (event allowlist reuse, scheduling timezone handling, lifecycle cooldown/opt-out, audience UI) |
