#Requires -Version 5.1
<#
.SYNOPSIS
  Gate 2 step 1: manual logical backup of the ApexAdvantage production
  Supabase project (ref wqzfhcjsfzwrimvsudxy). Read-only against production
  — runs only SELECT/dump operations, never writes to production.

  Writes an encrypted, checksummed backup set to $env:APEX_BACKUP_DIR
  (which must be outside this repository). Never commits anything.

.NOTES
  Requires gate2-00-prereq-check.ps1 to have passed first.
#>

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$ProjectRef = 'wqzfhcjsfzwrimvsudxy'
$ProjectUrl = 'https://wqzfhcjsfzwrimvsudxy.supabase.co'

foreach ($name in @('SUPABASE_ACCESS_TOKEN','SUPABASE_DB_PASSWORD','SUPABASE_SERVICE_ROLE_KEY','APEX_BACKUP_DIR','APEX_BACKUP_ZIP_PASSWORD')) {
    if ([string]::IsNullOrEmpty([System.Environment]::GetEnvironmentVariable($name))) {
        throw "`$env:$name is not set. Run gate2-00-prereq-check.ps1 first."
    }
}

$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$workDir = Join-Path $env:APEX_BACKUP_DIR "apex-backup-$stamp"
New-Item -ItemType Directory -Path $workDir -Force | Out-Null
Write-Host "Writing backup set to $workDir"

$encodedPassword = [uri]::EscapeDataString($env:SUPABASE_DB_PASSWORD)
$connString = "postgresql://postgres:$encodedPassword@db.$ProjectRef.supabase.co:5432/postgres"

function Invoke-Checked {
    param([string]$Description, [scriptblock]$Action)
    Write-Host "--- $Description ---"
    & $Action
    if ($LASTEXITCODE -ne 0 -and $null -ne $LASTEXITCODE) {
        throw "FAILED: $Description (exit $LASTEXITCODE)"
    }
}

function Get-PsqlScalar {
    # docker run's output can come back as a multi-line array in PowerShell
    # (psql -t often emits a leading/trailing blank line). Join first so
    # downstream .Trim()/[int] casts always operate on a single string.
    param([string[]]$Output)
    ($Output | Where-Object { $_.Trim() -ne '' } | Select-Object -First 1).Trim()
}

# 1. Roles (moot if production has zero custom roles, but always captured for completeness)
Invoke-Checked "Dumping roles" {
    supabase db dump --db-url $connString -f (Join-Path $workDir 'roles.sql') --role-only
}

# 2. Schema (DDL). By Supabase CLI design this excludes auth/storage DDL —
#    those schemas are recreated by GoTrue/Storage-API on restore, not by this dump.
Invoke-Checked "Dumping schema (public + tracked schemas; auth/storage DDL intentionally excluded by CLI design)" {
    supabase db dump --db-url $connString -f (Join-Path $workDir 'schema.sql')
}

# 3. Data (data-only). This DOES include auth.* and storage.* row data by
#    default — verified empirically in Gate 2 against the same CLI major version.
Invoke-Checked "Dumping data (includes auth/storage row data)" {
    supabase db dump --db-url $connString -f (Join-Path $workDir 'data.sql') --data-only
}

# 4. Migration history — excluded from both dumps above by default, captured separately.
Invoke-Checked "Dumping migration history schema" {
    supabase db dump --db-url $connString -f (Join-Path $workDir 'history_schema.sql') --schema supabase_migrations
}
Invoke-Checked "Dumping migration history data" {
    supabase db dump --db-url $connString -f (Join-Path $workDir 'history_data.sql') --data-only --schema supabase_migrations
}

# 5. auth/storage schema customizations (RLS/triggers Apex may have added to
#    those schemas) — diffed explicitly since the main schema dump omits them.
Invoke-Checked "Linking project for schema diff" {
    supabase link --project-ref $ProjectRef
}
Invoke-Checked "Diffing auth/storage schema customizations" {
    supabase db diff --linked --schema auth,storage | Out-File -FilePath (Join-Path $workDir 'auth_storage_changes.sql') -Encoding utf8
}

# --- Integrity check: auth.users row count in the dump must match a live count ---
Write-Host "--- Verifying auth.users row coverage ---"
$dumpUserInserts = (Select-String -Path (Join-Path $workDir 'data.sql') -Pattern 'INSERT INTO "auth"\."users"').Count
Write-Host "auth.users INSERT lines found in data.sql: $dumpUserInserts"

docker pull postgres:17-alpine | Out-Null
$liveCount = [int](Get-PsqlScalar (docker run --rm postgres:17-alpine psql $connString -t -c "select count(*) from auth.users;"))
Write-Host "Live auth.users row count: $liveCount"

