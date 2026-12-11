# send-lifecycle-emails source reconciliation record (OPS01-R3)

Status: **Reconciliation complete in the repository. NOT deployed.**
Owner authorization is required before this function is redeployed —
see "Deployment runbook" below.

## 1. Background

`send-lifecycle-emails` (Supabase Edge Function, `verify_jwt: false`,
project `ApexAdvantage` / `wqzfhcjsfzwrimvsudxy`) carries the business
phone number in its forced-inline email-template footer, same as
`stripe-webhook`, `create-checkout-session`, and `create-free-account`.
Those three were redeployed and verified during OPS01-R1. This one
(OPS01-R2) was not: the pre-deploy comparison step found that the live
function (v71) contains an "urgent checkride-prep upsell" send-slot
reservation feature that does not exist anywhere in this repository's
git history, on any branch (confirmed via `git log --all -S` on its
distinguishing strings). Deploying the repo's then-current source would
have silently removed that live feature. OPS01-R2 stopped before
deploying and reported this; see `docs/BUSINESS_CONTACT.md`'s prior
"Blocked" section (now superseded by this document) for that report.

OPS01-R3's owner decision: **preserve the live urgent-upsell feature.
Do not retire it.** This document records how that was done, what was
verified, and what deployment still requires.

## 2. Source preservation (OPS01-R3 §1)

- Live source re-fetched fresh via the Supabase MCP (`get_edge_function`,
  project `wqzfhcjsfzwrimvsudxy`, slug `send-lifecycle-emails`).
  Metadata: `id: 78340110-8649-439e-95da-f4c196758e32`, `status: ACTIVE`,
  `version: 71`, `verify_jwt: false`, `import_map: false`,
  `created_at: 1783279048299`, `updated_at: 1793661898235`,
  `ezbr_sha256: ae1cdb44d92601979b7cd12243f05682d1354de1c677e67587dedf1988cd33a9`
  (Supabase's own deployed-bundle hash — an artifact hash, not a hash of
  the raw source text).
- Raw fetched source text's own SHA-256 (computed locally, a *different*
  artifact from `ezbr_sha256` above — documented separately so the two
  are never conflated):
  `91540cbe2d8cb4e7c78bd7f1072c8352c944c81cf786912918088cad9a7fff32`
- This exact text is committed at
  `docs/lifecycle-email-reconciliation/send-lifecycle-emails_DEPLOYED_v71_backup.ts`
  — a durable, repo-tracked copy (not session scratchpad), confirmed
  byte-identical (`diff` clean, identical SHA-256 above) to a second,
  independent fetch taken immediately before writing this report. Both
  fetches returned the same `ezbr_sha256` and `version: 71` — production
  has not changed between OPS01-R2 and this reconciliation.
- A credential-shaped-string scan
  (`sk_live|sk_test|whsec_|sbp_|eyJhbGciOi|AKIA[0-9A-Z]{16}|-----BEGIN`)
  against this backup returned **no matches** — confirmed clean of
  exposed credentials before committing it to the repository.

## 3. What changed in the repository (OPS01-R3 §2)

### 3.1 The ported feature

Inserted into `portal/supabase/functions/send-lifecycle-emails/index.ts`,
immediately after the existing `allQuestions` setup and before the
Reactivation-priority block, ported verbatim (logic, not reformatted)
from the live v71 source:

- `rotationDay` / `rotatedProfiles`: a daily-rotating sort over the
  profiles query's own results — `checkride_timing` urgency
  (`within_14_days` before `within_30_days` before everyone else)
  strictly outranks rotation; *within* a tier, a day-seeded hash of
  `profile.id` decides order, and that seed changes every 24h.
- A loop over `rotatedProfiles` that reserves up to **3** of the run's
  send slots for eligible members (has an email, not opted out of
  marketing, not already `checkride_prep_unlocked`, `checkride_timing`
  in `within_14_days`/`within_30_days`), calling the existing
  `processCheckrideUpsell(supabase, profile, results)` for each —
  tracked via two new result counters, `urgent_upsell_attempted` and
  `urgent_upsell_sent`.
- The loop breaks immediately once 3 sends have gone out, or once the
  shared `results.__sendBudget` crosses either global cap
  (`GLOBAL_SEND_SUCCESS_CAP` / `GLOBAL_SEND_FAILURE_CAP`) — a cheap
  pre-filter so a capped-out run doesn't even attempt the reserved
  slots, not a second/parallel cap mechanism.
