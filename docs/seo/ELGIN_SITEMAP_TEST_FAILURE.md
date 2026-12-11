# Existing CI failure: Elgin city page is in the sitemap but noindexed

> **Update 2026-12-11:** the recommended fix is prepared as **SEO06, draft PR #376** (`claude/seo06-elgin-sitemap-consistency`). It removes only the Elgin sitemap entry and keeps the noindex. Portal suite: 1,590/1,590 tests pass. Not merged.

Documented 2026-12-11 during LAB002-R4. **Nothing was changed.** The noindex policy stays as intended. This note only records the failure, so it isn't mistaken for a Systems Lab regression.

## Symptom

GitHub Actions `portal-ci.yml` → job `lint-test-build` fails with one test:

```
FAIL test/cityPagesSeoConsolidation.test.js > sitemap.xml: entries for touched city pages resolve to real files > lists no noindexed city page
AssertionError: expected [ 'flight-training-elgin' ] to deeply equal []
Test Files  1 failed | 51 passed (52)
```

| Commit | `lint-test-build` |
|---|---|
| `7a078d9` (main, #368, before SEO02) | success |
| `0b6df90` (SEO02 commit, #370) | **failure** |
| `707d821`, `2273b59`, `08a8859` (main after #370, #372, #373) | **failure** (same test) |
| `bc73ebf` (#362 reconciled with main) | **failure** (same test, nothing else) |

## Cause

Two intended decisions contradict each other:

1. **Noindex, intended.** `7570c47` (2026-11-30, "Noindex thin Elgin page; brief for unique city-page content") set `<meta name="robots" content="noindex, follow">` on `site/flight-training-elgin.html`. `docs/CITY_PAGES_CONTENT_FOLLOWUP.md` records it as temporary: the page has 338 words, 64 % shared with Georgetown. Under "Lifting Elgin's noindex", step 3 says to **re-add** the URL to `sitemap.xml` only when the noindex is lifted.
2. **Sitemap entry added early.** SEO02 (`0b6df90`, merged in #370 on 2026-12-10) added `https://apexaviationtx.com/flight-training-elgin` to `site/sitemap.xml` (now line 214) as a "confirmed technical fix", because the page was live and linked from `service-areas.html`.

The test enforces the policy in (1). Listing a noindexed URL in a sitemap sends search engines contradictory signals.

## Recommended fix (owner / SEO owner decision; not applied)

**Remove the Elgin `<url>` entry from `site/sitemap.xml`.** Keep the noindex. This matches the documented lifting procedure, and the test then passes. Re-add the entry together with lifting the noindex, once the Elgin rewrite in `CITY_PAGES_CONTENT_FOLLOWUP.md` is done.

Don't "fix" it by removing the noindex or weakening the test: either would change the intended indexing policy.

The fix belongs on its own small branch from `main` (the SEO area), not in the Systems Lab PRs. It's independent of #362, #374 and #375.

## Effect on releases

- It's not caused by #362, #374 or OPS01 #375, and none of them touch `sitemap.xml` or city pages.
- It doesn't block those merges on its own merits, but `lint-test-build` stays red on `main` and every PR until the sitemap entry is resolved.
