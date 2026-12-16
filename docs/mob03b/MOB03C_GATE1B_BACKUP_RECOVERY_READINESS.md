# MOB03C Gate 1B: Production Backup and Recovery Readiness

**Status:** CONDITIONAL GO (planning) / **NO-GO on execution** — no backup, no restore rehearsal, and no migration v186 deployment may proceed until the owner actions in Section 8 are completed and verified.

**Scope of this document:** Gate 1B is a read-only investigation. No production data was exported, no production schema/data/policy/permission was modified, no migration was executed, PR #385 was not merged, no application was deployed, and the Supabase subscription was not upgraded. All findings below come from (a) read-only SQL run inside explicit `begin read only; ... rollback;` transactions against the production project, (b) metadata lookups (`get_project`, `list_projects`), (c) live Supabase documentation fetched via `search_docs`, and (d) local sandbox tooling checks. Gate 1's own CONDITIONAL GO verdict on migration v186 itself (schema-safety) is unchanged and is accepted here only for planning purposes, per the directive.

**Production project identity:** `ApexAdvantage` (ref `wqzfhcjsfzwrimvsudxy`), org `lqrqlhwxfhpujwvogtfx`, Postgres `17.6.1.127` (engine 17, `ga` channel), host `db.wqzfhcjsfzwrimvsudxy.supabase.co`, created 2026-06-27. The same org also holds a second project, `CrewCue` (ref `xqhixlxcmiqwjnptaszw`, created 2026-11-03), also `ACTIVE_HEALTHY`. This matters for Section 5 — see below.

**Carried-over disclosure (unreconciled, per Gate 1 and this directive's own restriction):** The Gate 1 report could not verify the previously-reported "Systems Lab framework tests: 145/145. Pitot-static tests: 67/67" against any test run or count actually found in the repository. Independently reproduced counts were: PGlite v186 migration test 42/42, Expo Doctor 21/21, mobile Jest 847/848 (one flaky, unrelated, isolated rerun 19/19), and `node --test test/systems-lab/*.test.mjs` 93/93 (vs. README's documented 91 — a +2 discrepancy). None of these figures match 145 or 67. This discrepancy is restated here, not re-investigated or silently resolved, per the directive's explicit instruction.

---

## 1. Backup options comparison

| Option | Plan required | Automated? | What it captures | RPO | Cost | Executable from this session? |
|---|---|---|---|---|---|---|
| **Supabase Daily Backups** | Pro ($25/mo base) or higher | Yes, automatic | Full physical snapshot (schema, data, roles — minus custom-role passwords) | 24h | Included in Pro base cost (compute add-on separate) | No — requires plan upgrade (restricted) |
| **Supabase PITR** | Pro+ and ≥Small compute add-on | Yes, continuous WAL shipping | Same as Daily Backups, continuously | ~2 min worst case | 7-day ≈$0.137/hr (~$100/mo); 14-day ≈$0.274/hr (~$200/mo); 28-day ≈$0.55/hr (~$400/mo), on top of Pro base + compute | No — requires plan upgrade (restricted) |
| **Manual logical backup** (`supabase db dump` / `pg_dump`, run from a machine with a valid access token and network path to the DB) | Free tier — no plan change needed | No — must be run manually or via owner-controlled cron/CI | Schema, table data, roles (minus custom-role passwords — moot here, no custom roles exist), RLS policies, functions, triggers, migration history (with extra commands); **not** Storage objects | As fresh as the last manual run | $0 (tooling only; storage for the backup files) | **No** — this sandbox has the CLI binaries but no `SUPABASE_ACCESS_TOKEN`, no DB password/connection string, and DNS for the DB host does not resolve from here |
| **Storage object export** (`storage-js` list/download script) | Any plan | No — manual/scripted | Actual Storage object bytes (the one thing no DB-level backup, paid or free, ever captures) | As fresh as the last run | $0 | No — requires a service-role key, which this session cannot obtain (`get_publishable_keys` only returns publishable/anon keys) |
| **Do nothing** | Free tier (current state) | N/A | Nothing | N/A | $0 | N/A — this is the current production state |

