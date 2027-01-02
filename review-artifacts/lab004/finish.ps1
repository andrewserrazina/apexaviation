# Finishes the LAB004 candidate: tests, build, E2E evidence, then commit, push and one draft PR.
# Stops at the first failure, so nothing is committed unless everything passes.
#
#   powershell -ExecutionPolicy Bypass -File review-artifacts\lab004\finish.ps1 [-PlaywrightCore <folder>] [-Chrome <chrome.exe>]
#
# Without -PlaywrightCore it installs playwright-core into a temp folder. -NoPush stops after verification.
# Note: pushing the branch makes Cloudflare build a branch preview, which carries the candidate files.
param([string]$PlaywrightCore = '', [string]$Chrome = '', [switch]$NoPush)
$ErrorActionPreference = 'Stop'
Set-Location (Resolve-Path (Join-Path $PSScriptRoot '..\..'))
function Invoke-Step([string]$Name, [scriptblock]$Body) {
  Write-Host "== $Name"
  & $Body
  if ($LASTEXITCODE -ne 0) { throw "$Name failed (exit $LASTEXITCODE). Nothing was committed or pushed." }
}

$branch = (git branch --show-current)
if ($branch -ne 'feature/systems-lab-004-ignition') { throw "Unexpected branch: $branch" }

if (-not $PlaywrightCore) {
  $scratch = Join-Path $env:TEMP ('lab004-pw-' + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $scratch | Out-Null
  Invoke-Step 'Install playwright-core' { npm install --prefix $scratch --no-audit --no-fund --ignore-scripts playwright-core }
  $PlaywrightCore = Join-Path $scratch 'node_modules\playwright-core'
}
Invoke-Step 'Install recording codec' { node (Join-Path $PlaywrightCore 'cli.js') install ffmpeg }

$evidence = 'docs/systems-lab-v0.2/screenshots/lab004'
New-Item -ItemType Directory -Force -Path $evidence | Out-Null
Invoke-Step 'Focused LAB004 tests' { node --test test/systems-lab/ignition-sim.test.mjs test/systems-lab/ignition-content.test.mjs }
Invoke-Step 'Production build' { npm run build }
Invoke-Step 'Full Systems Lab tests' { node --test "test/systems-lab/*.test.mjs" }
$e2eArgs = @('test/systems-lab/e2e/ignition.e2e.mjs', $evidence, $PlaywrightCore)
if ($Chrome) { $e2eArgs += $Chrome }
Invoke-Step 'LAB004 browser E2E' { node @e2eArgs }

# Released labs, LAB003, registry, site, migrations and the packager must be untouched.
$touched = git status --porcelain --untracked-files=all -- site portal supabase scripts premium/systems-lab/content/labs.json premium/systems-lab/lib/lesson.js premium/systems-lab/lib/diagnose.js premium/systems-lab/lib/shell.js
if ($touched) { throw "Unexpected changes outside LAB004 scope:`n$($touched -join "`n")" }

if ($NoPush) { Write-Host 'Verified. Stopping before commit (-NoPush).'; exit 0 }

$files = @(
  'premium/systems-lab/ignition.html', 'premium/systems-lab/ignition-app.js', 'premium/systems-lab/ignition.css',
  'premium/systems-lab/lib/ignition-sim.js', 'premium/systems-lab/lib/ignition-diagram.js',
  'premium/systems-lab/content/ignition-lesson.json', 'premium/systems-lab/content/ignition-diagnose.json',
  'premium/systems-lab/content/ignition-claims.json',
  'test/systems-lab/ignition-sim.test.mjs', 'test/systems-lab/ignition-content.test.mjs',
  'test/systems-lab/release-package.test.mjs', 'test/systems-lab/e2e/ignition.e2e.mjs',
  'docs/systems-lab-v0.2/LAB004_CANDIDATE_REPORT.md', $evidence
)
Invoke-Step 'Stage LAB004 files' { git add -- $files }
Invoke-Step 'Commit' {
  git commit -m 'Add LAB004 Ignition and Magnetos as an unreleased candidate for CFI review' -m 'Preview-only; not in the registry or production package.' -m 'Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>'
}
$head = (git rev-parse HEAD)
Invoke-Step 'Push' { git push -u origin $branch }

$body = Join-Path $env:TEMP 'lab004-pr-body.md'
$text = (Get-Content -Raw -Encoding utf8 'docs/systems-lab-v0.2/LAB004_CANDIDATE_REPORT.md') +
  "`n## Verification run by finish.ps1`n`nFocused tests, production build, full Systems Lab tests and LAB004 E2E passed before commit $head.`n" +
  "`n$([char]::ConvertFromUtf32(0x1F916)) Generated with [Claude Code](https://claude.com/claude-code)`n"
[IO.File]::WriteAllText($body, $text)
Invoke-Step 'Draft PR' {
  gh pr create --draft --base main --head $branch --title 'LAB004 Ignition and Magnetos (unreleased candidate)' --body-file $body
}
Write-Host "Done. Head: $head"
