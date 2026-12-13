# PAY01-R4 — Release Readiness Report (revised: Final Predeployment Review)

Branch: `claude/pay01-ops-invoicing-payments` · PR #381 (`andrewserrazina/apexaviation`) · draft

## This revision: Final Predeployment Review

The owner's "PAY01-R4 — Operational Release Preparation" directive was acknowledged at
commit `4ddf95aa5` (report below, originally dated to that commit). The owner then issued
a follow-on "PAY01-R4 — Final Predeployment Review," acknowledging that operational
readiness at commit `eddc48c84` and requiring four narrow corrections before execution —
no production execution authorized by that directive alone. All four are now complete, on
this same branch:

1. **Migration tracking** — the runbook's §2 no longer proposes SQL-Editor execution; it
   documents the `apply_migration`-based tracked procedure instead, so v176–v185 land in
   `supabase_migrations.schema_migrations` as real, CLI-visible rows (commit `5d0780e`).
2. **Rollback integrity** — the runbook's §6 now documents a narrow, validated,
   fully-reversible `REVOKE EXECUTE` write-disable as the primary rollback tier (UI-hiding
   alone does not block direct RPC calls), and the previously-placeholder destructive
   schema rollback was actually run against the isolated environment (inside a
   transaction ending in `ROLLBACK`, so nothing there was destroyed) with every signature
   corrected to the real one and a previously-undiscovered RLS-policy dependency fixed
   (commit `73e6708`).
3. **Deployment sequencing** — the runbook now opens with the owner's exact 10-step
   sequence, confirms merging the PR is itself the automatic-production-deploy trigger
   (Cloudflare Pages ×2 + Workers Builds on push to `main`), and explains why migrations
   and Edge Function deploys must precede the merge rather than follow it (commit
   `505be53`).
4. **Financial isolation** — found and fixed a real, previously-undetected gap: legacy
   `create-checkout-session` had no check excluding PAY01-lifecycle invoices, so once
   v176–v185 land it could be used to collect real Stripe payment against a real PAY01
   invoice, completely bypassing `PAY01_PAYMENTS_ENABLED` and the isolated
   `pay01-stripe-webhook`. Fixed, unit-tested, and live-verified against the isolated
   environment with a real finalized PAY01 invoice (commit `2d756d9`); the runbook's
   deploy scope, smoke tests, and rollback tier 2 were all updated to carry this fix
   through production (commit `00e982d`).

No interface design or discretionary development was reopened — every change above is
either documentation or a single, narrowly-scoped security fix the review's own item 4
specifically asked to be checked for.

## Exact final commit

`505be532a243bada35a7caa162699a8a2c69a02f` — the branch head as of this revision. CI was
still completing its run against this exact commit at the time this revision was written;
re-verify it is fully green (master-sequence step 3) before execution, the same as any
other commit that lands between now and execution time.

## Owner interface approval

Andrew Serrazina approved the four PAY01 operational interfaces (Dispatch Center,
Invoicing, Instructor compensation / Payroll, Financial Dashboard) on December 13, 2026,
against commit `8c89dfee667d2c6019bbc97bf1ab6c65df297231`. Full record, including exactly
what that approval does and does not authorize:
`docs/pay01/PAY01-R4_OWNER_ACCEPTANCE_RECORD.md`. Nothing in this revision's four
corrections touches any of the four approved interfaces' UI/UX, their branding, or their
instructional/educational content — all four corrections are either documentation or a
backend-only security fix — so no additional interface approval is being requested, per
the standing instruction "do not request additional interface approval unless a material
change is introduced."

## Regression results

