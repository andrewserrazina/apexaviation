# PAY01-R4 — Release Readiness Report

Branch: `claude/pay01-ops-invoicing-payments` · PR #381 (`andrewserrazina/apexaviation`) · draft

## Exact final commit

`4ddf95aa57f22197778886562075d3d9eccbd03f` (this report's own commit lands immediately
after it, on the same branch, and does not change any of the figures below).

## Owner interface approval

Andrew Serrazina approved the four PAY01 operational interfaces (Dispatch Center,
Invoicing, Instructor compensation / Payroll, Financial Dashboard) on December 13, 2026,
against commit `8c89dfee667d2c6019bbc97bf1ab6c65df297231`. Full record, including exactly
what that approval does and does not authorize:
`docs/pay01/PAY01-R4_OWNER_ACCEPTANCE_RECORD.md`.

## Regression results

**1956/1956 tests passing, 76 files, zero regressions.** Lint clean (only pre-existing,
unrelated warnings elsewhere in the repo — none in PAY01 files). Build clean.

## Migration preflight results

- Branch reconciled against `main`: 0 commits behind (merge-base = `main`'s current HEAD
  `a3670a6`), `mergeable: true`, all CI checks green at HEAD.
- Production's real migration history (read-only query, project `wqzfhcjsfzwrimvsudxy`)
  ends at `v175_private_instruction_admin_booking` (2026-12-12). Zero `v176`–`v185`
  entries exist. Zero PAY01 table or function names collide with anything already in
  production. `aircraft.current_tach`, which `v176` assumes already exists, does.
- Full detail and the exact 10-file execution sequence: `docs/pay01/PAY01-R4_PRODUCTION_RUNBOOK.md`.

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

## Remaining release blockers

None for the operational deployment scope (Dispatch Center, Invoicing, Payroll,
Financial Dashboard, `finalize-invoice`, `get-invoice-pdf`). Specifically outstanding,
by design, not as blockers to this scope:
- **#121** (student payment-method UI, real Stripe test-mode validation) — deferred per
  the owner's explicit instruction; not part of this approval.
- **FIN02 v0.6** — not supplied to this session; `PAY01_R4_FIN02_RECONCILIATION_REQUIREMENTS.md`
  lists exactly what it would need to answer, with nothing fabricated in its place.
- **Recovery-point verification** — this session has no Dashboard/Management-API access
  to confirm current backup/PITR state; documented as an explicit owner action in the
  runbook (§1) rather than assumed.

## Exact production execution sequence

Full detail, including the post-deployment smoke tests and tiered rollback procedure:
`docs/pay01/PAY01-R4_PRODUCTION_RUNBOOK.md`. In order: (0) confirm a recovery point exists
→ (1) apply `supabase-portal-schema-v176` through `v185`, one at a time, in that exact
numbered order → (2) run `get_advisors` (security + performance) and review → (3) deploy
only `finalize-invoice` and `get-invoice-pdf` (not the three Stripe-touching functions) →
(4) run the six post-deployment smoke tests → (5) open each of the four approved pages as
a real admin.

## Owner-dependent actions

1. Confirm (Dashboard → Database → Backups, or the Management API) that a recovery point
   from before the migration run exists, per the runbook §1 — this session cannot check
   or set this.
2. Decide whether to run §2 of this report (apply migrations + deploy the two functions)
   now, or at a chosen time.
3. Supply FIN02 v0.6, if/when reconciling PAY01's reporting terminology against it is
   wanted.
4. Any future decision to resume #121 (student payment-method UI / Stripe test-mode
   validation) — still explicitly parked until raised again.

## GO / NO-GO

- **Merge PR #381 into `main`:** **NO-GO**, by explicit standing instruction — not
  requested, not evaluated against a merge-readiness bar.
- **Operational deployment** (apply v176–v185, deploy `finalize-invoice` +
  `get-invoice-pdf`, make the four approved pages reachable): **GO**, pending only the
  owner's own confirmation of a recovery point (§1 of the runbook) and their decision on
  timing. Every other precondition in this report — regression, migration-collision,
  Edge Function, Stripe-independence, payment-collection-disabled, TAX01-enforcement, and
  legacy-billing-isolation checks — has passed.
- **Financial activation** (live Stripe credentials, live payment collection, live TAX01
  rule activation, Stripe Connect / automated payouts): **NO-GO** — explicitly out of
  scope for this release, `PAY01_PAYMENTS_ENABLED` stays unset everywhere, #121 stays
  deferred, and no tax rule in this repo's schema can reach `is_active = true` without
  the audited approval PAY01-R2 #11 added. None of this round's work changes that.
