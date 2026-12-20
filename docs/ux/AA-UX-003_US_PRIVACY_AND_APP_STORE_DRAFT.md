# AA-UX-003: U.S.-focused privacy policy and App Store disclosure drafts

Issue #404, owner decisions in comment 7873578121.
- **Draft for owner and counsel review. Nothing is published.** `site/privacy.html` is unchanged in this PR.
- Scope: the U.S. only. Apex does not currently serve or market to EU/UK students; reassess if that changes.
- U.S. obligations are **not uniform**. State consumer-privacy laws (for example California, Texas, Virginia, Colorado, Connecticut) have different applicability thresholds and duties. Whether any applies to Apex is a counsel question, listed in §4. This draft is accurate about practice; it doesn't claim compliance with a specific statute.

The draft is written to be true **once these are in place**:

| Fact the text relies on | Where | State |
|---|---|---|
| Google/Meta receive only campaign, device and product fields, never account/browser/click ids, referrers or learning data | this PR (`site/analytics-events.js`, tests) | ready, not merged |
| Clarity masks all page text on account pages | this PR (`data-clarity-mask` on 5 pages) | ready, not merged |
| Raw analytics are deleted after 14 months by an automated daily job | v189 (separate PR) | prepared, **not applied** |
| Signed-out clients can't attach events to someone else's account | v187 (#405) | prepared, **not applied** |
| First-party engagement analytics (AA-UX-002) | #403 | **off** |

**Publish order:** merge this PR, then apply v187 and v189, then publish the policy, then activate engagement analytics (separate approval). If v189 isn't applied, publish the retention sentence in its qualified form (§2.6, option B).

## 1. What is inaccurate or missing in the current policy (Aug 2026)

1. "Purchase/signup analytics events we send to Google Analytics and Meta only include product name, price, and currency." **Not true today.** Every `apexTrack` event forwards all properties to both, including `profile_id`, ad click ids and referrer. This PR fixes the practice; the text then needs to cover all events, not only purchase/signup.
2. **The Meta Pixel isn't listed** under third-party services or cookies, although it loads on nearly every page.
3. GA4 and Clarity data are called "anonymized". **They are pseudonymous**: they use cookie identifiers, and Clarity recorded visible portal text (see §3).
4. **First-party analytics aren't described:** the `analytics_events` table, the `apex_anon_id` cookie and storage (395 days), and the AA-UX-002 engagement events once enabled.
5. **No retention period** for analytics.
6. The deletion section doesn't say what happens to analytics rows. After deletion they remain, attached to an anonymised profile, until they expire under retention.

## 2. Proposed replacement text (section by section)

### 2.1 In "The Apex Advantage member portal": replace the analytics paragraph

> **Product analytics.** When you use the website, portal or app, we record events such as pages and screens viewed, features opened, and practice or study steps started and completed. They are stored in our own database (hosted by Supabase), linked to your account when you are signed in. We use them to understand which features help students prepare, to fix problems, and to improve the product. Events never contain your answers' text, your AI conversations, your notes, your email address or your name.
>
> **Advertising and site analytics partners.** We send Google Analytics and Meta only limited event details: the event name (for example "checkout started"), the product, plan and price, the page area or button used, which version of a page you saw, your device type, and the campaign that brought you to us. We never send your account ID, email, name, study data, scores or payment details. Google, Meta and Microsoft Clarity also collect device and cookie identifiers through their own scripts, under their own privacy policies.

### 2.2 In "Third-party services": add and correct

- **Meta Pixel (Meta Platforms):** measures visits and conversions from our Meta (Facebook/Instagram) ads, using the limited event details described above plus Meta's own cookies. See Meta's privacy policy.
- **Google Analytics 4:** change "collects anonymized usage data" to "collects usage data (pages visited, session duration, traffic source) using cookie identifiers."
- **Microsoft Clarity:** change "records anonymized session heatmaps" to "records how pages are used (clicks, scrolling, page layout) to improve usability. On account pages (portal, sign-in, password reset, readiness assessment, email preferences), all page text and form entries are masked before they leave your browser."

### 2.3 In "Cookies & analytics": replace

> We and our partners use cookies and similar browser storage.
> - **Apex first-party identifier:** `apex_anon_id`, a random ID stored for up to 13 months that connects your visits before and after you sign in.
> - **Google Analytics, Meta Pixel and Microsoft Clarity:** these set their own cookies.
>
> You can block or delete cookies in your browser settings, and opt out of Google Analytics with Google's opt-out browser add-on. Blocking cookies won't stop the portal from working.

The 13 months matches today's 395-day cookie. Owner choice: align it to 14 months, or leave it.

### 2.4 In "How we use your information": add

> - Measure and improve how the website, portal and app are used
> - Measure the results of our advertising

### 2.5 "We do not sell…": **counsel review required** (§4 Q1)

Keep the sentence only if counsel confirms the Meta Pixel and GA advertising features aren't a "sale" or "sharing" under any state law that applies to Apex. If they might be, replace it with a disclosure of that advertising use and an opt-out.

### 2.6 In "Data retention": add

> **A (use once v189 is applied):** We keep raw product-analytics events for 14 months, after which they are deleted automatically. Summaries that can't identify you may be kept longer.
>
> **B (use if v189 is not yet applied):** We intend to keep raw product-analytics events for no longer than 14 months and are putting automated deletion in place.

### 2.7 In "Deleting your member portal account": add

> Product-analytics events you generated are disconnected from your name and email when your account is deleted, and are removed automatically when they reach the 14-month retention limit.

Accurate today: delete-account anonymises the profile, and the events then expire under v189.

### 2.8 New short section, "Students under 18"

> The portal is intended for student pilots, some of whom may be 16 or 17. We don't knowingly collect information from children under 13. Parents or guardians may contact us to review or delete a minor's information.

Owner and counsel to confirm the minimum age and wording (§4 Q3).

### 2.9 "Last updated"

Set to the publish date.

## 3. Clarity verification (owner statement checked technically)

- **What the project really sends.** Every visitor's browser fetches the public tag config at `https://www.clarity.ms/tag/x95g0qe0g6`. On 2026-12-19 it returned `{"projectId":"x95g0qe0g6", …, "track":true, "content":true}`, with no mask list.
- **What that setting means**, per Clarity's open-source client (`clarity-js`, `layout/dom.ts` and `core/scrub.ts`):
  - `content: true` sets the default privacy level to *Sensitive* ("Balanced").
  - Form inputs are always masked.
  - Visible page text is recorded. Only words containing a digit or "@" are scrubbed.
  - So a student's name, AI chat turns, notes text and readiness answers on the portal **were recordable**.
- **Fix in this PR:** `data-clarity-mask="true"` on the `<body>` of the five account pages. The attribute forces full text masking for the whole subtree and overrides the project setting. It is covered by a test. The staff portal app doesn't load Clarity.
- **Still to verify in QA, after deploy** (needs a signed-in session, so the owner does it):
  1. In Clarity, open a recording of a portal page made after the deploy;
  2. confirm text shows as masked blocks;
  3. note the date on #404.
- **Optional:** switch the project to "Strict" in the Clarity dashboard. That masks site-wide, marketing pages included; it's an owner decision, and the page attribute makes it unnecessary for account pages.

## 4. Questions for owner / counsel

1. **"Sale/sharing":** given Meta Pixel and GA advertising features, does any U.S. state privacy law apply to Apex, and if so does it require an opt-out link or a different "we do not sell" sentence? Texas law is the nearest case, given Apex's location.
2. **Policy wording:** approve §2.1 to §2.8 or edit them, and set the publish date.
3. **Minors:** minimum age for accounts, and the §2.8 wording.
4. **Cookie lifetime:** keep `apex_anon_id` at 395 days, or align it to 14 months?
5. **Clarity:** keep Balanced plus page-level masking (recommended), or move to Strict?

## 5. App Store privacy label (native app `mobile-expo`)

Built from what the app actually does. It uses Supabase (auth and database), Apple in-app purchase, the Anthropic AI features and Expo push notifications. **It has no advertising, analytics or crash SDK, and sends nothing to Google or Meta.**

| Apple category | Data type | Collected | Linked to user | Tracking | Purposes |
|---|---|---|---|---|---|
| Contact Info | Name, Email Address | yes | yes | no | App Functionality |
| Identifiers | User ID | yes | yes | no | App Functionality, Analytics |
| Purchases | Purchase History | yes | yes | no | App Functionality |
| User Content | Other User Content (AI conversations, notes) | yes | yes | no | App Functionality |
| Usage Data | Product Interaction | yes | yes | no | **Analytics**, App Functionality |
| Diagnostics | none | no | | | |
| Location, Contacts, Health, Financial Info (card data), Browsing History, Search History, Sensitive Info | none | no | | | |

Notes:
- **"Product Interaction → Analytics" is already true today**: native Systems Lab milestone events go to `analytics_events`. Enabling AA-UX-002 doesn't add a new category; it adds more events in the same one.
- **Tracking = No:** the app doesn't link its data with third-party data for advertising, and doesn't share it with data brokers. No App Tracking Transparency prompt is needed.
- **Push token:** used only to deliver notifications. Apple doesn't require it as "Device ID" when used solely for app functionality; owner to confirm against the current App Store Connect wording.
- **Owner action:** compare with the label currently in App Store Connect (I can't see it), update it to the table above, and save a screenshot to #404 before any TestFlight build with engagement tracking on.
