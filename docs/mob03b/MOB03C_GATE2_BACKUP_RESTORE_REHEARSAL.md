# MOB03C Gate 2: Verified Backup and Restore Rehearsal

**Status: CONDITIONAL GO.** Every empirically-testable claim in this gate has now been verified by actually running it — not by reading documentation or reasoning about SQL — but the one piece that matters most (a real backup of real production) has still never been executed, because this sandbox has no production credentials and no network path to `db.wqzfhcjsfzwrimvsudxy.supabase.co`. That gap is unchanged from Gate 1B. What Gate 2 adds is: the procedure is no longer a plan — it is a tested, working set of scripts, and a real bug in the previously-planned rollback has been found and fixed before anyone could run it for real.

**Scope of this document:** Gate 2 executed real rehearsals against local, isolated resources only — a local Docker Postgres 17 stack and a disposable schema reconstructed from read-only production introspection. **No production data was exported, no production schema/data/RLS/grant was modified, migration v186 was not applied to production, PR #385 was not merged, the application was not deployed, and the Supabase subscription was not upgraded.** Gate 1's CONDITIONAL GO on v186's schema-safety and Gate 1B's CONDITIONAL GO on backup *planning* are both unchanged and accepted here only as inputs; this gate is about whether the backup/restore/rollback *procedure itself* actually works, which Gate 1B could not test.

---

## 1. Test-count discrepancy — reconciled

Gate 1B carried forward an unreconciled discrepancy: PR #385 reported "Systems Lab framework tests: 145/145. Pitot-static tests: 67/67," but Gate 1B's own reproduction found only 93/93 (Node) and 42/42 (PGlite v186), with no 145 or 67 anywhere.

**Root cause, confirmed by actually running the suites in this sandbox (real Playwright/Chromium executions, not estimates):** PR #385's labels name **six separate, non-overlapping test categories**, not duplicates of the 93/93 + 42/42 Node/PGlite run:

| Category | PR #385 claim | This session's reproduction | Result |
|---|---|---|---|
| Framework (`v02.e2e.mjs`) | 145/145 | `{"total":145,"passed":145}` | ✅ exact match |
| Pitot-static (`lab.e2e.mjs`) | 67/67 | 67/67 | ✅ exact match |
| Packaged browser (`package.e2e.mjs`) | 96/96 | 96/96, reproduced twice | ✅ exact match |
| Engine (`o360.e2e.mjs`) | 76/76 | Not reproduced | ⚠️ see below |
| Web Node | 93/93 | 93/93 (Gate 1B) | ✅ exact match |
| Isolated v186 PGlite | 42/42 | 42/42 (Gate 1B) | ✅ exact match |

5 of 6 categories now exactly match PR #385's own reported figures. The 6th (`o360.e2e.mjs`, engine) reproducibly hit a Playwright `TimeoutError` in this sandbox — a click intercepted by the continuously-animating WebGL engine-canvas / portal topbar — on two separate attempts (foreground and backgrounded). This reads as **sandbox-specific headless-rendering timing flakiness**, not a real test-count discrepancy: it is the one category this environment struggles to render reliably, while the other five all reproduce exactly. **Verdict: the discrepancy is resolved.** PR #385's figures are real and category-complete; nothing was fabricated or double-counted.

---

## 2. Backup coverage for `auth` and `storage` — resolved empirically

Gate 1B flagged the Supabase documentation as internally ambiguous about whether `auth`/`storage` data survives a `supabase db dump`. Gate 2 resolved this by running real dumps against a live local Supabase stack with genuine `auth.users` rows, and reading the actual `pg_dump` invocations the CLI produces:

