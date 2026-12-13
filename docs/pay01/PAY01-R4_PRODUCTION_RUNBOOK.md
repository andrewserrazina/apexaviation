# PAY01-R4 — Production Migration, Deployment, Rollback and Smoke-Test Runbook

Status: **Preparation only. Nothing in this document has been executed against production.**
PR #381 stays in draft; no merge, no production migration, no production Edge Function
deploy, no payment activation, no Stripe configuration change has happened or is
authorized by this document alone. Every step below requires the owner to actually run
it (or explicitly direct it to be run) — this is the runbook for that moment, not a
record of it having happened.

## Master execution sequence (per the Final Predeployment Review's explicit ordering)

The owner's directive specifies this exact 10-step sequence. It is reproduced here
verbatim as the top-level order of operations; each step links to the section with its
actual commands/verification. **No step below is authorized to run by this document
alone — the owner separately authorizes execution**, per the directive.

1. **Confirm owner authorization and recovery point** — owner confirms in the moment;
   this session has no Dashboard/Management-API access to do this step itself (§1).
2. **Refresh production schema and migration-history preflight** — re-run the exact
   read-only checks in §0 immediately before step 4, not just once during this review, in
   case anything changed in production between now and execution (a new migration landed,
   a table was added some other way). Do not treat §0's results as still valid if real time
   has passed since they were taken.
3. **Verify the exact approved branch head and CI** — re-confirm `claude/pay01-ops-invoicing-payments`
   is still 0 commits behind `main`, `mergeable: true`, and every CI check-run is green at
   whatever the current HEAD is (this has moved since the owner's original approval of
   `8c89dfee6`, most recently to `73e6708` with this review's corrections — re-verify
   against the actual current HEAD at execution time, not a commit cited in this document).
4. **Apply tracked additive migrations v176–v185** — §2, using `apply_migration` (the
   tracked procedure), not SQL-Editor paste.
5. **Verify database integrity and security advisors** — the `get_advisors` pass at the
   end of §2, plus the sanity checks after each individual migration.
6. **Deploy Edge Functions** — §3. The owner's own list here names `finalize-invoice` and
   `get-invoice-pdf`. **This review adds a necessary third: `create-checkout-session`**,
   redeployed with the financial-isolation fix (commit `2d756d9`) found during this same
   review. See §3 for the full reasoning — in short, once step 4's migrations land,
   production's still-unpatched `create-checkout-session` (version 75) becomes able to
   collect real Stripe payment against a real PAY01 invoice, so its fix must be live no
   later than step 4, not deployed as an afterthought once the gap is already open. The
   three deploys in this step should happen together, immediately after step 4, before
   step 8 (merge) — not interleaved with it.
7. **Verify function authentication, availability and safe failure behavior** — the
   `finalize-invoice`/`get-invoice-pdf` CORS-preflight check from §5 item 4, plus (new,
   added by this review) explicitly calling the redeployed `create-checkout-session`
   against a real PAY01 invoice and confirming the `404` isolation response (§5 item 7) —
   do this now, as part of step 7, not only after the merge in step 9; it is meaningful
   the moment step 6's deploy completes and does not need to wait for the frontend to be
   live.
