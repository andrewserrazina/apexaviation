# Release sequence

Nothing below has been executed. Each gate needs separate owner approval.

| Gate | Step | Status |
|---|---|---|
| G1 | Complete AO-OPS-004 recovery / migration so the production window is safe | blocked |
| G2 | Reconcile drift in `create-checkout-session` and `create-billing-portal-session` | blocked |
| G3 | Apply v197; deploy resolver-based functions, `membership`, webhook | implemented-awaiting-deployment |
| G4 | Enable the membership flag and verify one test-mode subscription end to end, including access and cancel | prepared-awaiting-activation |
| G5 | Publish auto-renewal terms | not-started |
| G6 | Browser acceptance of public pages and portal handoff | blocked |
| G7 | Merge and deploy MEM-036 public pages | implemented-awaiting-deployment |
| G8 | Decide on retained standalone pathways (see product access matrix) | not-started |
| G9 | Activate MEM-040 / MEM-041 after approval and suppression checks | prepared-awaiting-activation |

**Do not merge the MEM-036 PR before G1–G6.** Confirm whether merging to `main` deploys the site automatically; if it does, merge is deployment.

## Rollback

G7 is static content: revert the merge commit and redeploy. For G3/G4, turn the membership flag off first; v197 has a repository rollback script. Do not delete subscription or purchase rows.
