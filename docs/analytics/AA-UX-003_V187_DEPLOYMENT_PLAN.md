# v187 controlled production deployment plan

Issue #404, owner decisions in comment 7873578121.
- **Status: prepared, not applied.** Applying it is a separate owner action.
- Engagement tracking stays OFF throughout. v187 hardens the ingestion path that existing writers already use; it doesn't turn anything on.

## 0. Why it is applied by hand and not through the GitHub integration

- The Supabase GitHub integration is installed: PRs show a "Supabase Preview" check, and it reported a failure on `main` at 04699be.
- `supabase/migrations/` is the path it watches.
- Production history doesn't line up with the files in that folder. For example, history records v186 as `20261216222004`, while the repo file is `20261214191000_v186_…`. That shows migrations have been applied out of band and recorded under the version used at apply time.
- So v187 stays in `portal/` (not a watched path) until it has been applied by hand. Its tracked copy is then added under the **exact version production recorded**, so the integration sees it as already applied and never runs it again.

## 1. Pre-checks (read-only, run 2026-12-19; re-run on the day)

| Check | Expected | 2026-12-19 |
|---|---|---|
| Policies on `analytics_events` | "Anyone can log an analytics event" (INSERT), "Admins can view analytics events" (SELECT) | as expected |
| Triggers on `analytics_events` | 0 | 0 |
| Duplicate `properties.client_event_id` values (the unique index would fail) | 0 | 0 (no rows carry the key yet) |
| Event names in the last 60 days that the new name rule would refuse | none | none |
| Rows in the last 60 days over the new size or shape limits | 0 | 0 |
| `registration_completed` in the last 60 days sent more than 15 min after the profile was created (would lose attribution) | 0 | **0 of 15** |
| Mock oral events in the last 60 days | n/a | 0 (no live traffic on that path) |

The SQL is in `AA-UX-003_ANALYTICS_RLS.md` §7, plus:

```sql
select
 (select count(*) from (select properties->>'client_event_id' from public.analytics_events
    where properties ? 'client_event_id' group by 1 having count(*) > 1) d) as dup_client_event_ids,
 (select json_agg(distinct event_name) from public.analytics_events
    where event_name !~ '^[a-z0-9_]{1,64}$' and created_at > now() - interval '60 days') as bad_names_60d,
 (select count(*) from public.analytics_events e join public.profiles p on p.id = e.profile_id
    where e.event_name = 'registration_completed' and e.created_at > now() - interval '60 days'
      and e.created_at - p.created_at > interval '15 minutes') as reg_after_15min_60d;
```

**Stop if any value differs.** Something has changed since this plan was written; re-review before applying.

## 2. Apply (owner, about 10 minutes, low-traffic hour)

1. Save the output of the pre-checks above. That output is the "before" record.
2. In the Supabase dashboard SQL editor for project `wqzfhcjsfzwrimvsudxy`, run `portal/supabase-portal-schema-v187-analytics-events-ingestion-hardening.sql` exactly as merged.
   - It is one transaction, so it applies completely or not at all.
   - Alternatively, apply it through the Supabase MCP or CLI as a named migration `v187_analytics_events_ingestion_hardening`, which records it in migration history. Either is fine; note which you used.
3. Run `portal/supabase-portal-schema-v187-analytics-events-ingestion-hardening.verify.sql`.
   - **Expected:** `NOTICE: v187 verify: all 8 checks passed`, or 7 if no instructor profile exists.
   - It acts as a signed-out visitor, a student, an instructor and the service role, the same way PostgREST does, and **rolls everything back**. It writes nothing and prints no ids.
   - Any `v187 verify FAIL n` means: go to step 5, rollback.
4. **Smoke test in a real browser:**
   - Open the public site signed out. Within a minute a new `landing_page_view` (or similar) row should appear (admin read: `select event_name, created_at from analytics_events order by created_at desc limit 5`).
   - Sign in to the portal with your own account and confirm the browser console shows no `apexTrack: analytics_events insert failed`.
5. **Rollback, if needed:** run `…v187…rollback.sql`, then the verify script again. It must now stop at `FAIL 1`, which confirms the old state. Rows written while v187 was live are kept.

## 3. Watch (read-only)

| When | Query | Healthy |
|---|---|---|
| +1 h, +24 h | count of events per hour, compared with the same hours last week | no drop |
| daily, 7 days | `select event_name, count(*) from analytics_events where properties ? 'profile_claim_dropped' and created_at > now() - interval '1 day' group by 1` | about 0. A steady source is a writer this audit missed: investigate, don't roll back by reflex. |
| daily, 7 days | free signups (profiles created) compared with `registration_completed` rows that have a `profile_id` | equal |
| on the next lifecycle cron run (13:00 UTC) | `activation_email_N_sent` / recovery rows still appear | yes (service role is unaffected) |

## 4. After a successful apply (separate small PR)

1. Look up the recorded version: `select version, name from supabase_migrations.schema_migrations order by version desc limit 3`.
2. Add `supabase/migrations/<that version>_v187_analytics_events_ingestion_hardening.sql`, a byte-identical copy, so the repo mirrors production and the integration treats it as already applied.
3. If v187 was run in the SQL editor (which records no history), either record it with `supabase migration repair --status applied <version>`, or keep the copy out of `supabase/migrations/` and note that in the file header. **Don't** add a new-version copy without a history row: the integration could try to apply it again. It is idempotent, but that would still be an unplanned production change.

## 5. Signup-flow risk

- The only signed-out claim kept is `registration_completed`, for a student profile created in the last 15 minutes that has no earlier `registration_completed` row (owner approved this temporarily).
- **Failure mode:** if a browser sends it late, the row still lands; only the `profile_id` is dropped and flagged. **Signup itself can't fail**: `apexTrack` ignores the insert result, and the trigger drops a claim rather than rejecting the row.
- **Residual exposure:** someone who learns a brand-new profile's uuid within 15 minutes could attach one `registration_completed` to it, once. That is acceptable short term.
- **Follow-up (owner-approved):** log `registration_completed` server-side from `create-free-account`, then remove the window. This should be a new issue.

## 6. Not affected

- Edge functions and other service-role writers; they bypass RLS and the trigger skips them.
- Admin reads.
- The v146 `purchase_completed` dedupe.
- SL-001 / Systems Lab code and evidence; the native Systems Lab already sends its own verified id.
- Engagement tracking switches (stay off).