8. **Merge the approved PR and monitor automatic frontend deployment.** This is the one
   step this review had to verify against the repo's actual CI configuration rather than
   just restate: `main`'s branch protection/GitHub integration runs three deploy-triggering
   checks on every push to `main` — `Workers Builds: apexaviationgroup`, `Cloudflare Pages:
   apexadvantage`, `Cloudflare Pages: apexaviation` (confirmed via the PR's own check-run
   list; all three ran as checks on the PR's current HEAD and were green, which is Cloudflare's
   *preview* build for the branch — the *production* deploy these same integrations perform
   is what actually fires the moment the merge commit lands on `main`). There is no separate
   manual "deploy frontend" step: merging **is** the trigger. This is exactly why steps
   4–7 must come first — the merge makes the four approved PAY01 UI pages reachable in
   production immediately and automatically, with no gap to react in, so the backend they
   call must already be fully ready before that merge happens, not after. Monitor the
   Cloudflare/Workers deploy to completion (the dashboard or the same check-run status via
   the repo's commit-status API) before moving to step 9 — do not treat "merge succeeded"
   as "deploy succeeded"; they are different events a few seconds to minutes apart.
9. **Complete production smoke tests** — §5, all 7 items (items 1–6 from the original
   pass, plus item 7 added by this review for the isolation fix — though as step 7 above
   notes, item 7 can and should also be checked right after step 6, before the merge, as
   an earlier, finer-grained signal).
10. **Verify legacy Apex Advantage billing remains unaffected** — §5 item 6, specifically
    re-run as its own explicit step per the directive, not folded silently into step 9: pay
    a real legacy invoice through Checkout end-to-end and confirm it is unchanged.

**If a safer ordering is necessary due to repository/deployment dependencies**: it is not,
based on everything this review found. Steps 4–7 (schema, then Edge Functions, then their
own verification) have no dependency on the merge happening first — Edge Functions deploy
independently of frontend deploys on this platform (confirmed: `supabase functions deploy`
is a separate command/pipeline from the Cloudflare Pages/Workers builds that fire on
`main`), and the new tables/columns/functions are inert until the merged frontend's UI
routes actually call them. The owner's stated order already correctly front-loads every
backend change before the one step (merge) that cannot be staged or dry-run, which is the
right choice given step 8 is irreversible-in-the-moment (the frontend goes live
automatically); this review found nothing that requires reordering it, only the one
addition (`create-checkout-session` riding along with step 6) and the one clarification
(step 8's "automatic" is a specific, named CI mechanism, not a general assumption).

## 0. Preflight (already verified, this pass)

- Branch `claude/pay01-ops-invoicing-payments` is 0 commits behind `main`
  (merge-base = `main`'s current HEAD `a3670a6`), `mergeable: true`, all CI checks green
  at HEAD `8c89dfee667d2c6019bbc97bf1ab6c65df297231`.
- Production's real migration history (`supabase_migrations.schema_migrations`, read-only
  query against project `wqzfhcjsfzwrimvsudxy`) ends at `v175_private_instruction_admin_booking`
  (2026-12-12). No `v176`–`v185` entry exists. Zero PAY01 table or function names collide
  with anything already in production (`information_schema.tables`/`routines`, empty
  result set). `aircraft.current_tach`, which `v176` assumes already exists rather than
  adding, does exist in production — confirmed, not assumed.
- Full regression suite: **1959/1959 tests passing**, 77 files, zero regressions (as of
  commit `2d756d9`, which added the `create-checkout-session` financial-isolation fix
  and its 3 dedicated tests during this Final Predeployment Review — see §3). Lint clean
  (only pre-existing, unrelated warnings elsewhere in the repo). Build clean.
- Full suite + lint + build is also the acceptance gate for every commit already on this
  branch — this preflight only confirms nothing drifted since.

## 1. Recovery-point requirements (owner action — this session has no dashboard/Management-API access to verify or change it)

Supabase's own backup model: Pro/Team/Enterprise plan projects get automatic daily
backups; Point-in-Time Recovery (PITR) is a paid add-on giving down-to-the-second
recovery (worst case ~2 minutes behind, billed hourly: 7-day retention ≈ $100/mo,
14-day ≈ $200/mo, 28-day ≈ $400/mo). This session has no tool that reads or changes
backup/PITR configuration — that is Dashboard (**Database → Backups**) or Management API
(`GET /v1/projects/{ref}/database/backups`) territory, both of which require the owner's
own access token.

**Before running §2 below, the owner should:**
1. Confirm in the Dashboard that a recent daily backup (or, if PITR is enabled, a
   recovery point) exists from **before** the migration run — i.e., don't run the
   migrations immediately after a plan downgrade or a backup-window gap.
2. If the deployment window matters enough that losing up to a day of unrelated data
   (any table, not just PAY01's) would be unacceptable, consider enabling PITR for the
   duration of the rollout — a cost/owner decision, not something this session can or
   should enable unilaterally.
3. Know the exact PITR restore command in advance, in case it's ever needed (for
   reference only, never to be run without the owner's explicit go-ahead in the moment):
   ```bash
   curl -X POST "https://api.supabase.com/v1/projects/$PROJECT_REF/database/backups/restore-pitr" \
     -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" -H "Content-Type: application/json" \
     -d '{"recovery_time_target_unix": "<unix timestamp just before the migration run>"}'
   ```

**Why the actual risk here is low, without that being a reason to skip the above:** every
one of v176–v185's `ALTER TABLE` statements is `ADD COLUMN IF NOT EXISTS` (additive,
nullable or defaulted, never a type change or a drop) and every `CREATE TABLE`/`CREATE
FUNCTION` is for a name that doesn't exist yet (§0). Nothing in this migration set
modifies or deletes an existing row. The realistic failure mode isn't data loss from the
migration itself — it's wanting to undo the *rollout* (see §4) if something downstream
turns out wrong, which doesn't need a point-in-time restore at all.

## 2. Production migration sequence — tracked procedure (corrected per Final Predeployment Review)

**This section previously proposed SQL-Editor execution. That is corrected here.**
DB01's migration-integrity audit (`docs/database-integrity/DB01_REMEDIATION_PLAN.md`,
branch `claude/db01-migration-integrity-audit`) found that ~68 of 88 production
migrations were applied via direct SQL execution and committed afterward only as loose
`supabase-portal-schema-vNNN*.sql` files — never through the Supabase CLI's
`supabase/migrations/` convention that the GitHub integration's "Supabase Preview" CI
check reads. Its Step 4 recommendation is that **every future migration be applied
through a path that writes a real, CLI-visible tracked row to
`supabase_migrations.schema_migrations`, and committed to the repo as a properly named
`supabase/migrations/<version>_<name>.sql` file using that row's actual version.**
SQL-Editor paste and this session's own `execute_sql` tool do neither — they run the SQL
but leave no tracked row at all, exactly how ~68 of today's migrations became untracked
in the first place. `apply_migration` is the mechanism that actually satisfies Step 4:
it applies the migration **and** writes the tracked row, atomically, with an
auto-assigned timestamp version (not a guessed one).

**This is documentation only. No `apply_migration` call against production is authorized
by this document; the owner separately authorizes execution per the directive.**
This does **not** touch the pre-existing ~68-migration backlog — no `migration repair`,
no retroactive tracking of anything before v176. That remains DB01's Step 3, explicitly
deferred pending separate owner authorization, and explicitly out of scope here
("do not attempt an incidental DB01 repair").

**For each of the 10 files, in this exact order** (each file's own header already assumes
this sequence — "after vNNN"):

```
v176_flight_dispatch                  ← supabase-portal-schema-v176-flight-dispatch.sql
v177_ground_instruction_sessions      ← supabase-portal-schema-v177-ground-instruction-sessions.sql
v178_invoice_lifecycle                ← supabase-portal-schema-v178-invoice-lifecycle.sql
v179_billing_customers                ← supabase-portal-schema-v179-billing-customers.sql
v180_payment_collection                ← supabase-portal-schema-v180-payment-collection.sql
v181_instructor_comp_maintenance      ← supabase-portal-schema-v181-instructor-comp-maintenance.sql
v182_pay01_webhook_isolation          ← supabase-portal-schema-v182-pay01-webhook-isolation.sql
v183_invoice_pdf_snapshots            ← supabase-portal-schema-v183-invoice-pdf-snapshots.sql
v184_billing_rates_tax_rules          ← supabase-portal-schema-v184-billing-rates-tax-rules.sql
v185_external_payments                ← supabase-portal-schema-v185-external-payments.sql
```

For each one, in order, run all four steps before moving to the next file:

1. **Apply**: call `apply_migration(project_id="wqzfhcjsfzwrimvsudxy", name="<the vNNN_name
   above>", query=<the exact, full, unmodified content of that file>)`. All 10 files are
   well under the ~1MB limit (largest is 27KB, `v176`). This both runs the DDL and writes
   the tracked row — there is no separate "tracking" step.
2. **Verify the tracked row, using its real values, not assumed ones**:
   ```sql
   select version, name from supabase_migrations.schema_migrations order by version desc limit 1;
   ```
   Confirm `name` matches what was just applied, and record the exact `version` returned
   (an auto-assigned timestamp, e.g. `20261213183045`) — this is the value the repo-side
   file in step 4 must use, not a guess.
3. **Quick sanity check** (not exhaustive — the real verification is §5):
   `select count(*) from information_schema.tables where table_schema='public' and
   table_name = '<the table that file just created>';` should return 1.
4. **Commit the matching tracked file to the repo**, same content, named with the real
   version from step 2: `supabase/migrations/<version>_<name>.sql` (e.g.
   `supabase/migrations/20261213183045_v176_flight_dispatch.sql`) — this is the exact
   naming convention this repo's own already-tracked migrations use (confirmed against
   `supabase/migrations/20261111_private_pilot_syllabus_structure.sql` and siblings on the
   `claude/db01-migration-integrity-audit` branch). This step is what makes the migration
   visible to the GitHub integration's "Supabase Preview" check going forward, closing
   DB01's Group-1 untracked-migration pattern for v176–v185 specifically (not retroactively
   for anything earlier — see above).

