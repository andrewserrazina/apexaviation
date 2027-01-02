# Systems Lab 003: Carburetion, review candidate

Status: **unreleased candidate.** Not instructor-reviewed. Not deployed. For exact head `6b9245f79ce890c3069e069c0e63d499dfb4c272`, focused tests, the full Systems Lab suite, build/packaging, and browser E2E were rerun locally on 2027-01-02. Browser E2E reports 41 checks passed and regenerated 20 screenshots plus a contact sheet under `review-artifacts/sl003/browser/`. The continuous browser recording is `review-artifacts/sl003/browser-phase4/interaction.mp4` (75.2 seconds, H.264, 1280x720).

Review documents: `LAB003_SOURCE_REGISTER.md` (claim by claim) and `LAB003_CFI_ACCEPTANCE.md` (blank, pending).

## What it is

A representative float-type carburetor (no particular model's geometry or specifications):

- **Explore:** exterior and cutaway, 3-D or diagram, ten selectable parts, throttle, mixture, altitude, carburetor
  heat and outside-air icing condition.
- **Learn:** 8 replayable steps. **Check:** 7 questions, self-check only. **Diagnose:** 4 scenarios whose observations
  are tested against the model.

| File (under `premium/systems-lab/`) | Role |
|---|---|
| `lib/carb-sim.js` | Deterministic fixed-tick model. No DOM, clock, randomness or text |
| `lib/carb-diagram.js` | SVG exterior and cutaway; also the fallback without WebGL |
| `lib/carb3d.js` | Procedural three.js model (exterior and sectioned) |
| `carburetion.html`, `carburetion.css`, `carburetion-app.js` | Page and wiring; uses `lib/lesson.js` and `lib/diagnose.js` |
| `content/carburetion.json` | Parts, readings, messages, sources, simplifications |
| `content/carburetion-lesson.json` | Learn and Check |
| `content/carburetion-diagnose.json` | Diagnose (`apex.systems-lab-diagnose/1`) |
| `content/candidates.json` | Candidate registry entry |

## Model behaviour a reviewer should judge

- Every reading is a unitless index shown as a word and a bar, never a measured value.
- Carburetor heat does not guarantee recovery. The heat available follows engine power with a lag, so at idle it may
  not keep up with new ice.
- Enough ice stops the engine. A stopped engine (ice or mixture cutoff) stays stopped; restarting is not modeled.
- Ice already formed stays when the air turns dry, until heat removes it.
- Ice times are greatly shortened: at the cruise setting in the "most likely" condition the model stops the engine in
  about half a minute.

## How it stays unreleased

- The registry entry is in `content/candidates.json`, not `labs.json`. The text of `labs.json` labs is pinned by the
  owner approval record, and the hub does not read the candidate file, so the hub is unchanged.
- No asset is in the packager allowlist, so the production artifact and the delivery bundle leave them all out. No
  change to the packager, Edge Function, service worker, entitlements or database.
- No loader page under `site/`, so there is no production route.
- The page saves no progress, sends no analytics and touches no readiness data.

## Review it

    node review-artifacts/sl003/serve.mjs     # http://127.0.0.1:4173/systems-lab/carburetion
    node review-artifacts/sl003/render.mjs    # writes the SVG drawings next to it
    node test/systems-lab/e2e/carburetion.e2e.mjs [outDir] [playwright-core dir] [chrome.exe]      # checks, screenshots
    node test/systems-lab/e2e/carburetion.record.mjs [outDir] [playwright-core dir] [chrome.exe]   # 60-90 s recording

The folder arguments may instead come from `PLAYWRIGHT_CORE` and `CHROME_PATH`; output defaults to
`review-artifacts/sl003/browser/`. Recording needs Playwright's ffmpeg (`node <playwright-core>/cli.js install ffmpeg`),
and a system ffmpeg to make an `.mp4`.

A branch preview built with `SYSTEMS_LAB_REVIEW_BUILD=1` also serves it at `/systems-lab/carburetion?review`.
Anyone with such a URL can read it. The GitHub repository is public, so pushed sources are readable too.

## Deviations and limits

- The preproduction plan expects an APOS-owned model with parity fixtures. This worktree has no APOS source, so the
  model lives here and has no external reference to be checked against.
- Source text: FAA-H-8083-25C Chapter 7, FAA-S-ACS-6C and AC 20-113 were independently retrieved and hashed; exact page mappings and applicability limits are in `LAB003_SOURCE_REGISTER.md`. CFI review remains pending.
- The thresholds and rates in `carb-sim.js` are invented teaching choices to show direction of change.
- Not modeled: idle circuit, accelerator pump, economizer, partial heat, restart, windmilling.
- The existing "planned" entry for Lab 003 in `labs.json` still names a specific carburetor model. It is unchanged.
- `test/systems-lab/release-package.test.mjs` changed: candidate files are listed as unreleased, and are kept out of
  the raw-site owner-exception comparison after asserting none of them is under `site/`.
- No physical-device check.

## Exact-head verification

- Baseline commit: `6b9245f79ce890c3069e069c0e63d499dfb4c272`.
- `npm run build`: passed; candidate assets remained excluded from the production artifact.
- Focused candidate/release tests: 45 passed, 0 failed.
- Full `node --test "test/systems-lab/*.test.mjs"`: 167 passed, 0 failed.
- Browser E2E: 41 checks passed; 20 desktop/mobile screenshots and a contact sheet regenerated.
- These are local verification results. They do not replace CI, physical-device verification, CFI review or owner release approval.

## Concise acceptance queue

1. **CFI decision required:** review the blank packet against the source register, representative-model limitations and training-aircraft POH/AFM.
2. **Owner visual decision required:** review the updated contact sheet and continuous browser recording.
3. **Release authorization required:** only after CFI and owner acceptance, promote the registry, verify protected packaging and All-Access entitlement path, then run member/unauthorized access, desktop/mobile, rollback and post-release smoke checks.

## Promotion (only after the gates, owner decision)

Move the entry into `labs.json` (new approval record needed), add the loader page under `site/systems-lab/`, add the
page to the packager's `PUBLIC_FILES`, add `carburetion` to `LAB_IDS` if progress is saved (`lib/progress.js` is
hash-pinned), then rebuild and deploy the delivery bundle.
