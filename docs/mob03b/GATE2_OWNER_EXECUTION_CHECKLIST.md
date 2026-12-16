# Gate 2 Owner Execution Checklist (Windows PowerShell)

Run this from a Windows machine with real network access to production and your own Supabase credentials — none of this has been run against real production yet; everything in Gate 2 was rehearsed locally. Full detail: `docs/mob03b/scripts/README.md` and `docs/mob03b/MOB03C_GATE2_BACKUP_RESTORE_REHEARSAL.md`.

## 1. Prerequisites (one-time install)

- PowerShell 7+
- Docker Desktop — **must be running** before you start
- Supabase CLI (`supabase`) on PATH
- 7-Zip (`7z`) on PATH
- Native `psql`/Postgres client **not required** — scripts use `docker run postgres:17-alpine psql`

## 2. Credential setup (session-scoped, never paste these into Claude)

Open PowerShell and set each of these for the current session only:

```powershell
$env:SUPABASE_ACCESS_TOKEN     = Read-Host "Supabase access token" -AsSecureString | ConvertFrom-SecureString -AsPlainText
$env:SUPABASE_DB_PASSWORD      = Read-Host "Production DB password" -AsSecureString | ConvertFrom-SecureString -AsPlainText
$env:SUPABASE_SERVICE_ROLE_KEY = Read-Host "Service role key" -AsSecureString | ConvertFrom-SecureString -AsPlainText
$env:APEX_BACKUP_DIR           = "D:\ApexBackups"          # any path OUTSIDE this repo
$env:APEX_BACKUP_ZIP_PASSWORD  = Read-Host "Choose a backup encryption passphrase" -AsSecureString | ConvertFrom-SecureString -AsPlainText
```

Where to find each value — Supabase Dashboard:
- **Access token:** Account → Access Tokens → generate new
- **DB password:** Project Settings → Database (reset if forgotten)
- **Service role key:** Project Settings → API → `service_role` key
- **Backup dir / zip passphrase:** your own choice; pick a passphrase you will retain securely (e.g. a password manager)

## 3. Run in this exact order

```powershell
cd docs\mob03b\scripts
.\gate2-00-prereq-check.ps1
.\gate2-01-backup-production.ps1
.\gate2-02-restore-and-verify.ps1
.\gate2-03-v186-rollback-rehearsal.ps1
```

| Step | What it does | Expected pass signal | Est. duration |
|---|---|---|---|
| `gate2-00-prereq-check.ps1` | Verifies tools, Docker daemon, env vars present | `All prerequisites satisfied` (green) | < 1 min |
| `gate2-01-backup-production.ps1` | Dumps production (roles/schema/data/history), downloads storage object bytes, checksums, encrypts | `=== Backup complete ===` and `[ok] auth.users row count matches` (green) | ~5–20 min (first Docker image pulls can add 5–15 min) |
| `gate2-02-restore-and-verify.ps1` | Decrypts backup, verifies checksums, restores into a disposable local stack, verifies row counts | `=== Restore rehearsal PASSED ===` (green) | ~5–15 min |
| `gate2-03-v186-rollback-rehearsal.ps1` | Re-runs v186 forward+corrected-rollback against the restored stack | `=== v186 rollback rehearsal PASSED ===` (green) | ~2–5 min |

Total: roughly **15–40 minutes**, mostly driven by first-time Docker image downloads and production data volume.

**If any step throws instead of printing its green PASSED/complete line, stop and report the exact error — do not re-run with modified checks or proceed to the next step.** Also read any `[WARNING]` lines even on an overall pass (e.g. a storage-object-count mismatch in step 2) before treating the run as fully clean.

## 4. Owner actions required before Gate 2 becomes unconditional GO

1. Complete sections 1–2 above (install tools, gather credentials, set env vars).
2. Run all four scripts in order and confirm every one prints its green pass banner.
3. Move the resulting encrypted `.7z` archive (in `$env:APEX_BACKUP_DIR`) to storage **other than this repo and other than Supabase Storage in this same project** (e.g. external drive, separate cloud storage).
4. Report back: pass/fail of each step, and the text of any `[WARNING]` lines.

No further action is needed from this session until that's done. Migration v186 is **not** to be applied to production, and PR #385 is **not** to be merged, until the owner reviews the results of a real production run and separately authorizes that step.