if ($dumpUserInserts -ne $liveCount) {
    throw "BACKUP INCOMPLETE: data.sql has $dumpUserInserts auth.users rows but production has $liveCount. Do not trust this backup. Stop and investigate before proceeding."
}
Write-Host "[ok] auth.users row count matches ($liveCount)" -ForegroundColor Green

# --- Record the migration version this backup was taken at ---
$maxVersion = Get-PsqlScalar (docker run --rm postgres:17-alpine psql $connString -t -c "select max(version) from supabase_migrations.schema_migrations;")
Write-Host "Backup taken at migration version: $maxVersion"

# --- 6. Storage object bytes (never captured by pg_dump — downloaded separately) ---
Write-Host "--- Downloading real storage object bytes via Storage HTTP API ---"
$storageDir = Join-Path $workDir 'storage-objects'
New-Item -ItemType Directory -Path $storageDir -Force | Out-Null

$headers = @{
    'apikey'        = $env:SUPABASE_SERVICE_ROLE_KEY
    'Authorization' = "Bearer $($env:SUPABASE_SERVICE_ROLE_KEY)"
}

$buckets = @(Invoke-RestMethod -Uri "$ProjectUrl/storage/v1/bucket" -Headers $headers -Method Get)
$downloadedCount = 0
foreach ($bucket in $buckets) {
    $bucketDir = Join-Path $storageDir $bucket.id
    New-Item -ItemType Directory -Path $bucketDir -Force | Out-Null

    $listBody = @{ prefix = ''; limit = 1000; offset = 0 } | ConvertTo-Json
    $objects = Invoke-RestMethod -Uri "$ProjectUrl/storage/v1/object/list/$($bucket.id)" -Headers $headers -Method Post -Body $listBody -ContentType 'application/json'

    foreach ($obj in $objects) {
        if ($null -eq $obj.id) { continue } # skip folder placeholder entries
        $destPath = Join-Path $bucketDir $obj.name
        $destDir = Split-Path $destPath -Parent
        if (-not (Test-Path $destDir)) { New-Item -ItemType Directory -Path $destDir -Force | Out-Null }
        Invoke-WebRequest -Uri "$ProjectUrl/storage/v1/object/$($bucket.id)/$($obj.name)" -Headers $headers -OutFile $destPath
        $downloadedCount++
        Write-Host "  downloaded $($bucket.id)/$($obj.name)"
    }
}
Write-Host "Downloaded $downloadedCount storage object(s) across $($buckets.Count) bucket(s)."

# --- Checksums (before encryption) ---
Write-Host "--- Computing SHA256 checksums ---"
$manifestPath = Join-Path $workDir 'SHASUMS256.txt'
Get-ChildItem -Path $workDir -Recurse -File | Where-Object { $_.Name -ne 'SHASUMS256.txt' } | ForEach-Object {
    $hash = Get-FileHash -Path $_.FullName -Algorithm SHA256
    $relPath = $_.FullName.Substring($workDir.Length + 1)
    "$($hash.Hash)  $relPath"
} | Set-Content -Path $manifestPath -Encoding utf8

$backupManifest = @{
    timestamp_utc    = (Get-Date).ToUniversalTime().ToString('o')
    project_ref      = $ProjectRef
    migration_version = $maxVersion
    auth_users_rows  = $liveCount
    storage_objects_downloaded = $downloadedCount
} | ConvertTo-Json
Set-Content -Path (Join-Path $workDir 'backup-manifest.json') -Value $backupManifest -Encoding utf8

# --- Encrypt with 7-Zip AES-256, then remove the plaintext copy ---
Write-Host "--- Encrypting backup set ---"
$archivePath = "$workDir.7z"
& 7z a -t7z "-p$($env:APEX_BACKUP_ZIP_PASSWORD)" -mhe=on -mx=9 $archivePath (Join-Path $workDir '*')
if ($LASTEXITCODE -ne 0) {
    throw "7-Zip encryption failed (exit $LASTEXITCODE). Plaintext backup left at $workDir for inspection — move it to secure storage and encrypt manually if needed."
}

Write-Host "Removing plaintext copy (encrypted archive retained at $archivePath)"
Remove-Item -Path $workDir -Recurse -Force

Write-Host ""
Write-Host "=== Backup complete ===" -ForegroundColor Green
Write-Host "Encrypted archive: $archivePath"
Write-Host "Migration version at capture: $maxVersion"
Write-Host "auth.users rows: $liveCount | storage objects: $downloadedCount"
Write-Host ""
Write-Host "Keep at least the last 3 successful backups. Store this archive somewhere" -ForegroundColor Yellow
Write-Host "other than this repo and other than Supabase Storage in this same project." -ForegroundColor Yellow
