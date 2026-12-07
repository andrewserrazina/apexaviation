# 02 · Recommended Product Architecture

## 1. Tiers

**Apex Advantage Free.** Available to every signed-in account, on web and iOS.

**Apex Advantage Plus.** Proposed at $14.99 per month or $149.99 per year. $119.99 per year is reserved as a *possible* introductory promotional price and is not an approved offer. All three are recommendations pending final owner approval (decisions D1 and D6; see [11](11_OWNER_REVIEW_DECISIONS.md)).

**Separately priced, never included in Plus.**
- Instructor-led services: Private Instruction ($55) and mock orals ($129/$179).

**Kept for life by anyone who bought them.**
- Checkride Prep, $29 one-time (31 accounts).
- Study packs (4 active).
- Ground School pack (5 accounts).

Plus never removes or reduces anything a person already owns. An account's access is the **union** of what its membership gives and what it has bought.

The reverse also holds: **owning Checkride Prep (purchased or legacy) does not grant Plus, and does not grant lifetime access to future Plus features.** A Prep owner keeps exactly the capabilities Prep gives today, for life. Anything new that is added to Plus later is reached through Plus.

## 2. Feature placement (proposal for D2)

| Feature | Free | Plus | One-time purchase | Server-gated today? |
|---|---|---|---|---|
| Daily Question, Daily Drill, basic practice | ✓ | ✓ | n/a | n/a |
| Readiness score (basic) | ✓ | ✓ | n/a | n/a |
| Foundational Systems Labs (released) | ✓ (owner decision 2026-11-30) | ✓ | n/a | No, static |
| Full DPE question banks (Private 400, Instrument 64) | sample | ✓ | Checkride Prep | **Yes** |
| Checkride Prep system and Checkride Binder | preview | ✓ | Checkride Prep | **Yes** |
| Scenario library (full) | sample | ✓ | Checkride Prep (current scope) | **Yes** (mobile-library / study packs) |
| Advanced readiness insights / training report detail | summary | ✓ | Checkride Prep (`advanced_analytics`) | Partly; see §4 |
| Ask Andrew / AI CFI unlimited | no | **Decision D2**: variable cost per use | n/a | Yes (`requireCapability`) |
| Future premium labs or tools | no | ✓ | n/a | **Needs §3 first** |
| Private Instruction, mock oral | buy | buy | n/a | Bookings |

The table is built around one principle: **put the Plus value proposition on content that is already enforced on the server.** The DPE banks, Checkride Prep, Binder, scenarios and study-pack content are all served by edge functions that check access before returning data. Moving them behind Plus therefore only requires changing which capability those checks ask for (05 §3). No new content protection has to be built.

## 3. Monetisation implications of public Systems Lab assets

Facts:
- The GitHub repository `apexaviation` is public, and Cloudflare Pages serves `site/` as static files.
- Every lab's HTML, JavaScript, lesson JSON, diagnostic JSON and 3-D package can be fetched with no session.
- A copy of the source can be taken from GitHub.

Consequences:
- **A client-side paywall on a lab hides navigation and nothing else.** Anyone who can open devtools or read GitHub can reach the lab. This proposal therefore never describes a Systems Lab gate as protecting paid content.
- The owner's decision that foundational labs are free fits these facts. Labs work best as **free acquisition and engagement surfaces**, which also suits the marketing page in milestone M2.
- **Server-side progress, attempts and resume can be member-only.** They are stored in RLS-protected tables, so their value can belong to Plus even when the lab itself is public. A free account could keep its local progress while synced history and analytics are Plus-only. This is optional (D2).

**Recommended direction (pending owner approval):** foundational labs stay free. The option to monetise **future advanced labs and diagnostic experiences** is kept open, but only through properly protected content delivery as described below, never through a client-side gate on public assets.

What a genuinely premium lab would need (decision D9, not proposed for now):
1. Premium lab content, meaning lesson, diagnose and scenario JSON and possibly 3-D packages, published from APOS to a **private** store (a private Supabase Storage bucket or a private R2 bucket). It must not be committed to the public repository.
2. A `get-lab-content` edge function that checks `requireCapability('premium_labs')` and then returns the content directly or as a short-lived signed URL.
3. Runtime code (the engine, shell and renderer) can stay public, because it is not where the value lies. The value lies in the lesson and scenario content and its instructor review.
4. Even then, an entitled user can save what they were served. Server gating stops casual and unauthenticated access. It does not stop a paying user from copying the content.

## 4. Readiness isolation (must preserve)

- Systems Lab attempts are **self-checks scored in the browser**. They are not ACS evidence.
- `compute_readiness_snapshot()` must never read `systems_lab_attempts` or lab lesson progress. This is guarded by `portal/test/labEvidenceIsolation.test.js`.
- Membership status must **never change a readiness score.** Plus changes what you can see, such as detailed breakdowns. It never changes the score itself.
- Expiry hides the detail views again. The underlying evidence and history are left untouched (05 §6).

## 5. Architecture overview

```
                ┌───────────────────────────── Apex server (Supabase) ─────────────────────────────┐
 Web (site/)    │                                                                                   │
  Stripe ───────┼─► stripe-webhook ───┐                                                             │
  Checkout      │                     ├─► entitlement_grants (ledger, service-role writes only)     │
 iOS app        │                     │        │                                                    │
  StoreKit 2 ───┼─► mobile-iap-verify ┤        ▼                                                    │
                │   apple-notifications┘  get_member_capabilities(profile)  ◄── one access function  │
                │                                │                                                  │
                │      requireCapability() in every premium edge function / RLS helper              │
                └──────────────────────────────────┬────────────────────────────────────────────────┘
                                                   │ capabilities (read-only)
                        web portal  ◄──────────────┴──────────────►  mobile-bootstrap → app UI
```

The diagram reflects three rules:
1. **One ledger** records every grant.
2. **One function** answers "what can this account do".
3. **Clients only display** that answer. They never decide it.
