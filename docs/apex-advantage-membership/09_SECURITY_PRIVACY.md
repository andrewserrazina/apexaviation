# 09 · Security and Privacy Assessment

## 1. Trust boundaries

| Boundary | Trusted for | Never trusted for |
|---|---|---|
| Web and native clients | Display, intent ("user tapped Subscribe") | Entitlement state, prices (except StoreKit's own display), profile id in payloads, scores as ACS evidence |
| Lab WebView | Self-check events, validated by schema | Anything with credentials. It holds none (04). |
| Edge functions (service role) | Writing grants after vendor verification | Client-supplied product IDs, transaction claims or receipts. The existing verify function re-fetches from Apple. |
| Stripe / Apple | Payment truth, through signed webhooks and JWS | Ordering. Out-of-order events are handled with `last_event_at`. |
| RLS | Member reads of their own rows | n/a. No client write policy on any grant or purchase table. |

## 2. Threats and controls

| Threat | Control |
|---|---|
| A forged "I paid" call grants Plus | Grants are written only by service-role functions after Stripe signature verification or Apple JWS chain verification. There is no client write path, and the RLS on `entitlement_grants` has no insert, update or delete policies. |
| A replayed or stolen Apple transaction is claimed by another account | `appAccountToken = profile_id`. The first verified claimant owns the `originalTransactionId`, and later claims return `claimed_by_another_account`. This is existing behaviour. |
| A sandbox transaction grants production access | Each grant records its `environment`. Sandbox grants are active only for admin and reviewer profiles. |
| A webhook replay or duplicate | The existing idempotency tables, plus the unique `(source, source_ref, entitlement, scope)` key. |
| Out-of-order lifecycle events | `last_event_at` ordering guard, plus daily reconciliation against the vendor APIs. |
| A premium edge function forgets to check access | A single `requireCapability` helper, and a matrix test over every premium function (05 §3). The CI test fails when a new function under `functions/` reads premium tables without calling the helper. That is a lint-style test, to be added in M5. |
| A paywall that is only client-side is presented as protection | Policy: static Systems Lab assets are described as public. Premium value lives only behind server checks (02 §3). |
| Tokens leak through the lab | No tokens in the WebView, URLs, analytics or logs (04 §6). |
| A malicious page inside the WebView | Origin allowlist, no extra windows, typed and allowlisted bridge messages, and profile id taken from the native session only. |
| The public repository reveals business logic | Accepted. The code holds no secrets: prices are server-side and Stripe and Apple keys are in Supabase secrets. Premium *content* must not be committed (02 §3). |
| The Apple `.p8` key or Stripe secret is compromised | They are stored only as Supabase function secrets. Rotation runbook: issue a new App Store Connect API key, update `APPLE_IAP_*` and revoke the old key. For Stripe, roll the key in the dashboard. Add this runbook at M6. |
| Refund abuse (refund, then keep access) | The REFUND and dispute handlers revoke **that grant only**. Stripe refunds currently never revoke (01 F3). The owner must decide the policy before M6. Recommended: revoke Plus on a full refund; keep one-time purchases unchanged (current behaviour) unless the owner decides otherwise. |

## 3. Privacy

- **Data collected for billing:**
  - Stripe customer id and subscription id.
  - Apple `originalTransactionId`, product, dates and environment.
  - **No payment card data is held by Apex.**
  - Apple price and currency are recorded for information only. Apple says not to use them for revenue reporting, and the v157 comment follows that.
- **App Store privacy label:** add "Purchases" (linked to the user, app functionality). It may already be declared for Checkride Prep, so confirm in App Store Connect.
- **Retention:** financial records are kept, anonymised, after account deletion, as `delete-account` already does for purchases. Grants follow the same rule and stay linked to the anonymised profile for accounting and refund handling.
- **Analytics:** subscription events (`plus_purchase_started` / `_completed` / `_restored` / `_canceled`) carry plan and source only. Never tokens, transaction IDs or email. The `_completed` event fires **server-confirmed**, after the bootstrap shows Plus active, consistent with the Takeoff conversion-integrity rules.
- **Privacy policy and Terms:** add auto-renewal terms, the cancellation method for each platform, the refund policy, and a description of the data shared with Apple and Stripe (decision D12).
- **Minors:** student pilots can be 16 or 17. Purchases go through Apple ID or Stripe, whose own age rules apply. There is no extra data collection.
