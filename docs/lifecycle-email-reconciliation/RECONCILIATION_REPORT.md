# send-lifecycle-emails source reconciliation record (OPS01-R3 / OPS01-R4)

Status: **Reconciliation complete in the repository and independently
reviewed (OPS01-R4). NOT deployed, NOT merged.** Owner authorization is
still required for both — see "Deployment runbook" (§7) and the merge
recommendation in the final OPS01-R4 report returned alongside this
document.

OPS01-R4 added: a correction to the resource-usage description (§3.5),
a deterministic rotation-fairness simulation (§8), and a public-repository
security review of the committed backup (§9). No code behavior changed
as part of OPS01-R4 — see those sections for what was reviewed and what,
if anything, is recommended for a future, separately-authorized change.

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

### 3.5 Resource usage implications (corrected — OPS01-R4 §A)

**Correction to an earlier version of this section.** An earlier draft of
this report stated the reservation loop "adds at most 3 extra
`processCheckrideUpsell` calls per run (bounded, not proportional to
profile count)." That is incorrect and is corrected here. The code caps
**successful sends** at 3 (`if (results.urgent_upsell_sent >= 3) break`)
— it does not cap the number of **profiles processed/attempted**.
`portal/test/urgentUpsellRotation.test.js`'s own "reserved send-slot
allocation" tests demonstrate this directly: with 7 eligible profiles
that are each attempted but never actually convert into a send (the
`processCheckrideUpsell` mock never increments `results.checkride_upsell`,
simulating every profile hitting its own internal "not due yet"/
`hasMilestoneFired` no-op path), `urgent_upsell_attempted` reaches **7**
— every eligible profile in that run — while `urgent_upsell_sent` stays
at 0 and the loop never breaks on the 3-slot check at all.

**Corrected description:**

- **Successful reserved sends are capped at 3 per run.** This part of
  the earlier description was accurate and is unchanged.
- **Every eligible profile can be processed (attempted), not just 3.**
  The loop only stops early via the 3-slot check once 3 *sends* have
  actually gone out. If the whole eligible population (members with
  `checkride_timing` of `within_14_days`/`within_30_days`, an email,
  not opted out, not yet unlocked) never converts into 3 real sends in
  a given run — e.g. most of them are mid-schedule and not yet due per
  `CHECKRIDE_TIMING_SCHEDULES`, or are deferred by the New Member
  Activation window — the loop processes the entire eligible population
  before falling through, exactly like the main loop does for its own
  campaigns.
- **Existing global send-budget protections still apply and are
  unchanged.** The `results.__sendBudget` check
  (`if (results.__sendBudget?.successes >= GLOBAL_SEND_SUCCESS_CAP ||
  results.__sendBudget?.failures >= GLOBAL_SEND_FAILURE_CAP) break`)
  still stops the reservation loop early once either global cap is
  exhausted, same as before — this was correctly described previously
  and is not affected by this correction. It bounds *sends*, not
  *attempts*, same distinction as the 3-slot check.
- **Additional database operations scale with the size of the eligible
  population, not with a fixed constant of 3.** Each attempted profile
  that reaches `processCheckrideUpsell` triggers at least one
  `hasMilestoneFired` read (a `portal_events` select) per schedule day
  still being considered (up to `CHECKRIDE_TIMING_SCHEDULES[bucket].length`
  reads, walked highest-day-first, per profile) before either exiting on
  a dedup hit or proceeding to a pricing RPC
  (`get_checkride_prep_pricing`), a send, `markMilestoneSent`'s two
  inserts (`portal_events` + `portal_email_log`), and the backfill
  inserts for earlier schedule days. None of this is new behavior —
  it is exactly what the live function already does — but the earlier
  "at most 3 extra calls" framing understated it: a large eligible
  backlog produces a correspondingly large number of these per-profile
  database operations *before* any of the 3-slot or global-cap
  short-circuits can apply to attempts (only to sends).
