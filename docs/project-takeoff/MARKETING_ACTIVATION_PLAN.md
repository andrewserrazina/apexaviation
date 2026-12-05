# Marketing Activation Plan (P1-C3 / P1-C4 / P2-C5)

**Status: draft plan only. Nothing in this document is activated. No email, SMS, ManyChat message, or push notification has been or will be sent without explicit separate authorization, per directive §11.**

## P1-C3 — Existing audience activation

**No new UI is needed.** `portal/src/pages/Broadcast.jsx` (~700 lines) already provides a full segment builder — admin adds filters one at a time, backed by `admin_match_broadcast_audience`/`admin_preview_broadcast_audience`/`admin_preview_broadcast_recipients`/`admin_create_broadcast_snapshot`/`admin_distinct_attribution_values` RPCs (v145). Filter fields are dynamic via `admin_distinct_attribution_values`, so once `leads`/`profiles` carry the right flight-training-relevant fields, this UI surfaces them automatically.

**Audience-selection approach (draft, not run):**
1. Segment: Apex Advantage members (`profiles`) whose `signup_utm_*` or on-platform behavior shows Central-Texas-relevant signals — exact query to be built once a reliable geographic signal exists (not inferred from national-product engagement alone, per directive §4's explicit prohibition).
2. Deduplicate against the 4 existing `leads` to avoid someone already a known local prospect getting a generic national-audience message.
3. Prepare as a draft `admin_broadcasts` snapshot only — do not send.

**Open question:** what specific, reliable signal distinguishes "this Apex Advantage member happens to live in Central Texas" from "this member just completed the readiness assessment." The directive is explicit this must not be guessed from social engagement, email domain, or national-product usage alone. No such signal currently exists in the schema beyond `location_segment` (not yet populated on any lead — see audit §1) and nothing on `profiles` was found to carry a geographic field in this pass. **This needs a decision from the user on what counts as reliable geographic evidence before a segment can be built responsibly.**

## P1-C4 — Flight training lead nurture sequence

**Infrastructure assessment:** `send-lifecycle-emails/index.ts` is mature — layered dedup (per-campaign windows + `marketing_recipient_cooldown` cross-campaign guard, v160, a real production-incident fix) and opt-out enforcement (`profiles.email_marketing_opt_out`, v141) already exist and are load-bearing, not decorative.

**Proposed sequence** (exactly as given in the directive, built as one more campaign branch in the existing `serve()` function, reusing existing cooldown/opt-out machinery):

| Timing | Content |
|---|---|
| Immediately | Inquiry confirmation + consultation invitation |
| Day 2 | How to become a private pilot |
| Day 5 | Understanding flight training costs |
| Day 9 | What makes Apex different |
| Day 14 | Invitation to discuss a personalized training roadmap |
| Periodically | Launch-progress updates |

**Trigger:** lead-creation timestamp (`leads.created_at`), not signup — distinct from the existing Apex Advantage lifecycle triggers, which fire off signup/purchase events.

**Required before activation (per directive, none of this is built yet):**
- Consent check: gate on `email_marketing_opt_out` the same way existing campaigns do.
- Unsubscribe handling: already exists sitewide; no new mechanism needed.
- Cooldown: reuse `marketing_recipient_cooldown` unconditionally — this is the one piece that's actually mandatory to wire in correctly, since skipping it is exactly the failure mode v160 was built to prevent.
- Suppression for enrolled/lost leads: new logic, gated on `pipeline_stage` once `CRM-01`'s stage extension lands.
- Dry-run capability: should mirror however the existing lifecycle function supports test sends (`lifecycle_test_sends`/`lifecycle_test_send_lock` tables already exist for this purpose — reuse, don't rebuild).

**Status: spec only, not implemented, not activated.**

## P2-C5 — Referral and community acquisition readiness

**Referral system assessment:** code/link tracking (`portal_referral_codes`, `portal_referrals`) is schema-generic and reusable as-is. Reward *redemption* is not — both existing redemption functions (`redeem_referral_reward()`, legacy; `redeem_referral_reward_checkride_prep()`, v164) are hardcoded digital-product entitlement flips. v164's own pattern (add a new sibling function, never modify the existing ones) is the template for a physical-training reward type.

**Open question, needs a business decision before building:** what does a flight-training referral reward actually consist of (a rate discount? a free hour? priority scheduling?) — not specified in the directive, and guessing would be inventing an unauthorized customer commitment.

**Community partnership tracking conventions (proposed, not yet built):**
- Reuse `leads.referral_source` (already a free-text field) with a controlled vocabulary: `Airport Community`, `Chamber of Commerce`, `Aviation Organization`, `School/STEM Program`, `Local Employer`, `Community Event`.
- No new table needed for this — `leads.source_campaign`/`source_content` can carry the specific partner/event name, matching the existing pattern used for digital campaigns.
- **No external organization has been contacted.** Per directive §11, external partnership outreach requires separate approval.

## Explicit non-actions in this plan

- No email, SMS, ManyChat, or push campaign has been sent or scheduled to send.
- No referral compensation has been offered or committed to any person.
- No external organization has been contacted.
