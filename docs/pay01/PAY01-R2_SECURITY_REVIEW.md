# PAY01-R2 #10 — Independent Security Review

Status: **DEV/INTERNAL — PR #381 still in draft. Nothing here has been applied to production.**

## Scope and methodology

Per the PAY01-R2 directive's instruction to "adopt the real-RLS (`SET ROLE`) testing
standard discovered in R2 across every new table/sensitive RPC," this review goes further
where the isolated environment built for PAY01-R2 §9 (`docs/pay01/PAY01-R2_ISOLATED_ENV_ACCEPTANCE_TEST.md`)
made it possible: it tests against **real GoTrue-issued JWTs and real PostgREST**, not
`SET ROLE`/`set_config` simulation, and not mocked/embedded Postgres (pglite). A `SET
ROLE` test proves a policy's SQL is correct; it cannot prove what PostgREST actually
returns over HTTP for an anonymous request with no JWT at all, which is exactly where
this review's one critical finding lives.

Six synthetic users signed in for real (`admin`, `instructor`, `founder`, `studentA`,
`studentB`, `studentC` — the same accounts from §9), plus the real anon key (no
authentication at all) and the real service-role key. The harness
(`docs/pay01/scripts/pay01-security-review.mjs`, kept here as evidence; the well-known
public Supabase CLI demo keys it hardcodes are intentionally public and safe to commit —
see §9's environment notes) ran:

- **SELECT scoping** on every table PAY01 added or extended (15 tables) across
  anon / student / instructor / admin / service-role.
- **Direct INSERT** on every one of those tables, checked against the specific
  `42501`/"row-level security policy" rejection, not just "any 4xx" — a generic 4xx can
  come from an unrelated NOT NULL/FK constraint and would prove nothing about whether the
  dangerous default-ACL grants (`arwdDxtm` to `anon`/`authenticated`/`service_role` on
  every new table, documented in §9) are actually neutralized by RLS.
- **Sensitive RPC authorization**: every admin-gated PAY01 function (`void_flight_dispatch`,
  `void_ground_instruction_session`, `void_invoice`, `finalize_invoice`,
  `record_invoice_payment_failure`, `record_external_invoice_payment`, `set_billing_rate`,
  `record_instructor_payout`, `record_meter_replacement`, `record_maintenance_event`,
  `detach_payment_method`) called as anon/student/instructor, requiring a genuine
  authorization-shaped rejection (`is_admin()`'s own "Not authorized..." message, or a
  `REVOKE`-enforced `42501 permission denied for function`), not merely "the call failed
  for some reason."
- **Real cross-account isolation**: studentB's own-scoped reads of `invoices` and
  `flight_dispatches` checked against studentA's real seeded `student_id`, not synthetic
  placeholder rows.
- **Immutability-trigger enforcement regardless of role**: direct UPDATE/DELETE attempts
  on a real finalized invoice, as both admin and service-role, since triggers (unlike
  table grants) are never bypassed by `service_role` or by being an admin.

First pass: two of the eleven RPCs and two of the fifteen tables returned errors that
looked like failures but were actually **test-harness bugs** (wrong parameter names for
`record_meter_replacement`/`record_maintenance_event`/`record_invoice_payment_failure`,
and bogus all-zero UUIDs that hit "not found" before any real authorization code path
could be exercised). Each was re-derived from the actual SQL function signatures and
re-tested with either a real seeded row or a row seeded for the purpose via the
service-role key (which legitimately bypasses RLS, same as the real backend does) — never
assumed passing. That second pass is what surfaced the one real finding below.

**Total checks, final pass: 196. Failures after re-derivation and fixes: 0.**

## Finding 1 (CRITICAL, fixed) — `detach_payment_method()`: null-unsafe `auth.uid()` comparison let an unauthenticated caller detach anyone's payment method

**File:** `portal/supabase-portal-schema-v179-billing-customers.sql` (not yet applied to
production).

```sql
-- before
if v_pm.profile_id <> auth.uid() and not public.is_admin(auth.uid()) then
  raise exception 'Not authorized to remove this payment method';
end if;
```

For a completely unauthenticated (`anon`) caller, `auth.uid()` is SQL `NULL`. `<>` against
`NULL` evaluates to `NULL` (three-valued logic), not `TRUE`. `NULL AND <anything>` is
`NULL`. PL/pgSQL's `IF NULL THEN ... END IF` treats a null condition as **false** — the
branch is skipped, the exception is never raised, and execution falls through to the
`UPDATE` that performs the detach. **Any anonymous caller who knew or guessed a real
`payment_method_id` could detach it — no authentication of any kind required.**

Confirmed live against the isolated stack before the fix: an anon REST call to
`rpc/detach_payment_method` against a real seeded payment method returned **`204`
(success)**. `is_admin(NULL)` itself is safe (it uses `exists(...)`, which can never
return `NULL`), so this was isolated to this one `<>` comparison — grepped for the same
pattern (`<> auth.uid()` / `auth.uid() <>` / `!= auth.uid()`) across every PAY01 file
(v176–v185); no other instance exists.

**Fix:** replace `<>` with the null-safe `IS DISTINCT FROM`:

```sql
if v_pm.profile_id is distinct from auth.uid() and not public.is_admin(auth.uid()) then
```

Verified live after the fix: the same anon call now returns `400 "Not authorized to
remove this payment method"`, and the row's `status` stays `active`. The owning student
can still detach their own method (`204`); a different student and an instructor are
still correctly rejected with the real "Not authorized" message (tested against a real
seeded row, not a fabricated UUID, so "not found" can never masquerade as "authorized").

**Regression test added:** `portal/test/billingCustomers.pglite.test.js` — "rejects an
anonymous (unauthenticated) caller, not just a different student." This also surfaced that
an *existing* test ("a second default is fine once the first is detached") had been
unknowingly relying on the bug to pass (it called `detach_payment_method` without ever
authenticating as the owning student) — fixed to authenticate properly rather than
papering over the regression.

This is exactly the category of bug `SET ROLE`/pglite testing structurally cannot catch:
every pglite test that calls `asUser(x)` sets a real (non-null) uid first, so `auth.uid()`
is never actually `NULL` in any of those tests. Only a real anonymous HTTP request (or a
pglite test that deliberately never calls `asUser` at all, which the new regression test
now does) exercises this path.

## Finding 2 (fixed, lower severity) — `invoices` had no DELETE immutability guard

**File:** `portal/supabase-portal-schema-v178-invoice-lifecycle.sql` (not yet applied to
production).

Every other audit/ledger table PAY01 added guards both UPDATE and DELETE with a `before
update or delete` trigger: `invoice_line_items`, `payments`,
`instructor_compensation_entries`, `aircraft_meter_replacements`, `billing_rates`,
`maintenance_events`, `invoice_pdf_snapshots`. `invoices` itself — the parent record whose
own line items are fully protected — only had `before update`. A finalized or void
invoice could be deleted outright by a direct admin or service-role call, with nothing but
an *incidental* foreign-key constraint from `invoice_line_items` standing in the way (which
only holds for as long as line items exist; `finalize_invoice()` always creates them
together with the parent, but nothing in the schema *requires* that invariant to hold
forever).

Confirmed live before the fix: both an admin REST call and a direct service-role call
successfully blocked on `UPDATE` (the existing trigger correctly fired), but a `DELETE` of
the same finalized invoice was rejected only by the FK constraint (`23503`), not by any
invoice-specific guard.

**Fix:** extended `invoices_guard_finalized_immutability()` to handle `TG_OP = 'DELETE'`
(blocking delete of a `finalized` or `void` invoice; a `draft` invoice, with no lifecycle
commitment yet, remains deletable) and changed the trigger to `before update or delete`.

Verified live after the fix: the same admin DELETE now returns `400 "Invoice ... is
finalized and cannot be deleted"`.

**Regression tests added:** `portal/test/invoiceLifecycle.pglite.test.js` — a finalized
invoice cannot be deleted; a void invoice cannot be deleted; a draft invoice (with its line
items removed first, to isolate the trigger from the unrelated FK) still can be.

`flight_dispatches` has no equivalent `_guard_immutability` trigger at all (only the admin
RLS policy and the lifecycle functions' own validation) — this was **not** treated as the
same class of gap, since `flight_dispatches` is a live operational record with its own
`void_flight_dispatch()` lifecycle action, not a strict append-only ledger like the tables
above; redesigning its trigger model was out of scope for this review and is noted here
only so it isn't silently assumed equivalent. `tax_rules` likewise has no DELETE guard, but
this was confirmed intentional: it is a mutable admin-managed configuration table (`for
all` admin policy, only an `updated_at`-bump trigger), unlike `billing_rates`'
append-only, date-ranged rate history.

## Everything else: confirmed secure, no changes needed

- **Default-privilege finding** (every new PAY01 table automatically grants
  `anon`/`authenticated` full `arwdDxtm` at the Postgres default-ACL level, documented in
  §9 as a Supabase platform default, not an Apex misconfiguration) is **neutralized by RLS
  in every case tested** — 15 tables × up to 6 roles × INSERT, all 196 final checks
  passing, confirms RLS policies (or, for 3 tables, the simple absence of any INSERT
  policy at all combined with RLS being enabled) are the actual enforcement boundary, as
  intended.
- **Every admin-gated RPC** correctly rejects anon/student/instructor with a real
  authorization-shaped error once tested with syntactically valid arguments (see
  methodology above on the first-pass test-harness bugs).
- **`record_invoice_payment()` and `record_invoice_payment_failure()`** (the two
  webhook-only functions) are protected by `REVOKE ALL ... FROM public, anon,
  authenticated` rather than an in-function `is_admin()` check — confirmed live: anon
  gets `401`, student/instructor get `403`, both with the real Postgres
  `42501 permission denied for function` error, meaning PostgREST never even considers the
  call authorized at the grant layer, before any function body logic runs at all.
- **Cross-account isolation** is real, not just policy text: studentB's own-scoped reads
  never returned a row carrying studentA's real `student_id`, tested against actual
  seeded rows for both students.
- **service-role legitimately bypasses RLS** (by design — it's how the webhook and
  finalize-invoice Edge Functions write) but **never bypasses a trigger** — confirmed live
  that a direct service-role UPDATE of a finalized invoice's `amount_cents` is blocked
  identically to an admin's attempt.
- **`is_admin(NULL)`** (used throughout every admin-gated function) is safe by
  construction — it is defined with `exists(select 1 from profiles where id = p_uid and
  role = 'admin')`, and `exists()` of a query with an impossible `id = NULL` condition
  always returns `false`, never `NULL`. This only matters because Finding 1 shows that a
  function combining `is_admin()` with its own hand-written null-unsafe comparison can
  still have a gap even when `is_admin()` itself is correct.

## What this review did not (and could not) cover

- **Stripe test-mode payment flows** (#121: real SetupIntent/PaymentIntent creation,
  webhook signature verification, 3DS, ACH, disputes) remain explicitly deferred per the
  user's "Skip that for now" — this review covers authorization and data-isolation
  correctness of the tables/RPCs those flows will eventually use, not the flows
  themselves.
- **The Edge Runtime network-sandboxing blocker** documented in §9 (layer 2: no outbound
  route to `registry.npmjs.org` from inside this session's Docker containers) still means
  `finalize-invoice`/`get-invoice-pdf`/`pay01-stripe-webhook` could not be exercised as
  deployed Edge Functions in this pass either — the RPCs and triggers those functions call
  into (`finalize_invoice()`, the payment-recording RPCs, the PDF-snapshot trigger) were
  tested directly, which is the actual authorization-and-data boundary; the Edge Function
  layer itself is a thin HTTP wrapper around them.
- This is a point-in-time review of the PAY01-specific surface (v176–v185) only, not a
  full-application security audit.
