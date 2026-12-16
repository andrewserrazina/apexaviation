# Gate 2 backup/restore scripts — owner runbook

These four PowerShell scripts implement the manual production backup, local
restore rehearsal, and v186 rollback rehearsal designed in Gate 1B and
verified empirically against a local stand-in environment in Gate 2. **None
of them have been run against production** — that requires credentials and
network access this sandbox does not have. Run them from the owner's own
Windows machine, in the exact order below.

None of these files contain, or ever will contain, a password, access
token, service-role key, connection string with embedded credentials, or
production data. They read credentials only from environment variables you
set yourself in your own PowerShell session, and the resulting backups are
written outside this repository. Do not commit backup output, and do not
paste any secret into a Claude conversation — set it as an environment
variable locally instead.

## 1. Tooling to install first

| Tool | Why | How |
|---|---|---|
| **PowerShell 7+** (`pwsh`) | These scripts target 7+; most will also run on Windows PowerShell 5.1, but 7+ is recommended | `winget install Microsoft.PowerShell` |
| **Docker Desktop for Windows** (WSL2 backend) | `supabase db dump` itself runs `pg_dump` inside a transient Docker container — you do not need a native Postgres/psql install. The restore rehearsal also runs a local Postgres 17 stack in Docker. | `winget install Docker.DockerDesktop`, then start it and wait for it to report "Engine running" |
| **Supabase CLI** | Drives the backup, local stack, and migration diff | `winget install Supabase.CLI` (or `scoop install supabase`) — confirm with `supabase --version` (3.x) |
| **7-Zip** | Encrypts backup files at rest with AES-256 before they leave this machine | `winget install 7zip.7zip` — confirm `7z` is on PATH (`7z` in a new terminal should print its banner) |

You do **not** need to install `psql` natively — the scripts pull the small
`postgres:17-alpine` image once and run one-off `psql` commands through
`docker run`, which works identically on Windows.

## 2. Credentials to gather first

Get each of these from the Supabase dashboard for the **ApexAdvantage**
project (`wqzfhcjsfzwrimvsudxy`) — never paste any of them into a Claude
conversation. Set them as environment variables in the PowerShell session
you will run these scripts from (they do not need to be permanent machine
variables — session-scoped `$env:` is enough and is safer, since it clears
when you close the window).

| Variable | Where to get it | Used for |
|---|---|---|
| `SUPABASE_ACCESS_TOKEN` | Dashboard → your account menu → **Access Tokens** → Generate new token | `supabase link` / `supabase db diff --linked` (auth/storage customization diff) |
| `SUPABASE_DB_PASSWORD` | Dashboard → Project Settings → **Database** → Database password (reset it there if you don't have it recorded — resetting is safe and does not affect existing connections using the old password until they reconnect) | Building the `pg_dump` connection string |
| `SUPABASE_SERVICE_ROLE_KEY` | Dashboard → Project Settings → **API** → `service_role` secret key | Downloading actual storage object **bytes** (never captured by `pg_dump` — see note below) |
| `APEX_BACKUP_DIR` | A path **outside this repository**, e.g. `$HOME\apex-backups` | Where every script reads/writes backup files |
| `APEX_BACKUP_ZIP_PASSWORD` | A passphrase you choose and store in your own password manager — **not** in this repo, not in chat | Encrypting the backup archive with 7-Zip AES-256 |

Example of setting these for one session (run this yourself in your own
terminal — do not send Claude the real values):

```powershell
$env:SUPABASE_ACCESS_TOKEN = Read-Host -AsSecureString "Access token" | ConvertFrom-SecureString -AsPlainText
$env:SUPABASE_DB_PASSWORD  = Read-Host -AsSecureString "DB password"   | ConvertFrom-SecureString -AsPlainText
$env:SUPABASE_SERVICE_ROLE_KEY = Read-Host -AsSecureString "service_role key" | ConvertFrom-SecureString -AsPlainText
$env:APEX_BACKUP_DIR = "$HOME\apex-backups"
$env:APEX_BACKUP_ZIP_PASSWORD = Read-Host -AsSecureString "Backup encryption passphrase" | ConvertFrom-SecureString -AsPlainText
```

`Read-Host -AsSecureString` keeps the value off your screen and off your
shell history.

## 3. Run order

```powershell
cd docs\mob03b\scripts
.\gate2-00-prereq-check.ps1          # verifies tooling + env vars, touches nothing else
.\gate2-01-backup-production.ps1     # the real production backup (read-only against production)
.\gate2-02-restore-and-verify.ps1    # local Docker restore + integrity checks (never touches production)
.\gate2-03-v186-rollback-rehearsal.ps1   # optional: re-run the v186 forward+rollback rehearsal locally
```

Each script fails fast with a clear message naming the missing tool or
variable rather than guessing. Each is independently re-runnable.

## 4. What "backup coverage" actually means here (read before you trust any backup)

Empirically confirmed in Gate 2 against a local stand-in Supabase CLI
(same major version, 3.6.0) — not yet re-confirmed against production,
since that needs the credentials above:

- **`supabase db dump` (schema-only)** explicitly **excludes** the `auth`
  and `storage` schemas' DDL by design (Supabase's CLI comment: "omit
  internal schemas as they are maintained by platform"). This is correct
  and expected — those schemas are recreated automatically by Supabase's
  own GoTrue/Storage services when you provision a fresh project or local
  stack, so their DDL does not need to travel in your backup.
- **`supabase db dump --data-only`** does **not** exclude `auth` or
  `storage` — their row data (including `auth.users`, `auth.identities`,
  `auth.sessions`, `storage.objects`, `storage.buckets`) **is** captured by
  the plain data dump. `gate2-01-backup-production.ps1` verifies this by
  counting `INSERT INTO "auth"."users"` lines in the output and comparing
  that count to a live `select count(*) from auth.users` — if they ever
  disagree, the script stops and tells you to treat the backup as
  incomplete rather than silently trusting it.
- **Neither dump captures the actual bytes of files in Storage buckets** —
  `storage.objects` rows are only metadata (path, size, mime type). The
  real file contents live outside Postgres entirely. `gate2-01-backup-production.ps1`
  downloads the real object bytes separately via the Storage HTTP API using
  `SUPABASE_SERVICE_ROLE_KEY`, and the restore/verify script checks that the
  number of downloaded files matches the number of `storage.objects` rows
  in the data dump.
- Migration history (`supabase_migrations.schema_migrations`) is excluded
  from both the schema and data dumps by default and is captured with its
  own explicit dump command — the scripts do this automatically.

## 5. Known limitation this session could not close

This Claude session has no network path to production and no production
credentials, so **none of these scripts have actually been executed
against the real `ApexAdvantage` project** — only against a local
stand-in. The owner must run `gate2-01-backup-production.ps1` for real, at
least once, before Gate 2's recommendation can be upgraded from
CONDITIONAL GO to GO. See the Gate 2 report for the full writeup.