**Key finding confirmed directly from Supabase's own documentation (not inference):** *"Database backups do not include objects you store via the Storage API, as the database only includes metadata about these objects. Restoring an old backup does not restore objects you deleted after that backup."* This is categorical — it applies to Daily Backups and PITR exactly as much as it applies to a manual `pg_dump`. There is **no Supabase plan, at any price, that backs up Storage object bytes.** A separate, storage-specific export is always required, on every plan.

Production currently holds 4 private Storage buckets (`student-docs`, `training-materials`, `study-pack-resources` [10MB file limit], `mock-oral-uploads`) and exactly **1 object, 274,408 bytes (~268KB)** total. The exposure is small today but the exclusion is architectural, not volume-based, and will grow as students upload documents.

## 2. Recommended backup procedure

Given the restriction against upgrading the subscription, the only currently viable path is the **manual logical backup**, run by the owner from a machine that has: the Supabase CLI (confirmed in this sandbox at `/opt/node22/bin/supabase` 3.6.0, but equally obtainable anywhere), Docker (confirmed available in this sandbox, Docker 29.9.3 — `supabase db dump` runs `pg_dump` inside a Docker container, not the host's own `pg_dump`), a valid `SUPABASE_ACCESS_TOKEN` or database password, and real network access to `db.wqzfhcjsfzwrimvsudxy.supabase.co:5432`. None of those four exist in this session.

Documented, Supabase-authored procedure (from `supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore`), run from the owner's machine:

```bash
# 1. Roles (passwords for LOGIN-attribute custom roles are never included;
#    moot here — production has zero custom roles, confirmed in Section 3).
supabase db dump --db-url "$CONNECTION_STRING" -f roles.sql --role-only

# 2. Schema (DDL for tables, RLS policies, functions, triggers, constraints, indexes).
#    NOTE on a documented ambiguity (not resolved here, no credentials to test it):
#    the Supabase CLI reference for `db dump` states the *default* dump "runs pg_dump
#    ... with additional flags to exclude Supabase managed schemas. The ignored
#    schemas include auth, storage..." - i.e. a bare `db dump` is public-schema-only.
#    The backup-restore walkthrough's own 3-command sequence (shown here) does not
#    pass an explicit --schema flag and its own "what's included" table claims the
#    resulting dump covers auth.users. These two Supabase docs do not fully agree.
#    TREAT THIS AS UNVERIFIED until the owner runs it against a real project and
#    inspects schema.sql/data.sql for auth.* and storage.* content.
supabase db dump --db-url "$CONNECTION_STRING" -f schema.sql

# 3. Data (COPY-format, data only; exclude storage-vectors extension tables
#    that don't apply here since pgvector/storage.buckets_vectors is not in use).
supabase db dump --db-url "$CONNECTION_STRING" -f data.sql --use-copy --data-only \
  -x "storage.buckets_vectors" -x "storage.vector_indexes"

# 4. Migration history (separately, per Supabase's own "Preserving migration
#    history" guidance - the default dump does not reliably carry this schema).
supabase db dump --db-url "$CONNECTION_STRING" -f history_schema.sql --schema supabase_migrations
supabase db dump --db-url "$CONNECTION_STRING" -f history_data.sql --use-copy --data-only --schema supabase_migrations

# 5. auth/storage schema customizations (RLS/triggers Apex itself may have added
#    to those schemas) - diffed explicitly, per Supabase's own restore guide,
#    because the main dump's auth/storage coverage is the unverified item above.
supabase link --project-ref wqzfhcjsfzwrimvsudxy
supabase db diff --linked --schema auth,storage > auth_storage_changes.sql
```

Storage objects (never covered by any of the above) require a separate script using `@supabase/supabase-js` with the **service-role key** (never the anon/publishable key) to `list()` and `download()` every object in all 4 buckets. A documented Supabase-authored migration script for this exists (`supabase.com/docs/guides/platform/migrating-within-supabase` → "Migrating storage objects") and can be adapted to write to local encrypted storage instead of a second project.

### Secure location, encryption, checksum, retention

- **Location:** Never commit backup output to Git (explicit restriction) and never place it in any publicly readable bucket. Store on the owner's own encrypted local disk or a private, access-controlled cloud bucket (e.g., a private S3/GCS bucket with default encryption and no public access) — not a Supabase Storage bucket in the same project being backed up (a single-project failure must not take the backup with it).
- **Encryption:** Encrypt each dump file at rest with `age` or GPG using a key the owner controls, before it leaves the machine that produced it (`age -r <owner-public-key> schema.sql > schema.sql.age`, etc.). Do not rely on bucket-level encryption alone if the bucket credentials could be compromised independently of the age/GPG key.
- **Checksum verification:** Generate `sha256sum *.sql > SHASUMS256.txt` immediately after each dump, before encryption; re-verify after encryption/decryption round-trips and before every restore attempt (`sha256sum -c SHASUMS256.txt`). Store the checksum file alongside the encrypted backup, not only in one location.
- **Retention:** Keep at minimum the last 3 successful manual backups (not 1) so a corrupted or incomplete backup does not leave zero recoverable copies; rotate out older ones. Tag each backup set with the production migration version it was taken at (currently v185; all backups should record `max(version)` from `supabase_migrations.schema_migrations` at capture time) so a given backup's exact schema state is traceable.
- **Cadence:** At minimum, before any future migration deployment (v186 included) and otherwise weekly — free tier has zero automated safety net, so cadence is entirely an owner discipline question, not a tooling one.

## 3. Coverage and exclusions (as directly queried from production, read-only, this session)

| Category | Captured by manual backup? | Current production state (queried) |
|---|---|---|
| Public schema tables & data | Yes (`schema.sql` + `data.sql`) | 143 public tables |
| RLS policies & grants | Policies yes (DDL in `schema.sql`); grants partially — see CLI's own "Note on Privilege Migration" warning that restoring to a new project makes tables inherit the *target's* default privileges, so explicit `REVOKE`/`GRANT` statements must be re-applied, not assumed carried over | 279 RLS policies project-wide |
| Custom roles, functions, triggers | Functions/triggers: yes. Custom roles: N/A | 161 public-schema functions, 42 non-internal triggers, **0 custom roles** — all 16 Postgres roles present are standard Supabase platform roles (`anon`, `authenticated`, `postgres`, `service_role`, `supabase_admin`, etc.); `supabase_admin` is the only `rolsuper=true` role |
| `auth` schema / authentication data | **Unverified** — see the documented ambiguity in Section 2, item 2 | 312 `auth.users` rows (count only queried; no PII read, per both gates' privacy restriction) |
| Migration history | Yes, via the separate `--schema supabase_migrations` dump commands | 101 rows in `supabase_migrations.schema_migrations`; `min(version)=20260904015605`, `max(version)=20261214160754` (v185 latest — confirms no drift since Gate 1) |
| Storage metadata (`storage.objects` rows) | Yes, as part of the main schema/data dump (it's an ordinary Postgres table) | 4 buckets, all private (`student-docs`, `training-materials`, `study-pack-resources` [10MB limit], `mock-oral-uploads`); 1 object row, 274,408 bytes |
| Storage object bytes (actual files) | **No — never, on any plan**, confirmed by Supabase's own documentation | Same 1 object (~268KB) is the entire current exposure; requires the separate service-role script in Section 2 |
| Edge Functions (code) | No — not part of a DB dump; `supabase functions download` is the documented separate path | Not inventoried in this gate (out of scope of the directive's explicit list, but flagged since it's a real gap the owner should know about) |

## 4. Restore rehearsal plan

**Constraint discovered this session:** Supabase **Branching** (the obvious "isolated non-production database on the same platform" mechanism) requires a **Pro Plan** — confirmed in Supabase's own "Deployment & Branching" documentation ("If you have branching enabled (on the Pro Plan)…"). Branching is therefore **not available** without the subscription upgrade this directive restricts. It is not evaluated further here.

**Constraint discovered this session:** The org already has **two** active Supabase projects on the free tier (`ApexAdvantage` and `CrewCue`), both `ACTIVE_HEALTHY`. Supabase's free-tier entitlement (per its own Billing FAQ) is two active free projects per organization. Spinning up a **third** free project specifically for a rehearsal may not be possible without pausing or deleting an existing one — the owner must check the organization's current project-count limit in the Supabase dashboard before assuming this option is free and available.

**Recommended rehearsal target: a local, self-hosted Postgres 17 instance via the Supabase CLI's own Docker-based local stack**, not a second hosted project. This sidesteps both constraints above, costs nothing, and is itself a documented Supabase procedure ("Restore a Platform Project to Self-Hosted"). Docker (29.9.3) and the Supabase CLI (3.6.0) are both confirmed present in this sandbox; the owner's own machine should have the same or equivalent.

Rehearsal steps (none of which were executed in this session — read-only investigation only):

1. `supabase init && supabase start` — brings up a local Postgres 17 + GoTrue + Storage stack in Docker, matching production's major version (17).
2. Restore the three dump files in order, exactly as Supabase documents:
   ```bash
   psql --single-transaction --variable ON_ERROR_STOP=1 \
     --file roles.sql --file schema.sql \
     --command 'SET session_replication_role = replica' \
     --file data.sql \
     --dbname "$LOCAL_CONNECTION_STRING"
   ```
   `session_replication_role = replica` disables triggers during data load — necessary here because `guard_systems_lab_guided_progress` (the v186 trigger) would otherwise fire during bulk COPY and mutate `updated_at`/`step_index` unexpectedly on every row.
3. Restore migration history separately (`history_schema.sql` / `history_data.sql` into `supabase_migrations.schema_migrations`) so the restored instance reports the same `max(version)` as production did at backup time.
4. Apply `auth_storage_changes.sql` (the `db diff --schema auth,storage` output) if that diff is non-empty.
5. **Verification queries** (see Section 6) run against the restored local instance, not production.
6. Tear down (`supabase stop`) once verification is complete; the rehearsal environment is disposable and never holds a durable copy of production data longer than the rehearsal itself.

This also directly satisfies the Postgres-version-compatibility caveat in Supabase's own restore documentation: production is on engine 17, and `supabase start`'s local stack can be pinned to the same major version, avoiding the PG17-vs-PG15 `transaction_timeout`/column-mismatch issues Supabase's own troubleshooting section warns about.

## 5. Migration rollback runbook (v186-specific)

> **⚠️ CORRECTED BY GATE 2 — read this before using the SQL below.** The rollback SQL in this section (written during Gate 1B, a read-only planning exercise with no empirical rehearsal) has two real defects, both found and fixed by actually executing the rollback against a restored database in [MOB03C_GATE2_BACKUP_RESTORE_REHEARSAL.md](./MOB03C_GATE2_BACKUP_RESTORE_REHEARSAL.md) Section 4:
> 1. **Step 2 restores the `attempt_type` CHECK to the wrong predicate.** It re-adds `check (attempt_type in ('knowledge_check', 'diagnostic_scenario'))` — the same *widened* predicate v186 itself introduces — instead of the true pre-v186 predicate, `check (attempt_type = 'knowledge_check')`, confirmed by reading production's live constraint definition. Following this section verbatim leaves the constraint silently unreverted.
> 2. **Restoring the narrow constraint additionally requires deleting any `diagnostic_scenario` rows first** (their validity depends on v186's own schema), a step this section does not include. The `_rollback_v186_systems_lab_attempts` snapshot in Step 1 already preserves that data, so the deletion is safe — it was just missing from the runbook.
>
> There is also a minor inaccuracy at Step 1's snapshot query below: it selects a `created_at` column from `systems_lab_attempts`, which does not exist on that table (the real column is `completed_at`). And the bullet above describing the `attempt_type` CHECK change as "an identical predicate" is itself incorrect — it is a genuine widening (one allowed value to two), confirmed against production.
>
> Use the corrected, empirically-verified SQL in the Gate 2 report instead, or the ready-to-run `docs/mob03b/scripts/gate2-03-v186-rollback-rehearsal.ps1` script. The runbook below is left as originally written, for the record of what Gate 1B actually said before it was tested.

v186 (`supabase/migrations/20261214191000_v186_systems_lab_guided_progress.sql`, PR #385, not yet merged or applied — confirmed still unapplied, since production's `max(version)` is `20261214160754`, which is v185) is purely additive:

- Adds `public.portal_lesson_progress.step_index` (integer) and `.content_version` (text), plus two CHECK constraints on them.
- Adds `public.systems_lab_attempts.item_id` (text) and `.client_attempt_id` (uuid), replaces the `attempt_type` CHECK with an identical predicate, adds a new `item_id` CHECK, and adds a partial unique index `systems_lab_attempts_client_attempt_uidx` on `(profile_id, client_attempt_id) where client_attempt_id is not null`.
- Adds a new function `public.guard_systems_lab_guided_progress()` and a new trigger of the same name on `portal_lesson_progress`, scoped to `lesson_id in ('lab-pitot-static/guided','lab-o360-four-stroke/guided')` only.
- Adds 5 descriptive comments (no functional effect).

**The directive's specific concern — data written after deployment — is real and must be handled explicitly, because a plain `DROP COLUMN` is irreversible.** Once v186 is live, every guided-lesson progress save and every diagnostic-scenario attempt from that point forward writes non-null values into `step_index`/`content_version`/`item_id`/`client_attempt_id`. If a rollback is later needed, dropping those columns destroys that data permanently unless it is captured first.

**Rollback order (app before database, snapshot before drop):**

```sql
-- Step 0 (operational, not SQL): disable/roll back the mobile app release that
-- writes to these columns BEFORE touching the database. If the app is still
-- live and the columns disappear underneath it, every guided-lesson save and
-- scenario-attempt insert will start erroring on "column does not exist".

-- Step 1: snapshot every row touched since deployment, so a rollback is not
-- a silent data loss. Keep these tables until the rollback decision is final.
create table if not exists public._rollback_v186_portal_lesson_progress as
  select id, profile_id, lesson_id, step_index, content_version, updated_at
  from public.portal_lesson_progress
  where step_index is not null or content_version is not null;

create table if not exists public._rollback_v186_systems_lab_attempts as
  select id, profile_id, attempt_type, item_id, client_attempt_id, created_at
  from public.systems_lab_attempts
  where item_id is not null or client_attempt_id is not null;

-- Step 2: reverse v186's new objects, in exact reverse-creation order.
drop trigger if exists guard_systems_lab_guided_progress on public.portal_lesson_progress;
drop function if exists public.guard_systems_lab_guided_progress();

drop index if exists public.systems_lab_attempts_client_attempt_uidx;
alter table public.systems_lab_attempts drop constraint if exists systems_lab_attempts_item_id_check;
alter table public.systems_lab_attempts drop constraint if exists systems_lab_attempts_attempt_type_check;
alter table public.systems_lab_attempts
  add constraint systems_lab_attempts_attempt_type_check
  check (attempt_type in ('knowledge_check', 'diagnostic_scenario'));
alter table public.systems_lab_attempts drop column if exists client_attempt_id;
alter table public.systems_lab_attempts drop column if exists item_id;

alter table public.portal_lesson_progress drop constraint if exists portal_lesson_progress_content_version_check;
alter table public.portal_lesson_progress drop constraint if exists portal_lesson_progress_step_index_check;
alter table public.portal_lesson_progress drop column if exists content_version;
alter table public.portal_lesson_progress drop column if exists step_index;

-- Step 3 (after confirming the rollback is final, not immediately): either
-- export the two _rollback_v186_* snapshot tables off-platform and then drop
-- them, or keep them until a future re-deployment of v186 can replay their
-- values back into the real columns. Do not drop them in the same
-- maintenance window as Step 2.
```

Because every object v186 adds is new (no existing column, constraint, index, function, or trigger name is reused or altered in place — confirmed in Gate 1 by searching `information_schema`/`pg_catalog` for name collisions before v186 was ever drafted), this rollback cannot corrupt or lose any **pre-existing** data. The only loss risk is the columns v186 itself introduces, which Steps 0–1 above exist specifically to prevent.

## 6. Recovery verification criteria

A restore rehearsal (Section 4) is considered successful only if, on the restored local instance:

1. `select count(*) from public.<table>` matches the production count captured at backup time, for every one of the 143 public tables (spot-check at minimum: `portal_lesson_progress`, `systems_lab_attempts`, and the 3–5 highest-row-count tables).
2. `select count(*) from auth.users` matches 312 (or whatever count was current at backup time) — contingent on resolving the Section 2 ambiguity about whether `auth.users` is actually captured; if it is not, this check will fail and that failure is itself the confirmation needed to fix the backup procedure before relying on it.
3. `select count(*) from supabase_migrations.schema_migrations` and `max(version)` match the source project exactly.
4. `select count(*) from pg_policies where schemaname = 'public'` equals 279 (or the figure current at backup time), and a sample of policy definitions (`pg_get_expr`/`\d+` on a handful of sensitive tables) match the source byte-for-byte.
5. `select proname from pg_proc where pronamespace = 'public'::regnamespace` count equals 161 (or current figure); the specific `guard_systems_lab_guided_progress` function (once v186 is applied) exists with identical body text.
6. All 42 non-internal triggers fire correctly — practically, re-run the PGlite v186 test suite (`test/systems-lab/db/v172.pglite.mjs --v186`, independently reproduced at 42/42 in Gate 1) against the **restored** instance, not just a fresh one, to prove the restore didn't silently drop trigger behavior.
7. `sha256sum -c SHASUMS256.txt` passes on every backup file used, immediately before the restore is attempted (not only immediately after the dump was taken) — catches silent corruption during storage/transfer.
8. Storage: the 4 bucket rows and the 1 object's metadata row exist in the restored `storage.objects`; separately, the object's actual bytes (if the owner ran the separate storage-export script) hash-match the original (`sha256sum` on the downloaded file vs. a fresh download from production, compared before production is ever touched).

Any failure on items 2–5 means the manual backup procedure as documented does **not** fully capture what Section 3 claims, and must be corrected (most likely by adding explicit `--schema auth` / `--schema storage` dump commands) before it can be relied on for real recovery.

## 7. Comparison: manual backups vs. upgrading to a paid plan

| | Manual backups (free tier, as designed above) | Pro Plan + Daily Backups | Pro Plan + PITR (7-day) |
|---|---|---|---|
| Monthly cost | $0 (owner time only) | ~$25–35/mo (base + compute) | ~$130/mo (base + compute + 7-day PITR, per Supabase's own worked example, after the $10 compute credit) |
| Automation | None — fully manual, owner-driven cadence | Automatic, daily | Automatic, continuous (~2 min RPO) |
| Storage object coverage | None (requires the separate script either way) | None (confirmed: no plan covers this) | None (same) |
| Custom-role passwords | N/A (no custom roles exist) | Not stored even on paid tiers; must be reset after any restore | Same |
| Restore mechanism | Owner-run `psql`/CLI restore to a new or self-hosted instance | Dashboard-driven restore; project is inaccessible during restore | Dashboard/API-driven point-in-time restore; project inaccessible during restore, downtime scales with DB size |
| Branching for rehearsal | Not available (Pro-only feature) | Available (beta) | Available (beta) |
| Risk if owner forgets to run it | Total — no automated fallback exists at all | Low — daily cadence is automatic regardless of owner action | Very low — continuous, automatic |
| Human effort | Real and recurring (manual cadence discipline, as flagged in Section 2) | Minimal after initial setup | Minimal after initial setup |

**Recommendation on this trade-off (not a decision — the directive reserves the plan decision to the owner):** manual backups are a legitimate, zero-cost, Supabase-documented path and are sufficient to responsibly proceed with planning migration v186's eventual deployment, **provided** the owner actually executes Sections 2, 4, and 6 at least once before that deployment happens. The $25–35/mo Pro-tier Daily Backup cost is low relative to the risk of a 312-user, 143-table production database with zero recovery mechanism today, and removes the single largest risk in this whole plan — that a human simply forgets to run the manual procedure on schedule. PITR's ~$130/mo is harder to justify at current data volume (312 users, ~268KB of Storage objects) unless transaction volume or compliance requirements change.

## 8. Required owner actions, credentials, and time estimate

None of the following can be performed from this sandboxed session — no `SUPABASE_ACCESS_TOKEN`, no database password, no service-role key, and no network path to `db.wqzfhcjsfzwrimvsudxy.supabase.co:5432` exist here (confirmed: `supabase projects list` fails with `AccessTokenRequiredError`; DNS resolution for the DB host fails entirely; `get_publishable_keys` returns only anon/publishable keys, never service-role).

| Action | Credential/access needed | Estimated time |
|---|---|---|
| Run `supabase login` (or set `SUPABASE_ACCESS_TOKEN`) on a machine with real network access | Supabase account login | 5 min |
| Reset/retrieve the database password from Dashboard → Database Settings | Dashboard access | 5 min |
| Retrieve the Storage **service-role** key from Dashboard → API Settings (never the anon key) | Dashboard access | 5 min |
| Run the 5 `supabase db dump` commands in Section 2 | Access token + DB connection string | 10–15 min |
| Run (or adapt) the Storage object export script against all 4 buckets | Service-role key | 15–30 min (current volume is tiny; grows with future uploads) |
| Encrypt, checksum, and store the backup set per Section 2 | Owner's own encryption key (age/GPG) | 15 min |
| Decide: keep org at 2 free projects (rehearsal goes to local Docker) vs. check if a 3rd free project is actually available | Supabase Dashboard → org billing/project settings | 10 min to check |
| Run the local Docker restore rehearsal (Section 4) and all verification queries (Section 6) | Docker + Supabase CLI (confirmed available in this sandbox's image; verify locally too) | 30–45 min, first time |
| Resolve the open ambiguity in Section 2/6 (does the documented dump actually capture `auth.users`?) by inspecting the real `schema.sql`/`data.sql` output | Same as above | 10 min, folded into the dump step |
| Decide go/no-go on Pro-tier Daily Backups ($25–35/mo) vs. continuing manual-only, per Section 7 | Billing authority (this directive explicitly reserves the plan decision to the owner) | Owner decision, no fixed time |

**Total estimated one-time setup effort: roughly 2–2.5 hours of owner time**, plus whatever recurring cadence (Section 2) the owner commits to for future manual backups. None of this requires code changes, a PR, or touching production data/schema.

---

## Verdict

**CONDITIONAL GO** on the recovery-readiness *plan* documented above — it is complete, uses only Supabase's own documented procedures, requires no subscription upgrade, and gives migration v186 (and any future migration) a credible, verified recovery path once executed.

**NO-GO on proceeding to any production export, the restore rehearsal, migration v186's deployment, or PR #385's merge** until the owner has personally completed the actions in Section 8 — in particular, run at least one full manual backup, run at least one successful restore rehearsal against a local Postgres 17 instance, and resolved the auth/storage dump-coverage ambiguity flagged in Sections 2 and 6. This session has no path to perform any of those steps itself; they require credentials and network access this sandboxed environment does not and should not have.

This document does not authorize, and should not be read as authorizing, any production export, migration execution, PR merge, application deployment, or subscription change. Per the directive: stopping here at the authorization gate.