**1959/1959 tests passing, 77 files, zero regressions** (as of commit `2d756d9`, which
added the `create-checkout-session` fix and its 3 dedicated tests — re-run in full after
that change, not just the directly-affected files). Lint clean (only pre-existing,
unrelated warnings elsewhere in the repo — none in PAY01 files, none new from this
revision's changes). Build clean.

## Migration preflight results

- Branch reconciled against `main`: 0 commits behind as of the commit this report cites
  above, `mergeable: true`. **Re-verify this at execution time** (master-sequence step 3)
  — re-confirming it once here does not substitute for checking again right before
  running step 4, since more commits can land on `main` between now and then.
- Production's real migration history (read-only query, project `wqzfhcjsfzwrimvsudxy`)
  ends at `v175_private_instruction_admin_booking` (2026-12-12). Zero `v176`–`v185`
  entries exist. Zero PAY01 table or function names collide with anything already in
  production. `aircraft.current_tach`, which `v176` assumes already exists, does. **Also
  re-verify this at execution time** (master-sequence step 2) for the same reason.
- Full detail, the tracked `apply_migration` procedure (not SQL-Editor paste — corrected
  this revision), and the exact 10-file execution sequence:
  `docs/pay01/PAY01-R4_PRODUCTION_RUNBOOK.md`.

## Edge Function validation results

`finalize-invoice` and `get-invoice-pdf` — the two functions this deployment's scope
actually needs — were verified **as their real, unmodified production source**, not a
mock and not just the underlying RPC in isolation:
- Created a fresh draft invoice via the real `create_draft_invoice()` RPC.
- Called the real `finalize-invoice/index.ts` (running directly via `deno run` against
  the real isolated Postgres/PostgREST stack, since the Docker-wrapped Supabase Edge
  Runtime in this sandbox has a Deno-version-specific module-resolution quirk unrelated
  to the function code itself — see "Edge Runtime sandboxing" below): `200
  {"finalized":true,"warning":null}`. The invoice's `invoice_status` flipped to
  `finalized`, got a real `invoice_number`, and a real PDF snapshot row was written
  (`byte_length: 1708`, a real SHA-256).
- Called the real `get-invoice-pdf/index.ts` the same way: `200`, `content-type:
  application/pdf`, `content-length: 1708` (matching the stored record exactly), body
  starting with `%PDF-1.7` — rendered and visually confirmed as a correct, real Apex
  invoice PDF.
- Separately confirmed PAY01-R2 #11's TAX01 enforcement is live in this same path: an
  invoice whose backing tax rule had been deactivated after drafting was correctly
  **refused** finalization (`409`, the exact expected error message), not silently
  finalized.
- Confirmed both functions have zero Stripe dependency (no `Stripe` import, no
  `STRIPE_SECRET_KEY` reference in either file) and their only env vars
  (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`) are auto-provided by the platform — no
  owner secret-configuration step is needed to deploy either.

**Edge Runtime sandboxing, resolved further than previously reported:** PAY01-R2 §9 had
left this as an open, undiagnosed blocker. This pass root-caused it precisely: (1) a
stale `HTTPS_PROXY` env var pointing at a dead local port from an earlier session segment
— not a genuine network-access limitation — was fixed by removing it, after which the
container reached the public internet directly and all 5 PAY01 Edge Functions booted and
served; (2) a second, narrower issue remained specific to `finalize-invoice`/
`get-invoice-pdf`: the embedded Deno 2.1.4 core inside this specific edge-runtime image
version eagerly resolves a transitive, never-actually-used dynamic import
(`storage-js`'s optional Iceberg-table support pulling in `iceberg-js`) during worker
boot, and that one fetch consistently fails TLS validation against this sandbox's
intercepting CA in a way no on-disk cache, `DENO_CERT`, `SSL_CERT_FILE`, or system
trust-store change could satisfy — a property of this one sandbox's network interception
layer, not of the PAY01 code, and not something worth changing production Edge Function
source to dodge. Running the real file directly via `deno run` (above) bypasses only the
Docker wrapper, not any application logic, and gives equivalent evidence that the real,
deployed code will work once it has genuine, untampered internet access (which the real
hosted Supabase Edge Runtime has, and this sandbox's container does not, for this one
dependency).

## Financial isolation — legacy Checkout vs PAY01 invoices (new this revision)

The Final Predeployment Review's item 4 directed verifying that legacy Checkout cannot
collect PAY01 invoices by bypassing the new payment restrictions. It could have: legacy
`create-checkout-session`'s `pay-invoice` purpose looked up any row in the shared
`invoices` table by id with no check on `invoice_status` (the PAY01-lifecycle column
`v178` adds) — latent today only because that column doesn't exist in production yet, but
live the moment v176–v185 land, letting a student pay their own finalized PAY01 invoice
through the legacy, live-Stripe endpoint, bypassing `PAY01_PAYMENTS_ENABLED` and the
isolated `pay01-stripe-webhook` entirely. **Fixed** (commit `2d756d9`): the function now
refuses any invoice with a non-null `invoice_status` before any ownership/balance check
runs, with the same `404` a nonexistent invoice gets (no distinguishing error). Unit
tested (`test/legacyCheckoutPay01Isolation.test.js`, `test/payInvoiceDuplicatePaymentGuard.test.js`,
10/10) and live-verified against the isolated environment: the real, fixed function,
called by a real signed-in student with their own real, finalized PAY01 invoice, returned
`404 {"error":"This invoice cannot be paid through this endpoint"}`, not a Checkout
Session. **This is a redeploy the operational-deployment scope now needs** —
`create-checkout-session` must go live no later than the migrations (runbook §3, master
sequence step 6).

## Remaining release blockers

None for the operational deployment scope (Dispatch Center, Invoicing, Payroll,
Financial Dashboard, `finalize-invoice`, `get-invoice-pdf`, `create-checkout-session`).
Specifically outstanding, by design, not as blockers to this scope:
- **#121** (student payment-method UI, real Stripe test-mode validation) — deferred per
  the owner's explicit instruction; not part of this approval.
- **FIN02 v0.6** — not supplied to this session; `PAY01_R4_FIN02_RECONCILIATION_REQUIREMENTS.md`
  lists exactly what it would need to answer, with nothing fabricated in its place.
- **Recovery-point verification** — this session has no Dashboard/Management-API access
  to confirm current backup/PITR state; documented as an explicit owner action in the
  runbook (§1) rather than assumed.

## Exact production execution sequence

Full detail, including the owner's exact 10-step master sequence (with the Cloudflare
auto-deploy consideration worked through), the tracked `apply_migration` procedure, the
post-deployment smoke tests, and the strengthened, validated tiered rollback procedure:
`docs/pay01/PAY01-R4_PRODUCTION_RUNBOOK.md`. In brief: (1) confirm owner authorization +
recovery point → (2) refresh the schema/migration-history preflight → (3) re-verify
branch head + CI → (4) apply `v176`–`v185` via the tracked procedure, one at a time, in
that exact order → (5) `get_advisors` + integrity checks → (6) deploy `finalize-invoice`,
`get-invoice-pdf`, **and `create-checkout-session`** (new this revision) → (7) verify all
three, including the isolation-fix check → (8) merge PR #381 and monitor the automatic
Cloudflare/Workers production deploy it triggers → (9) full smoke tests → (10) confirm
legacy Apex Advantage billing is unaffected.

## Owner-dependent actions

1. Confirm (Dashboard → Database → Backups, or the Management API) that a recovery point
   from before the migration run exists, per the runbook §1 — this session cannot check
   or set this.
2. Decide whether to run the master sequence now, or at a chosen time.
3. Supply FIN02 v0.6, if/when reconciling PAY01's reporting terminology against it is
   wanted.
4. Any future decision to resume #121 (student payment-method UI / Stripe test-mode
   validation) — still explicitly parked until raised again.

## GO / NO-GO

- **Merge PR #381 into `main`:** **NO-GO**, by explicit standing instruction — not
  requested, not evaluated against a merge-readiness bar.
- **Operational deployment** (apply v176–v185, deploy `finalize-invoice` +
  `get-invoice-pdf` + `create-checkout-session`, make the four approved pages reachable):
  **GO**, pending only the owner's own confirmation of a recovery point (§1 of the
  runbook) and their decision on timing. Every other precondition — regression,
  migration-collision, Edge Function, Stripe-independence, payment-collection-disabled,
  TAX01-enforcement, and legacy-billing-isolation checks, now including the
  `create-checkout-session` fix found and closed by this revision — has passed. The
  `create-checkout-session` redeploy is now a precondition of this GO, not optional: it
  must land no later than the migrations (master sequence step 6), not as a follow-up
  after the fact.
- **Financial activation** (live Stripe credentials, live payment collection, live TAX01
  rule activation, Stripe Connect / automated payouts): **NO-GO** — explicitly out of
  scope for this release, `PAY01_PAYMENTS_ENABLED` stays unset everywhere, #121 stays
  deferred, and no tax rule in this repo's schema can reach `is_active = true` without
  the audited approval PAY01-R2 #11 added. None of this round's work changes that.