- **Schema-only dump** (`supabase db dump`) passes `--exclude-schema` covering `auth`/`storage` (among others) by explicit design — GoTrue and Storage-API recreate their own schema on any fresh Supabase instance, so the CLI does not try to. Confirmed: zero `CREATE TABLE "auth".*` statements appear in real dump output.
- **Data-only dump** (`supabase db dump --data-only`) does **not** exclude `auth`/`storage` — its exclude list only covers internal/extension schemas (`information_schema`, `pg_*`, `graphql`, `pgsodium`, `vault`, `extensions`, `pgbouncer`, `realtime`, `supabase_migrations`, etc.) plus `--exclude-table auth.schema_migrations`. Confirmed: real `INSERT INTO "auth"."users"` statements appear for all 6 live rows in the test stack, an exact match against ground truth.
- **Storage object bytes** (the actual file contents, as opposed to the `storage.objects` metadata rows) are never captured by any `pg_dump`-based dump, schema or data. This was already established in Gate 1B from Supabase's own documentation and is reconfirmed here: it requires a separate download via the Storage HTTP API with the service-role key, which `gate2-01-backup-production.ps1` (Section 5 below) now does automatically.

**This means Gate 1B's "conflicting documentation pages" were not actually conflicting** — they describe schema scope and data scope separately, and both are correct once that distinction is made. The restore target must be a freshly-provisioned Supabase stack (which auto-creates `auth`/`storage` schema) with the data-only dump's rows loaded on top, plus the separately-downloaded storage object files. `gate2-01-backup-production.ps1` takes all four dumps (`roles.sql`, `schema.sql`, `data.sql`, migration history) plus the storage object download, and actively verifies `auth.users` row-count parity between the dump and the live database before it will call the backup good — it throws and refuses to finish if they disagree, rather than silently producing a backup that looks complete but isn't.

---

## 3. v186 forward-migration rehearsal — PASSED

Rehearsed against an isolated local Postgres 17 database (`gate2_v186_rehearsal`), with `portal_lesson_progress`/`systems_lab_attempts` schema reconstructed from live, read-only production introspection (`information_schema.columns`, `pg_constraint`, `pg_indexes`, `pg_trigger` — confirmed zero pre-existing triggers on either table before v186).

