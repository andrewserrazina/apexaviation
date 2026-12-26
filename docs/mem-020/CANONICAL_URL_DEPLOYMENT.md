# APEX-MEM-020-R5 — Marketing Landing Page Architecture

## Verified architecture

- `https://apexaviationtx.com` is served by the existing static `apexaviation` Pages project.
- `site/membership.html` is the public marketing landing page and is published at the clean URL `/membership` by the existing Pages static-file routing.
- The React portal remains a separate application at `https://apexadvantage.pages.dev`; its authenticated membership route is `/membership`.
- The portal owns authentication, checkout, entitlements, and member resources. The marketing page contains no billing or entitlement logic.
- The repository's portal workflow validates the portal; the existing site workflow builds and deploys the static marketing site.

## Handoff behavior

The marketing CTA links directly to the portal's real production host:

```text
https://apexadvantage.pages.dev/membership?source=marketing_membership
```

This deliberately does not use an external 302, iframe, reverse proxy, or Cloudflare Worker. The browser origin changes only when the visitor enters the authenticated portal, avoiding unsupported cross-project Pages proxying and preserving the portal's own asset, Supabase-auth, and checkout-return behavior.

Unauthenticated visitors are sent by the portal to `/login?next=%2Fmembership`; the portal validates the internal return path and returns the visitor to `/membership` after sign-in. External or malformed return paths fall back to `/portal-select`.

## Page content and safety

The marketing page provides the approved `$19.99/month` recurring offer, automatic-renewal and cancellation disclosures, eligible released/member-approved resource language, and explicit exclusions for instructor-delivered services and unreleased or unapproved resources. It does not claim that unreleased ACS or other future features are currently included.

The frontend membership flag applies only to the portal build. Backend billing and commercial flags remain separate operator-controlled settings and are not changed by this page or PR.

## Deployment and verification

1. Run the normal root-site build (`npm run build`) and publish the resulting `dist/` artifact through the existing `apexaviation` Pages workflow.
2. Confirm `dist/membership.html` is present and that `/membership` resolves without a redirect.
3. Verify desktop/mobile layout, canonical/SEO metadata, accessibility landmarks, navigation, and CTA handoff.
4. Verify the portal host resolves `/membership`; keep the portal and backend flags disabled until separately authorized.
5. Roll back by restoring the previous static-site deployment artifact or Git commit. No database or Stripe rollback is involved.

No Worker, proxy route, additional hosting project, Stripe mutation, Supabase migration, or membership activation is part of this change.

## Current status

- The marketing page and portal return-path handoff are implemented in the existing applications.
- No production deployment, feature-flag change, Stripe setting, migration, or billing state change was performed by this work.
- The page is ready for the existing static-site deployment workflow; publication remains an operator-controlled deployment action.
