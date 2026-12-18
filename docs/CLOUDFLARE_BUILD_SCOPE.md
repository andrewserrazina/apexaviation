# Cloudflare build scope: `apexaviationgroup` Workers project

Date: 2026-11-30. Trigger: PR #355 (student portal weak areas) got a failing "Workers Builds: apexaviationgroup"
status although it does not touch that project. **Nothing below has been applied.** The settings live in the
Cloudflare dashboard; changing them needs owner approval.

## 1. What `apexaviationgroup` builds (repository paths)

| Evidence | Finding |
|---|---|
| Live `https://apexaviationgroup.com/` vs `group/index.html` | Byte-identical (38,323 bytes, LF-normalised) |
| `/images/apexwhite.png`, `/favicon.svg` | 200: served from `group/images/`, `group/favicon.svg` |
| `/portal.html`, `/systems-lab/pitot-static`, `/group/index.html` | 404: `site/` and the repo root are not served; `group/` is the asset root |
| Repo search | No `wrangler.toml/json/jsonc`, `package.json`, `_worker.js` or build script for this project; no other file references it |

**Conclusion:** the project's only repository input is `group/` (5 tracked files). Its build/deploy command and any
Wrangler settings are configured in the Cloudflare dashboard, not in git. *To confirm in the dashboard:*
Settings → Build → build command, deploy command, root directory.

## 2. Current trigger behaviour

Every push to every branch builds it (default watch paths: include `*`, exclude nothing; preview builds enabled).
Its status appeared on all 15 most recent PRs, including portal-only PRs #347, #348, #350. Before #355 all
15 passed; #355 (9e820cc) is the only failure. #355 changes only `site/portal-*`, `portal/test/` and `docs/`,
none of which the project reads, so the failure is unrelated to the change. Its cause is only in the Cloudflare
build log (build `117470f0-…`); GitHub cannot re-run it (the check belongs to Cloudflare's app).

## 3. Branch protection

`main` has **no branch protection and no rulesets** (GitHub API: "Branch not protected"; required status checks:
none). No check is required, so the Workers status does not block merging; equally, `lint-test-build` and the
Pages previews are not *required* either; they are only enforced by review discipline. (Recommendation outside
this change: make `lint-test-build` required on `main`.)

## 4. Cloudflare support for path-based triggers

Workers Builds supports **build watch paths** (Settings → Build → Build watch paths; API `path_includes` /
`path_excludes`). Excludes are evaluated first, then includes; a build runs if any changed path matches an include,
otherwise it is skipped. `*` may be used alone or at the start/end of a rule; exact file paths are allowed.
Matching is bypassed and a build always runs when a push has **0 changed files** or **3,000+ files / 20+
commits**. The docs do not state whether rules are relative to the repo root or the root directory, whether they
apply to preview builds as well as production, or what status a skipped build reports to GitHub; verify after
applying (§6).

## 5. Proposed configuration (for approval)

Project `apexaviationgroup` → Settings → Build → Build watch paths:

```
Include:  group/*
          wrangler.toml
          wrangler.json
          wrangler.jsonc
          group/wrangler.toml
          group/wrangler.json
          group/wrangler.jsonc
Exclude:  (none)
```

- `group/*` covers the site's source and assets (trailing `*` matches nested folders).
- The Wrangler entries keep builds for deployment-configuration changes if that config is ever moved into git;
  they match nothing today. If a `package.json` is added for this project later, add its path too.
- Excludes are not needed: anything outside the includes is already skipped. `site/`, `portal/`, `docs/`, `test/`,
  `mobile*/`, `supabase/` stop triggering it.
- **No change** to: production branch, deploy command, preview builds toggle, custom domain, the Pages projects
  `apexaviation` / `apexadvantage`, or the GitHub Actions `portal-ci.yml` (`lint-test-build`).

## 6. Rollout and verification

1. Owner applies §5 in the dashboard (settings apply from the next build).
2. Push a docs-only commit to a throwaway branch: expect no Workers build (note what status, if any, GitHub shows).
3. Push a trivial `group/` change on a branch: expect a preview build. Do not merge it.
4. Confirm production still deploys on the next real `group/` change merged to `main`.
5. Rollback: set includes back to `*`.

## 7. Implications for future PRs

- Student portal, Systems Lab, mobile, Supabase and docs PRs no longer get an `apexaviationgroup` status (or get a
  skipped one), so a red Workers check on such a PR disappears rather than needing explanation.
- PRs that change `group/` still get the Workers preview build; the Group site's own checks are unchanged.
- Large merges (20+ commits or 3,000+ files) and empty pushes still build regardless.
- If the Group site ever starts reading shared files from outside `group/` (shared CSS, images under `site/`),
  those paths must be added to the includes, or the site would stop rebuilding when they change.
- `lint-test-build` and the Pages previews keep running exactly as today.
