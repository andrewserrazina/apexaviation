# SEO06: Elgin sitemap consistency

2026-12-11. Narrow fix on its own branch from `main` (`12364c8`). Not merged.

## Change

`site/sitemap.xml`: removed the single `<url>` block for `https://apexaviationtx.com/flight-training-elgin`, 6 lines. Nothing else in the file changed: 61 → 60 URLs, all other entries and `lastmod` values byte-identical.

## Kept as is

- `site/flight-training-elgin.html` keeps `<meta name="robots" content="noindex, follow">` and its self-canonical. The page itself isn't modified.
- The content-rewrite requirement and the "Lifting Elgin's noindex" steps in `docs/CITY_PAGES_CONTENT_FOLLOWUP.md`.
- **SEO03 measurement cohort**: all six pages (`docs/seo/seo03-measurement-plan-2026-12-10.md`) keep their sitemap entries, content and tracking unchanged. Elgin isn't in the cohort.
- Internal links to Elgin (SEO04 contextual links, `service-areas.html`): unchanged.

## Why

The page has been intentionally noindexed since `7570c47` (2026-11-30, thin content). SEO02 (`0b6df90`, #370) added it to the sitemap, which contradicts the noindex. It also failed `portal/test/cityPagesSeoConsolidation.test.js` → "lists no noindexed city page" on every `main` build since #370 (`lint-test-build` red).

## Validation

- Sitemap parses as XML: 60 `<url>` entries, 60 unique `<loc>`s.
- Every `<loc>` maps to an existing `site/` page. None of those pages carries `noindex`, and every canonical matches its `<loc>`.
- Portal suite (`portal/`, Node 26, `npm ci` then `lint`, `test` and `build`): lint 0 errors (17 pre-existing warnings); **52/52 test files, 1,590/1,590 tests pass** (including "lists no noindexed city page"); build succeeds.

## Rollback

Revert the commit. That restores the contradictory entry and the failing test; it has no other effect.
