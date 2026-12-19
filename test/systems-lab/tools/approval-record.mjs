// Validates an SL-001-style release approval record (docs/systems-lab-v0.2/SL001_APPROVAL_RECORD.json).
// Returns a list of problems; an empty list means the record may authorize a release.
//
// Owner release exceptions: the owner may accept a release with a gate that is NOT met, but only for gates listed
// in EXCEPTION_ELIGIBLE: physical-device/accessibility evidence, and the live production draft-file exclusion (an
// infrastructure condition; the packaged artifact's exclusion stays enforced by release-package.test.mjs).
// Instructor review, grading, sources, offline persistence and the package/rollback gate can never be excepted.
// An exception never counts as a pass: every required item must be classified as 'verified', 'owner_reported',
// 'unverified' or 'not_met'; every unverified or not-met item must be listed; results must stay null; and the owner
// sign-off must name each excepted gate.

export const EXCEPTION_ELIGIBLE = new Set(['physical_device_accessibility', 'production_draft_exclusion']);
export const APPROVED_DECISIONS = new Set(['approve', 'approve_with_owner_exception']);
const DATE = /^\d{4}-\d\d-\d\d$/;
const COVERAGE = new Set(['verified', 'owner_reported', 'unverified', 'not_met']);
const nonEmpty = (a) => Array.isArray(a) && a.length > 0 && a.every((x) => typeof x === 'string' && x.trim());

export function approvalProblems(record, contentDigest) {
  const p = [];
  if (!APPROVED_DECISIONS.has(record.decision)) return [`decision is ${record.decision}`];
  if (contentDigest !== record.content.content_sha256) p.push('content changed after approval');
  const so = record.owner_signoff || {};
  if (so.decision !== 'approve' || !DATE.test(so.date || '')) p.push('owner sign-off missing');
  if (so.content_sha256 !== record.content.content_sha256) p.push('owner sign-off names different content');

  const excepted = [];
  for (const [name, g] of Object.entries(record.gates)) {
    if (g.status === 'done') continue;
    if (g.status !== 'owner_exception') { p.push(`gate ${name} is ${g.status}`); continue; }
    if (!EXCEPTION_ELIGIBLE.has(name)) { p.push(`gate ${name} cannot be excepted`); continue; }
    excepted.push(name);
    const e = g.exception || {};
    if (e.approved_by?.role !== 'owner' || !e.approved_by?.name) p.push(`${name}: exception not approved by the owner`);
    if (!DATE.test(e.date || '') || e.date !== so.date) p.push(`${name}: exception date must equal the sign-off date`);
    if (!/PR #\d+ .*comment/.test(e.source || '')) p.push(`${name}: exception source must cite the owner's PR comment`);
    if (g.results !== null) p.push(`${name}: an excepted gate must not carry test results`);
    const cov = e.coverage || {};
    for (const item of g.required || []) {
      if (!COVERAGE.has(cov[item])) p.push(`${name}: required item "${item}" not classified`);
      for (const k of ['unverified', 'not_met']) if (cov[item] === k && !(e[k] || []).includes(item)) p.push(`${name}: "${item}" missing from ${k}`);
    }
    if (!(g.required || []).some((item) => ['unverified', 'not_met'].includes(cov[item]))) p.push(`${name}: an exception with nothing unverified or unmet should be 'done'`);
    for (const k of ['residual_risk', 'mitigation', 'post_release_verification']) if (!nonEmpty(e[k])) p.push(`${name}: exception.${k} missing`);
    if (!nonEmpty(e.unverified) && !nonEmpty(e.not_met)) p.push(`${name}: exception must list what is unverified or not met`);
    if (!e.rollback) p.push(`${name}: exception.rollback missing`);
    if (!/not .*pass/i.test(e.not_a_pass || '')) p.push(`${name}: exception must state it is not a pass`);
  }
  const accepted = [...(so.exceptions_accepted || [])].sort();
  if (JSON.stringify(accepted) !== JSON.stringify([...excepted].sort())) p.push('owner sign-off must name exactly the excepted gates');
  if ((record.decision === 'approve_with_owner_exception') !== excepted.length > 0) p.push('decision does not match the exceptions recorded');

  const tr = record.gates.technical_instructor_review || {};
  if (!(tr.reviewer && tr.credentials && DATE.test(tr.date || '') && Object.values(tr.scenarios || {}).length
    && Object.values(tr.scenarios).every((v) => v === 'approve'))) p.push('instructor review incomplete');
  const dev = record.gates.physical_device_accessibility || {};
  if (dev.status === 'done' && !(dev.results && dev.tester)) p.push('device results missing');
  return p;
}
