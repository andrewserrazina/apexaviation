# Systems Lab 003: Carburetion, Explore review candidate

Status: **unreleased candidate.** The session that wrote these files could not run code, so it ran no test, build or
page load. Check the pull request's CI for results. Not instructor-reviewed. Not deployed.

## What it is

A representative float-type carburetor, Explore mode only: exterior and cutaway, ten selectable parts, airflow, fuel
metering, float and needle, throttle, mixture, altitude, carburetor heat and qualitative icing. Learn, Check and
Diagnose are `planned` and have no content.

| File (under `premium/systems-lab/`) | Role |
|---|---|
| `lib/carb-sim.js` | Deterministic fixed-tick model. No DOM, clock, randomness or text |
| `lib/carb-diagram.js` | SVG exterior and cutaway; also the fallback without WebGL |
| `lib/carb3d.js` | Procedural three.js model (exterior and sectioned) |
| `carburetion.html`, `carburetion.css`, `carburetion-app.js` | Page and wiring |
| `content/carburetion.json` | Every student-facing word |
| `content/candidates.json` | Candidate registry entry |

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

A branch preview built with `SYSTEMS_LAB_REVIEW_BUILD=1` also serves it at `/systems-lab/carburetion?review`.
Anyone with such a URL can read it. The GitHub repository is public, so pushed sources are readable too.

## Deviations and limits

- The preproduction plan expects an APOS-owned model with parity fixtures. This worktree has no APOS source, so the
  model lives here and has no external reference to be checked against.
- Source text: statements are drafted from PHAK ch. 7 topics. The chapter could not be fetched, so no sentence has been
  checked against it. Icing temperature and humidity figures match `site/blog-carburetor-icing-warm-weather.html`.
- The thresholds and rates in `carb-sim.js` are invented teaching indices chosen to show direction of change.
- The existing "planned" entry for Lab 003 in `labs.json` still names a specific carburetor model. It is unchanged.
- `test/systems-lab/release-package.test.mjs` changed: candidate files are listed as unreleased, and are kept out of
  the raw-site owner-exception comparison after asserting none of them is under `site/`.
- No browser end-to-end test, no device check, no screenshots.

## Open gates

1. Tests and build pass.
2. Source text check against FAA-H-8083-25C ch. 7.
3. CFI technical review of wording, model behaviour and drawings.
4. Owner release decision.

## Promotion (only after the gates, owner decision)

Move the entry into `labs.json` (new approval record needed), add the loader page under `site/systems-lab/`, add the
page to the packager's `PUBLIC_FILES`, add `carburetion` to `LAB_IDS` if progress is saved (`lib/progress.js` is
hash-pinned), then rebuild and deploy the delivery bundle.
