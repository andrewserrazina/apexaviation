# Phase C — Lead Follow-Up Templates

**Date:** 2026-12-06
**Scope:** Phase 8 of the Marketing Activation directive. A nurturing cadence and 10 communication
templates, built to run on the existing `send-lifecycle-emails` infrastructure
(`marketing_recipient_cooldown` cross-campaign guard, v160; `profiles.email_marketing_opt_out`
gating, v141) rather than new plumbing — matching `MARKETING_ACTIVATION_PLAN.md`'s P1-C4 assessment
exactly. **No message has been sent. No contact has been enrolled in any sequence. Building this as
a dry-run-capable campaign branch, and activating it, both require separate authorization beyond
this phase, per the directive's explicit instruction.**

---

## 1. Cadence (unchanged from the existing proposal, restated for completeness)

| Timing | Template |
|---|---|
| Immediately on lead creation | #1 — Inquiry confirmation + consultation invitation |
| Day 2 | #2 — How to become a private pilot |
| Day 5 | #3 — Understanding flight training costs |
| Day 9 | #4 — What makes Apex different |
| Day 14 | #5 — Invitation to discuss a personalized training roadmap |
| Periodically (no fixed cadence yet defined) | #6 — Launch-progress update |
| Triggered: after a booked consultation (once `SCHED-01` exists) | #7 — Consultation confirmation/reminder |
| Triggered: after a missed/no-show consultation | #8 — Gentle re-engagement |
| Triggered: 30+ days with no reply to any of #1–#5 | #9 — Dormant-lead check-in |
| Triggered: `pipeline_stage` set to `lost` by staff | #10 — Respectful close-out |

**Trigger field:** `leads.created_at`, not signup — distinct from Apex Advantage's own lifecycle
triggers, exactly as `MARKETING_ACTIVATION_PLAN.md` already specified.

**Mandatory wiring, restated as non-negotiable:** every send must check
`profiles.email_marketing_opt_out` the same way existing campaigns do, and must claim the
`marketing_recipient_cooldown` guard unconditionally — skipping that claim is the exact failure
mode v160 was built in production to prevent, and this cadence inherits that risk if built
carelessly.

## 2. The 10 templates

Each template below is deliberately conservative: no specific date promises, no financing language,
no availability guarantees, no checkride-outcome language — matching `CONSULTATION_PLAYBOOK.md`
§4's constraints, which apply here identically.

**#1 — Inquiry confirmation + consultation invitation** (immediate)
> Subject: You're on the list, {{first_name}}
>
> Thanks for your interest in flight training with Apex Aviation. You're on our founding-member
> waitlist for the planned Taylor Municipal Airport (T74) location — a reminder that this is still
> a proposal we're working toward (airport approval and aircraft arrangements are in progress), not
> a confirmed, open program yet.
>
> As a founding member, you're entitled to a complimentary 20-minute consultation whenever you're
> ready — no payment or commitment required. Reply to this email or [book a time] if you'd like to
> talk through your goals now, or just stay on the list and we'll keep you posted.

**#2 — How to become a private pilot** (day 2)
> Subject: What the private pilot path actually looks like
>
> A plain walkthrough of the private pilot certificate process — written/oral/practical exam
> structure, typical lesson progression, what a syllabus-based program looks like week to week.
> Educational, no sales pressure; ends with a soft reminder that the complimentary consultation is
> available anytime.

**#3 — Understanding flight training costs** (day 5)
> Subject: What flight training actually costs (and why it varies)
>
> Breaks down aircraft rate + instruction rate + ground school + exam fees as the real cost
> components of any flight-training program, generically, then names Apex's own current planning
> estimate ($185/hr aircraft + $70/hr instruction = $255/hr combined) **explicitly labeled as a
> planning estimate, not a locked rate.** No financing language anywhere in this template.

**#4 — What makes Apex different** (day 9)
> Subject: Why Andrew built Apex this way
>
> Founder-written note on the Part 61 + single-dedicated-instructor + transparent-disclosure
> approach — the actual differentiators this engagement's own evidence supports (see
> `COMPETITOR_ASSESSMENT.md` once published), not generic claims. No claim of current operating
> status or established track record beyond what's true today.

**#5 — Invitation to discuss a personalized training roadmap** (day 14)
> Subject: Let's talk about your training roadmap
>
> Direct invitation to book the complimentary consultation, framed around building a personalized
> plan based on the recipient's own background and goals (matching the founding-member perk already
> live in `COPY-03`'s waitlist copy) — not a hard close, an open door.

**#6 — Launch-progress update** (periodic, no fixed interval)
> Subject: An update on the Taylor location
>
> Factual status update only — whatever is actually true about airport authorization, aircraft
> lease status, or timeline at the time of sending. **This template has no fixed content** by
> design; it must be written fresh from the real state at send time, never copy-pasted from a
> prior period's update, to avoid stale or false claims reaching a real inbox.

**#7 — Consultation confirmation/reminder** (triggered, post-`SCHED-01`)
> Subject: Your consultation is confirmed
>
> Standard confirmation + calendar details + a one-line reminder of what to bring (logbook/
> endorsements if transferring from another school, per `CONSULTATION_PLAYBOOK.md` objection #9).

**#8 — Gentle re-engagement after a no-show** (triggered)
> Subject: Still want to talk flight training?
>
> No guilt, no pressure — simply notes the missed time and offers to reschedule, with the waitlist
> status unaffected either way.

**#9 — Dormant-lead check-in** (triggered, 30+ days no reply)
> Subject: Still interested?
>
> Short, low-pressure check that they still want to stay on the list; a non-response here is a
> reasonable, policy-defined trigger for staff to consider `pipeline_stage = 'nurture'` or `'lost'`
> per `LEAD_QUALIFICATION_FRAMEWORK.md` — not an automated status change, a prompt for staff
> judgment.

**#10 — Respectful close-out** (triggered on `pipeline_stage = 'lost'`)
> Subject: Thanks for considering Apex
>
> Acknowledges their decision, leaves the door open ("reach out anytime things change"), and is the
> last scheduled message in the sequence for that lead — consistent with existing opt-out/cooldown
> conventions, not a forced extra touch after someone has clearly moved on.

## 3. Required before any of this activates (unchanged from the existing proposal)

- Consent check against `email_marketing_opt_out` — mandatory, no exceptions.
- `marketing_recipient_cooldown` claim — mandatory, no exceptions, per the v160 production-incident
  precedent.
- Suppression for `won`/`lost` leads on templates #1–#6 (the active-nurture set) — new logic, not
  yet built, gated on this cadence's own implementation, not a blocker to documenting it here.
- Dry-run capability mirroring the existing `lifecycle_test_sends`/`lifecycle_test_send_lock`
  pattern — reuse, not rebuild, exactly as `MARKETING_ACTIVATION_PLAN.md` already specified.

## 4. What this document does not do

- Does not send any message to any real contact.
- Does not enroll any lead in any sequence.
- Does not implement the campaign branch in `send-lifecycle-emails` — that is engineering work for
  a separately authorized pass, informed by, but not performed in, this documentation phase.

---

**Train Beyond the Checkride.**