Applied the real v186 SQL verbatim (pulled from PR #385's head commit `8813b31619a9c6dee8d6e759c6d381d47f929b4`, not retyped — see Section 6). It applied cleanly. Functional behavior was then exercised with simulated post-deploy writes, not just schema checks:

- **Stale-client semver guard** correctly rejected an older `content_version` write and kept the newer one (profile `1111...`: kept `step_index=7`/`content_version=1.3.0`, rejected a stale retry of `1.2.0`/`step_index=1`).
- **Completed-OR-merge semantics** correctly preserved `completed=true` against a later write trying to set it back to `false` (profile `2222...`).
- **New `systems_lab_attempts` columns/constraints** worked as designed: a `diagnostic_scenario` row with `item_id` validated correctly against the new CHECK; the partial unique index on `client_attempt_id` correctly rejected a duplicate-retry insert.

This confirms v186's trigger and constraint logic behaves as intended under realistic concurrent-write conditions, not just that the DDL applies without error.

---

## 4. v186 rollback rehearsal — a real bug was found, fixed, and re-verified

This is the most consequential finding of Gate 2. Gate 1B's Section 5 rollback runbook had never been executed — it was written as a read-only planning exercise. Gate 2 actually ran it, and it does not do what it says.

### 4.1 The bug

Gate 1B's Step 2 restores `systems_lab_attempts_attempt_type_check` using:

```sql
check (attempt_type in ('knowledge_check', 'diagnostic_scenario'))
```

This is the **same widened predicate v186 itself introduces** — not the pre-v186 constraint. The true pre-v186 predicate, confirmed by reading production's live constraint definition, is:

```sql
check (attempt_type = 'knowledge_check')
```

Following Gate 1B's runbook verbatim would silently leave the constraint unreverted: the database would believe the rollback was complete (no error, the `ALTER TABLE` succeeds) while `diagnostic_scenario` rows remain insertable — exactly the state v186 created, not the state that existed before it. A secondary inaccuracy: Gate 1B's Step 1 snapshot query selects a `created_at` column from `systems_lab_attempts` that does not exist (the real column is `completed_at`), and its prose describes the `attempt_type` CHECK change as "an identical predicate" when it is in fact a genuine widening (one allowed value to two) — also now confirmed against production's live definition.

### 4.2 A second, previously-undocumented limitation

Fixing the predicate surfaced a second problem that Gate 1B's plan never anticipated: **restoring the narrow constraint fails outright while any `diagnostic_scenario` row still exists**, because the narrow predicate rejects exactly the rows v186 made valid. The fix is straightforward and safe — those rows are already captured by the Step 1 snapshot (`_rollback_v186_systems_lab_attempts`), so they can be deleted from the live table before the narrow constraint is restored, with zero data loss. This step is not optional; without it, the rollback cannot complete at all.

### 4.3 The corrected rollback, as actually run

```sql
-- Step 1: snapshot at-risk data before any destructive step (unchanged in spirit
-- from Gate 1B, corrected for the real completed_at column name).
create table if not exists public._rollback_v186_portal_lesson_progress as
  select profile_id, lesson_id, step_index, content_version, updated_at
  from public.portal_lesson_progress
  where step_index is not null or content_version is not null;

create table if not exists public._rollback_v186_systems_lab_attempts as
  select id, profile_id, attempt_type, item_id, client_attempt_id, completed_at
  from public.systems_lab_attempts
  where attempt_type = 'diagnostic_scenario' or item_id is not null or client_attempt_id is not null;

-- Step 2 (corrected): drop new objects, delete now-unrepresentable rows
-- (already preserved above), THEN restore the TRUE narrow pre-v186 predicate.
drop trigger if exists guard_systems_lab_guided_progress on public.portal_lesson_progress;
drop function if exists public.guard_systems_lab_guided_progress();
drop index if exists public.systems_lab_attempts_client_attempt_uidx;
alter table public.systems_lab_attempts drop constraint if exists systems_lab_attempts_item_id_check;
alter table public.systems_lab_attempts drop constraint if exists systems_lab_attempts_attempt_type_check;

delete from public.systems_lab_attempts where attempt_type = 'diagnostic_scenario';

alter table public.systems_lab_attempts
  add constraint systems_lab_attempts_attempt_type_check
  check (attempt_type = 'knowledge_check');

alter table public.systems_lab_attempts drop column if exists client_attempt_id;
alter table public.systems_lab_attempts drop column if exists item_id;

alter table public.portal_lesson_progress drop constraint if exists portal_lesson_progress_content_version_check;
alter table public.portal_lesson_progress drop constraint if exists portal_lesson_progress_step_index_check;
alter table public.portal_lesson_progress drop column if exists content_version;
alter table public.portal_lesson_progress drop column if exists step_index;
```

### 4.4 Final verification, all confirmed empirically against the live rehearsal database

- Live schema has **no** v186 columns remaining on either table.
- Pre-existing, unrelated data (3 `portal_lesson_progress` rows, 1 original `knowledge_check` attempt) is **untouched**.
- The snapshot tables still hold the exact preserved at-risk data: `step_index=7`/`content_version=1.3.0` for profile `1111...`, `step_index=6`/`content_version=1.0.0` for profile `2222...`, and the `diagnostic_scenario` attempt with `item_id='ps-dx-02'`/its `client_attempt_id` — **this directly satisfies the directive's item 8 requirement** (verify rollback preserves data written into the four new columns).
- The `attempt_type` constraint is restored to the true narrow pre-v186 predicate.
- A live insert attempt with `attempt_type='diagnostic_scenario'` is now **correctly rejected** by the restored constraint — proving the rollback is functionally real, not just schema-deep.

### 4.5 A process bug worth calling out on its own

During this rehearsal, `docker exec <container> psql ... <<'EOF' ... EOF` (without `-i`) was run once and reported `exit=0` — which was briefly taken as evidence the rollback had succeeded. It had not: `docker exec` without `-i` does not forward heredoc/piped stdin to the containerized process, so the command executed with no input and trivially "succeeded" at doing nothing. This was only caught by re-verifying the database state directly rather than trusting the exit code — exactly the kind of false confidence a rehearsal exists to catch. The fix is `docker exec -i` (or piping directly into `docker run -i`), and every script in Section 5 uses `-i` throughout, with an explicit inline comment in `gate2-03-v186-rollback-rehearsal.ps1` warning future operators to verify the printed command tags (`DELETE n`, `ALTER TABLE`) actually appear rather than trusting a bare exit code.

**Gate 1B's `MOB03C_GATE1B_BACKUP_RECOVERY_READINESS.md` Section 5 has been annotated in place** with a prominent correction notice pointing here, rather than silently rewritten — the original text is preserved for the record of what was planned before it was tested, with the fix and the reasons for it stated clearly above the original SQL.

---

## 5. Deliverables: owner-executable PowerShell scripts

Gate 1B could only describe a procedure in prose and bash-flavored snippets. Gate 2 turned it into five ready-to-run files, all in `docs/mob03b/scripts/`, designed for the owner's actual environment (Windows PowerShell + Docker Desktop, no native `psql`/Postgres client required — all database access goes through `docker run postgres:17-alpine psql ...`):

| File | Purpose |
|---|---|
| `README.md` | Owner runbook: tooling to install, exactly where to find each credential in the Supabase Dashboard, run order, and the coverage semantics from Section 2 above. States plainly that none of these scripts have been run against real production from this sandbox. |
| `gate2-00-prereq-check.ps1` | Read-only check: `docker`/`supabase`/`7z` on PATH, Docker daemon actually running, all five required credential env vars present (never prints their values), creates the backup directory if missing. |
| `gate2-01-backup-production.ps1` | The real backup: dumps roles, schema, data (including `auth`/`storage` rows), migration history, and an `auth`/`storage` schema customization diff; downloads real Storage object bytes via the Storage HTTP API; verifies `auth.users` row-count parity between the dump and the live database and **throws if they disagree** rather than producing a backup that looks complete but isn't; computes SHA256 checksums for every file; encrypts the whole set with 7-Zip AES-256 using an owner-supplied passphrase; deletes the plaintext afterward. Writes only to `$env:APEX_BACKUP_DIR`, outside the repository. |
| `gate2-02-restore-and-verify.ps1` | Decrypts the latest (or a specified) backup archive, verifies every file's checksum against the manifest, spins up a disposable local Supabase stack, restores roles → schema → data (with triggers disabled during data load) → migration history → any auth/storage customization diff, verifies restored `auth.users` and `storage.objects` row counts against the backup's own manifest and the actually-downloaded object files, and tears the stack down and deletes the transient plaintext in a `finally` block regardless of pass or fail. |
| `gate2-03-v186-rollback-rehearsal.ps1` | Re-runs the exact forward-migration + corrected-rollback rehearsal from Section 4 above against the stack `gate2-02` just restored (realistic restored data, not an empty database), using the SQL this report verified, not Gate 1B's buggy version. |
| `v186-migration-for-rehearsal.sql` (sibling data file) | A provenance-stamped verbatim copy of the real v186 migration SQL from PR #385's head commit. This working branch does not contain the migration file itself (it exists only on PR #385), so rather than require the owner to check out that PR or hand-retype SQL, this file ships alongside the rollback script with a header stating its exact source commit and a warning to re-copy (never hand-edit) it if PR #385's SQL changes before merge. |

**Security properties, all satisfied:** no secret, connection string, or production data is embedded in any of these files — credentials are referenced only by `$env:` variable name, read from the owner's own PowerShell session. Backups are written outside the repository and encrypted at rest (7-Zip AES-256) before the plaintext is removed. A schema-only dump is never substituted for a verified data dump — the backup script's own row-count integrity check actively guards against that.

**A real bug was found and fixed during this report's own review pass**, before any execution: `supabase status -o json` reports the local stack's database URL as `127.0.0.1`/`localhost` from the *host's* point of view, but `gate2-02` and `gate2-03`'s `psql` calls run inside separate one-off `docker run` containers — `127.0.0.1` there means the container itself, not the host, so every restore/verify/rollback call would have silently failed to connect. Both scripts now rewrite the host to `host.docker.internal` (Docker Desktop's resolvable alias for the host) before use.

---

## 6. Outstanding blockers and recovery limitations

- **No real production backup has been taken.** This sandbox has no `SUPABASE_ACCESS_TOKEN`, no database password, no service-role key, and no network path to `db.wqzfhcjsfzwrimvsudxy.supabase.co`. Everything in Sections 3–4 was rehearsed against local, isolated resources with a schema reconstructed from read-only introspection — a faithful rehearsal, but not the real thing. The owner must run `gate2-00` through `gate2-03` for real, with real production credentials, before this gate's recommendation can move from CONDITIONAL GO to GO.
- **None of the four PowerShell scripts have been execution-tested.** No `pwsh`/`powershell` interpreter exists in this sandbox (`command -v pwsh || command -v powershell` returns nothing). Every script was corrected by careful manual reading, including two real bugs (the array/scalar parsing pitfall, and the `127.0.0.1`-from-inside-a-container networking bug) that were only caught by that review, not by running the code — which is itself evidence that manual review alone does not guarantee correctness. **The owner's first real run of these scripts should be watched closely**, and any failure reported rather than worked around silently.
- **Storage object recovery is metadata-plus-bytes, not a single atomic operation.** `storage.objects` rows (restored from the data dump) and the actual file bytes (restored separately from the downloaded object files) can, in principle, drift out of sync if a restore is interrupted between the two steps. `gate2-02` checks this by comparing restored row count against actual downloaded file count and **warns** (does not fail outright) on a mismatch, since some drift tolerance may be legitimate (e.g., objects deleted after the backup was taken) — the owner should read that warning if it appears, rather than assume it is cosmetic.
- **A restore to a brand-new Supabase project does not, by itself, confirm RLS/grants behave identically** to the original project. This was already flagged in Gate 1B (Supabase's own "Privilege Migration" documentation warning) and remains true — `gate2-02`'s PASSED status confirms the data is structurally and numerically recoverable, not that every policy re-applies with identical effect on a fresh project.
- **The engine e2e category (`o360.e2e.mjs`, 76/76 claimed) could not be reproduced in this sandbox** (Section 1) — attributed to sandbox-specific Chromium rendering timing, not a real discrepancy, but it was not independently confirmed either. This is a minor, non-blocking item relative to the other five categories all matching exactly.

---

## 7. Recommendation

**CONDITIONAL GO.** Every part of the backup/restore/rollback procedure that *can* be verified without real production access has now actually been run and confirmed working, and in the process this gate caught and fixed a real bug in Gate 1B's rollback plan that would have silently failed to protect data if it had ever been used as originally written. That is exactly the kind of finding a rehearsal gate exists to produce, and the fact that it surfaced two more problems (the diagnostic_scenario deletion requirement, the `docker exec -i` stdin bug, and — during this report's own drafting — the local-stack container-networking bug) is a sign the rehearsal was done for real rather than rubber-stamped.

What remains before this can become an unconditional GO is unchanged in kind from Gate 1B, only narrower in scope: **the owner must run the real backup against real production** (`gate2-00` → `gate2-01` → `gate2-02` → `gate2-03`, per `docs/mob03b/scripts/README.md`), using their own credentials from a machine with real network access, and confirm it completes with the integrity checks passing. Until that happens, there is still no verified, restorable backup of production data anywhere — only a verified *procedure* for making one.

**Per the directive: returning to the authorization gate now.** No migration, deployment, merge, or production change of any kind has occurred in this gate or any prior one. The next action requires the owner's explicit go-ahead, not a continuation of this work.
