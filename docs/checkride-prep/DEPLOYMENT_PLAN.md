# Migration and deployment plan

Each stage needs owner approval. **Status, 2026-12-23:**

| Stage | State |
|---|---|
| 0, close the exposure | Done 2026-12-22 (migration `20261222205446`) |
| 1, database | Done 2026-12-23 (migration `20261223015721`); verification passed |
| 2, function and portal | Function deployed 2026-12-23 and web PR merged. The non-admin test-account check below has not been run |
| 3, content | Loaded 2026-12-23 as drafts (878 items from commit `83bc0089`, hashes matched the generator). Instructor review not started |
| 4, release | Not started. All three products are `is_public = false` |

## Preconditions

- PR #414 carries the tracked files for V190–V192 (already applied to production) and the
  unapplied V193. Merge it, or otherwise bring those files to `main`, so migration history and
  the repository agree. This work is numbered V195 (V194 is the Central Texas conversion sprint, already applied) and does
  not depend on V190–V193.
- A recovery point (the project is on the free plan with no automatic backups; see
  `docs/AO_OPS_003_V190_V192_PRODUCTION_BACKUP_AND_RECOVERY.md` on the PR #414 branch for the
  substitute used last time).

## Stage 0 — close the exposure (optional, can go first)

Apply only the final `create or replace function public.get_daily_question` statement of V195.
Verify: `select count(*) from get_daily_question('instrument')` returns 0 and
`get_daily_question()` still returns one row.

## Stage 1 — database

1. Apply `portal/supabase-portal-schema-v195-checkride-prep-products.sql` with the tracked
   migration procedure and copy it into `supabase/migrations/`.
2. Verify: seven `checkride_*` tables with RLS on; all three products `is_public = false`;
   `has_function_privilege('anon', ..., 'execute')` false for the four new functions; existing
   purchaser count and `dpe_questions` count unchanged.
3. Rollback: `...v195-checkride-prep-products.rollback.sql`.

## Stage 2 — function and portal

1. Deploy the `checkride-prep` Edge Function (needs the existing `ANTHROPIC_API_KEY`).
2. Merge the web PR. Cloudflare deploys the portal; the two new routes are admin-only.
3. Verify with a non-admin test account: catalog is empty, content returns 404.

## Stage 3 — content

```
node scripts/checkride/validate.mjs
node scripts/checkride/generate_seed.mjs instrument_airplane > seed-ira.sql
```

Apply the SQL. All rows arrive as `draft`. Review in the portal.

## Stage 4 — release (separate approval, per product)

Only when content review is complete, commerce paths are built and tested, and student-facing
screens exist on web and iOS:

```
update public.checkride_products set is_public = true where certificate_key = '...';
```

To withdraw, set it back to `false`; entitlements and student records are kept.
