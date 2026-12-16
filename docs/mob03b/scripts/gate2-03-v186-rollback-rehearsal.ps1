#Requires -Version 5.1
<#
.SYNOPSIS
  Gate 2 step 3 (optional): re-run the v186 forward-migration + rollback
  rehearsal against the restored local stack from step 2, using the
  CORRECTED rollback SQL verified in Gate 2 — not the version originally
  published in the Gate 1B doc, which had a real bug (see note below).

  This never touches production. It operates only on the disposable local
  stack created by gate2-02-restore-and-verify.ps1 — reusing that restored
  stack is the point, so this rehearses v186 against realistic restored
  data rather than an empty database. Spinning up a stack from scratch is
  not implemented: pass -FreshStack only to get an explicit error instead
  of silently reusing whatever stack happens to be running.

.NOTES
  KNOWN BUG in docs/mob03b/MOB03C_GATE1B_BACKUP_RECOVERY_READINESS.md,
  Section 5, Step 2: it restores `systems_lab_attempts_attempt_type_check`
  using the SAME widened v186 predicate
  (`attempt_type in ('knowledge_check','diagnostic_scenario')`) instead of
  the true pre-v186 predicate (`attempt_type = 'knowledge_check'`), so
  following it verbatim would silently leave the constraint non-reverted.
  This script uses the correct, narrow, empirically-verified predicate.

  ALSO DISCOVERED: restoring the narrow constraint is only possible once any
  `diagnostic_scenario` rows (which only became valid under v186) are
  removed from the table. Their data is preserved first in a snapshot table
  before they are deleted, exactly like the `step_index`/`content_version`
  snapshot already taken for portal_lesson_progress.
#>

