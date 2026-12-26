# APEX-MEM-020-R3 — Canonical URL Routing Decision

## Verified architecture

- `https://apexaviationtx.com` is served by the static `apexaviation` Pages project.
- The existing React portal is a separate Pages project, `apexadvantage`, whose direct route is `/membership`.
- The repository's `.github/workflows/portal-ci.yml` validates the portal but does not deploy it.
- The static site's `_redirects` file currently has no membership rule and retains the legacy `/portal` and 404 behavior.

## Why the 302 was removed

A 302 to `https://apexadvantage.pages.dev/membership` changes the browser origin and does not satisfy the approved branded URL.

Cloudflare Pages documentation confirms that `_redirects` proxying with status `200` supports only relative URLs on the same Pages site; it cannot proxy an external Pages project. Therefore this is not a safe solution:

```text
/membership https://apexadvantage.pages.dev/membership 200
```

A blind redirect or an iframe would also risk incorrect asset paths, React-router navigation, Supabase auth storage, login redirects, and checkout return URLs. The current PR deliberately does not ship either workaround.

## Options requiring owner/operator approval

### Option A — Cloudflare Worker path proxy (recommended for preserving both projects)

Create a narrowly scoped Worker route for `apexaviationtx.com/membership*` that proxies the existing `apexadvantage` portal deployment while preserving the branded URL. Before approval, the Worker must be designed and tested to:

- proxy the HTML, `/membership/*` assets, and SPA refreshes;
- preserve query strings and non-sensitive headers;
- avoid forwarding cookies or authorization headers to an unintended origin;
- preserve Supabase API calls and browser session behavior;
- handle `/membership/login` and checkout return paths consistently;
- leave all other marketing and `/portal` routes untouched.

This requires a new Cloudflare Worker/route and a scoped deployment permission. It is not implemented in this PR.

### Option B — Serve the portal app from the branded Pages deployment

Change the existing `apexaviation` Pages build to package the React portal under `/membership`, with an explicit Vite base path and React Router basename. This requires a combined build, portal environment variables in the static site's production project, and full regression testing of marketing routes, login, auth callbacks, and portal navigation. It risks coupling two previously separate applications and is not implemented in this PR.

### Option C — Accept a separate portal origin

Keep the existing 302 to `apexadvantage.pages.dev`. This is technically smallest but conflicts with the owner-approved canonical browser URL and is therefore not selected.

## Current status

- The unsafe external 302 was removed.
- No unsupported external proxy was added.
- The legacy portal and marketing routes remain unchanged.
- No production flags, deployments, Stripe settings, migrations, or billing state changed.
- `VITE_MEMBERSHIP_ALL_ACCESS_ENABLED=true` remains an operator-controlled setting for the existing `apexadvantage` portal build only.

## Required owner action

Approve either **Option A (Worker path proxy)** or **Option B (combined branded Pages build)** and authorize the corresponding Cloudflare infrastructure change. Until then, the correct release decision is **NO-GO for branded public publication**. The existing React membership page remains available for direct portal-host validation only.
