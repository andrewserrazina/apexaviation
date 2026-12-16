#Requires -Version 5.1
<#
.SYNOPSIS
  Gate 2 step 0: verify tooling and environment variables before touching
  production. Read-only — makes no network connection and no backup.

  Never prints the value of any credential variable, only whether it is set.
#>

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$failures = New-Object System.Collections.Generic.List[string]

function Test-CommandExists {
    param([string]$Name, [string]$InstallHint)
    $cmd = Get-Command $Name -ErrorAction SilentlyContinue
    if (-not $cmd) {
        $script:failures.Add("Missing tool '$Name'. Install with: $InstallHint")
        return $false
    }
    Write-Host "[ok] $Name found at $($cmd.Source)"
    return $true
}

function Test-EnvVarSet {
    param([string]$Name, [string]$HowToGet)
    $value = [System.Environment]::GetEnvironmentVariable($Name)
    if ([string]::IsNullOrEmpty($value)) {
        $script:failures.Add("Missing environment variable `$env:$Name. $HowToGet")
        return $false
    }
    Write-Host "[ok] `$env:$Name is set (value not shown)"
    return $true
}

Write-Host "=== Tooling ==="
Test-CommandExists -Name 'docker'   -InstallHint 'winget install Docker.DockerDesktop'
Test-CommandExists -Name 'supabase' -InstallHint 'winget install Supabase.CLI'
Test-CommandExists -Name '7z'       -InstallHint 'winget install 7zip.7zip'

if (Get-Command docker -ErrorAction SilentlyContinue) {
    try {
        docker info --format '{{.ServerVersion}}' 2>$null | Out-Null
        if ($LASTEXITCODE -ne 0) {
            $failures.Add("Docker is installed but the daemon is not running. Start Docker Desktop and wait for 'Engine running'.")
        } else {
            Write-Host "[ok] Docker daemon is running"
        }
    } catch {
        $failures.Add("Could not reach the Docker daemon: $($_.Exception.Message)")
    }
}

Write-Host ""
Write-Host "=== Credentials (names only, never values) ==="
Test-EnvVarSet -Name 'SUPABASE_ACCESS_TOKEN'     -HowToGet 'Dashboard -> account menu -> Access Tokens -> Generate new token'
Test-EnvVarSet -Name 'SUPABASE_DB_PASSWORD'      -HowToGet 'Dashboard -> Project Settings -> Database -> Database password'
Test-EnvVarSet -Name 'SUPABASE_SERVICE_ROLE_KEY' -HowToGet 'Dashboard -> Project Settings -> API -> service_role secret key'
Test-EnvVarSet -Name 'APEX_BACKUP_DIR'           -HowToGet 'Pick a path OUTSIDE this repo, e.g. $env:APEX_BACKUP_DIR = "$HOME\apex-backups"'
Test-EnvVarSet -Name 'APEX_BACKUP_ZIP_PASSWORD'  -HowToGet 'Choose a passphrase and store it in your password manager, then $env:APEX_BACKUP_ZIP_PASSWORD = Read-Host -AsSecureString ... | ConvertFrom-SecureString -AsPlainText'

if ($failures.Count -gt 0) {
    Write-Host ""
    Write-Host "=== BLOCKED: $($failures.Count) issue(s) found ===" -ForegroundColor Red
    foreach ($f in $failures) { Write-Host " - $f" -ForegroundColor Red }
    exit 1
}

if (-not (Test-Path -Path $env:APEX_BACKUP_DIR)) {
    Write-Host ""
    Write-Host "APEX_BACKUP_DIR ($($env:APEX_BACKUP_DIR)) does not exist yet — creating it."
    New-Item -ItemType Directory -Path $env:APEX_BACKUP_DIR -Force | Out-Null
}

Write-Host ""
Write-Host "=== All prerequisites satisfied. Safe to run gate2-01-backup-production.ps1 ===" -ForegroundColor Green