- **Implications for the historical `WORKER_RESOURCE_LIMIT` incident.**
  The documented Stage 5 incident (a real production run killed by the
  platform's own resource limit) was caused by the *main* per-profile
  loop processing its full backlog unconditionally; the fix there was
  the early-exit `break` once a global cap is hit, which the main loop
  still has, unchanged. The reservation loop sits *before* the main
  loop and has **no equivalent per-profile-count bound of its own** —
  only the 3-send and global-cap-on-sends checks described above, both
  of which bound *outcomes*, not *attempts*. This means that if the
  eligible-for-reservation population (within_14_days/within_30_days,
  not yet unlocked) were to grow large while also rarely converting
  into actual sends in a given run (e.g. most already mid-schedule and
  not due), the reservation loop could itself re-accumulate the same
  class of unbounded per-profile work the main loop's fix was written
  to prevent — just scoped to a smaller, timing-filtered subset of
  profiles rather than the whole table. **This is the live function's
  existing, already-deployed behavior, not something introduced by this
  reconciliation** — OPS01-R4 explicitly calls for documenting it
  accurately, not for changing production execution behavior during
  OPS01, and no change was made to this loop's bounding logic here.
  It is noted here as a candidate for a future, separately-authorized
  lifecycle-campaign engineering improvement (e.g. an explicit
  per-run attempt cap on the reservation loop, independent of send
  outcome) — not something this review changes or recommends changing
  within OPS01.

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

## 8. Rotation fairness characterization (OPS01-R4 §B)

The three-sampled-day test in `urgentUpsellRotation.test.js`
demonstrates that the winning set of 3 ids *can* change across different
rotation days — it does not, on its own, establish how fair or
starvation-resistant the rotation actually is at realistic population
sizes over realistic time horizons. This section reports a deterministic
simulation run separately for this review (not committed as a test —
it is read-only characterization of existing behavior, not a pass/fail
regression check with a "correct" answer to assert). It uses the
**exact** `rank`/`hash`/sort logic from
`send-lifecycle-emails/index.ts` lines 2510–2517, copied verbatim, with
real-shaped (`crypto.randomUUID()`) ids, run over 30, 90, and 365
consecutive rotation days at several population sizes. **The rotation
algorithm itself was not modified for this review.**

### 8.1 Single-tier fairness (isolates the hash; no urgency-tier contention)

All profiles in one `checkride_timing` tier, so tier priority never
interferes — this isolates the day-seeded hash's own behavior.

| Population | Days | % ever selected | Min / max selections | Avg | Worst gap (days) |
|---|---|---|---|---|---|
| 10 | 30 | 100% | 2 / 15 | 9.0 | 14 |
| 10 | 90 | 100% | 6 / 48 | 27.0 | 14 |
| 10 | 365 | 100% | 27 / 197 | 109.5 | 14 |
| 50 | 30 | 68% | 0 / 6 | 1.8 | 30 (never selected) |
| 50 | 90 | 82% | 0 / 14 | 5.4 | 90 (never selected) |
| 50 | 365 | 100% | 6 / 43 | 21.9 | 299 |
| 200 | 30 | 24.5% | 0 / 3 | 0.45 | 30 (never selected) |
| 200 | 90 | 35.5% | 0 / 7 | 1.35 | 90 (never selected) |
| 200 | 365 | 81% | 0 / 25 | 5.475 | 365 (never selected) |

At population sizes at or below the 3-slot reservation (not tested
directly here but implied by the math: with ≤3 eligible profiles, every
one is selected every single day, trivially 100% fair), fairness is
excellent. At population 10, every profile is selected within the
window and the worst observed gap tops out at 14 days. As population
grows relative to the fixed 3-slot/day budget, an increasing fraction of
the population goes the *entire* sampled window without ever winning a
slot (19% at population 200 even over a full 365-day year) — this is an
arithmetic consequence of a fixed-size reservation against a growing
population (3 slots/day × 365 days = 1,095 slot-days against 200
profiles is still only ~5.5 slots/profile on average, so variance alone
produces some all-time losers), not necessarily evidence that the hash
itself is poorly distributed. The *average* selection frequency in every
row matches the expected value (`3 × days / population`) almost exactly,
which is the correct signature of a roughly uniform distribution over
this time horizon.

### 8.2 Tier contention (realistic mixed population)

`within_14_days` always outranks `within_30_days` by design (confirmed
in §3.1/§3.2) — this is intentional and not something this review
treats as a defect. The simulation quantifies exactly how total that
priority is in practice:

| within_14_days pop. | within_30_days pop. | Days | within_14_days: % ever / avg | within_30_days: % ever / avg |
|---|---|---|---|---|
| 0 | 20 | 365 | — | 100% / 54.75 |
| 2 | 20 | 30 | 100% / 30.0 | 60% / 1.5 |
| 2 | 20 | 365 | 100% / 365.0 | 95% / 18.25 |
| 5 | 20 | 30 | 100% / 18.0 | **0% / 0** |
| 5 | 20 | 365 | 100% / 219.0 | **0% / 0** |
| 10 | 50 | 365 | 100% / 109.5 | **0% / 0** |
| 50 | 50 | 365 | 100% / 21.9 | **0% / 0** |

**Finding:** whenever at least 3 `within_14_days`-eligible profiles
exist on every day of the sampled window (true starting at just 5 in
this simulation, trivially true at realistic Apex Advantage member
counts if even a handful of members are ever within 14 days of a
checkride at once), `within_30_days` profiles receive **zero** reserved
slots for the entire window — not merely fewer, but none at all, across
every duration tested (30/90/365 days). This is the direct, expected
consequence of `rank()` strictly outranking `hash()` in the sort (by
design, confirmed intentional in §3.2), and the daily rotation does
**not** mitigate it — rotation only reorders *within* a tier, never
*across* tiers. This is accurately described in §3.1/§3.2's prose
("checkride-timing urgency still strictly outranks rotation") but had
not previously been quantified; it is now.

### 8.3 Limitations of the current day-seeded hash

1. **Cross-tier starvation is total, not partial, and is structural —
   not a hash-quality issue at all.** See §8.2. Any population with ≥3
   same-day `within_14_days` eligible profiles permanently starves every
   `within_30_days` profile of a reserved slot, for as long as that
   condition holds. The rotation only operates *within* the tier that
   wins.
2. **Ids sharing a long common prefix see a nearly rotation-day-invariant
   relative order.** A targeted probe (20 synthetic ids sharing a common
   30-character prefix, differing only in their last 6 characters,
   single tier, 90 days) found only **15%** of that population was ever
   selected across the whole window, with one id selected on **90 of 90**
   days and the other 17 never selected once — despite `rotationDay`
   changing every single day. Mechanically: `hash()` folds each
   character into `h` via `Math.imul(h, 31) + charCode`, left to right;
   two ids with an identical long prefix pass through the *same*
   sequence of `rotationDay`-seeded multiplications for every shared
   character, so their accumulated `h` values differ, going into the
   final characters, by an offset that is itself a (large, but fixed
   per day) multiple of 31 carried from the identical prefix — the
   trailing characters where the ids actually differ contribute only
   one or two more rounds of mixing before the loop ends, which is not
   enough rounds to meaningfully re-randomize the *relative order*
   between two already-very-close hash trajectories across different
   `rotationDay` seeds. In practice, standard random UUIDv4 profile ids
   (as Supabase generates) are vanishingly unlikely to share a long
   prefix with each other, so this is a low-probability edge case for
   this specific id scheme, not an active production problem — but it
   is a real, demonstrated structural property of this specific hash
   construction, disclosed here as asked rather than assumed away.
3. **The hash is a deterministic function of `(id, rotationDay)` with
   no cross-profile randomness or memory of past selections.** It does
   not track who was actually selected on prior days and cannot
   deliberately "catch up" an unlucky profile — any fairness is a
   byproduct of the hash's distribution properties and population size
   relative to the fixed 3-slot budget (§8.1), not an explicit fairness
   guarantee. This is consistent with how the feature is already
   described in the live source's own comments (ported in §3.1): it
   claims to prevent *permanent* starvation of the same low-id profiles
   every single day, which the data in §8.1 supports (no population
   tested went 100% of the window without churn among winners at
   realistic sizes), but it does not claim, and does not deliver,
   proportional-to-population-size fairness guarantees.

**No change was made to the rotation algorithm as part of this review.**
Any recommended improvement to the tier-starvation behavior (§8.2) or
the hash's prefix-correlation property (§8.3, item 2) is a candidate for
a separate, future, explicitly-authorized lifecycle-campaign engineering
initiative — not an OPS01 change. This report takes no position on
whether such a change is warranted; it only documents current, observed
behavior of what is already live in production.

## 9. Public-repository security review of the committed v71 backup (OPS01-R4 §C)

`docs/lifecycle-email-reconciliation/send-lifecycle-emails_DEPLOYED_v71_backup.ts`
is committed to a **publicly accessible** repository. This section
documents a review of its complete contents beyond a simple
credential-prefix grep, specifically for the categories OPS01-R4 named.

**Method:**
- `detect-secrets` (Yelp, v1.5.0; installed for this review) full-file
  scan using its complete default plugin set — `AWSKeyDetector`,
  `AzureStorageKeyDetector`, `Base64HighEntropyString`,
  `BasicAuthDetector`, `CloudantDetector`, `DiscordBotTokenDetector`,
  `GitHubTokenDetector`, `GitLabTokenDetector`, `HexHighEntropyString`,
  `IbmCloudIamDetector`, `IbmCosHmacDetector`, `IPPublicDetector`,
  `JwtTokenDetector`, `KeywordDetector`, `MailchimpDetector`,
  `NpmDetector`, `OpenAIDetector`, `PrivateKeyDetector`,
  `PypiTokenDetector`, `SendGridDetector`, `SlackDetector`,
  `SoftlayerDetector`, `SquareOAuthDetector`, `StripeDetector`,
  `TelegramBotTokenDetector`, `TwilioKeyDetector`, `ArtifactoryDetector`
  — **result: zero findings** (`"results": {}`).
- Manual, broader pattern review (not limited to known credential
  prefixes) for: email addresses, URLs/hostnames, phone-shaped strings,
  Supabase project refs, JWT-shaped (`eyJ...`) strings, and every
  `secret`/`token`/`key`/`password`-adjacent keyword with surrounding
  context read by hand (not just matched).

**Findings, by OPS01-R4's requested category:**

1. **Hardcoded credentials/authentication material: none found.**
   `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are read exclusively
   via `Deno.env.get('SUPABASE_URL')` / `Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')`
   — environment variable **names**, never literal values — and passed
   straight to `createClient(SUPABASE_URL, SERVICE_ROLE_KEY)`.
   `LIFECYCLE_CRON_SECRET` is handled the same way (`Deno.env.get(...)`,
   compared against an incoming request header; never a literal secret
   value in source). No JWT-shaped string, API key, or private key
   material appears anywhere in the file.
2. **Customer information: none found.** The only email address in the
   file is `info@apexaviationtx.com` — the business's own public
   contact address, already published on every page of the live
   marketing site. No real member/customer email, name, or other PII is
   hardcoded; all per-recipient data in the real function comes from
   runtime database rows, never literals in source.
3. **Sensitive internal endpoints: none found.** The only URLs in the
   file are the business's own public domain
   (`https://apexaviationtx.com`, already public) and two standard,
   already-public third-party import sources
   (`https://deno.land/std@0.168.0/...`, `https://esm.sh/@supabase/supabase-js@2`)
   — the same CDN imports already present at the top of every other
   Edge Function in this repository's tracked `main` source. No
   internal-only hostname, admin path, or private API endpoint appears.
4. **Private configuration: none found.** No Supabase project ref,
   project URL, or any other project-identifying literal appears in the
   file — every such value is read from an environment variable name,
   never hardcoded.
5. **Operational details:** the file does contain real business logic
   — pricing tiers, `CHECKRIDE_TIMING_SCHEDULES` day cadences, global
   send-cap constants, and (prior to this reconciliation) the
   previously-undocumented urgent-upsell reservation logic itself. None
   of this rises to a security exposure (it is ordinary application
   logic, not a secret), and — more importantly — **none of it is newly
   exposed by this commit**: this reconciliation ports the same logic,
   value-for-value, into `portal/supabase/functions/send-lifecycle-emails/index.ts`
   on `main`, which is itself tracked and already public. The backup
   file's content is therefore a strict subset, informationally, of
   what `main` now also discloses (confirmed by §3.6's 6-hunk diff —
   the backup and the reconciled `main` source differ only in the phone
   line and one cosmetic string formatting choice). Committing the
   backup discloses nothing about Apex Aviation's business logic that
   the reconciled, equally-public `main` branch doesn't already
   disclose.

**Conclusion: no sensitive information was found in the committed v71
backup.** Nothing in it requires removal, redaction, or history
rewriting. No Git history rewrite was performed or is recommended as a
result of this review.

**Recommended durable rollback-storage policy going forward:**

1. Continue committing exact, byte-for-byte pre-deploy/post-deploy
   snapshots of Edge Function source to the repository (version
   controlled, diffable, and — as this review demonstrates — auditable
   for accidental secret inclusion) rather than relying on ephemeral
   session scratchpad storage, which is what blocked a timely rollback
   reference during OPS01-R2.
2. **Before every such commit**, run the same two-part check used in
   this review — an automated scanner (`detect-secrets` or equivalent)
   plus a manual pass for the five named categories above — as a
   standing checklist step, not a one-off. This is cheap relative to
   the cost of an accidental disclosure and should be treated as
   mandatory for any future pre-deploy backup, not just this one.
3. Adopt a consistent naming/location convention for these snapshots
   (e.g. `docs/lifecycle-email-reconciliation/`-style per-function
   folders, or a repo-wide `docs/edge-function-rollbacks/<function>/v<N>_<date>.ts`
   convention) so multiple snapshots across time don't collide or get
   confused about which version they represent. This review's backup
   file is clearly named for its version (`v71`) and function; future
   snapshots should keep that discipline.
4. This policy applies only because these specific functions' source
   contains no secrets by construction (every credential is read from
   an environment variable name, never a literal). If any future Edge
   Function's source ever legitimately needed to embed something more
   sensitive than ordinary business logic, that function's snapshots
   would need a different (non-public, or redacted) storage location —
   this recommendation is scoped to functions matching the current,
   verified "env-var-only secrets" pattern this repo's functions all
   follow.

## 10. What this reconciliation did NOT touch

Per OPS01-R3's explicit restrictions: no change to production
scheduling (`schedule.sql`/cron), no database migration, no Systems Lab
configuration, no campaign pricing, no other Edge Function, and no new
marketing campaign was introduced. `send-referral-nudge` remains
untouched and deferred, as it was in OPS01-R2.

## 11. PR #377 merge record (RELEASE01)

Merged into `main` under RELEASE01's owner-granted merge authorization
(Andrew Serrazina, 2026-12-12), after a final source-integrity
preflight re-confirmed the diff against the live function was still
exactly the 6 previously-verified hunks described in §3.6/§9 above (one
disclosed phone-number line, one cosmetic string-concat-vs-template-
literal difference — no new divergence):

- Branch `claude/send-lifecycle-emails-deploy-blocked` merged with
  `origin/main` first (commit `ac79c6d`) to pick up unrelated,
  already-merged work (PRs #378–#380, private-instruction scheduling)
  with no file overlap.
- CI re-ran on the merge commit and passed in full: `lint-test-build`,
  `Cloudflare Pages: apexaviation`, `Cloudflare Pages: apexadvantage`,
  `Workers Builds: apexaviationgroup` all succeeded; `Supabase Preview`
  skipped (pre-existing, unrelated to this PR — tracked under DB01/#364).
- PR marked ready for review and merged via merge commit (not
  squash/rebase): merge commit `e5a7a23c5eb040e9d5dc2f0b629d0a85d1091131`.
- Post-merge verification: `portal/supabase/functions/send-lifecycle-emails/index.ts`
  on `main` is byte-identical to the reconciled branch's version.

**This merge updates only the repository's source of truth.** It does
**not** redeploy the production Edge Function — the live function
remains at `version 71` (the pre-reconciliation version, i.e. the one
missing the urgent checkride-prep upsell feature that already shipped
live out-of-band). Redeployment is a separate, owner-gated action.

### Controlled redeployment runbook (prepared, not executed)

1. **Pre-deploy snapshot**: already captured — see
   `send-lifecycle-emails_DEPLOYED_v71_backup.ts` in this folder (the
   exact live v71 source, confirmed byte-identical via SHA-256 at
   multiple checks across this engagement).
2. **Deploy**: `mcp__Supabase__deploy_edge_function` (project
   `wqzfhcjsfzwrimvsudxy`, slug `send-lifecycle-emails`) using the
   now-merged `main` source. This creates a new version (v72) — Supabase
   Edge Functions are append-only versioned, so this is inherently
   reversible (see step 4).
3. **Immediate post-deploy verification**: re-fetch via
   `mcp__Supabase__get_edge_function`, confirm the new version number
   and confirm the deployed body matches `main` exactly (same
   esbuild-normalized diff technique used throughout this engagement).
4. **Rollback path**: if the new version misbehaves, redeploy the
   contents of `send-lifecycle-emails_DEPLOYED_v71_backup.ts` as a new
   version — restores exact prior behavior in one step, no code
   archaeology needed.
5. **Monitoring window**: watch `mcp__Supabase__query_logs` for the
   function's logs for errors/invocation anomalies for a reasonable
   window after deploy (this function runs on a schedule, not
   per-request, so the first real signal is the next scheduled
   invocation, not immediate request traffic).
6. **No other production change is required or implied** — this
   redeploy is source-only; no new migration, no schedule/cron change,
   no Cloudflare change.

**This runbook is prepared only. Per RELEASE01's authorization
boundaries, actually invoking `deploy_edge_function` against production
requires separate, explicit owner authorization and has not been done
as part of this merge.**
