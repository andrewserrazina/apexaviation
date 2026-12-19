# AA-UX-003: automated 14-month analytics retention (v189)

**Owner decision (#404, comment 7873578121):** keep raw engagement analytics for 14 months, with an actual automated deletion mechanism in place before the privacy policy makes an unqualified promise.

**Status: prepared, not applied.**

## What runs

| Piece | Detail |
|---|---|
| `public.purge_expired_analytics_events(p_batch default 5000)` | Deletes `analytics_events` rows with `created_at` older than 14 months, in batches. It also deletes `analytics_identity_map` links older than 14 months that no remaining event uses. A link still in use is kept along with its events. |
| `public.analytics_retention_runs` | One row per run: cutoff, events deleted, links deleted. Admin read only, counts only. |
| pg_cron `purge-expired-analytics-events` | `17 4 * * *` (daily 04:17 UTC). pg_cron 1.6.4 is already installed and runs `send-lifecycle-emails-daily`. |
| `analytics_events_created_at_idx` | Lets the purge read a date range instead of scanning the whole table. |

**Safeguards:**
- The migration **refuses to apply without pg_cron**, so a retention promise can't exist without a job behind it.
- Only service_role and the cron owner can call the function.

## Effect in production (read-only check, 2026-12-19)

- The oldest event is from 2026-07-27, so 0 rows are older than 14 months. Each daily run deletes nothing until about **2027-09-27**, and the run log shows the job is alive.
- Only reporting functions read these tables: the funnel and KPI RPCs and the `funnel_report` view. No edge function reads them. Reports keep working; totals over periods longer than 14 months stop at the cutoff.
- **Unaffected:** payments, entitlements, practice attempts, readiness evidence, lifecycle send logs and profiles.

## Apply (owner; after v187 and v188, by hand as in `AA-UX-003_V187_DEPLOYMENT_PLAN.md`)

1. Run `portal/supabase-portal-schema-v189-analytics-retention.sql` in the SQL editor.
2. **Post-checks (read-only):**
   - `select jobname, schedule, active from cron.job where jobname = 'purge-expired-analytics-events'`: one active row.
   - After 04:17 UTC the next day, `select * from analytics_retention_runs order by id desc limit 1` shows one row, with 0 deleted until 2027-09.
3. **Rollback:** `…v189…rollback.sql` unschedules the job and removes the function, log and index. **Rows already purged are not restorable.** If the policy already promises 14 months, change the policy before rolling back.

## Tests

`portal/test/analyticsRetention.pglite.test.js` (10) checks:
- the cutoff boundary;
- batching;
- identity-link rules;
- that no other table is touched;
- run log access (admins only);
- that clients can't call the function;
- the schedule is created once and is idempotent;
- the rollback, including running it twice;
- refusal without pg_cron.
