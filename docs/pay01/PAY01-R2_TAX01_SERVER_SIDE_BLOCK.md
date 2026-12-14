# PAY01-R2 #11 — TAX01 Preservation + Server-Side Finalize Block

Status: **DEV/INTERNAL — PR #381 still in draft. Nothing here has been applied to production.**

## What this closes

PAY01-R2 §11: *"Maintain TAX01 classifications as configurable, unapproved production
rules until written tax guidance is obtained"* / *"Do not presume the combined Taylor tax
rate applies universally."* Before this work, `tax_rules.is_active` was the **only** gate
between "a rule exists in the table" and "a real invoice gets taxed by it" — a single
boolean, with no record of who decided to flip it or why, and no server-side check that
the amount actually charged on any given invoice matched what that rule computes.
`billingEngine.js`'s `applyTax()` tax computation happens **client-side**, in the browser,
and the result was passed to `create_draft_invoice()` as an opaque already-computed
dollar amount — the server never re-derived it. That is an acceptable trust boundary for
most line items (a staff-reviewed, admin-only `create_draft_invoice()` call), but tax is
explicitly the one category §11 singles out as needing stronger protection than "trust
the admin's browser."

## Two changes

### 1. `tax_rules` (v184, not yet applied) — activation requires a recorded approval

Added `approved_by uuid references profiles(id)` and `approved_at timestamptz`, with a
check constraint: `is_active = false OR (approved_by IS NOT NULL AND approved_at IS NOT
NULL)`. Neither column is ever trusted from the client — a trigger unconditionally
re-stamps both to the real authenticated caller and `now()` whenever a row is active, so
a submitted `approved_by` can never be spoofed to attribute the decision to someone else.
Deactivating a rule clears the approval, so reactivating it later requires a fresh,
explicit act, not a silently-reused stale one.

Verified live: `insert ... (is_active: true, approved_by: <spoofed-other-admin-uuid>)` as
the real admin resulted in `approved_by` = the real admin's own id, never the spoofed
value, and `approved_at` within seconds of the real clock (not backdated). A direct insert
with the trigger disabled confirmed the check constraint itself is a backstop independent
of the trigger.

### 2. `create_draft_invoice()` / `finalize_invoice()` (v178, not yet applied) — tax is re-derived server-side, never trusted from the client

`create_draft_invoice()` now sums every submitted `kind: 'tax'` line item and compares it
against what it independently computes from the currently active (and, per the above,
currently approved) `tax_rules` rows applied to the submitted non-tax line items' own
`kind`s. A tax line item with no active rule behind it at all, or one whose amount
doesn't match the server's own computation (beyond a few cents' multi-classification
rounding tolerance), is rejected outright — the invoice is never created.

`finalize_invoice()` repeats the same re-derivation at the point of no return, against
the invoice's own already-stored line items, so a rule deactivated (or changed) in the
gap between drafting and finalizing blocks finalization rather than silently finalizing a
now-unbacked tax charge.

Verified live, in sequence, as the real admin:
1. A tax line with no matching active rule → rejected: *"a tax line item totaling 500
   cents was submitted but no active, approved tax rule accounts for it."*
2. Activated `aircraft_rental` at 8.25% → `approved_by`/`approved_at` correctly
   auto-stamped.
3. A draft with the correctly-computed tax (`$100.00 × 8.25% = 825¢`) → accepted.
4. Finalizing that draft while the rule is unchanged → succeeds.
5. A second draft with the same correct tax, then the rule deactivated before finalizing
   → rejected: *"Invoice ...'s tax (825 cents) no longer matches what currently active,
   approved tax rules compute (0 cents) — the tax configuration changed since this draft
   was created; void it and re-draft."*

## Why this is a dependency-ordering change, not just a feature

`create_draft_invoice()`/`finalize_invoice()` (v178) now reference `tax_rules` (v184) —
a migration written after it. This is safe for production (migrations apply in numbered
order as one PAY01-R2 release; plpgsql function bodies aren't validated against the
catalog until actually called, and nothing calls these functions until the whole set is
applied), but it broke four pglite test bootstraps that deliberately apply only a subset
of migrations (`paymentCollection`, `invoicePdfSnapshots`, `externalPayments`,
`invoiceLifecycle`) since none of them previously needed `tax_rules` to exist. Each now
also loads v184 in its bootstrap. All affected suites re-run clean; full portal suite:
**1956/1956 passing** (net +12 from this change: 8 new tests here, same count carried
forward from PAY01-R2 #10's regression tests).

## What was deliberately left alone

- `billingRates`' own activation path (`set_billing_rate()`) is unaffected — it is a plain
  admin-managed rate table, not the specific TAX01/legal-liability concern §11 names.
- The client (`DispatchCenter.jsx`/`invoiceDrafting.js`) was not changed. The server-side
  block is the authoritative fix; the client already surfaces RPC errors generically on a
  failed draft/finalize call, so a rejected tax amount shows as an error to staff rather
  than silently failing.
- No existing `tax_rules` row in the isolated test environment (the synthetic
  `texas_sales_tax_synthetic_test` row from PAY01-R2 §9) was left active across this
  change — it predates the approval requirement and was deactivated before the new check
  constraint was added, consistent with it never having gone through a real approval.
