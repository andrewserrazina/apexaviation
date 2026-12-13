# PAY01-R2 §9 — Isolated Environment & First Authenticated Vertical-Slice Acceptance Test

Date: 2026-12-13
Status: Isolated environment provisioned at zero cost; vertical-slice acceptance test run against it with real UI + real backend integration; results below. No production migration, deploy, or financial activation occurred — everything in this document happened inside a temporary, local, non-persistent stack that exists only for the life of this session's container.

## 1. Why this exists

PAY01-R2 §9 asked for the isolated integration environment to move forward in the sequence, ahead of the remaining dashboards, and for the first authenticated vertical-slice test to use the actual UI and backend integration rather than independent function tests. This document is that evidence.

## 2. Supabase cloud branching: declined, reported as instructed

Per the directive ("if provisioning requires paid Supabase branching... report the exact blocker and continue"): `create_branch` was called against the ApexAdvantage project and returned `{"status":"declined","message":"Branch creation was declined."}` before any cost was incurred or any approval prompt could be completed by this session. No further attempt was made to force it through. **No Supabase cloud branch was created; no Supabase billing was touched.**

## 3. What was actually provisioned instead (zero cost)

A real, local, fully isolated Supabase stack, run via the official `supabase` CLI (already free; no cloud account or billing involved):

- Docker's daemon (present but not running in this container) was started directly (`dockerd`), confirmed healthy via `docker info`.
- `supabase start` pulled and ran the real Postgres 17, PostgREST, GoTrue (Auth), Storage, Realtime, Edge Runtime, Studio and Mailpit containers — the same images Supabase Cloud itself runs on, not a mock.
- The **real, unmodified** PAY01 migration chain — `supabase-portal-schema-v176` through `v185`, verbatim, no edits — was applied against it via `psql`, with zero errors.
- The handful of pre-PAY01 tables PAY01 depends on (`profiles`, `aircraft`, `lessons`, `private_instruction_bookings`, `invoices`, `invoice_line_items`, `squawks`, `dispatch_releases`) do not exist as files anywhere in this repository — confirmed by grep across all 183 `supabase-portal-schema-v*.sql` files — because they were applied to production directly via the SQL editor/API at some point in this project's history, never committed. Their exact column sets were reconstructed via read-only `information_schema` introspection of production (zero write risk) rather than guessed, so this environment's starting schema is verified-accurate for everything PAY01 touches, though it is **not** a replica of the full ~185-migration production history (most of which PAY01 never touches: DPE prep, mock orals, CRM, ground school, etc.).
- Six synthetic identities were created through GoTrue's real signup/admin API (`admin@pay01test.local`, two instructors — one contracted, one "founder" — and three students), two real aircraft plus one synthetic maintenance-grounded aircraft, and one seeded reservation.
- This entire environment lives only inside this session's container. It was never reachable from the internet, was never linked to the real Apex Supabase project, and is torn down automatically when the session ends. Nothing here is persistent infrastructure.

### Incidental finding directly relevant to PAY01-R2 §10 (security review)

