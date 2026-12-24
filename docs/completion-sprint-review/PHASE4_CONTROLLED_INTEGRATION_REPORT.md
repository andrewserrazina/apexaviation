# APEX ADVANTAGE — PHASE 4 CONTROLLED INTEGRATION & VERIFICATION REPORT

**Prepared:** 2026-12-24  
**Release status:** **NO-GO**  
**Report content commit:** `a875ed960e214f569272c2856e38e4fa015b749e`; the current PR head is re-verified after this documentation follow-up.  
**Authorization:** isolated development, disposable local rehearsal, read-only/non-production verification, and draft PR preparation only. No production access, hosted deployment, migration, billing activation, merge, or publication occurred.

## Executive summary

Phase 4 produced a conflict-free PR #433 validation candidate, a disposable v187/v197 migration rehearsal, a local backend/RLS verification packet, and a CFI review packet. The controlled Systems Lab and platform/membership regression suites remain green locally. The release remains NO-GO because hosted verification, production migration/recovery authorization, physical-device evidence, instructor approval, and final integration/merge gates remain open.

## Integration sequence and branches

1. **PR #433 access contract candidate:** draft PR #447, `fix/pr433-membership-entitlement-contract`, commit `defa86a9a3ba0f6bab93d0a2d65deac00348bfaa`.
   - Added `docs/checkride-prep/ACS_ACCESS_CONTRACT.md`.
   - Reconciled server-authoritative access with membership candidate interfaces.
   - Preserved standalone purchases, administrative grants, certificate scope, and draft isolation.
   - Did not import conflicting broad rewrites from PR #442/#445 or edit active ACS worktrees.
   - Focused validators: 18 passed; portal build passed; full portal result 2,168 passed with two pre-existing baseline failures.
   - CI was pending at report preparation and must be rechecked before acceptance.

2. **ACS CFI packet:** draft PR #448, branch `review/apex-acs-phase4-cfi-packet`, commit `e0e6e7f99d40a74d6153185a11b9670218ba09f4`.
   - Packet: `docs/acs-004/PHASE4_CFI_REVIEW_PACKET.md`.
   - Includes previous wording, revised wording, rationale, official FAA source URLs/retrieval notes, supported/partial/unresolved claims, and explicit CFI decisions.
   - No instructional approval is claimed.

3. **Platform integrity:** PR #445, branch `feature/apex-platform-phase3-integrity`, updated commit `ed9fc4144ea70ecb29066a975d7ec86cb71d47d2`.
   - Fixed the v187 preflight bug that cast a missing index directly to `regclass`; it now uses `to_regclass(...) IS NOT NULL` and can safely run before v187.
   - Relevant tests: 14 passed across `analyticsWriterInventory` and `platformIntegrity`.
   - v187 remains unapplied.

4. **Membership:** PR #442, commit `512a884b9df50fd8d5b59c5e3f210279cbbba49f`.
   - The 24-hour renewal tolerance remains isolated and disabled pending owner policy approval.
   - Focused lifecycle tests, lint, and build passed.

5. **Systems Lab:** PR #444, final commit `4299c04b904039142e2935fc178f0ca498b26b61`.
   - Controlled packaging and CI checks pass: 119 Systems Lab tests passed.
   - Cloudflare external project configuration and post-deployment verification remain separate gates.

## Disposable migration rehearsal

A disposable PGlite database using synthetic data applied v187 followed by v197, exercised synthetic RLS/access behavior, rolled both back, and compared the resulting object set to baseline.

Evidence:

- v187 apply: exit 0.
- v197 apply after v187: exit 0.
- Synthetic RLS/access checks: passed.
- Rollback: exit 0; baseline object set restored exactly.
- Read-back confirmed expected analytics, membership, catalog, and membership event objects/functions.
- No hosted, production, shared Supabase, or local service database was accessed.
- Migration hashes:
  - v187: `b670a2e9478e0f7b230305b069617c401b3428c9a07ee7c10cd053832ed8090a`
  - v187 rollback: `65d52b67b159d8790d6ea2c466735a1f216e53dea9a2ca131c9edf19b9fec347`
  - v197: `32c15fd3bc46c30e89ad0cc42491109d94c523cdfadb7f9b3de605f0732f1a17`
  - v197 rollback: `37b5c1a37f93166d6b2f92031ef5c71f1947c7a6e3c82ec097603be12d8951b2`

The original v187 preflight had a real defect: referencing a nonexistent index as `'... '::regclass` raised SQLSTATE 42P01 before the intended “not already applied” check. The isolated fix is in PR #445. No migration was applied to a hosted target.

Migration reservations remain: v196 is reserved by APEX-ACS-002; v197 remains unapplied and must be rechecked against live migration history before any future execution.

## Non-production verification

### Verified locally

