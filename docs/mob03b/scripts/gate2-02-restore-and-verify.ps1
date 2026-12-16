#Requires -Version 5.1
<#
.SYNOPSIS
  Gate 2 step 2: restore the most recent encrypted backup into a disposable
  local Docker Postgres 17 + Supabase stack and run integrity checks.
  Never touches production. Safe to re-run; the rehearsal stack is torn
  down at the end whether verification passes or fails.

.NOTES
  Run gate2-01-backup-production.ps1 first, or pass -ArchivePath explicitly.
#>

param(
    [string]$ArchivePath
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

foreach ($name in @('APEX_BACKUP_DIR','APEX_BACKUP_ZIP_PASSWORD')) {
    if ([string]::IsNullOrEmpty([System.Environment]::GetEnvironmentVariable($name))) {
        throw "`$env:$name is not set. Run gate2-00-prereq-check.ps1 first."
    }
}

if (-not $ArchivePath) {
    $latest = Get-ChildItem -Path $env:APEX_BACKUP_DIR -Filter 'apex-backup-*.7z' | Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if (-not $latest) { throw "No apex-backup-*.7z found in $($env:APEX_BACKUP_DIR). Run gate2-01-backup-production.ps1 first." }
    $ArchivePath = $latest.FullName
}
Write-Host "Using backup archive: $ArchivePath"

$extractDir = Join-Path $env:APEX_BACKUP_DIR ("restore-rehearsal-" + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Path $extractDir -Force | Out-Null

$rehearsalDir = Join-Path $env:APEX_BACKUP_DIR 'gate2-rehearsal-stack'

function Get-PsqlScalar {
    # docker run's output can come back as a multi-line array in PowerShell
    # (psql -t often emits a leading/trailing blank line). Join first so
    # downstream .Trim()/[int] casts always operate on a single string.
    param([string[]]$Output)
    ($Output | Where-Object { $_.Trim() -ne '' } | Select-Object -First 1).Trim()
}

function Remove-PlaintextAndStack {
    Write-Host "--- Cleaning up (removing decrypted plaintext, stopping local stack) ---"
    if (Test-Path $extractDir) { Remove-Item -Path $extractDir -Recurse -Force -ErrorAction SilentlyContinue }
    if (Test-Path $rehearsalDir) {
        Push-Location $rehearsalDir
        try { supabase stop --no-backup 2>$null | Out-Null } catch {}
        Pop-Location
    }
}

try {
    Write-Host "--- Decrypting backup (plaintext exists only transiently on disk during this rehearsal) ---"
    & 7z x "-p$($env:APEX_BACKUP_ZIP_PASSWORD)" -o"$extractDir" -y $ArchivePath | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Decryption failed (exit $LASTEXITCODE). Wrong passphrase, or archive is corrupt." }

    $manifest = Get-Content (Join-Path $extractDir 'backup-manifest.json') | ConvertFrom-Json
    Write-Host "Backup captured at migration $($manifest.migration_version), $($manifest.auth_users_rows) auth.users rows, $($manifest.storage_objects_downloaded) storage objects."

    Write-Host "--- Verifying checksums against SHASUMS256.txt ---"
    $checksumFailures = 0
    Get-Content (Join-Path $extractDir 'SHASUMS256.txt') | ForEach-Object {
        if ($_ -match '^([0-9a-fA-F]{64})\s+(.+)$') {
            $expectedHash = $Matches[1]
            $relPath = $Matches[2]
            $fullPath = Join-Path $extractDir $relPath
            $actualHash = (Get-FileHash -Path $fullPath -Algorithm SHA256).Hash
            if ($actualHash -ne $expectedHash) {
                Write-Host "[MISMATCH] $relPath" -ForegroundColor Red
                $checksumFailures++
            }
        }
    }
    if ($checksumFailures -gt 0) { throw "$checksumFailures file(s) failed checksum verification. Do not trust this backup." }
    Write-Host "[ok] All checksums verified" -ForegroundColor Green

    Write-Host "--- Starting disposable local Supabase stack (Postgres 17) ---"
    New-Item -ItemType Directory -Path $rehearsalDir -Force | Out-Null
    Push-Location $rehearsalDir
    if (-not (Test-Path 'supabase')) {
        supabase init --workdir . | Out-Null
    }
    supabase start
    if ($LASTEXITCODE -ne 0) { throw "supabase start failed (exit $LASTEXITCODE)" }

    $statusJson = supabase status -o json | ConvertFrom-Json
    $dbUrl = $statusJson.DB_URL
    Pop-Location
    Write-Host "Local stack DB URL resolved (not printed — contains the well-known local dev password, not a secret, but kept out of logs regardless)."

    # supabase status reports the DB on 127.0.0.1/localhost from the HOST's point
    # of view. Our psql calls run inside a *separate* docker container (not the
    # supabase stack's own network), so 127.0.0.1 there means the container
    # itself, not the host — it would silently try to connect to nothing.
    # host.docker.internal is Docker Desktop's resolvable name for the host.
    $dockerDbUrl = $dbUrl -replace '(127\.0\.0\.1|localhost)', 'host.docker.internal'

    Write-Host "--- Restoring roles, schema, data (triggers disabled during data load) ---"
    docker pull postgres:17-alpine | Out-Null
    $psqlArgs = @('run', '--rm', '-i', '-v', "${extractDir}:/backup", 'postgres:17-alpine',
                  'psql', '--single-transaction', '--variable', 'ON_ERROR_STOP=1', $dockerDbUrl,
                  '-f', '/backup/roles.sql',
                  '-f', '/backup/schema.sql',
                  '-c', 'SET session_replication_role = replica;',
                  '-f', '/backup/data.sql')
    & docker @psqlArgs
    if ($LASTEXITCODE -ne 0) { throw "Restore of roles/schema/data failed (exit $LASTEXITCODE)" }

    Write-Host "--- Restoring migration history ---"
    & docker run --rm -i -v "${extractDir}:/backup" postgres:17-alpine psql --variable ON_ERROR_STOP=1 $dockerDbUrl -f /backup/history_schema.sql -f /backup/history_data.sql
    if ($LASTEXITCODE -ne 0) { throw "Restore of migration history failed (exit $LASTEXITCODE)" }

    $authStorageDiff = Get-Content (Join-Path $extractDir 'auth_storage_changes.sql') -Raw
    if ($authStorageDiff -and $authStorageDiff.Trim().Length -gt 0) {
        Write-Host "--- Applying non-empty auth/storage customization diff ---"
        & docker run --rm -i -v "${extractDir}:/backup" postgres:17-alpine psql --variable ON_ERROR_STOP=1 $dockerDbUrl -f /backup/auth_storage_changes.sql
        if ($LASTEXITCODE -ne 0) { throw "Applying auth/storage diff failed (exit $LASTEXITCODE)" }
    } else {
        Write-Host "auth_storage_changes.sql is empty — nothing to apply."
    }

    Write-Host "--- Verifying restored row counts ---"
    $restoredUserCount = [int](Get-PsqlScalar (docker run --rm postgres:17-alpine psql $dockerDbUrl -t -c "select count(*) from auth.users;"))
    Write-Host "Restored auth.users rows: $restoredUserCount (backup manifest says $($manifest.auth_users_rows))"
    if ($restoredUserCount -ne [int]$manifest.auth_users_rows) {
        throw "Row count mismatch after restore: expected $($manifest.auth_users_rows), got $restoredUserCount."
    }

    $restoredStorageObjRows = [int](Get-PsqlScalar (docker run --rm postgres:17-alpine psql $dockerDbUrl -t -c "select count(*) from storage.objects;"))
    $downloadedFileCount = (Get-ChildItem -Path (Join-Path $extractDir 'storage-objects') -Recurse -File -ErrorAction SilentlyContinue | Measure-Object).Count
    Write-Host "storage.objects rows restored: $restoredStorageObjRows | actual downloaded object files: $downloadedFileCount"
    if ($restoredStorageObjRows -ne $downloadedFileCount) {
        Write-Host "[WARNING] storage.objects row count and downloaded file count differ — investigate before relying on storage recovery." -ForegroundColor Yellow
    } else {
        Write-Host "[ok] storage metadata rows and real object files match" -ForegroundColor Green
    }

    Write-Host ""
    Write-Host "=== Restore rehearsal PASSED ===" -ForegroundColor Green
    Write-Host "This confirms the backup is structurally and numerically recoverable."
    Write-Host "It does not by itself confirm RLS/grants behave identically after a restore to a NEW project —"
    Write-Host "see the Gate 1B doc's note on Supabase's own Privilege Migration warning."
}
finally {
    Remove-PlaintextAndStack
}
