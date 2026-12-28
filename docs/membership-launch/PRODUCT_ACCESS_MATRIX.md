# Product and access matrix

## What each offer gives

| Offer | Price | Access | Public-page treatment on this branch |
|---|---|---|---|
| Free account | $0 | Free resources, instruction calendar, countdown, community | Unchanged |
| Systems Lab | Included with Apex Advantage All-Access at $19.99/month | Released labs | Active, canceling, and grace members; historical purchases/admin preview preserved |
| All-Access membership | $19.99/month, renews until canceled | Released, member-eligible Private Pilot digital resources | Primary offer |
| Private Instruction | $55/hour | Live 1-on-1 | Separate |
| Mock Oral | $129/session | Live 1-on-1 | Separate |
| Physical flight training | Planned March 2027 | Not yet available | Separate |
| Standalone Checkride Prep | $29 one-time | Existing purchase rights | Removed from converted pages; retained pathways below |

**Excluded from All-Access:** Instrument, Commercial, inactive Study Packs, unreleased capabilities.

Existing customers keep their access. Purchase code, entitlement records and server-side checks are unchanged by this branch. Cancelling a membership does not remove a standalone grant (the resolver takes the union).

## Converted public pages

`index`, `apex-advantage`, `checkride-prep`, `pricing`, `programs`, `apex-advantage-checkride-binder`, `checkride-guide-download`, `dpe-questions`, `flight-training-austin`, `radio-calls`, `spin-awareness`, `weight-balance`. The `membership` page already existed.

## Retained standalone pathways

Every one of these can still present or start a one-time purchase. Owner decision needed on each before launch messaging says membership is the only way to buy.

| # | Location | What it does | Why retained |
|---|---|---|---|
| 1 | `site/portal-login.html` instant-access box | $29 signup-and-unlock; now shown **only** for `dest=checkride-prep`, labelled separate from All-Access | Existing links and recovery emails |
| 2 | `site/readiness-assessment.html` result and practice CTAs | "Unlock / Open / Continue in Checkride Prep" to `dest=checkride-prep` (leads to #1) | Funnel with its own experiment and analytics; **still a public acquisition path to standalone** |
| 3 | `site/portal.html` unlock modal and upsell cards | In-portal $29 offers; modal now also links membership | Portal behavior is outside this change |
| 4 | `site/portal-stable.js` | Unlock modal, `?upgrade=checkride-prep` deep link, pricing RPC, checkout purposes | Purchase code preserved |
| 5 | `site/portal-reset-password.html` | Carries `dest` / `upgrade` intent through password setup | Preserves in-flight purchases |
| 6 | `site/analytics-events.js` | Recognises standalone checkout intents | Attribution preserved |
| 7 | `site/apex-advantage-airspace-mastery.html` | $19 lifetime Study Pack page, listed in the sitemap; purchasable only if the `study_packs` row is active | Activation state unverified; not described as part of All-Access |
| 8 | `site/terms.html` | Standalone refund terms | Legal text for existing purchases |
| 9 | `send-lifecycle-emails`, `send-referral-nudge` | Standalone upsell and abandoned-checkout recovery emails | Email changes are out of scope |
| 10 | `create-checkout-session`, `stripe-webhook`, Apple IAP functions | Fulfil standalone and bundled purchases | Required for existing customers |

The $29 / 7-day money-back wording remains in some of these places. It was removed from converted pages because it applied to the standalone purchase, not to the membership.
