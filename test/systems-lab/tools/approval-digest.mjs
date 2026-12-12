// Digest of the approved instructional content of a Systems Lab content file. Release metadata (top-level
// "status" and "review", and for the registry everything that is not student-facing text) is left out, so
// promoting approved content changes no digest while any change to what students read does.
import crypto from 'node:crypto';

const canonical = (v) => (Array.isArray(v) ? `[${v.map(canonical).join(',')}]`
  : v && typeof v === 'object' ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`
  : JSON.stringify(v));

const MODE_TEXT = ['label', 'detail', 'objectives', 'completion'];
const LAB_TEXT = ['id', 'number', 'title', 'summary', 'configuration'];

/** Student-facing text of the registry: lab names, summaries, configuration and mode wording. */
function registryText(registry) {
  return registry.labs.map((lab) => ({
    ...Object.fromEntries(LAB_TEXT.filter((k) => k in lab).map((k) => [k, lab[k]])),
    modes: Object.fromEntries(Object.entries(lab.modes || {}).map(([name, m]) => [name, Object.fromEntries(MODE_TEXT.filter((k) => k in m).map((k) => [k, m[k]]))])),
  }));
}

export function approvalDigest(file, json) {
  let body;
  if (file.endsWith('content/labs.json')) body = registryText(json);
  else { body = { ...json }; delete body.status; delete body.review; }
  return crypto.createHash('sha256').update(canonical(body)).digest('hex');
}