Only after all 10 files have gone through all 4 steps: **run `get_advisors`** (security +
performance) against the project and review before moving to §3 — this session's own
security review (#10) already covers the RLS/authorization surface exhaustively against
the isolated environment; the advisor pass is a second, independent, production-specific
check (e.g. missing indexes on the new tables' FK columns, which `get_advisors` catches
and this review didn't specifically audit for).

## 3. Edge Function deployment

**Deploy these three, for this operational-deployment scope:**

```
finalize-invoice
get-invoice-pdf
create-checkout-session   (redeploy — fix, not new)
```

`finalize-invoice` and `get-invoice-pdf` have **zero Stripe dependency** — confirmed by
reading both files' full source (no `Stripe` import, no `STRIPE_SECRET_KEY` reference) and
by running the real, unmodified function files directly against the real isolated
environment with no Stripe configuration present at all (§PAY01-R4 #7 verification, this
session). Their only env vars (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`) are
auto-provided by the platform — **no owner secret-configuration step is needed for
these two.**

**`create-checkout-session` must also be redeployed, and this is not optional.** This
Final Predeployment Review found that its `pay-invoice` purpose looked up any row in the
shared `invoices` table by id with no check on `invoice_status` (the PAY01-lifecycle
column `v178` adds — `null` for every legacy invoice, non-null for every PAY01 invoice).
Production is currently running the **unpatched** version (`75`) of this function. That
version is harmless *today* only because `invoice_status` doesn't exist in production
yet (§0) — the moment `v178` lands (§2), a real PAY01 invoice becomes a row this legacy,
live-Stripe endpoint can find, and until the fix is deployed, a student could call it
with their own finalized PAY01 invoice's id and get a real Stripe Checkout Session
created for it — collecting real money completely outside `PAY01_PAYMENTS_ENABLED` and
the isolated `pay01-stripe-webhook`. The fix (commit `2d756d9`, branch
`claude/pay01-ops-invoicing-payments`) adds the `invoice_status` check before the
ownership/balance checks; it is unit-tested (`test/legacyCheckoutPay01Isolation.test.js`,
`test/payInvoiceDuplicatePaymentGuard.test.js`, 10/10 passing, full suite 1959/1959) and
live-verified against the isolated environment with a real finalized PAY01 invoice
(`404 {"error":"This invoice cannot be paid through this endpoint"}`). **Sequencing
implication for §7 (deployment order): this deploy must happen no later than §2's
migrations** — ideally in the same step or immediately before — so a live PAY01 invoice
is never exposed to the unpatched version, even briefly. This is a pure bug fix to an
existing, already-live function; it carries the same risk profile as any other hotfix to
a function already serving legacy Apex Advantage traffic, not new attack surface.

**Do NOT deploy** `create-setup-intent`, `create-payment-intent`, or
`pay01-stripe-webhook` as part of this operational deployment. Nothing in the approved
UI surface (Dispatch Center, Invoicing, Payroll, Financial Dashboard) calls any of them —
#121 (the student payment-method UI that would call the first two) is explicitly deferred,
and the webhook has no Stripe endpoint configured to send it anything yet regardless.
Deploying them now would add dormant attack surface for no operational benefit; they
belong with #121 when that resumes, not with this rollout.

```bash
supabase functions deploy finalize-invoice --project-ref wqzfhcjsfzwrimvsudxy
supabase functions deploy get-invoice-pdf --project-ref wqzfhcjsfzwrimvsudxy
supabase functions deploy create-checkout-session --project-ref wqzfhcjsfzwrimvsudxy
```

No new Edge Function secrets need to be set for any of these three — `create-checkout-session`
keeps its existing `STRIPE_SECRET_KEY` configuration unchanged; this is a code fix, not a
configuration change.

## 4. Confirming live payment collection stays disabled

Nothing in §2/§3 enables payment collection. Specifically:

- `create-setup-intent`/`create-payment-intent` are **not deployed** (§3) — they
  physically do not exist as callable endpoints after this rollout.
- Even if they were deployed later (e.g. alongside #121), both refuse with `503` unless
  the `PAY01_PAYMENTS_ENABLED` Edge Function secret is the exact string `'true'` — a
  secret no Supabase project has set by default, checked first in both files before any
  other logic runs (confirmed by reading both files in full).
- `pay01-stripe-webhook` (not deployed in this rollout either) never calls any
  charge/confirm/capture Stripe API method — grepped its full source for
  `stripe.(paymentIntents|setupIntents|charges|customers).(create|confirm|capture)`:
  zero matches. It is a passive recorder of already-signed Stripe events, not an
  initiator, by construction.
- No Stripe API key of any kind (test or live) is referenced anywhere in this operational
  deployment's scope.

## 5. Post-deployment smoke tests (run these, in order, immediately after §2+§3; each
## should take under two minutes)

1. **Migrations applied cleanly**: `select count(*) from public.flight_dispatches;
   select count(*) from public.invoices where invoice_status is not null; select count(*)
   from public.tax_rules;` — all should return `0` (new tables, no data yet) without error.
2. **RLS is live, not just present**: as a non-admin authenticated user (any real student
   or instructor account), `select * from flight_dispatches limit 1;` via the REST API
   should return an empty array, not an error and not someone else's row.
3. **A real admin can load Dispatch Center, Invoicing, Payroll, and the Financial
   Dashboard** without a console error — the four pages this document records owner
   approval for (§13 of the PAY01-R4 directive). This is the actual UI smoke test; nothing
   above substitutes for actually opening each page as a real admin.
4. **`finalize-invoice`/`get-invoice-pdf` respond**: `curl -i -X OPTIONS
   https://wqzfhcjsfzwrimvsudxy.supabase.co/functions/v1/finalize-invoice` should return
   `200 ok` (the CORS preflight path, safe to call with no real data) — confirms the
   function actually booted in the real hosted Edge Runtime (which has genuine,
   untampered internet access, unlike this session's sandbox — see
   `PAY01-R2_ISOLATED_ENV_ACCEPTANCE_TEST.md` and the diagnosis in task #7 of this
   release for why that distinction matters here specifically).
5. **Payment collection is still refused**: confirm `create-setup-intent` and
   `create-payment-intent` return `404` (not deployed) when hit directly — not `503`,
   `404`, proving they're genuinely absent, not just gated.
6. **Existing Apex Advantage billing is unaffected**: load the existing Billing page as a
   student with real Apex Advantage history, pay a real legacy (non-PAY01) invoice/item
   through the normal Checkout flow, and confirm it completes exactly as before. Confirm
   `stripe-webhook` stays at its pre-rollout version (`71`, confirmed via
   `list_edge_functions` this session) — this rollout deploys zero new version of it.
   `create-checkout-session` **is** redeployed by this rollout (§3, version `76`) — the
   check here is that legacy Checkout behavior for a real legacy invoice is unchanged,
   not that the function's version number stayed the same.
7. **The legacy-isolation fix actually took effect**: as a real student with a real,
   finalized PAY01 invoice (exists only once §2's migrations have run and at least one
   invoice has been finalized through the approved Invoicing UI), call
   `create-checkout-session` with `{"purpose":"pay-invoice","invoice_id":"<that invoice's id>"}`
   and confirm it returns `404 {"error":"This invoice cannot be paid through this endpoint"}`
   — not a real Checkout Session URL. This is the one live-production check that cannot be
   substituted by anything already run in the isolated environment, since it depends on a
   real `invoice_status` value only production's own schema can produce post-migration.

## 6. Rollback procedure (corrected per Final Predeployment Review — strengthened and validated)

**Preference, stated explicitly per the directive: nondestructive rollback first, always.
All real operational and financial records must be preserved.** Every migration in
v176–v185 is additive (new tables, new columns, new functions) — the lowest-risk rollback,
if something is wrong post-deploy, is almost always **"stop writing," not "undo the
schema."** Tiers 0–2 below never destroy data; only Tier 3 does, and it should be treated
as close to never-used in practice once any real operational data exists.

**Tier 1 (UI-level) does NOT independently prevent direct RPC or REST calls** — hiding a
route only stops navigation through the app's own UI; a caller who already has a
student/instructor/admin JWT (a real browser session, a saved token, a replayed request)
can still call any PAY01 RPC directly through PostgREST regardless of what the frontend
renders. Tier 0 below is the real stop for that, and should be treated as the primary
rollback mechanism, not an optional supplement to Tier 1.

**Tier 0 — Narrow server-side write-disable (fastest, most targeted, fully reversible,
validated against the isolated environment with the real v176–v185 schema applied):**
revoke `EXECUTE` on every PAY01 write RPC, for every role that can currently call it
directly:

```sql
revoke all on function public.create_flight_dispatch(uuid, uuid, uuid, text, numeric, numeric, uuid, uuid, numeric, text) from public, authenticated, anon;
revoke all on function public.return_flight_dispatch(uuid, numeric, numeric, numeric, numeric, numeric, text, text) from public, authenticated, anon;
revoke all on function public.void_flight_dispatch(uuid, text) from public, authenticated, anon;
revoke all on function public.record_meter_replacement(uuid, numeric, numeric, text) from public, authenticated, anon;
revoke all on function public.record_ground_instruction_session(uuid, uuid, numeric, uuid, uuid, text, boolean) from public, authenticated, anon;
revoke all on function public.void_ground_instruction_session(uuid, text) from public, authenticated, anon;
revoke all on function public.create_draft_invoice(uuid, jsonb, text, uuid, uuid) from public, authenticated, anon;
revoke all on function public.finalize_invoice(uuid) from public, authenticated, anon;
revoke all on function public.void_invoice(uuid, text) from public, authenticated, anon;
revoke all on function public.record_instructor_compensation(uuid, integer, integer, boolean, uuid, uuid) from public, authenticated, anon;
revoke all on function public.record_instructor_payout(uuid[], text) from public, authenticated, anon;
revoke all on function public.record_maintenance_event(uuid, text, numeric, numeric, numeric, text) from public, authenticated, anon;
revoke all on function public.set_billing_rate(text, uuid, integer, timestamptz) from public, authenticated, anon;
revoke all on function public.record_external_invoice_payment(uuid, integer, text, text, text) from public, authenticated, anon;
revoke all on function public.detach_payment_method(uuid) from public, authenticated, anon;
```

(`record_invoice_payment`/`record_invoice_payment_failure` need no action — confirmed
already permanently revoked from `authenticated`/`anon`, webhook-only via service role.)

**A real finding from validating this against the isolated environment: revoking only
from `authenticated, anon` is not enough.** Every one of these functions also carries
Postgres's default `EXECUTE` grant to the `public` pseudo-role (confirmed via `\df+`:
each one's ACL includes a bare `=X/postgres` entry, separate from the explicit
`authenticated=X/postgres`/`anon=X/postgres` rows) — because `GRANT EXECUTE ... TO PUBLIC`
is Postgres's default for every function unless a migration explicitly revokes it, and
none of v176–v185's `CREATE FUNCTION` statements did. A revoke that names only
`authenticated, anon` leaves that `PUBLIC` grant in place, and `authenticated`/`anon`
inherit it — so `has_function_privilege('authenticated', ..., 'EXECUTE')` still returns
`true` after such a revoke, meaning the "rollback" would silently not work. `revoke all
... from public, authenticated, anon` (as above) is required, and was verified, function
by function, to actually flip `has_function_privilege` to `false` for both `authenticated`
and `anon` while leaving `service_role` (`true`) and `postgres`/table owner untouched — so
nothing that runs under the service-role key (webhooks, the two deployed Edge Functions
that read/write these tables directly rather than through these specific RPCs) is
affected.

**Fully reversible**: `grant execute on function <same signature> to authenticated,
anon;` for each one restores exactly the prior state — verified in the same validation
pass (re-granting flipped `has_function_privilege` back to `true`). No data is touched by
either direction.

**Tier 2 — Edge Function rollback (fast, reversible, no data risk):** `supabase functions
delete finalize-invoice get-invoice-pdf --project-ref wqzfhcjsfzwrimvsudxy` (or redeploy
the prior version if one existed, but there isn't one — these are new). This makes
invoice finalization/PDF retrieval fail closed without touching data. **`create-checkout-session`
is different: never delete it** — it is load-bearing for existing, legacy Apex Advantage
payment collection, which must keep working through any PAY01 rollback. Its
`invoice_status` isolation check (§3) should stay in place regardless of rollback state —
it is a pure safety check with no legitimate caller relying on its absence.

**Tier 3 — Schema rollback (destructive, last resort only, now actually validated —
not a placeholder):** each migration's objects dropped in **reverse** order (v185 down to
v176). The script below was run in full against the isolated environment inside an
explicit transaction that ended in `ROLLBACK` (so the schema itself was never actually
destroyed there — only every statement's correctness was confirmed), and every function
signature is the real one read from `information_schema.routines`/`pg_proc` against that
same environment — none are placeholders:

```sql
begin;

-- v185
drop function if exists public.record_external_invoice_payment(uuid, integer, text, text, text);

-- v184
drop function if exists public.set_billing_rate(text, uuid, integer, timestamptz);
drop table if exists public.tax_rules;
drop table if exists public.billing_rates;

-- v183 (drops invoice_pdf_snapshots and its own RLS policy along with it)
drop table if exists public.invoice_pdf_snapshots;

-- v182
drop table if exists public.pay01_webhook_events;

-- v181
drop function if exists public.record_maintenance_event(uuid, text, numeric, numeric, numeric, text);
drop table if exists public.maintenance_events;
drop function if exists public.record_instructor_payout(uuid[], text);
drop function if exists public.record_instructor_compensation(uuid, integer, integer, boolean, uuid, uuid);
drop table if exists public.instructor_compensation_entries;

-- v180
drop function if exists public.record_invoice_payment_failure(uuid, text, integer, text);
drop function if exists public.record_invoice_payment(uuid, text, integer, integer);
drop table if exists public.payments;

-- v179
drop function if exists public.detach_payment_method(uuid);
drop table if exists public.payment_methods;
drop table if exists public.billing_customers;

-- v178: restore the two pre-v178 RLS policies BEFORE dropping invoice_status --
-- a dependency the original (unvalidated) version of this script missed
-- entirely. Without this, `alter table invoices drop column invoice_status`
-- fails outright ("cannot drop column ... because other objects depend on
-- it": the v178 policies below reference it directly) -- confirmed by
-- actually hitting that exact error during validation. Restoring the
-- pre-v178 policy text (read from v167's and v178's own migration files,
-- the last point each existed without the invoice_status clause) instead
-- of a blind CASCADE keeps legacy Billing's student-visibility behavior
-- exactly as it was before PAY01 existed, rather than leaving the tables
-- with whatever a CASCADE happened to leave standing.
drop policy if exists "Students see own invoices; admins see all" on public.invoices;
create policy "Students see own invoices; admins see all"
  on public.invoices for select
  using (
    auth.uid() = student_id
    or (exists (select 1 from public.profiles where profiles.id = auth.uid() and profiles.role = 'admin'))
  );

drop policy if exists "Students can view own invoice line items" on public.invoice_line_items;
create policy "Students can view own invoice line items" on public.invoice_line_items
  for select using (
    exists (select 1 from public.invoices i where i.id = invoice_line_items.invoice_id and i.student_id = auth.uid())
  );

drop function if exists public.void_invoice(uuid, text);
drop function if exists public.finalize_invoice(uuid);
drop function if exists public.create_draft_invoice(uuid, jsonb, text, uuid, uuid);
alter table public.invoices drop column if exists invoice_status, drop column if exists finalized_at, drop column if exists finalized_by, drop column if exists voided_at, drop column if exists voided_by, drop column if exists void_reason, drop column if exists source_flight_dispatch_id, drop column if exists source_ground_instruction_id, drop column if exists invoice_number;
drop sequence if exists public.invoice_number_seq;

-- v177
drop function if exists public.void_ground_instruction_session(uuid, text);
drop function if exists public.record_ground_instruction_session(uuid, uuid, numeric, uuid, uuid, text, boolean);
drop table if exists public.ground_instruction_sessions;

-- v176
drop function if exists public.void_flight_dispatch(uuid, text);
drop function if exists public.record_meter_replacement(uuid, numeric, numeric, text);
drop table if exists public.aircraft_meter_replacements;
drop function if exists public.return_flight_dispatch(uuid, numeric, numeric, numeric, numeric, numeric, text, text);
drop function if exists public.create_flight_dispatch(uuid, uuid, uuid, text, numeric, numeric, uuid, uuid, numeric, text);
drop table if exists public.billing_outbox;
drop table if exists public.flight_dispatches;
alter table public.aircraft drop column if exists current_hobbs, drop column if exists rental_rate_cents, drop column if exists lease_rate_cents, drop column if exists customer_billing_basis, drop column if exists lessor_billing_basis, drop column if exists grounded_until, drop column if exists grounded_reason;

commit;  -- change to `rollback;` to re-validate without committing, as this review did
```

**This tier should only be used if Tiers 0–2 genuinely aren't sufficient** — once any real
operational data exists in these tables (a real dispatch, a real finalized invoice), this
destroys it; Tiers 0–2 never do. If production has any real PAY01 rows by the time a
rollback is considered, re-run this exact script's validation (inside a transaction ending
in `rollback;`, exactly as done here) against a **fresh copy of production's actual
schema** first — not just re-use this isolated environment's result — since a future
migration could in principle add a new dependency this script doesn't yet account for,
the same way the `invoice_status` RLS-policy dependency above was only caught by actually
running it, not by reading the migration files.
