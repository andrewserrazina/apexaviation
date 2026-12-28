# Release sequence

Nothing below has been executed. Each gate needs separate owner approval.

| Gate | Step | Status |
|---|---|---|
| G1 | Complete AO-OPS-004 recovery / migration so the production window is safe | blocked |
| G2 | Reconcile drift in `create-checkout-session` and `create-billing-portal-session` | blocked |
| G3 | Reconcile the canonical migration ledger/checksums against live v197/v198 objects; do not reapply v197 | blocked |
| G4 | Enable the membership flag and verify one test-mode subscription end to end, including access and cancel | prepared-awaiting-activation |
| G5 | Publish auto-renewal terms | not-started |
| G6 | Browser acceptance of public pages and portal handoff | blocked |
| G7 | Merge and deploy MEM-036 public pages | implemented-awaiting-deployment |
| G8 | Decide on retained standalone pathways (see product access matrix) | not-started |
| G9 | Activate MEM-040 / MEM-041 after approval and suppression checks | prepared-awaiting-activation |
| G10 | Reconcile AO-OPS-004's reserved v199 release window, then apply v200 Systems Lab entitlement migration with recovery evidence | blocked |
| G11 | Build and deploy `systems-lab-assets`, deploy the static loader site, and verify anonymous/free/member/admin direct-access behavior | blocked |

**Do not merge the MEM-036 PR before G1–G6 and the Systems Lab gates G10–G11.** Confirm whether merging to `main` deploys the site automatically; if it does, merge is deployment. PR #482 is stacked on PR #481 and must remain coordinated.

## Rollback

G7 is static content: revert the merge commit and redeploy. For membership and Systems Lab changes, disable the relevant feature gate first and use the reviewed rollback for the exact applied migration. Do not reapply or roll back live v197/v198 history, and do not delete subscription, purchase, progress, attempt, or grant rows.