- Membership focused lifecycle suite: 65 tests passed across 4 files.
- Platform focused integrity suite: 14 tests passed across 2 files after the v187 preflight fix.
- Systems Lab: build passed; 119 tests passed.
- ACS validators: checkride validation 0 errors; source audit 0 findings with one unresolved common-carriage target; link audit 0 findings.
- Mobile dependencies restored with `npm ci --no-audit --no-fund`.
- Mobile TypeScript: passed.
- Mobile Expo lint: passed.
- Mobile targeted `PracticeHub` suite: 21 passed.

### Baseline or environment-limited

- Full mobile suite: 852 passed, 2 failed in `PracticeHub.test.tsx` under the full run. The same suite passed 21/21 serially; classify as timing/isolation-sensitive baseline behavior pending CI reproduction, not a membership regression.
- Mobile Systems Lab verifier: blocked by an existing Windows/Linux line-ending hash mismatch in `mobile-expo/systems-lab/release.mjs`; no source change was made.
- Full portal audit branch: 2,261 passed and one known CRLF-sensitive `centralTexasConversionSprint` failure; no membership-specific failure was identified.
- Security regression harness: blocked because `sudo` and `psql` are unavailable locally.
- Deno runtime: unavailable locally.

### Not verified and not inferred

- No isolated hosted Deno/Supabase target was available. Hosted function runtime, RLS, checkout, webhook signature/idempotency, billing portal, and hosted entitlement behavior remain **UNVERIFIED**.
- No Stripe test credentials or Stripe objects were used. Owner waiver remains residual risk, not billing evidence.
- No production subscriber inventory was executed.
- No physical iPhone/Android, VoiceOver/TalkBack, or real-device offline verification was performed.

## CFI review packet status

### `CAS-Q-I-A-004`

The candidate now evaluates operational control, holding out, common carriage, private carriage, pilot services, and possible 14 CFR 119.1 exceptions factually rather than assuming aircraft ownership is dispositive. Remaining CFI decisions concern scenario facts, certification conclusions, operational-control allocation, and AC 120-12A currency/status.

### `CAS-Q-I-A-005`

The candidate separates transportation operations from pilot services and distinguishes common/private carriage. Compensation alone is not treated as conclusive. Remaining CFI decisions concern the factual application of operational control, applicable Part 110/119/135 requirements, and whether any exception applies.

### `PPL-G-I-D-K5`

The candidate states that the 30-minute threshold begins overdue-aircraft procedures and does not automatically establish that a full search-and-rescue operation has begun. CFI verification remains required against current AIM and Flight Service guidance.

## Evidence classifications

| Gate | Status | Evidence / remaining requirement |
|---|---|---|
| PR #433 access contract | READY FOR OWNER REVIEW | Draft PR #447; CI pending at packet preparation. |
| ACS revisions | READY FOR CFI REVIEW | Draft PR #448; validators pass; no approval claimed. |
| v187/v197 local rehearsal | VERIFIED LOCALLY | Disposable PGlite apply/rollback passed; hosted execution not authorized. |
| Membership tolerance | VERIFIED LOCALLY / POLICY PENDING | Synthetic lifecycle tests pass; owner must approve tolerance. |
| Systems Lab packaging | VERIFIED LOCALLY | 119 tests and controlled build pass; Cloudflare project configuration remains external. |
| Platform integrity | READY FOR OWNER REVIEW | PR #445 updated; hosted v187 remains unapplied. |
| Hosted Deno/RLS/checkout/webhooks | BLOCKED | No approved isolated hosted target. |
| Stripe provider validation | WAIVED RESIDUAL RISK | Owner waiver; no Stripe evidence. |
| Mobile automated checks | PARTIAL | Dependencies restored; typecheck/lint and targeted suite pass; two full-suite timing failures and line-ending verifier issue remain. |
| Physical-device/accessibility | BLOCKED | Devices and accessibility environments unavailable. |
| Production release | NO-GO | No owner release authorization; all production gates closed. |

## Outstanding risks and owner decisions

1. Approve, revise, or reject the 24-hour renewal tolerance.
2. Complete CFI review of all three ACS items.
3. Approve the PR #433 → ACS → platform entitlement integration order.
4. Provide or approve an isolated hosted non-production target for Deno/RLS/checkout/webhook verification, with synthetic data, disabled outbound effects, cleanup, and rollback.
5. Recheck v196/v197 reservations and authorize any future hosted migration rehearsal separately.
6. Decide whether the mobile `PracticeHub` full-run timing failures and line-ending verifier require remediation before acceptance.
7. Authorize Cloudflare Pages project configuration and controlled artifact post-deployment verification.
8. Complete physical-device/accessibility evidence.
9. Keep all production billing, entitlements, migrations, publication, and feature flags disabled until final owner approval.

**Final recommendation: NO-GO.** Phase 4 has produced substantive local and disposable-environment evidence, but hosted/provider, instructor, device, migration authorization, and release gates remain incomplete.