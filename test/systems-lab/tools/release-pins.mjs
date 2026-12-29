// Which SHA-256 pins the SL-001 release test enforces. A superseding record replaces a historical pin only once it
// carries a complete owner sign-off naming the revised bytes; anything less leaves the historical pins in force.
// Code files only: changed instructional content (JSON) needs its own content re-review.

const DATE = /^\d{4}-\d\d-\d\d$/;

export function ownerApproved(candidate) {
  const so = candidate?.owner_signoff;
  return candidate?.status === 'owner_approved'
    && so?.decision === 'approve'
    && so.approver?.role === 'owner' && Boolean(so.approver.name)
    && Boolean(so.source)
    && DATE.test(so.date || '') && candidate.owner_release_approval === so.date
    && candidate.changed_assets.every((a) => so.revised_sha256?.[a.file] === a.revised_sha256);
}

export function releasePins(record, candidate) {
  if (!ownerApproved(candidate)) return record.assets;
  return record.assets.map((asset) => {
    const change = candidate.changed_assets.find((c) => c.file === asset.file && c.original_sha256 === asset.sha256);
    return change && !asset.file.endsWith('.json') ? { ...asset, sha256: change.revised_sha256 } : asset;
  });
}
