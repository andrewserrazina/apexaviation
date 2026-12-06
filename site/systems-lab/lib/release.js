// Release gating for Systems Lab labs and learning modes (content/labs.json).
//
// Lab status:  released  = instructor-approved and release-authorized: linked from production navigation
//              candidate = deployed at its URL but unlisted; linked only on preview hosts
//              planned   = shown as "in development", never linked
// Mode status: released | candidate = visible wherever the lab page itself is reachable
//              draft     = new, not instructor-reviewed: visible only on preview hosts
//
// This is navigation gating, not access control: every file under site/ is static and public
// (docs/SYSTEMS_LAB.md). It keeps unreviewed content out of production navigation.

// A Cloudflare Pages branch or deployment preview: <branch-or-hash>.<project>.pages.dev. The bare production alias
// <project>.pages.dev serves the production build and is not a preview.
export function isBranchPreviewHost(hostname) {
  return /^[a-z0-9-]+\.[a-z0-9-]+\.pages\.dev$/.test(hostname);
}

export function isPreviewHost(hostname) {
  return hostname === 'localhost' || hostname === '127.0.0.1' || isBranchPreviewHost(hostname);
}

// Review mode for owner and instructor review on a branch preview (including physical devices): no sign-in and no
// writes to any database. Opened with ?review on a branch preview host and remembered for the browser tab. Never
// available on production hosts or the production alias.
export const REVIEW_FLAG = 'apex-systems-lab-review';
export function reviewModeFor(hostname, search, stored) {
  if (!isBranchPreviewHost(hostname)) return false;
  return new URLSearchParams(search).has('review') || stored === '1';
}

export function labIsLinked(lab, { preview }) {
  if (lab.status === 'released') return true;
  if (lab.status === 'candidate') return !!preview;
  return false;
}

export function modeIsVisible(mode, { preview }) {
  if (!mode) return false;
  if (mode.status === 'released' || mode.status === 'candidate') return true;
  if (mode.status === 'draft') return !!preview;
  return false;
}

export function visibleModes(lab, ctx) {
  return Object.entries(lab.modes || {}).filter(([, m]) => modeIsVisible(m, ctx)).map(([k]) => k);
}

export function currentContext() {
  const preview = typeof location !== 'undefined' && isPreviewHost(location.hostname);
  return { preview };
}
