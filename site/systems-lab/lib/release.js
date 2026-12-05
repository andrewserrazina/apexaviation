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

export function isPreviewHost(hostname) {
  return hostname === 'localhost' || hostname === '127.0.0.1' || /\.pages\.dev$/.test(hostname);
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
