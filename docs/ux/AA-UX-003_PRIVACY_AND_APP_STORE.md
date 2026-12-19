# AA-UX-003: Privacy disclosure and App Store privacy label (draft for owner review)

> **Superseded on 2026-12-19 by the owner decisions** (#404 comment 7873578121): U.S. only, 14-month retention (not 25), stop forwarding identifiers. The current drafts are in #409: `docs/ux/AA-UX-003_US_PRIVACY_AND_APP_STORE_DRAFT.md`. This file is kept as the original analysis.

Issue #404, deliverable 2. **Draft only.**
- `site/privacy.html` is not edited, and nothing is published.
- The App Store Connect label is not changed.
- The owner reviews the final wording (and, if they choose, a lawyer does). I'm an engineer, not counsel; this maps what the code actually does.

Evidence:
- the code on `main` and PR #403;
- the read-only production catalog;
- aggregate key counts from `analytics_events` over the last 180 days (keys only, no values read).

## 1. What already happens today (before AA-UX-002 is switched on)

| Flow | Where | Data | Identifier | Third parties |
|---|---|---|---|---|
| `apexTrack()` funnel events (~90 event names in 180 days) | public site and web portal | UTM/traffic fields, `referrer`, `click_ids` (gclid, fbclid, msclkid, ttclid, gbraid, wbraid), `device_type`, product/price, readiness-quiz category and score bands, study/onboarding choices | `apex_anon_id` first-party cookie + localStorage (~13 months); `profile_id` when signed in (also copied into properties, 3,350 rows) | **GA4 and Meta Pixel receive the same properties** (`gtag('event', …)`, `fbq('trackCustom', …)`), including `profile_id`, `click_ids` and `referrer` when present. Clarity is also loaded on the portal. |
| Native Systems Lab progress | iOS app | `systems_lab_*` milestones (lab, version, platform) | `profile_id` | none |
| Server lifecycle/recovery events | edge functions | email sent, recovery, seven-day active | `profile_id` | none |
| Push notifications | iOS app | Expo push token | device token + `profile_id` | Expo / APNs |
| AI DPE and Ask Andrew | both | conversation text | `profile_id` | Anthropic (already disclosed) |
| Purchases | both | Stripe or Apple IAP metadata | `profile_id` | Stripe / Apple (already disclosed) |

**Gaps in the current policy (pre-existing; not caused by AA-UX-002):**
- **G1.** The policy says purchase/signup analytics events sent to Google and Meta *"only include product name, price, and currency — never your name or email."* In fact `apexTrack` forwards every property of every event to both, including the member's **`profile_id`** (a persistent pseudonymous id), ad **`click_ids`** and **`referrer`**. Names and emails are indeed not sent. Either narrow what is forwarded (recommended, D-P1) or disclose it accurately.
- **G2.** The policy doesn't mention first-party analytics in Apex's own database (`analytics_events`), or the `apex_anon_id` cookie that links signed-out browsing to an account after sign-in (`analytics_identity_map`).
- **G3.** There is no retention period for analytics data. Rows are kept indefinitely.
- **G4.** Account deletion anonymises the profile and deletes chat and notes. `analytics_events` rows remain, linked to the now-anonymised profile id. That matches "retained in anonymized form", but the policy lists only purchases and attendance as retained.
- **G5.** The Microsoft Clarity line says "anonymized session heatmaps". Clarity is also loaded on the signed-in portal, so the owner should confirm Clarity masking is on for portal pages.

## 2. AA-UX-002 engagement events (#403): data map

All of these are first party: they go only to Apex's Supabase database, and never to Google, Meta or Clarity. A test in #403 enforces that.

| Event | Properties (all typed; no free text) | Purpose |
|---|---|---|
| `portal_section_viewed` | section id, entry kind, locked flag | which study areas are used |
| `next_action_shown` / `_clicked` | rule id, action type, surface | does the "what to do next" card help |
| `learning_content_started` / `_completed` | content type, content id, completion basis | lesson and module progress funnel |
| `practice_session_started` / `_completed` | mode, question count, attempt id | practice funnel (score and answers are **not** sent) |
| `daily_drill_shown` / `_started` / `_completed` | drill id, surface, status, attempt id | drill impression → start → completion |
| `paywall_viewed` | surface, section | where upgrade prompts appear |
| `app_screen_viewed` | route pattern (never ids in the path) | app navigation |
| common to all | schema version, platform, random `client_event_id`, random per-launch `session_id`, app version | dedupe, debugging |

**Identifiers:**
- `profile_id` is attached server-side from the signed-in session; v187 stops clients claiming another profile.
- No email, name, device id, IDFA, IP or location is added by the client. As with every Supabase request, IP reaches Supabase in transport, but it isn't stored in the row.
- Signed-out users send nothing.

**Proof that client events carry no personal data:** the test *"proof of no PII in client events"* in `portal/test/engagementTracking.test.js` sends every client event with a hostile payload (email, answer text, full name, notes, score). It asserts the stored row contains only declared keys of safe types, with no email-shaped value and none of the injected text. Further tests in #403 enforce that the dictionary has no free-text or PII-named properties.

**Purpose and legal basis (proposed):** to improve the study experience and measure whether features help students learn. Legitimate interest for first-party product analytics, with no advertising use and no sale.

**Retention (proposed, D-P3):**
- identified rows: 25 months;
- rows anonymised on account deletion: profile link cleared;
- aggregate reports: kept.

This needs a scheduled server-side job, which is not built yet (follow-up).

**Consent:**
- First-party, non-advertising analytics of the signed-in service generally doesn't need opt-in consent in the US. A clear disclosure is the requirement.
- If Apex serves EU/UK users, a consent or objection mechanism is recommended (D-P4).
- No App Tracking Transparency prompt is needed for AA-UX-002, because nothing is shared for tracking.

## 3. Proposed privacy policy redline (owner to review; not published)

Under **"The Apex Advantage member portal"**, replace the analytics paragraph with:

> **Product analytics.** To understand which parts of Apex Advantage help students learn, we record how the member portal and app are used: for example which study sections you open, when you start or finish a lesson, practice session or Daily Drill, which screens you visit in the app, and when an upgrade prompt is shown. These records are linked to your account. They do **not** include your answers, notes, scores, messages, name or email, and they are stored only in our own database (hosted by Supabase). We don't share them with advertising or analytics companies and we don't sell them.
>
> On our public website we also use a first-party cookie (`apex_anon_id`, kept for about 13 months) to measure visits and sign-ups. If you later sign in on the same browser, those earlier visits are linked to your account so we can tell which pages lead to sign-ups.
>
> Google Analytics, Meta and Microsoft Clarity receive website and portal usage events, which can include the page or product involved, how you arrived (campaign, referring site and ad click identifiers) and, when you are signed in, a random account identifier — never your name or email. *(Owner choice D-P1: delete the last clause once `profile_id` and click ids are no longer forwarded.)*

Under **"Data retention"**, add:

> Product analytics records linked to your account are kept for up to 25 months, then deleted or made anonymous. *(Pending D-P3 and the retention job.)*

Under **"Deleting your member portal account"**, add to the retained list:

> …and usage analytics, which stay only in anonymized form, no longer tied to your name or email.

Update **"Last updated"** on publication.

## 4. App Store privacy nutrition label (recommendation)

Based on what the iOS app actually sends. I have no access to the label currently filed in App Store Connect; the owner must compare against it.

| Apple category | Data type | Collected? | Linked to user | Used for tracking | Purposes |
|---|---|---|---|---|---|
| Contact Info | Name, Email Address | Yes (account) | Yes | No | App Functionality |
| Purchases | Purchase History | Yes (Apple IAP verification) | Yes | No | App Functionality |
| User Content | Other User Content (AI DPE / Ask Andrew messages, notes) | Yes | Yes | No | App Functionality |
| Identifiers | User ID | Yes (account id) | Yes | No | App Functionality, Analytics |
| Identifiers | Device ID | Yes (push token) | Yes | No | App Functionality |
| Usage Data | Product Interaction | **Yes**: today via Systems Lab milestones; more once AA-UX-002 is on | Yes | No | **Analytics**, App Functionality |
| Other Data | Study progress (practice, drills, readiness, quiz results) | Yes | Yes | No | App Functionality |
| Diagnostics | Crash/Performance | No crash SDK found | | | |
| Location, Contacts, Health, Financial info, Browsing history, Search history, Sensitive info | | No | | | |

- **"Used to track you": No.** The app shares nothing with data brokers or ad networks, has no ad SDK and no IDFA, so no ATT prompt is needed.
- **Product Interaction → Analytics is already true today** because of the native Systems Lab milestones. If the current label omits it, it should be updated whether or not AA-UX-002 ships.

## 5. Owner decisions

- **D-P1:** stop forwarding `profile_id`, `click_ids` and `referrer` to GA4 and Meta (a code change in `apexTrack`, separate PR), or disclose it as drafted. **Recommended: stop forwarding `profile_id`.**
- **D-P2:** approve the §3 wording, or provide your own. Decide whether to involve counsel.
- **D-P3:** the retention period for identified analytics (25 months proposed), and approval to build the retention job.
- **D-P4:** do you serve EU/UK students? If yes, add an objection/opt-out control before enabling.
- **D-P5:** confirm Clarity masking on portal pages, or exclude Clarity from the portal.
- **D-P6:** update the App Store label per §4 before the TestFlight build that enables AA-UX-002.
