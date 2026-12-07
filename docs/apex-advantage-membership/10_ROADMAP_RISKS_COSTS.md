# 10 · Implementation Milestones, Risks and Costs

Every milestone ends at an owner gate.

- **Frozen work stays separate.** No milestone modifies PR #362, PR #360 (already merged) or their release candidates.
- **Membership changes start at M5.** No membership or subscription change happens before M5. M4 is additive server plumbing only and changes nobody's access.

## 1. Milestones

| # | Milestone | Scope | Depends on | Owner gate | Effort (eng.) |
|---|---|---|---|---|---|
| **M1** | Systems Lab v0.2 release | Already prepared in #362: merge, wire the Cloudflare packager build command, apply v172, promote Pitot Diagnose when authorised. | Owner acceptance | Merge, deploy, v172 | (done in #362) |
| **M2** | Public Systems Lab marketing page | A public `/systems-lab` landing page with screenshots and the free-for-members message, and a sign-up CTA. No membership language. | M1 | Copy and design approval | 2–3 days |
| **M3** | Native Systems Lab feasibility prototype | A dev-client build with `react-native-webview` and `expo-screen-orientation`. The hub reads production `labs.json`, the runtime screen shows the pitot lab, and lifecycle and dispose messages work. **The bridge is read-only:** events are logged and nothing is written. Measure frame rate, memory and load time on the oldest supported iPhone. | M1 (production packager live) | Device test results and a go/no-go on D8 | 4–6 days |
| **M4** | Native Systems Lab production integration | The web-lab embed mode and progress adapter (a separate web PR). The native bridge writes with an offline queue. Text version, accessibility pass, analytics allowlist, tests. Submitted as a normal app update, **with no billing changes.** | M3 go, v172 applied | Web PR and app release approval | 2–3 weeks |
| **M5** | Unified entitlement foundation | The `entitlement_grants` migration, idempotent backfill, the `get_member_capabilities` redefinition, `requirePremiumAccess` moved onto capabilities, bootstrap `plus` and `capabilities` fields, and the access matrix test. **The grants change nobody's access**, as proved by the before/after matrix. | D1–D4 | Migration approval (production) | 1–1.5 weeks |
| **M6** | Sandbox subscription billing | Stripe in test mode: `join-membership` at the D1 prices, opened beyond admin **only in test mode**; new handlers for `invoice.paid`, `charge.refunded` and disputes; writes go to the ledger. Apple sandbox: subscription group, auto-renewable verification, full V2 notification handling, daily reconciliation. Purchase and management UI behind a feature flag that is off in production. | M5, D5, D6, D11 | Sandbox acceptance | 2.5–3.5 weeks |
| **M7** | Cross-platform purchase and lifecycle testing | Scripted matrix: each rail × {buy, renew, cancel, grace, retry, expire, refund, restore, second device, second account, web↔app visibility, account deletion}, plus legacy cohort regression. Accelerated sandbox renewals; Stripe test clocks. | M6 | Test report sign-off | 1 week |
| **M8** | App Store submission | The build with subscriptions **live in StoreKit** but the paywall disabled server-side by a capability flag. Products submitted with the binary. Review notes cover the reviewer account, restore and terms links. Privacy label, ToS and privacy policy updated (D12). | M7, D12 | Submit approval | 2–4 days + review |
| **M9** | Membership activation | **Precondition: the F2 reconciliation in 11 §3 is complete and its matrix test passes in production.** Then turn on the server feature flag: the web checkout opens to all, the iOS purchase screen shows, and the comparison page goes live. Monitor reconciliation drift, webhook failures and support tickets daily for 2 weeks. A rollback is a flag flip; **grants already sold are honoured.** | M8 approved | Launch approval | 1 day + monitoring |

Total engineering effort is roughly **9–12 weeks** from M2 to M9, excluding review and owner wait time. M3 and M4 deliver value without any billing work and can ship on their own.

## 2. Smallest viable path

If only the essentials are funded, run these milestones, in this order:

1. **M1 → M3 → M4:** the native lab. No billing.
2. **M5:** the ledger. It is invisible to users and fixes F2 even if Plus never launches.
3. **M6 → M9,** using the Stripe rail plus the Apple rail **only for Plus**. Keep Checkride Prep exactly as it is.

## 3. Proposed identifiers (not created)

| Item | Proposal |
|---|---|
| App Store subscription group | `Apex Advantage Plus` |
| Apple product IDs | `com.apexaviationtx.advantage.plus.monthly`, `com.apexaviationtx.advantage.plus.annual` |
| Capability flag for activation | `membership_sales_enabled`, a server config row, read by checkout and bootstrap |
| Ledger entitlement key | `plus` |

## 4. Risks

### Technical

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Lifecycle edge cases mis-handled under Option A (grace, retry, out-of-order) | Med | High: wrongful lockout or free access | One state machine, ordering guard, daily reconciliation, M7 matrix, RevenueCat trigger (06 §2) |
| Existing premium checks miss Plus (F2) | High if skipped | High: members denied what they paid for | **Mandatory activation prerequisite (11 §3).** M5 matrix test is a release gate for M9 |
| WebGL performance or memory on older iPhones (1.5 MB GLB, three.js) | Med | Med | M3 measurement, GLB compression (open from v0.1), text fallback, pause on background, dispose on exit |
| WebView content-process termination | Low–Med | Low | `onContentProcessDidTerminate` handling, last step saved natively |
| v172 not applied, so no server resume or diagnostics | Known | Low | Labs already degrade gracefully, and M4 depends on v172 |
| Stale code comments mislead future work (F7) | Med | Low | Correct them in M5 and M6 PRs |
| Production App Store Server Notification URL not configured | Unknown | Med | Owner confirms in App Store Connect before M6 |

### Commercial

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Plus cannibalises the $29 Checkride Prep without lifting total revenue | Med | Med | D4: keep Prep on sale for 90 days, compare cohort revenue |
| Free labs being public limits what can be monetised | Certain | Low–Med | Plus is anchored on server-gated content (02 §2) |
| App Review rejects under 3.1.2 (ongoing value) or 3.1.3(b) | Low–Med | Med: delays launch | Clear review notes, both products in IAP, ongoing-content cadence evidence |
| US link-out commission ruling changes the economics | Med | Low | Not used at launch (D7) |
| An introductory annual price ($119.99) becomes the de facto price | Med | Low–Med | Standard annual is $149.99 (D1); any intro offer is time-boxed and owner-approved (D6) |
| Refund policy unclear (Stripe refunds never revoke today) | Known | Low | Decide policy before M6 (09 §2) |
| The small existing base (31 paying Prep accounts) offers limited conversion data | Certain | Low | Treat the first 90 days as an experiment, with server-confirmed analytics |

## 5. Operating cost summary

See 06 §3–4. In short:
- **No new fixed vendor costs** under Option A.
- Variable costs are about 5.5% (Stripe monthly) or 3.9% (Stripe annual) of gross on the web, and 15% of gross on iOS under the Small Business Program.
- Sales tax on digital goods is an open accounting question.
