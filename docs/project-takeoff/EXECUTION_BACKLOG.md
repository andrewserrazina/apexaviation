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

---

### LEADS-01 — Homepage waitlist form missing name fields
- **Priority:** P0
- **Description:** Homepage form (`site/index.html:598-625`) has only email + service-select; no first/last name.
- **Existing implementation discovered:** Other landing pages (Taylor, Austin) may already have name fields feeding the same shared `captureWaitlistLead()` — **not yet confirmed field-by-field**, only the shared JS path was traced.
- **Defect:** Every homepage-sourced lead gets `full_name = email` in `leads` (`capture-waitlist-lead/index.ts:134`).
- **Proposed correction:** Add first/last name fields to the homepage form, matching whatever field names the shared capture function already expects; verify against Formspree's configured field mapping before shipping (Formspree may need a corresponding dashboard field add).
- **Files affected (estimated):** `site/index.html`, possibly `site/script.js`.
- **Database changes:** None.
- **Status:** `backlog`, not started this pass — deferred in favor of ANALYTICS-01 as this round's one isolated correction (see CURRENT_STATE_AUDIT.md §2).
- **Approval required:** None technically, but verify Formspree field mapping before shipping to avoid silently breaking the primary (Formspree) submission path.

### LEADS-02 — Silent failure when the Formspree→CRM secondary call fails
- **Priority:** P0
- **Description:** `script.js:138-144` only `console.warn`s on failure; no admin ever sees it; Formspree record exists with no CRM counterpart.
- **Proposed correction:** At minimum, surface failures somewhere staff will see them (admin notification — see LEADS-03 — or a simple failed-capture log table staff can review).
- **Status:** `backlog`.
- **Approval required:** None technically; implementation choice (retry queue vs. simple failure log) should be reviewed before building.

### LEADS-03 — No admin notification on new lead creation
- **Priority:** P0
- **Description:** No notify/email/Slack call exists anywhere in the capture path; staff discover leads only by opening the CRM.
- **Status:** `backlog`.
- **Proposed correction:** Reuse the existing lifecycle-email Edge Function's send infrastructure (already has Resend/SMTP wiring per `RETENTION_SYSTEM.md`) for a simple "new lead" admin alert, rather than building a new email-sending path.
- **Approval required:** Confirm recipient address(es) before implementation.

### LEADS-04 — No anti-spam/rate-limiting on `capture-waitlist-lead`
- **Priority:** P1
- **Status:** `backlog`.
- **Proposed correction:** Edge Function-level rate limit by IP/email, same pattern as `mock_oral_giveaway_rate_limits` if applicable.

### LEADS-05 — `leads` table lacks UTM/click-id/referrer columns
- **Priority:** P0
- **Description:** `checkout_session_attempts` has `utm_source/medium/campaign/content/term`, `click_ids` jsonb, `referrer`; `leads` only has `source_campaign`/`source_content`.
- **Proposed correction:** Additive migration mirroring `checkout_session_attempts`'s attribution columns onto `leads`; wire `capture-waitlist-lead` to populate them from the same `utmProps()`/`getUtm()` client payload already sent elsewhere.
- **Database changes:** New migration, additive only, no backfill of historical rows (4 existing leads would simply have nulls, consistent with "no destructive changes to historical records").
- **Status:** `backlog`, `needs-approval` for the migration itself per directive's authorization boundary (no production migrations without explicit approval).

### CRM-01 — Pipeline stage enum can't represent the flight-school lifecycle
- **Priority:** P0
- **Description:** Current `pipeline_stage` values (`new, contacted, qualified, offer_sent, won, lost, nurture`) have no Consultation-scheduled/completed, Discovery-flight-pending/completed, or Enrollment-pending-vs-Enrolled distinction.
- **Existing implementation discovered:** `mapLegacyStageToPipeline()` (`portal/src/lib/leads.js`) already shows the precedent for additive stage mapping.
- **Proposed correction:** Extend the enum additively (new allowed values, no renames/removals of existing ones), update the CRM UI's stage dropdown and `Broadcast.jsx`'s filterable fields (already wired to read whatever's in `leads` via `admin_distinct_attribution_values` — no new UI plumbing needed there).
- **Status:** `backlog`, `needs-approval` for the migration.

---

### SCHED-01 — Free consultation booking
- **Priority:** P1
- **Description:** No public/anonymous booking surface exists; `Schedule.jsx` is an internal, authenticated-student-only tool.
- **Existing implementation discovered:** `mock_oral_availability` + `create-checkout-session` + `stripe-webhook` pattern is payment-agnostic by construction — the atomic slot claim already happens independently of payment, in the webhook, post-charge. Timezone handling (IANA + `Intl.DateTimeFormat` + CT/ET/MT/PT abbreviation map) is correct and reusable as-is.
- **Proposed correction:** Clone the slot-table pattern as `consultation_availability` (or a `kind` discriminator on a shared table); claim immediately on submit, skip Stripe entirely.
- **Database changes:** New table or column, additive.
- **Status:** `backlog`, `needs-approval` for the migration.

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

### COPY-01 — `pricing.html` vs. landing-page rate inconsistency
- **Priority:** P1
- **Description:** `flight-training-austin.html`, `flight-training-hutto.html`, `flight-training-taylor.html` publish $185/hr aircraft + $75/hr instructor (hedged); `pricing.html` says rates "will be announced."
- **Status:** `needs-approval` — business decision on which is correct, not a code question.

### COPY-02 — Homepage conversion hierarchy buries the local in-person offer
- **Priority:** P1
- **Description:** Entire hero is Apex-Advantage-only; the in-person flight-school mention is one small italic text line, no CTA button, below the fold of visual attention.
- **Status:** `needs-approval` — design/copy direction should be reviewed before implementation (this is P1-B3's core ask).

---

## Summary by status

| Status | Count |
|---|---:|
| `fixed` (this pass) | 1 (ANALYTICS-01) |
| `backlog`, ready, no approval blocker | 5 (LEADS-01, LEADS-02, LEADS-04, ANALYTICS-03, MKT-04 convention-only part) |
| `backlog`, `needs-approval` (migration or business decision) | 9 |
| `verified` (no code gap, infra already sufficient) | Documented inline in CURRENT_STATE_AUDIT.md §6-§8 (event allowlist reuse, scheduling timezone handling, lifecycle cooldown/opt-out, audience UI) |
