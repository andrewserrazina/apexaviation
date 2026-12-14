# CRO02-R1 review record

Draft PR [#383](https://github.com/andrewserrazina/apexaviation/pull/383) continues the reviewed milestone `16fe4245839a1eec85ad2e29049d140740956be7`. No changes to production pricing, database or enrollment policy.

## Requirements matrix

| R1 | Implementation | Evidence |
|---|---|---|
| 1 | Single in-browser engine, existing four pages, proposed wet and instructor rates | Route tests and preset reconciliation below |
| 2 | Native range and number pairs, expandable ranges, immediate results and reset | Keyboard, touch, invalid input and over-range tests |
| 3 | Syllabus default, hypothetical FAA flight allocation, editable remaining plan | Three scenario tests and program switching |
| 4 | Prior qualifying hours, selected deficits before training, optional overlapping instrument and XC credit | Logbook consistency and overlapping-hours tests |
| 5 | Official section links, aircraft qualification warning, no eligibility decision | Independent source review below. Instructor approval pending |
| 6 | Seven separate allowances, initially zero, collapsed by default | Fee, specialty replacement and rounding tests |
| 7 | Optional hours/week, rounded-up flying weeks, average spending | Weekly budget and zero-frequency tests |
| 8 | Itemized charges, reserve, external subtotal, proportional bar and unpriced items | Browser results and screenshots |
| 9 | Lesson-mode reconciliation and planning assumptions | Source tables below |
| 10 | Unrestricted results, copy, print, existing waitlist with program preselection | Clipboard, print media and waitlist navigation tests |
| 11 | Existing apexTrack allowlist, one visible impression, 500 ms interaction debounce | Seven events asserted via dataLayer |
| 12 | Dedicated Training estimator GitHub workflow for PRs and main | 10 Node and 11 browser tests |
| 13 | Updated existing draft and screenshots | [Desktop](estimate-1440.png) · [Mobile](estimate-375.png) |

## Pricing and syllabus reconciliation

The public pricing page proposes $185 per wet aircraft hour and $70 per instructor hour. Flight instruction and ground are distinct. The estimator retains the lesson hours from each catalog. The catalogs describe planned duration, not billing approval. We assume all scheduled ground and briefing hours are billed separately, including those around outside aircraft flights. Remove duplicated ground time if a provider bundles briefings. Confirm all charges with Apex.

| Catalog | Planned hours | Proposed Apex subtotal |
|---|---|---:|
| [Private](../../supabase/migrations/20261111_private_pilot_syllabus_structure.sql) | 50 dual + 1 mixed F13 budgeted fully dual + 10.5 solo. 14.75 classroom + 23.5 associated ground | $17,625.00 |
| [Instrument](../../supabase/migrations/20261111_instrument_rating_syllabus_structure.sql) | 49 dual, 15 classroom + 13 associated ground. Only the actual or simulated instrument portion qualifies as instrument time | $14,455.00 |
| [Commercial](../../supabase/migrations/20261112_commercial_pilot_syllabus_structure.sql) | 55 dual including 10 specialty + 12.5 assumed solo. 18 classroom + 31 × 0.5 associated ground | $16,132.50 plus unpriced specialty flight |

Private F13 uses a conservative instructor budget because the split is unspecified. Commercial C18–C21 require four 2.5-hour qualifying flights. The original $18,682.50 reference assumed all 55 dual hours at $255. Removing 10 × $255 leaves 45 Apex dual, 12.5 aircraft only and 33.5 ground. Add the full outside flight allowance once. Apex aircraft TAA status is unconfirmed. Confirm solo versus instructor-supervised PIC duties before setting the split.

A personalized scenario starts with syllabus hours and no prior credit. Editing planned hours also switches to personalized mode and retains the displayed starting allocation. Logbook gaps never change charges. Users enter billable hours once, including any additional time building. Instrument credit fields are subsets of planned flight time and may overlap. The calculator does not validate detailed routes, equipment, category/class, recency, endorsements, proficiency, simulator credit or concurrent logging eligibility.

## Regulatory illustrations and release gate

Independent review supplied with R1 reported these eCFR sections current December 10, 2026. This environment returned HTTP 403 on direct retrieval. **An independent instructor must verify the current regulations, allocations, aircraft qualifications and billing assumptions before release.** No illustration is a universal minimum price or a checkride eligibility determination.

- [§61.109(a)](https://www.ecfr.gov/current/title-14/chapter-I/subchapter-D/part-61/subpart-E/section-61.109) uses 30 dual and 10 solo from zero. The example assigns the additional 10 hours beyond 20 dual to instruction. Required flight types still apply.
- [§61.65(d)](https://www.ecfr.gov/current/title-14/chapter-I/subchapter-D/part-61/subpart-B/section-61.65) assumes a private pilot with 50 qualifying XC PIC including 10 airplane, zero instrument and 40 planned qualifying CFII hours. The 15 CFII hours are nested. Ordinary taxi and visual flight can increase billed time.
- [§61.129(a)](https://www.ecfr.gov/current/title-14/chapter-I/subchapter-D/part-61/subpart-F/section-61.129) starts at 220 airplane hours, 90 PIC, 40 PIC XC and no applicable instrument or specialty training. It assigns 10 instrument dual, 10 qualifying specialty dual and 10 solo. At least 10 additional hours must satisfy both PIC and XC. Verify §61.129(a)(3)(ii) and (j), specified training, night, cross-country and solo conditions independently.

FAA examples omit ground and all external costs until entered. All allowances are unverified, with zero indicating no budget assigned. The reserve applies to Apex charges only. Dollar amounts use cents, rounded once per charge and reserve. Average weekly investment divides priced items by the whole number of flying weeks rounded up. This does not forecast actual payments, taxes, interruptions or examiner schedules.

## Conversion and measurement

Only the selected service is passed to the existing home waitlist via a one-use sessionStorage key. Blocked storage leaves the normal service picker. No contact details, hours or prices are added to URLs, analytics properties or stored leads. Existing waitlist attribution and submission are unchanged. The form has no dedicated estimate field. Copy or print before leaving to retain the plan.

The shared tracker receives program and scenario codes for training_estimator_viewed, program_selected, preset_selected, interaction, copied, printed and plan_clicked (all prefixed training_estimator_). Print records the print request. Clipboard denial offers manual selection. External services are blocked in browser tests. These exercise local analytics dispatch and form preselection without sending a live lead. The existing CDN-dependent Supabase global is unavailable offline.

## Reproduction

From the repository root with Node, Python Playwright and Chrome or Chromium installed, run `node --test test/training-cost.test.mjs`. Serve `site/` with `python -m http.server 3012 --bind 127.0.0.1 --directory site` and run `python test/training_estimator_browser.py`. Set CAPTURE=1 to refresh the two pricing page panel screenshots. Eight route cases cover four pages at 1440×900 and 375×812. Three additional cases cover personalized expenses, program illustrations, and analytics with exports.

## R3 release corrections

Full canonical eCFR section paths replace abbreviated links; the old private budget fragment is retained and the blog link points to the current estimator. Currency formatting normalizes signed zero. Timelines beyond 104 flying weeks display a planning warning instead of an impractical week count; calculations and prices remain unchanged. Dedicated browser regression coverage added. Live public link accessibility and final CI remain release checks.

## R4 student experience

Default view shows the program, three hour controls, proposed hourly rates, prominent priced total, itemized training costs, concise exclusions and primary plan CTA. Advanced planning retains presets, prior experience, specialty hours, credit, reserve, weekly pace, expenses, regulatory references and exports. Detailed eligibility notes are expandable; commercial specialty exclusions and flight-only ground exclusions remain visible. No changes to training-cost.mjs, rates, presets, analytics or waitlist payload. Browser tests updated for the new disclosure layout; final CI and visual acceptance required.
