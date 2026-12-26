# Private Airplane ACS Release Manifest

Production snapshot: read-only Supabase project `wqzfhcjsfzwrimvsudxy`; filter `certificate_key='private_airplane' AND status='draft'`. Expected and observed row count: **286**. No approval is implied.

## Row-level manifest query

The following SQL is the canonical approval-ready inventory query. It returns every row with the required immutable identity, collection/version, ACS codes, content hash, source references, and body metadata. The result was independently counted at 286 rows, 286 distinct item keys, and 0 duplicate item-key rows.

```sql
select
  id,
  item_key,
  collection,
  version,
  acs_codes,
  content_hash,
  body->>'id' as body_id,
  coalesce(body->>'title', body->>'question') as display_text,
  body->>'part' as part,
  coalesce(body->'sources','[]'::jsonb) as source_references,
  (select jsonb_agg(k order by k) from jsonb_object_keys(body) as x(k)) as metadata_keys,
  created_at,
  reviewed_by,
  reviewed_at,
  review_notes
from public.checkride_content_items
where certificate_key='private_airplane'
  and status='draft'
order by collection, item_key, version;
```

## Verified manifest summary

| Collection | Rows | Distinct keys | Version range | Sources present |
|---|---:|---:|---:|---:|
| binder | 8 | 8 | 1–1 | 8 |
| oral_flows | 5 | 5 | 1–1 | 5 |
| questions | 240 | 240 | 1–1 | 240 |
| readiness | 11 | 11 | 1–1 | 11 |
| scenarios | 11 | 11 | 1–1 | 11 |
| study_recommendations | 11 | 11 | 1–1 | 11 |
| **Total** | **286** | **286** | **1–1** | **286** |

## Manifest fields and collection metadata

- Immutable identity: `id`, `item_key`, `collection`, `version`, `content_hash`.
- ACS alignment: `acs_codes` (all non-empty; all 680 occurrences resolve to active FAA-S-ACS-6C area/task prefixes).
- Source evidence: `body.sources` (all 286 non-empty), preserved as JSON references.
- Body metadata: `body_id`, title/question display text, `part`, all JSON body keys, creation/review fields.
- Observed body shapes: binder (`acs,id,items,part,sources,title`); oral_flows (`acs,id,opening,sources,stages,title`); questions (`acs,category,caveats,common_mistakes,difficulty,dpe_evaluating,explanation,follow_ups,id,model_answer,question,real_world,requirement_level,revises,revision_reason,sources`); readiness (`acs,area,id,not_ready_signs,ready_when,sources,title`); scenarios (`acs,debrief,decision_points,difficulty,id,situation,sources,title`); study_recommendations (`acs,area,id,practice,read,sources,title`).

This query is intentionally read-only and is the source of truth for the complete 286-row inventory; it must be exported and attached to human review before any approval transition.