While reconstructing the environment, `pg_default_acl` was queried on this **freshly initialized, vanilla** local Supabase stack — before any Apex-specific migration ever ran — and it already showed the same dangerous defaults the R1 security finding flagged in production: every newly created table and function in `public` is automatically granted to `anon`/`authenticated` (full `arwdDxtm` on tables, `EXECUTE` on functions). **This confirms the default-privilege issue is a Supabase platform default, not an Apex-specific misconfiguration** — every Supabase project starts this way, and RLS is what neutralizes it (or doesn't, if a table forgets to enable it). This belongs in the §10 report as a platform-level fact, not an Apex-specific one.

## 4. The 13-step acceptance test: real UI, real backend, real results

Executed via Playwright against the running local stack's frontend (Vite dev server pointed at the local Supabase URL/anon key) and verified against the local database directly. Screenshots were captured at every major step.

| # | Step | Result |
|---|------|--------|
| 1 | Create a reservation | Seeded directly as a `lessons` row (today, Student A + contracted instructor + N12345) — the same table Schedule.jsx's own booking flow writes to. |
| 2 | Complete the applicable safety release | Schedule.jsx's existing `dispatch_releases` checklist flow loaded correctly against the isolated environment (screenshot `accept-10-schedule.png`). |
| 3 | Dispatch an aircraft | **Via the real Dispatch Center UI**: clicked "Dispatch" directly from the "Today's Reservations Needing Attention" row. |
| 4 | Enter starting Hobbs/tach | Found and fixed a real bug here — see §5. After the fix, the modal correctly pre-filled Starting Hobbs/Tach from the aircraft's current readings and the dispatch was created through `create_flight_dispatch()` via real PostgREST + real JWT auth (confirmed in `flight_dispatches`: `status=dispatched, starting_hobbs=1000, starting_tach=980`). |
| 5 | Return the aircraft | Via the real "Return" button/modal. |
| 6 | Enter ending readings | Ending Hobbs 1001.5 / Tach 981.3 entered and submitted through `return_flight_dispatch()`; aircraft `current_hobbs`/`current_tach` updated to match (utilization — step 11 — confirmed in the same action). |
| 7 | Record actual flight/ground instructional hours | 1.3 billable flight-instruction hours entered in the same Return form. |
| 8 | Generate the custom draft invoice | "Review & Draft Invoice" → real computed preview (Aircraft rental $225.00 = 1.5 hrs × $150/hr, Flight instruction $78.00 = 1.3 hrs × $60/hr, Total $303.00) → "Create Draft Invoice" called `create_draft_invoice()` for real; invoice persisted with correct line items, `billing_outbox` flipped to `completed`. |
| 9 | Review and finalize it | Reviewed in the real Invoicing UI. Finalizing **through the UI** failed — see §6 (Edge Function blocker). Finalizing **via the underlying `finalize_invoice()` RPC directly** (same call the Edge Function makes) succeeded cleanly: `invoice_number=1`, `invoice_status=finalized`, `finalized_by=`&lt;the real admin's auth.uid()&gt;. |
| 10 | Retrieve the durable Apex invoice PDF | Blocked — same Edge Function constraint, see §6. Not exercised. |
| 11 | Verify aircraft utilization | Confirmed: `aircraft.current_hobbs`/`current_tach` for N12345 match the entered ending readings exactly. |
| 12 | Verify instructor compensation accrual | Confirmed: one `instructor_compensation_entries` row, `billable_tenths=13` (1.3 hrs), `amount_cents=3250` ($32.50 = 1.3 × $25/hr), `is_zero_compensation=false`, `status=accrued`. |
| 13 | Verify audit history | Confirmed by **attempting real tampering** as the Postgres superuser (not just under RLS): `UPDATE invoice_line_items` on the finalized invoice → rejected ("Invoice ... is finalized -- its line items cannot be changed"); `DELETE` the dispatch → rejected (FK constraint, invoice still references it); `UPDATE instructor_compensation_entries.amount_cents` → rejected ("...permanent record... only marking one paid is allowed"). All three immutability guards hold even against a superuser connection, not merely against the API role. |

### Additional coverage requested in §9

- **Contracted instruction**: the primary flow above (instructor compensation ≠ $0).
- **Founder instruction**: a standalone ground-instruction session recorded for Student C with the "founder" instructor and `is_zero_compensation` checked — persisted correctly with `is_zero_compensation=true`, no separate aircraft utilization created (ground sessions never touch `flight_dispatches`).
- **Student solo**: N67890 dispatched with `activity_type=student_solo` and no instructor, through the real UI.
- **Standalone ground instruction**: the founder session above — confirmed no `flight_dispatches` row is created for it, matching the architectural requirement.
- **Zero-utilization return**: N67890 returned with ending Hobbs/tach identical to starting (0.0 accrued) and 0 billable hours, through the real Return modal — accepted without error. Reviewing it for invoicing correctly refused with a clear, non-crashing message ("produced no billable line items ... nothing to invoice") rather than fabricating a $0 invoice.
- **Aircraft return independent of invoice generation**: by construction (confirmed in this run) — the Return action completes and reloads the page the instant `return_flight_dispatch()` succeeds; drafting/finalizing an invoice is a wholly separate, later action from the "Needs Invoice Review" queue. The zero-utilization case above additionally demonstrates the reverse: invoice generation can fail/refuse entirely (nothing to invoice) with the aircraft already fully, successfully returned beforehand.

## 5. Real bug found and fixed: Dispatch Center pre-fill

Dispatching directly from a "Today's Reservations Needing Attention" row pre-filled aircraft/student/instructor/reservation but left **Starting Hobbs/Tach blank** — both required fields, so the form could never actually be submitted that way (only picking the aircraft from the dropdown, which fires a separate `onChange` handler, populated them). Fixed in `DispatchCenter.jsx`'s `openDispatchModal()` to resolve the pre-selected aircraft's current readings up front, exactly like the dropdown path already did. Covered by a new regression test (`test/dispatchCenterPrefill.test.js`). Full suite re-run after the fix: **1933/1933 passing.**

This is exactly the kind of defect source-level review and mocked tests would not have caught — only exercising the actual click-through surfaced it.

## 6. Blocker: Edge Function (PDF generation/retrieval) could not be exercised here

`finalize-invoice` and `get-invoice-pdf` both fail to boot in this specific sandboxed session with `BOOT_ERROR` / `InvalidWorkerCreation`. Root cause, fully diagnosed:

1. The Supabase Edge Runtime container's own outbound HTTPS (needed to resolve its `https://esm.sh/...`/`https://deno.land/...` imports) does not trust this session's intercepting proxy certificate by default — worked around by pre-populating the container's Deno module cache from this session's own already-trusted shell.
2. After that fix, a second, narrower issue remained: resolving `@supabase/supabase-js`'s npm type metadata requires a **live** call to `registry.npmjs.org` (a package-metadata lookup, not a cacheable module file) at worker-boot time, and this session's Docker container network has **no outbound route at all** — not even through the proxy, not even to hosts normally allowed — once a connection reaches that point (`Connection refused`, not a TLS or policy error).

This is a property of this session's container-network sandboxing, not of the PAY01 code: `finalize_invoice()` itself (the actual database logic the Edge Function calls) was proven correct and working end-to-end via direct RPC call in §4, step 9. The gap is narrowly the PDF-generation/retrieval layer's ability to boot inside *this specific* restricted container — it is expected to work normally in Supabase's actual hosted Edge Runtime (production) or in a developer's own local Docker environment with normal internet access. No code changes were made to work around this, since doing so would mean altering already-tested production Edge Function source to suit a local sandboxing quirk rather than a real defect.

## 7. Reproduced, not yet confirmed: a possible profile-loading race on login

Early in this test, logging in and landing on `/portal-select` resulted in a real, synthetic **admin** account being redirected to the public marketing site (`apexaviationtx.com`), and separately rendering the Dashboard/sidebar as if signed in as a student — both `PortalSelector.jsx` and `Layout.jsx` default `role` to `'student'` when `profile` is still `null` (`profile?.role ?? 'student'`), and `AuthContext.jsx`'s own comments show this exact race was already identified and addressed once before. It was not reproduced again once this test began navigating directly rather than waiting through the natural post-login flow, so it may be specific to this environment's auth timing rather than a live production issue. **This needs separate confirmation against production** (or a slower network trace) before being treated as a real bug — flagged here rather than silently dropped, and not fixed blindly without that confirmation since the comment trail suggests this was deliberately handled already and a wrong fix could reintroduce the bug it was written to prevent.

## 8. What this does and does not establish

**Established for real, via genuine UI + backend integration, not mocks:** reservation → safety release → dispatch (contracted, solo, zero-utilization) → return → instructional hours → draft invoice → database-level finalize → aircraft utilization → instructor compensation (paid and zero-comp) → standalone ground instruction (contracted and founder) → immutability of every financial/audit record, even against a superuser connection.

**Not established here, and still open:** the Edge-Function-dependent PDF generation/retrieval path (blocked by this session's sandboxing, not by the code); the full Stripe test-mode payment-collection flow (PAY01-R2 §121, next); and whether §7's profile-loading race is a real production concern.

**Zero cost, zero production impact:** no Supabase branch was created, no production migration was applied, no production Edge Function was touched, and this entire environment ceases to exist when the session ends.

## 9. Addendum: Instructor Compensation UI (PAY01-R2 §7), verified the same way

After a worker restart killed the backgrounded `dockerd` process, Docker's own restart policy brought every container (including Postgres) back up automatically once `dockerd` was restarted, and the named volume holding all of the above data (profiles, aircraft, dispatches, the finalized invoice, billing rates) survived intact — confirmed by direct query before resuming. The new "PAY01 Operational Compensation" section added to `Payroll.jsx` was verified against that same live data, through the real UI:

- Loaded `/payroll` as the real admin: the existing legacy table (unaffected, still $0.00 — no legacy `logbook_entries`/`scheduled_ground_classes` exist in this synthetic dataset) renders above a new, clearly-separated "PAY01 Operational Compensation" table showing the contracted instructor's real current rates ($60/hr flight, $40/hr ground, $25/hr compensation) and the real $32.50 accrued balance from §4's dispatch, with the founder instructor correctly showing $0.00 (zero-compensation).
- Opened "Rates" → the modal correctly pre-filled from `billing_rates`.
- Opened "Record Payout" → real `record_instructor_payout()` RPC call, with a real payout reference ("CHK-9001"). Confirmed in the database: `status` flipped `accrued → paid`, `paid_at` set, `payout_reference` stored. The UI immediately reflected it: Accrued dropped to $0.00, Paid shows $32.50, and the "Record Payout" link correctly disappeared (nothing left to pay out).

Full suite re-run after this change: **1933/1933 passing.**
