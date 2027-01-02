## Summary

LAB003 Carburetion as an **unreleased review candidate**: Explore, Learn, Check and Diagnose. Draft: do not merge.

Why: gives the owner and a CFI something concrete to review before any release decision.

Latest changes (readability for review):

- 3-D view: navy background, distinct materials, cast housing, flanges, fasteners, fittings and moving linkages,
  outlined cut faces, directional flow markers, on-model labels and a Reset view button. Still a representative model,
  not any particular carburetor.
- Diagram: pins no longer cover the parts they name; the selected part and any ice are named on the drawing.
- Selection and gestures: visible drag, zoom and select guidance; the selected part is shown and announced.
- Phones: the drawing and key readings stay in view, controls are packed tighter and all mode tabs are visible.
- Claim-level source register and a blank CFI acceptance packet.

The simulation and the lesson, question and scenario content are unchanged.

## Files changed

- `premium/systems-lab/`: `carburetion.html`, `carburetion.css`, `carburetion-app.js`, `lib/`, `content/`
- `test/systems-lab/`: two carburetion test files and `e2e/carburetion*.mjs`
- `docs/systems-lab-v0.2/`: `LAB003_REVIEW_CANDIDATE.md`, `LAB003_SOURCE_REGISTER.md`, `LAB003_CFI_ACCEPTANCE.md`
- `review-artifacts/sl003/`

No migration, entitlement, packager, route or `labs.json` change. No new dependency. No paid service or OpenRouter.

**Please look at this guard change (from the first commit):** in `release-package.test.mjs` the raw-site
owner-exception comparison skips candidate files, after asserting that none of them exists under `site/`.

## Testing performed

`review-artifacts/sl003/finish.ps1` runs these before it commits, and stops on any failure:

- the two carburetion test files, then all of `test/systems-lab/*.test.mjs`
- `npm run build`, then a check that no candidate file is in `dist/`
- `test/systems-lab/e2e/carburetion.e2e.mjs` and `carburetion.record.mjs` in Chrome

The repository has no lint script.

## Screenshots

`review-artifacts/sl003/browser/`: screenshots, `contact-sheet.png` and `interaction.mp4` (or `.webm`), one continuous
recording. All are rewritten by the same script run.

## Open gates

- **CFI review: pending.** See the acceptance packet.
- **Source check: pending.** The register's author could not fetch FAA text; claims were compared with the extracts
  added in `11108cde` (`review-artifacts/sl003/source-cache/`, about 20 MB of FAA PDFs and text), whose authenticity
  was not independently confirmed. Consider dropping that folder before this is merged.
- **Owner visual acceptance and release: pending.**
- No physical-device check. All rates and thresholds are teaching choices, not data.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