param(
    [switch]$FreshStack
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$rehearsalDir = Join-Path $env:APEX_BACKUP_DIR 'gate2-rehearsal-stack'
if (-not (Test-Path $rehearsalDir) -or $FreshStack) {
    throw "No running rehearsal stack found at $rehearsalDir. Run gate2-02-restore-and-verify.ps1 first (this script reuses that stack rather than spinning up a new one, so it exercises v186 against realistic restored data)."
}

Push-Location $rehearsalDir
try {
    $statusJson = supabase status -o json | ConvertFrom-Json
    $dbUrl = $statusJson.DB_URL
} finally {
    Pop-Location
}

# supabase status reports the DB on 127.0.0.1/localhost from the HOST's point
# of view. The psql calls below run inside separate one-off docker containers
# (not the supabase stack's own network), so 127.0.0.1 there means the
# container itself, not the host. host.docker.internal is Docker Desktop's
# resolvable name for the host.
$dbUrl = $dbUrl -replace '(127\.0\.0\.1|localhost)', 'host.docker.internal'

function Get-PsqlScalar {
    # docker run's output can come back as a multi-line array in PowerShell
    # (psql -t often emits a leading/trailing blank line). Join first so
    # downstream comparisons always operate on a single string.
    param([string[]]$Output)
    ($Output | Where-Object { $_.Trim() -ne '' } | Select-Object -First 1).Trim()
}

$v186SqlPath = Join-Path $PSScriptRoot 'v186-migration-for-rehearsal.sql'
if (-not (Test-Path $v186SqlPath)) {
    throw "Missing $v186SqlPath — this sibling file ships alongside this script and must not be deleted."
}

Write-Host "--- Checking whether v186 is already applied to the restored stack ---"
$alreadyApplied = Get-PsqlScalar (docker run --rm postgres:17-alpine psql $dbUrl -t -c "select to_regclass('public.systems_lab_attempts') is not null and exists (select 1 from information_schema.columns where table_schema='public' and table_name='systems_lab_attempts' and column_name='item_id');")

if ($alreadyApplied -eq 't') {
    Write-Host "v186 already applied (restored via the tracked migration history). Skipping forward-apply; proceeding straight to the rollback rehearsal."
} else {
    Write-Host "--- Applying v186 (from $v186SqlPath — a provenance-stamped copy, see its header) ---"
    Get-Content $v186SqlPath -Raw | docker run --rm -i postgres:17-alpine psql --variable ON_ERROR_STOP=1 $dbUrl
    if ($LASTEXITCODE -ne 0) { throw "Forward-applying v186 failed (exit $LASTEXITCODE)." }
}

Write-Host "--- Step 1: snapshot at-risk data before any rollback drops ---"
$snapshotSql = @'
create table if not exists public._rollback_v186_portal_lesson_progress as
  select profile_id, lesson_id, step_index, content_version, updated_at
  from public.portal_lesson_progress
  where step_index is not null or content_version is not null;

create table if not exists public._rollback_v186_systems_lab_attempts as
  select id, profile_id, attempt_type, item_id, client_attempt_id, completed_at
  from public.systems_lab_attempts
  where attempt_type = 'diagnostic_scenario' or item_id is not null or client_attempt_id is not null;
'@
$snapshotSql | docker run --rm -i postgres:17-alpine psql --variable ON_ERROR_STOP=1 $dbUrl
if ($LASTEXITCODE -ne 0) { throw "Snapshot step failed (exit $LASTEXITCODE) — stopping before any destructive step." }

Write-Host "--- Step 2 (corrected): drop trigger/function/index, delete now-unrepresentable rows, restore narrow constraint, drop v186 columns ---"
$rollbackSql = @'
drop trigger if exists guard_systems_lab_guided_progress on public.portal_lesson_progress;
drop function if exists public.guard_systems_lab_guided_progress();
drop index if exists public.systems_lab_attempts_client_attempt_uidx;
alter table public.systems_lab_attempts drop constraint if exists systems_lab_attempts_item_id_check;
alter table public.systems_lab_attempts drop constraint if exists systems_lab_attempts_attempt_type_check;

-- Rows written under 'diagnostic_scenario' cannot survive a rollback: their
-- meaning depends on item_id, which v186 introduced. They are already
-- preserved verbatim in _rollback_v186_systems_lab_attempts above.
delete from public.systems_lab_attempts where attempt_type = 'diagnostic_scenario';

-- The TRUE pre-v186 predicate (one allowed value) — NOT the widened v186
-- predicate the Gate 1B doc's Section 5 mistakenly used.
alter table public.systems_lab_attempts
  add constraint systems_lab_attempts_attempt_type_check
  check (attempt_type = 'knowledge_check');

alter table public.systems_lab_attempts drop column if exists client_attempt_id;
alter table public.systems_lab_attempts drop column if exists item_id;

alter table public.portal_lesson_progress drop constraint if exists portal_lesson_progress_content_version_check;
alter table public.portal_lesson_progress drop constraint if exists portal_lesson_progress_step_index_check;
alter table public.portal_lesson_progress drop column if exists content_version;
alter table public.portal_lesson_progress drop column if exists step_index;
'@
# IMPORTANT: use `docker run -i` (stdin attached). Without -i, docker exec/run
# silently accepts no input and exits 0 having done nothing — this is a real
# failure mode discovered during the Gate 2 rehearsal: a script can report
# success while the rollback never ran. Always verify the printed command
# tags below (DELETE n / ALTER TABLE) actually appear in the output.
$rollbackSql | docker run --rm -i postgres:17-alpine psql --variable ON_ERROR_STOP=1 $dbUrl
if ($LASTEXITCODE -ne 0) { throw "Rollback step failed (exit $LASTEXITCODE)." }

Write-Host "--- Verifying rollback: columns gone, constraint restored, snapshot intact ---"

$systemsLabColsGone = Get-PsqlScalar (docker run --rm postgres:17-alpine psql $dbUrl -t -c "select not exists (select 1 from information_schema.columns where table_schema='public' and table_name='systems_lab_attempts' and column_name in ('item_id','client_attempt_id'));")
$progressColsGone = Get-PsqlScalar (docker run --rm postgres:17-alpine psql $dbUrl -t -c "select not exists (select 1 from information_schema.columns where table_schema='public' and table_name='portal_lesson_progress' and column_name in ('step_index','content_version'));")
$narrowConstraintRestored = Get-PsqlScalar (docker run --rm postgres:17-alpine psql $dbUrl -t -c "select exists (select 1 from pg_constraint where conrelid='public.systems_lab_attempts'::regclass and conname='systems_lab_attempts_attempt_type_check' and pg_get_constraintdef(oid)='CHECK ((attempt_type = ''knowledge_check''::text))');")
$progressSnapshotRows = Get-PsqlScalar (docker run --rm postgres:17-alpine psql $dbUrl -t -c "select count(*) from public._rollback_v186_portal_lesson_progress;")
$attemptsSnapshotRows = Get-PsqlScalar (docker run --rm postgres:17-alpine psql $dbUrl -t -c "select count(*) from public._rollback_v186_systems_lab_attempts;")

Write-Host "systems_lab_attempts v186 columns gone: $systemsLabColsGone"
Write-Host "portal_lesson_progress v186 columns gone: $progressColsGone"
Write-Host "narrow (true pre-v186) attempt_type constraint restored: $narrowConstraintRestored"
Write-Host "preserved snapshot rows: portal_lesson_progress=$progressSnapshotRows, systems_lab_attempts=$attemptsSnapshotRows"

if ($systemsLabColsGone -ne 't' -or $progressColsGone -ne 't' -or $narrowConstraintRestored -ne 't') {
    throw "Rollback verification failed — one or more checks above did not come back true. Do not consider this rollback verified."
}

Write-Host ""
Write-Host "=== v186 rollback rehearsal PASSED: columns removed, constraint restored to the true pre-v186 predicate, at-risk data preserved in snapshot tables ===" -ForegroundColor Green
