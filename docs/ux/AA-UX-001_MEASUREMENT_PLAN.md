# AA-UX-001: Analytics measurement plan

Part of #399. Labels: **[E]** evidence, **[H]** hypothesis, **[D]** owner decision.

## 1. Rules

1. **Observed vs assumed.** No baseline in this document is a number yet. Section 4 lists the queries; the
   owner (or a read-only analytics role) runs them before Phase 1 ships. Until then, every expected effect
   is a hypothesis.
2. **Truth comes from server tables, not client events.** `analytics_events` accepts inserts from anyone
   (policy "Anyone can log an analytics event", `portal/supabase-portal-schema-v39.sql:44`) [E], so client
   events are good for behaviour trends and bad for revenue or evidence. Conversions are measured from
   `profiles.checkride_prep_unlocked`, Stripe-webhook records and `apple_iap_transactions` (v157); learning
   from `task_evidence_sources` (v127) and `readiness_snapshots` (v114).
3. **No conversion event before confirmed success.** Keep today's pattern: `purchase_completed` fires only
   after the server confirms the unlock, deduped by session id [E]. Native purchases are recorded
   **server-side** in `mobile-iap-verify-purchase` after Apple verification, never from the client.
4. **Privacy.** `profile_id` only (already the norm); no names, emails, free-text answers, AI-oral
   transcripts or device identifiers in `properties`. Native events go to the first-party table only, not to
   GA4/Meta, unless the owner decides otherwise [D] (App Store privacy label impact).
5. **Allowlist discipline.** Every new web event is added to `EVENT_ALLOWLIST`
   (`site/analytics-events.js:68`) and to `ANALYTICS_EVENT_DICTIONARY.md` in the same PR.
6. **Instrument before changing.** Each roadmap phase ships its events, collects ≥ 2 weeks of baseline, then
   changes the UI.

## 2. Event catalogue (new events marked NEW; reuse existing names where they exist)

| Event | Platform | Fires when | Properties | Status |
|---|---|---|---|---|
| `portal_section_viewed` | web | `showSection()` completes for a section (not on the gated bounce) | `section`, `from` (`nav`/`home_card`/`deeplink`/`next_action`), `locked` | NEW (F13) |
| `locked_section_previewed` | web, native | Locked preview shown (Phase 1 only if approved) | `section` | NEW |
| `next_action_presented` | web, native | Home renders the resolved action (once per session per `rule_id`) | `rule_id`, `action_type`, `acs_category?`, `unlocked` | NEW; supersedes `first_action_presented` for returning users |
| `next_action_clicked` | web, native | Primary CTA clicked | `rule_id`, `action_type` | NEW; `resume_training_clicked` kept during transition [E] |
| `next_action_completed` | server | The action's own completion record exists (practice session completed, review outcome, QOTD studied, lab lesson completed) within 24 h of click | `rule_id`, `action_type` | NEW, derived in SQL, not a client event |
| `pathway_link_clicked` | web, native | Any "Study this" link (lesson / lab / practice / scenarios) | `from_surface`, `to_surface`, `acs_task_code` | NEW |
| `app_screen_viewed` | native | Tab or route focus (Expo Router) | `route`, `tab` | NEW (F12) |
| `practice_session_completed` | server | `complete_mobile_practice_session()` / web equivalent succeeds | `mode`, `question_count`, `platform` | NEW, server-side |
| `daily_drill_completed` | server | Drill completion succeeds (`mobile-daily-drill`) | `platform` | NEW, server-side |
| `iap_purchase_verified` | server | `mobile-iap-verify-purchase` grants the entitlement | `product`, `environment` (`production`/`sandbox`) | NEW, server-side; never client |
| `paywall_viewed` | native | `CheckridePrepPaywall` mounted | `surface` | NEW |
| `systems_lab_*` | web, native | Existing milestones | existing | Keep [E] |
| `upgrade_prompt_viewed` / `_clicked` | web | Existing | existing | Keep [E] |
| `checkout_started`, `purchase_completed` | web | Existing | existing | Keep [E] |

## 3. Funnels and metrics

