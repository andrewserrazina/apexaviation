# AO-OPS-004 Phase 1: independent-client scheduling

Staff can book a lesson for someone who has no portal account (flight review, IPC, checkout, discovery flight and so on).

## Behaviour

- **Schedule:** choose Existing student, Existing independent client, or New independent client. Only a name is required for a new client; email and phone are optional.
- **Calendars and dashboards:** the client's name shows in Schedule, Operations Calendar, Dashboard, Instructor Hub and Dispatch Center.
- **Dispatch:** independent-client lessons cannot be dispatched, released or used for a ground session. The UI hides those actions and database triggers enforce it. Dispatch still requires a student record.
- **Unchanged:** `create_flight_dispatch()`, aircraft grounding holds, the N3939K picker guard, student lesson requests, billing.

## Release order (not performed)

1. Owner approves and applies `portal/supabase-portal-schema-v199-independent-client-scheduling.sql`.
2. Deploy the portal.

The order matters: the new build selects `independent_clients` and writes `lessons.client_type`, so deploying it first breaks lesson loading and booking.

Rollback: redeploy the previous build, then run the `.rollback.sql` file. It refuses to run while independent-client lessons exist.

## Before applying

- Confirm v199 is still unreserved in the production migration ledger.
- Tracked SQL only grants admins write access to `lessons`. Check whether production lets instructors insert lessons; this change does not alter that.
- `dispatch_releases` has no tracked definition. Its trigger is created only if the table has a `lesson_id` column; confirm that column is a `uuid`.

## Not in Phase 1

Editing or merging client records, converting a client into a student, dispatching independent clients, and billing them.
