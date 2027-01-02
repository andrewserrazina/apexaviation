## Summary

LAB003 Carburetion, Explore mode, as an **unreleased review candidate**. Draft: do not merge.

Why: gives the owner and a CFI something concrete to review before any release decision.

## Files changed

- New under `premium/systems-lab/`: `carburetion.html`, `carburetion.css`, `carburetion-app.js`, `lib/carb-sim.js`,
  `lib/carb-diagram.js`, `lib/carb3d.js`, `content/carburetion.json`, `content/candidates.json`
- New tests: `test/systems-lab/carburetion-sim.test.mjs`, `test/systems-lab/carburetion-candidate.test.mjs`
- Changed test: `test/systems-lab/release-package.test.mjs` (a release guard, see below)
- `docs/systems-lab-v0.2/LAB003_REVIEW_CANDIDATE.md`, `review-artifacts/sl003/`

No migration, entitlement, packager, route or `labs.json` change.

**Please look at the guard change:** the raw-site owner-exception comparison now skips candidate files, after asserting
that none of them exists under `site/`.

## Testing performed

`finish.ps1` runs these before it commits, and stops on any failure:

- `npm run build`
- `node --test "test/systems-lab/*.test.mjs"`
- `node review-artifacts/sl003/render.mjs`

## Known limitations

- Not checked against the text of FAA-H-8083-25C ch. 7. Not instructor-reviewed.
- Model is not APOS-owned or parity-tested.
- No browser end-to-end test, device check or screenshots.

## Screenshots

None. `review-artifacts/sl003/` has generated SVG drawings, and `serve.mjs` opens the page locally.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