| Funnel / metric | Definition | Source |
|---|---|---|
| **Next-action acceptance** | `next_action_clicked` ÷ `next_action_presented`, by `rule_id` | events |
| **Next-action completion** | `next_action_completed` ÷ `next_action_clicked` | SQL over completion tables |
| **Weekly learning days** (north-star candidate) [D] | distinct days per member per week with ≥ 1 `task_evidence_sources` row | server |
| **Evidence growth** | members whose weakest category's `evidence_level` rises within 14 days | `readiness_snapshots.category_breakdown` |
| **Return rate** | D1 / D7 / D30 with any evidence or `portal_study_activity` | server |
| **Free → paid** | new free accounts → `checkride_prep_unlocked` within 30 days, by platform and by first rule seen | `profiles`, webhook, `apple_iap_transactions` |
| **Navigation depth** | median sections viewed before first practice action per session | `portal_section_viewed` |
| **Dead-end rate** | sessions whose last event is a locked bounce or an empty state | events |
| **Pathway use** | `pathway_link_clicked` → practice completion on the same `acs_task_code` | events + server |
| **Guardrails** | refund/chargeback count, checkout errors, support contacts, page load (LCP) on Home, crash-free sessions (native) | Stripe, Apple, web vitals, EAS |

## 4. Baselines to pull (read-only SQL, run by the owner)

Run against production with a read-only role; paste aggregates only (no row-level data) into the PR.
Column names are from the migrations cited; *verify* before running.

```sql
-- B1. Weekly learning days, last 8 weeks (server truth)
select wk, count(*) learners, round(avg(days), 2) avg_days
from (select profile_id,
             date_trunc('week', recorded_at) wk,
             count(distinct recorded_at::date) days
      from public.task_evidence_sources
      where recorded_at > now() - interval '8 weeks'
      group by 1, 2) t
group by wk order by wk;

-- B2. Section/feature usage proxies that already exist as events
select event_name, count(*) events, count(distinct profile_id) members
from public.analytics_events
where created_at > now() - interval '30 days'
  and (event_name in ('resume_training_clicked','first_action_presented','first_action_completed',
                      'upgrade_prompt_viewed','upgrade_prompt_clicked','checkout_started','purchase_completed',
                      'checkride_binder_section_viewed','product_preview_viewed')
       or event_name like 'systems_lab_%')
group by 1 order by 2 desc;

-- B3. Free -> paid within 30 days of signup, by signup month (server truth; verify the unlock timestamp column)
-- select date_trunc('month', p.created_at), count(*), count(*) filter (where p.checkride_prep_unlocked) ...

-- B4. Evidence sufficiency distribution today
select cb->>'category' category, cb->>'evidence_level' level, count(*)
from (select distinct on (profile_id) profile_id, category_breakdown
      from public.readiness_snapshots order by profile_id, created_at desc) s,
     jsonb_array_elements(s.category_breakdown) cb
group by 1,2 order by 1,2;

-- B5. Native vs web practice share (verify platform column on attempts)
```

Native usage before F12 is fixed can only be inferred from server writes (attempts, drills, IAP rows),
not from screen views.

## 5. Experiment design

| Exp | Change | Unit | Primary metric | Guardrails | Design |
|---|---|---|---|---|---|
| X1 | Single next-action resolver vs current three cards (web Home) | member, sticky by `profile_id` hash | next-action completion; weekly learning days | free→paid, refunds, Home LCP | 50/50, min 2 weeks or until each arm has ~300 presented members [H: may be infeasible at current volume → use pre/post with a holdout] |
| X2 | Free plan with doable tasks + one upgrade card vs current | free members | D7 return; free→paid 30-day | checkout errors | 50/50 |
| X3 | Five-tab native IA vs current tabs | install, sticky | sessions/week with evidence | crash-free sessions, IAP verify rate | staged rollout via remote flag (10 % → 50 % → 100 %) |
| X4 | Pathway links ("Study this") on vs off | member | evidence growth in weakest category | none | 50/50 |

Stopping rules: stop and roll back if any guardrail worsens by more than the pre-agreed threshold (proposed:
checkout error rate +2 pts, refunds +1 pt, crash-free < 99.5 %) [D]. With small samples, report effect sizes
with intervals and do not claim significance; owner decides with judgement.

Assignment must not touch entitlements, prices or gates; only presentation varies.
