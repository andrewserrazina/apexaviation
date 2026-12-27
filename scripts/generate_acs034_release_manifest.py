import copy
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
candidate_path = ROOT / 'docs/mem-031/CORRECTED_9_PLUS_ORIGINAL_277.json'
release_path = ROOT / 'docs/mem-034/CORRECTED_9_PLUS_ORIGINAL_277_RELEASE.json'

candidate = json.loads(candidate_path.read_text(encoding='utf-8'))
release = copy.deepcopy(candidate)
release['schema'] = 'apex-acs-031/version-locked-release-manifest/v1'
release['manifest_id'] = 'CORRECTED_9_PLUS_ORIGINAL_277_RELEASE'
release['final_cfi_approval'] = 'approved'
release['approval_provenance'] = {
    'approved_candidate_manifest_sha256': candidate['manifest_sha256'],
    'approval_record': 'docs/mem-034/APEX_ACS_034_PHASE1_RELEASE_PACKET.md',
    'approval_scope': 'Private Pilot / private_airplane / FAA-S-ACS-6C; 286 selected identities',
}
for item in release['items']:
    item['final_cfi_approval'] = 'approved'
release.pop('manifest_sha256', None)

canonical = json.dumps(release, sort_keys=True, ensure_ascii=True, separators=(',', ':'))
release['manifest_sha256'] = hashlib.sha256(canonical.encode('utf-8')).hexdigest()
release_path.parent.mkdir(parents=True, exist_ok=True)
release_path.write_text(json.dumps(release, indent=2, ensure_ascii=True) + '\n', encoding='utf-8')

candidate_tuples = {(x['item_key'], x['item_uuid'], x['version'], x['selected_content_hash']) for x in candidate['items']}
release_tuples = {(x['item_key'], x['item_uuid'], x['version'], x['selected_content_hash']) for x in release['items']}
if candidate_tuples != release_tuples or len(release_tuples) != 286:
    raise SystemExit('content identity tuple mismatch')
print(json.dumps({
    'candidate_sha256': candidate['manifest_sha256'],
    'release_sha256': release['manifest_sha256'],
    'item_count': len(release['items']),
    'identity_tuples_unchanged': True,
    'corrected_count': release['corrected_count'],
    'original_retained_count': release['original_retained_count'],
    'output': str(release_path),
}, sort_keys=True))