- The main per-profile loop below it was changed from
  `for (const profile of profiles ?? [])` to
  `for (const profile of rotatedProfiles)` — matching the live source's
  own ordering for that loop too. Without this, that loop would keep
  processing profiles in fixed ascending-id order even though the
  reservation above it rotates daily, which would just move the same
  starvation failure mode one loop down (the lowest-id profiles would
  still permanently win every other campaign's limited global send
  caps). This is the live source's actual behavior, not an extension of
  it.

### 3.2 Protections preserved, and how

Every protection OPS01-R3 §2 named is preserved, unchanged, by
construction:

| Protection | Mechanism | Changed? |
|---|---|---|
| Unsubscribe/opt-out | Inline `profile.email_marketing_opt_out` check in the reservation loop; `marketingSuppressed` check (unchanged) still gates the main loop's own call | No — same effective rule, enforced at both call sites |
| Per-day-stage dedup / send cadence | Entirely inside `processCheckrideUpsell` (`hasMilestoneFired`/`markMilestoneSent`, `CHECKRIDE_TIMING_SCHEDULES`) | No — that function itself was not touched |
| Global send caps + 24h cross-campaign cooldown | `processCheckrideUpsell` already calls `sendEmail(..., { marketingRecipientCap: true })`, same as every other campaign | No |
| Already-unlocked exclusion | Inline `profile.checkride_prep_unlocked` check (redundant with `processCheckrideUpsell`'s own, cheaper to skip before the call for only 3 reserved slots) | No |
| Entitlement/eligibility (`checkride_timing` bucket) | Inline filter to `within_14_days`/`within_30_days` only | No |

### 3.3 The repo's own undeployed-looking "fix" — resolved, not a conflict

OPS01-R2's report described a second apparent divergence: the repo's
`main`, in the same area, had a reordering of five follow-up calls plus
an early-exit fix citing a production `WORKER_RESOURCE_LIMIT` incident,
which looked like it might be an *undeployed* repo-only change competing
with the live urgent-upsell feature. Re-examining this during
reconciliation with a full opcode-level diff (not a first/last spot
check) showed this characterization was **incorrect**: that reordering
and the resource-limit early-exit break are already present in the live
v71 bundle — they were simply invisible in OPS01-R2's raw byte-diff
because live is a stripped/minified build with no comments, and the
repo's fully-commented version of the same logic produced a large,
misleading apparent gap. There is no real conflict here, and nothing
needed porting for this part — only the urgent-upsell block itself was
genuinely live-only.

### 3.4 Final execution order (after reconciliation)

1. `rotationDay`/`rotatedProfiles` computed.
2. **Urgent-upsell reservation loop** (up to 3 sends, rotated order).
3. Streak maintenance, mock-oral reminders, ground-school reminders
   (unchanged position).
4. `processAbandonedCheckoutsFollowup`, `processReadinessAssessmentFollowup`
   (unchanged position, already ahead of the main loop per the Stage 4
   cap-allocation fix).
5. **Main per-profile loop**, now also iterating `rotatedProfiles`
   (previously `profiles ?? []`), with its existing resource-limit
   early-exit (`break` once either global cap is hit) preserved
   immediately at loop entry.
6. Post-loop maintenance (`run_streak_maintenance`,
   `processRecoverySortieNotifications`, `refresh_mission_progress`) and
   the final `Response` — unchanged, still reached on every path out of
   the main loop including an early break.

### 3.5 Resource usage implications

The reservation loop adds at most 3 extra `processCheckrideUpsell` calls
per run (bounded, not proportional to profile count), each cheap-filtered
before the real work (email/opt-out/unlock/timing-bucket checks, in that
order, before any database RPC). It runs *before* the main loop, so on a
capped-out run it can consume up to 3 of the shared global-cap budget
that the main loop would otherwise have used for other campaigns — this
is the intended, documented reservation, not a leak. It does not change
the existing resource-limit (`WORKER_RESOURCE_LIMIT`) early-exit's own
behavior in the main loop.

### 3.6 Only remaining differences vs. live v71

A full `esbuild --target=esnext --format=esm --minify-whitespace`
normalization of both sides (strips comments/types so the repo's
annotated TypeScript and live's stripped bundle compare on equal terms),
diffed with Python's `difflib.SequenceMatcher(...).get_opcodes()` (every
hunk, not a spot check), run twice — once mid-reconciliation and again
immediately before writing this report against an independently
re-fetched live copy — both times found exactly **6 opcode hunks**:

1. The intended phone-number footer line (`(512) 273-7510`) — the actual
   OPS01 rollout change this deployment exists to ship.
2–6. A single cosmetic difference in the urgent-upsell loop's
   `catch` block: live uses string concatenation
   (`'urgent_checkride_upsell:' + profile.id + ': ' + err`), the ported
   code uses a template literal
   (`` `urgent_checkride_upsell:${profile.id}: ${err}` ``) — behaviorally
   identical (both call `err`'s default string coercion) and consistent
   with this file's own prevailing template-literal style elsewhere in
   the file. Not reverted; disclosed here as the one acknowledged,
   non-functional deviation from the live source.

**Conclusion: the reconciliation is functionally exact.** The only
observable behavior change from live v71 is the intended phone-number
line.

## 4. Regression testing (OPS01-R3 §3)

Full `npx vitest run` from `portal/`: **53/53 test files, 1609/1609
tests passing** (after merging this branch with current `main`, which
separately picked up an unrelated SEO06 fix for the one previously-known,
pre-existing failure — see commit history). No skipped or todo tests.
No real email, database write, or cron job was triggered by any test;
every Supabase/`processCheckrideUpsell`/`sendEmail` dependency is mocked.

Coverage added or updated for this reconciliation:

- `portal/test/urgentUpsellRotation.test.js` (new, 18 tests) — real
  execution (not source-text-only assertions) of the actual ported
  rotation block and the actual `processCheckrideUpsell`/
  `hasMilestoneFired`/`markMilestoneSent` functions, extracted from the
  real source text the same way the rest of this test suite already
  does for this Deno-only file:
  - Eligibility filtering (no email, opted out, already unlocked, wrong
    timing bucket, both eligible buckets).
  - Reserved send-slot allocation (hard cap at 3 *sends*, not 3
    *attempts*).
  - Global send-cap / resource-limit early exit (pre-exhausted budget
    never attempts a profile; budget crossing mid-run stops further
    attempts).
  - Daily rotation / anti-starvation (urgency tier always wins over
    rotation; which ids fill the 3 slots changes across different
    rotation days, not a fixed ascending-id order).
  - Unsubscribe/suppression enforcement (opted-out profiles are never
    passed to `processCheckrideUpsell`, even with open slots).
  - Duplicate-send prevention across the two real call sites (the
    reservation loop and the main loop): the **real**
    `processCheckrideUpsell` plus **real** `hasMilestoneFired`/
    `markMilestoneSent` against a mocked `portal_events`/
    `portal_email_log` store confirm a profile the reservation loop
    already sent to produces **zero** additional sends if the main
    loop calls the same function again later in the same run, while a
    different eligible profile still gets its own, independent send.
  - Template rendering identity: exactly one `processCheckrideUpsell`,
    one `checkrideUpsellSubject`, and one `emailTemplateCheckrideUpsell`
    definition exist in the file, and both call sites invoke
    `processCheckrideUpsell` with the identical argument shape — no
    forked, divergent copy of the send path was introduced for the
    urgent-upsell loop.
- `portal/test/emailSuppressionPreferences.test.js` — the generic
  `suppressedCalls`-array test previously covering
  `processCheckrideUpsell`'s single call site was replaced with two
  dedicated tests (one per call site), since there are now two call
  sites with two different, equally valid opt-out enforcement
  mechanisms (an inline check vs. the shared `marketingSuppressed`
  variable) that a single generic proxy test could not distinguish.
- `portal/test/globalSendCapAndRecoverySafety.test.js` — the three
  "Stage 5" tests that located the main loop by its literal
  `for (const profile of profiles ?? [])` text were updated to find the
  **second** occurrence of `for (const profile of rotatedProfiles)`
  (the main loop, not the new reservation loop that now appears first in
  source) — same intent as before (resource-limit break placement,
  post-loop maintenance still reachable, abandoned-checkout/readiness
  follow-up still running before the main loop), now matching the
  reconciled source's actual shape.

## 5. Authentication configuration

Unchanged. `portal/supabase/config.toml`'s
`[functions.send-lifecycle-emails]` entry still reads `verify_jwt =
false`, with its existing documented reason (scheduled `pg_cron`/`pg_net`
invocation, no Supabase session, auth enforced in-code via
`LIFECYCLE_CRON_SECRET`). Confirmed unmodified by this reconciliation —
no diff in `config.toml` on this branch. Every live metadata fetch in
this document also reports `verify_jwt: false` on the currently deployed
version, matching.

## 6. Rollback source and recovery procedure

- **Rollback source**: `docs/lifecycle-email-reconciliation/send-lifecycle-emails_DEPLOYED_v71_backup.ts`
  (this repository, committed) — the exact byte-for-byte live v71 source,
  confirmed above. SHA-256: `91540cbe2d8cb4e7c78bd7f1072c8352c944c81cf786912918088cad9a7fff32`.
- **If a future deploy of the reconciled source needs to be rolled
  back**: `deploy_edge_function` (Supabase MCP, or the CLI once
  available) against project `wqzfhcjsfzwrimvsudxy`, function slug
  `send-lifecycle-emails`, using this backup file's contents verbatim as
  the single file body, with `verify_jwt: false` passed explicitly. This
  restores the exact pre-reconciliation live behavior (urgent-upsell
  feature intact, no phone-number line) with zero transcription risk,
  since it is a byte-for-byte copy, not a retyped reconstruction.
  Immediately after any rollback deploy, re-fetch the live source and
  diff it against this backup file to confirm the rollback landed
  byte-identical, the same verification discipline used for every deploy
  in this engagement.
- **If the *reconciled* source needs to be recovered** (e.g. after an
  unrelated future edit): it is the committed, version-controlled
  `portal/supabase/functions/send-lifecycle-emails/index.ts` on `main`
  as of this reconciliation's merge — ordinary `git` history, no special
  recovery procedure needed.

## 7. Deployment runbook (not yet executed — requires owner authorization)

This function has **not** been redeployed. The following is the
prepared procedure for when owner authorization is given, following the
same transcription-risk-safe method used for the other three functions
in this engagement:

1. Confirm the target project is still `ApexAdvantage` /
   `wqzfhcjsfzwrimvsudxy` (`get_project`).
2. Re-fetch the live deployed source one more time immediately before
   deploying; confirm `version` is still 71 and `ezbr_sha256` matches
   this document's recorded value — if it has changed, **stop and
   report** (someone else deployed in the interim; re-run the whole
   comparison before proceeding).
3. Confirm the local `portal/supabase/functions/send-lifecycle-emails/index.ts`
   on `main` still produces exactly the 6-hunk esbuild-normalized diff
   documented in §3.6 against that fresh live fetch (phone line + the
   one disclosed cosmetic string-concat/template-literal difference,
   nothing else) — if a 7th hunk appears, **stop and report** (an
   unrelated change landed on `main` since this report was written).
4. Deploy via `deploy_edge_function` directly from the repository file's
   contents (never manually retyped), with `verify_jwt: false` passed
   explicitly, matching `portal/supabase/config.toml` and every prior
   deploy in this engagement.
5. Re-fetch the newly deployed source immediately after; diff it against
   the exact repo file just deployed — must be byte-identical. Confirm
   the new `version` incremented from 71 and `verify_jwt` is still
   `false`.
6. Validate template rendering only (no real send, no cron trigger): the
   portal regression suite's mocked tests already exercise this; no
   additional live/manual send is part of this runbook.
7. Update `docs/BUSINESS_CONTACT.md`'s Edge Functions table to mark
   `send-lifecycle-emails` redeployed, with the new version number and
   verification result, mirroring how the other three functions are
   recorded there.

**This step has not been performed.** No deploy call has been made as
part of OPS01-R3. The function currently live in production is still
v71, exactly as backed up in §2/§6 above — the urgent-upsell feature
intact, no phone-number line yet.

## 8. What this reconciliation did NOT touch

Per OPS01-R3's explicit restrictions: no change to production
scheduling (`schedule.sql`/cron), no database migration, no Systems Lab
configuration, no campaign pricing, no other Edge Function, and no new
marketing campaign was introduced. `send-referral-nudge` remains
untouched and deferred, as it was in OPS01-R2.
