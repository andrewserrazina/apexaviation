## Summary

LAB003 Carburetion as an **unreleased review candidate**: Explore, Learn, Check and Diagnose. Draft: do not merge.

Why: gives the owner and a CFI something concrete to review before any release decision.

Phase 2 changes:

- Carburetor heat no longer implies recovery. Melting depends on the exhaust heat available, heavy ice stops the
  engine, and a stopped engine stays stopped.
- Mixture wording describes the model and defers technique to the POH/AFM.
- Readings are labelled unitless qualitative indices. The float and needle move as one rigid linkage.
- Learn (8 steps), Check (7 questions) and Diagnose (4 scenarios) use the existing Systems Lab components.
- Redrawn SVG cutaway and procedural 3-D model.

## Files changed

- `premium/systems-lab/`: `carburetion.html`, `carburetion.css`, `carburetion-app.js`, `lib/carb-sim.js`,
  `lib/carb-diagram.js`, `lib/carb3d.js`, `content/carburetion.json`, `content/carburetion-lesson.json` (new),
  `content/carburetion-diagnose.json` (new), `content/candidates.json`
- `test/systems-lab/carburetion-sim.test.mjs`, `carburetion-candidate.test.mjs`, `e2e/carburetion.e2e.mjs` (new)
- `docs/systems-lab-v0.2/LAB003_REVIEW_CANDIDATE.md`, `review-artifacts/sl003/`

No migration, entitlement, packager, route or `labs.json` change. No new dependency.

**Please look at this guard change (from the first commit):** in `release-package.test.mjs` the raw-site
owner-exception comparison skips candidate files, after asserting that none of them exists under `site/`.

## Testing performed

`review-artifacts/sl003/finish.ps1` runs these before it commits, and stops on any failure:

- `npm run build`
- `node --test "test/systems-lab/*.test.mjs"`
- `node review-artifacts/sl003/render.mjs`
- `node test/systems-lab/e2e/carburetion.e2e.mjs` only when playwright-core and Chrome paths are given

The repository has no lint script.

## Known limitations

- Not checked against the text of FAA-H-8083-25C ch. 7. Not instructor-reviewed.
- All rates and thresholds are teaching choices, not data. The model is not APOS-owned or parity-tested.
- No physical-device check.

## Screenshots

If the browser checks were run, they are in `review-artifacts/sl003/screens/`. If that folder is absent, there are
none. The numbered `.svg` files are drawings generated from the model, not screenshots of the running page.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
