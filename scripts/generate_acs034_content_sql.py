import json
import hashlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
manifest = json.loads((ROOT / 'docs/mem-034/CORRECTED_9_PLUS_ORIGINAL_277_RELEASE.json').read_text(encoding='utf-8'))
ledger = json.loads((ROOT / 'docs/mem-025/ITEM_REVIEW_LEDGER.json').read_text(encoding='utf-8'))
ledger_by_key = {item['item_key']: item for item in ledger['items']}


def sql_text(value):
    return "'" + value.replace("'", "''") + "'"


def sql_json(value):
    return sql_text(json.dumps(value, ensure_ascii=True, separators=(',', ':'))) + '::jsonb'


def content_hash(value):
    canonical = json.dumps(value, sort_keys=True, ensure_ascii=True, separators=(',', ':'))
    return hashlib.sha256(canonical.encode('utf-8')).hexdigest()

lines = [
    "\\set ON_ERROR_STOP on",
    "BEGIN;",
    "CREATE TEMP TABLE acs034_release_manifest (item_uuid uuid NOT NULL, item_key text NOT NULL, version integer NOT NULL, original_content_hash text NOT NULL, selected_content_hash text NOT NULL, selected_body jsonb, is_correction boolean NOT NULL) ON COMMIT DROP;",
]
for item in manifest['items']:
    correction = item.get('proposed_content_hash') is not None
    body = ledger_by_key[item['item_key']]['full_content'] if correction else None
    if correction and content_hash(body) != item['selected_content_hash']:
        raise SystemExit(f"correction body hash mismatch: {item['item_key']}")
    lines.append(
        "INSERT INTO acs034_release_manifest(item_uuid,item_key,version,original_content_hash,selected_content_hash,selected_body,is_correction) VALUES "
        f"({sql_text(item['item_uuid'])}::uuid,{sql_text(item['item_key'])},{item['version']},{sql_text(item['original_content_hash'])},{sql_text(item['selected_content_hash'])},{sql_json(body) if body is not None else 'NULL'},{'true' if correction else 'false'});"
    )
lines += [
    "DO $$ BEGIN IF auth.uid() IS NULL OR NOT public.is_admin(auth.uid()) THEN RAISE EXCEPTION 'authenticated administrator session required'; END IF; END $$;",
    "DO $$ BEGIN IF (SELECT count(*) FROM acs034_release_manifest) <> 286 THEN RAISE EXCEPTION 'manifest row count mismatch'; END IF; END $$;",
    "DO $$ BEGIN IF (SELECT count(*) FROM acs034_release_manifest WHERE is_correction) <> 9 THEN RAISE EXCEPTION 'correction count mismatch'; END IF; END $$;",
    "DO $$ BEGIN IF (SELECT count(*) FROM checkride_content_items c JOIN acs034_release_manifest m ON m.item_uuid=c.id AND m.item_key=c.item_key AND m.version=c.version) <> 286 THEN RAISE EXCEPTION 'production identity preflight mismatch'; END IF; END $$;",
    "DO $$ BEGIN IF EXISTS (SELECT 1 FROM checkride_content_items c JOIN acs034_release_manifest m ON m.item_uuid=c.id AND m.item_key=c.item_key AND m.version=c.version WHERE c.content_hash NOT IN (m.original_content_hash, m.selected_content_hash)) THEN RAISE EXCEPTION 'unexpected concurrent content hash'; END IF; END $$;",
    "DO $$ BEGIN IF EXISTS (SELECT 1 FROM checkride_content_items c JOIN acs034_release_manifest m ON m.item_uuid=c.id AND m.item_key=c.item_key AND m.version=c.version WHERE m.is_correction AND (c.status <> 'draft' OR c.reviewed_by IS NOT NULL OR c.reviewed_at IS NOT NULL OR c.review_notes IS NOT NULL)) THEN RAISE EXCEPTION 'correction is not a never-reviewed draft'; END IF; END $$;",
    "DO $$ BEGIN IF EXISTS (SELECT 1 FROM checkride_content_review_events e JOIN acs034_release_manifest m ON m.item_uuid=e.item_id WHERE m.is_correction) THEN RAISE EXCEPTION 'correction has review history'; END IF; END $$;",
    "DO $$ BEGIN IF EXISTS (SELECT 1 FROM checkride_item_progress p JOIN acs034_release_manifest m ON m.item_key=p.item_key WHERE m.is_correction AND p.certificate_key='private_airplane') THEN RAISE EXCEPTION 'correction has dependent progress records'; END IF; END $$;",
    "SELECT count(*) FILTER (WHERE c.content_hash = m.selected_content_hash) AS exact_selected_before, count(*) FILTER (WHERE c.content_hash <> m.selected_content_hash) AS corrections_before FROM checkride_content_items c JOIN acs034_release_manifest m ON m.item_uuid=c.id AND m.item_key=c.item_key AND m.version=c.version;",
    "CREATE TEMP TABLE acs034_correction_source ON COMMIT DROP AS SELECT c.id,item_uuid,c.certificate_key,c.collection,c.item_key,c.version,c.acs_codes,m.selected_body,m.selected_content_hash FROM checkride_content_items c JOIN acs034_release_manifest m ON m.item_uuid=c.id AND m.item_key=c.item_key AND m.version=c.version WHERE m.is_correction AND c.content_hash=m.original_content_hash;",
    "DELETE FROM checkride_content_items c USING acs034_correction_source s WHERE c.id=s.id;",
    "INSERT INTO checkride_content_items(id,certificate_key,collection,item_key,version,body,acs_codes,content_hash) SELECT id,certificate_key,collection,item_key,version,selected_body,acs_codes,selected_content_hash FROM acs034_correction_source;",
    "DO $$ BEGIN IF (SELECT count(*) FROM acs034_correction_source) <> 9 THEN RAISE EXCEPTION 'correction replacement count mismatch'; END IF; END $$;",
    "SELECT public.review_checkride_content(m.item_uuid, 'in_review', 'APEX-ACS-034 approved release promotion') FROM acs034_release_manifest m ORDER BY m.item_key;",
    "SELECT public.review_checkride_content(m.item_uuid, 'approved', 'APEX-ACS-034 approved release promotion') FROM acs034_release_manifest m ORDER BY m.item_key;",
    "DO $$ BEGIN IF (SELECT count(*) FROM checkride_content_items c JOIN acs034_release_manifest m ON m.item_uuid=c.id AND m.item_key=c.item_key AND m.version=c.version AND c.content_hash=m.selected_content_hash AND c.status='approved') <> 286 THEN RAISE EXCEPTION 'post-RPC integrity mismatch'; END IF; END $$;",
    "SELECT count(*) AS approved_selected_after FROM checkride_content_items c JOIN acs034_release_manifest m ON m.item_uuid=c.id AND m.item_key=c.item_key AND m.version=c.version WHERE c.content_hash=m.selected_content_hash AND c.status='approved';",
    "COMMIT;",
]
output = ROOT / 'docs/mem-034/APEX_ACS_034_APPLY_CONTENT.sql'
output.write_text('\n'.join(lines) + '\n', encoding='utf-8')
print(json.dumps({'output': str(output), 'rows': 286, 'corrections': 9}, sort_keys=True))
