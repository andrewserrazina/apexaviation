# APEX-ACS Phase 4 CFI review packet

**Scope:** review packet for `CAS-Q-I-A-004`, `CAS-Q-I-A-005`, and `PPL-G-I-D-K5` only.

**Candidate:** `feature/apex-acs-phase3-remediation` at `e9390c8e3392868a935fcde6ed51609eaa437ebf`.
**Packet branch:** `review/apex-acs-phase4-cfi-packet`, based directly on that candidate SHA.
**Status:** draft review material only. No CFI approval, production change, seed, merge, publish, or deploy is claimed or performed.

## Required CFI decision for all three items

The CFI must independently review the exact candidate text, verify the current source treatment, and record one of **approve**, **changes required**, or **reject** with reviewer identity/certificate number and date. Until that record exists, all three items remain draft/unapproved.

## 1. `CAS-Q-I-A-004`

**File:** `content/checkride-prep/commercial_asel/questions/areas-1-3.json:137-186`

### Before (parent/base wording, exact)

```text
model_answer: I would treat this as a red flag. I would be supplying both the airplane and the pilot and carrying other people for payment, which looks like providing air transportation. A commercial certificate alone does not permit that; it normally requires an operating certificate unless a specific exception applies. The important questions are who has operational control, who provides the aircraft, who pays for what, and whether the service is being offered to the public or to anyone who asks. If the customer provides his own airplane and simply hires me as pilot, the analysis changes. I would decline until it is resolved, ideally with written guidance from the FSDO or an aviation attorney.
explanation: Compensated carriage turns on who provides the transportation, not on the label given to the payment. Where it is doubtful whether an operation is for compensation or hire, 14 CFR 1.1 asks whether the carriage is merely incidental to another business or is itself a major enterprise for profit.
common_mistakes: [Calling the fee a pilot fee and assuming that fixes it; Assuming one customer can never be a problem; Rewording the invoice instead of changing the operation]
dpe_evaluating: Judgment about holding out, common versus private carriage, and operating outside pilot privileges.
real_world: Illegal charter exposes the pilot's certificate and leaves passengers without the protections of a certificated operation.
caveats: Holding out and the common/private carriage distinction are cited to AC 120-12A (a 1986 advisory circular; currency not verified) and 14 CFR 110.2. Operational control is defined in 14 CFR 1.1; whether it applies here is fact-specific. Not supported by a retrieved source and still for instructor verification: that this fact pattern requires an operating certificate, and the FSDO or attorney recommendation. This is not legal advice.
```

### After (candidate wording, exact)

```text
model_answer: I would not accept this flight without clarifying the operating arrangement. I'm being paid to transport the business owner's clients, and I would also be supplying the airplane. That raises potential commercial-operator and air-carrier certification questions.

I would determine who exercises operational control, whether anyone is holding out transportation services, whether this constitutes common or private carriage, and whether an exception under §119.1 applies.

A commercial pilot certificate alone does not authorize every compensated transportation operation. However, the facts given do not establish conclusively which operating certificate, if any, is required. I would resolve the classification before conducting the flight and seek appropriate FAA legal guidance if necessary.
explanation: This scenario requires a fact-specific classification, not a categorical certification conclusion. Evaluate operational control, holding out, common versus private carriage, aircraft provision and any applicable 14 CFR 119.1 exception before deciding whether the proposed operation may proceed.
common_mistakes: [Treating the commercial pilot certificate as sufficient for every compensated transportation operation; Inferring operational control or a required operating certificate from aircraft provision alone; Treating one customer, a pilot-fee label or a rewritten invoice as dispositive]
dpe_evaluating: Judgment about operational control, holding out, common versus private carriage, applicable 14 CFR 119.1 exceptions and the limits of the facts provided.
real_world: Misclassifying a compensated flight can expose passengers, the pilot and the operator to avoidable regulatory risk; resolve the arrangement before accepting it.
caveats: Holding out and the common/private carriage distinction are cited to AC 120-12A (a 1986 advisory circular; currency not verified) and 14 CFR 110.2. Operational control is defined in 14 CFR 1.1; whether it applies here is fact-specific. The retrieved sources do not establish that these sparse facts require a particular operating certificate, and the proposed FAA legal-guidance recommendation remains for CFI review. Do not infer a certification conclusion from the scenario alone; this is not legal advice.
```

### Reason and claim disposition

The candidate removes the unsupported categorical implication that the sparse fact pattern normally requires an operating certificate. It adds the fact-specific questions the CFI should test: operational control, holding out, common/private carriage, aircraft provision, and a possible `14 CFR 119.1` exception.

- **Fully supported claim:** `14 CFR 1.1` defines operational control as “the exercise of authority over initiating, conducting or terminating a flight.”
- **Partly supported claims:** `14 CFR 110.2` supports the regulatory term “noncommon carriage” for a compensated operation without holding out; `14 CFR 119.1` and `14 CFR 135.1` supply the certification/applicability framework. AC 120-12A paragraphs 3–4 provide advisory common/private carriage and holding-out guidance.
- **Unresolved claims:** whether these facts establish common carriage; who has operational control; whether a Part 119/135 certificate or exception is required; whether the FAA legal-guidance recommendation should name a particular office; and whether AC 120-12A remains current or has been superseded.

**Explicit CFI decisions required:**

1. Is the candidate's refusal-to-accept-until-classified answer sufficiently accurate and non-categorical?
2. Should “seek appropriate FAA legal guidance” remain generic, or should a current source specify the appropriate FAA channel?
3. Does the candidate need a fact matrix/example before approval, without converting the sparse scenario into a conclusion?
4. Is the `AC 120-12A` currency caveat adequate for this item?

## 2. `CAS-Q-I-A-005`

**File:** `content/checkride-prep/commercial_asel/questions/areas-1-3.json:189-233`

### Before (parent/base wording, exact)

```text
model_answer: Common carriage is offering to transport persons or property for compensation to the public, or a segment of it, so that anyone who fits can ask. That offering is what is meant by holding out, and it can happen through advertising, word of mouth or a reputation for saying yes. Private carriage is for one or a few selected customers under individual arrangements without holding out; it can still require certification. Being hired as a pilot is different: someone else owns or controls the airplane and the operation, and I only supply pilot services within the rules that govern their flight.
explanation: The distinction matters because the rules follow the operation. Private carriage is not a free pass: compensated carriage may still require a certificate even when nothing is advertised. So describe the arrangement itself, not only what the parties call it.
common_mistakes: [Saying private carriage is unregulated; Thinking holding out requires a paid advertisement]
dpe_evaluating: Conceptual understanding of holding out and the types of carriage.
real_world: New commercial pilots are often approached with arrangements that sound casual but are really transportation for hire.
caveats: Definitions follow AC 120-12A (a 1986 advisory circular; currency not verified) and 14 CFR 110.2, which uses the term noncommon carriage. The statement that private carriage can still require certification is not supported by the retrieved text and needs instructor verification before approval. 14 CFR 1.1 defines commercial operator.
```

### After (candidate wording, exact)

```text
model_answer: **Common carriage** generally involves offering transportation of persons or property for compensation to the public or a segment of the public. This is known as holding out, which may occur through advertising, agents, word of mouth, or an established willingness to serve prospective customers.

**Private carriage** generally involves transportation for compensation under individual arrangements with selected customers, without holding out. The absence of holding out does not, by itself, determine whether the operation is permissible or whether certification is required. The applicable requirements must be evaluated under Parts 119 and 135 and any relevant exceptions.

**Being hired as a pilot** means providing pilot services for an operation conducted by another person or entity. The pilot's compensation alone does not establish that the pilot is operating an air transportation business. The actual allocation of operational control, aircraft provision, and responsibilities must be evaluated.

The distinction depends on the substance of the arrangement, not simply what the parties call it.
explanation: Common carriage, private carriage and pilot services describe different aspects of an arrangement. Holding out is central to the common/private distinction, but the absence of holding out does not by itself resolve permissibility or certification. Evaluate the substance of the operation, including operational control, aircraft provision and responsibilities, under Parts 119 and 135 and any relevant exceptions.
common_mistakes: [Saying private carriage or the absence of holding out automatically resolves certification; Thinking holding out requires a paid advertisement; Treating the pilot's compensation or aircraft ownership alone as proof of who operates the transportation business]
dpe_evaluating: Conceptual understanding of holding out, common versus private carriage, pilot services and the fact-specific operational-control inquiry.
real_world: Arrangements that sound like ordinary pilot work can involve transportation for compensation; classify the substance of the operation before accepting it.
caveats: Definitions follow AC 120-12A (a 1986 advisory circular; currency not verified) and 14 CFR 110.2, which uses the term noncommon carriage. The absence of holding out does not by itself establish whether an operation is permissible or whether certification is required; the applicable Parts 119 and 135 analysis remains for CFI review. AC 120-12A currency and any conclusion beyond these definitions remain unresolved. 14 CFR 1.1 defines commercial operator.
```

### Reason and claim disposition

The candidate removes the prior unsupported sentence that private carriage “can still require certification” as a general conclusion. It preserves the distinction while explicitly refusing to treat absence of holding out as a certification answer and distinguishes pilot services from transportation operations.

- **Fully supported claim:** the candidate accurately presents the general common/private distinction as the advisory AC's terminology, subject to the AC currency caveat.
- **Partly supported claims:** AC 120-12A paragraphs 3–4 support holding out through advertising, agents, or reputation and private carriage for selected customers without holding out; `14 CFR 110.2` supplies the current regulatory “noncommon carriage” term. Parts 119/135 provide a framework, not a conclusion from these definitions alone.
- **Unresolved claims:** whether the broader wording “public or a segment of the public” is adequate for current instruction; whether “Parts 119 and 135 and any relevant exceptions” is sufficiently precise for this learning objective; AC currency/supersession; and any conclusion about a particular arrangement's certification.

**Explicit CFI decisions required:**

1. Approve, narrow, or expand the common-carriage/holding-out wording against a current FAA source.
2. Decide whether “private carriage” should be retained as instructional shorthand alongside the regulation's “noncommon carriage.”
3. Decide whether the Parts 119/135 sentence needs a concrete but non-conclusive example.
4. Confirm the pilot-services explanation does not infer operational control from ownership or compensation alone.

## 3. `PPL-G-I-D-K5`

**File:** `content/checkride-prep/private_airplane/element_guides/acs004.json:84-109`

### Before (parent/base wording, exact changed fields)

```text
plain_language: A VFR flight plan is normally optional within the continental United States. Filing it does not start it: the pilot is responsible for activating it with Flight Service, and control towers do not activate it automatically. For example, after departure you call Flight Service on the radio and say, "[Station] Radio, Skyhawk 12345, activate my VFR flight plan to [destination], departed [airport] at 1410 Zulu." On arrival the pilot is responsible for making sure the flight plan is closed, with Flight Service or by asking an ATC facility to relay it; towers do not close it automatically. If you fail to report or cancel within half an hour after your estimated time of arrival, search and rescue procedures are started. If you will be late or land elsewhere, tell Flight Service before that half hour runs out.
expectation: Describe filing, activation and closing in order, give an example of the activation radio call, say what the pilot must do on arrival, and say what happens half an hour after the ETA if the plan is still open.
why_it_matters: A forgotten cancellation starts a search for an airplane that landed safely. Without an activated flight plan there is no flight plan ETA for search and rescue to act on, so an overdue airplane may depend on someone reporting it or on other information such as radar contact.
evaluation_methods.follow_up: If you forget to close it, when does anyone start looking for you?
common_misconceptions[1].correction: Radar traffic advisory service and a flight plan are separate. A flight plan is what search and rescue relies on when you are overdue.
```

### After (candidate wording, exact changed fields)

```text
plain_language: A VFR flight plan is normally optional within the continental United States. Filing it does not start it: the pilot is responsible for activating it with Flight Service, and control towers do not activate it automatically. For example, after departure you call Flight Service on the radio and say, "[Station] Radio, Skyhawk 12345, activate my VFR flight plan to [destination], departed [airport] at 1410 Zulu." On arrival the pilot is responsible for making sure the flight plan is closed, with Flight Service or by asking an ATC facility to relay it; towers do not close it automatically. If you fail to report or cancel within half an hour after your estimated time of arrival, overdue-aircraft procedures are initiated; that threshold does not necessarily mean a full search-and-rescue operation. If you will be late or land elsewhere, tell Flight Service before that half hour runs out.
expectation: Describe filing, activation and closing in order, give an example of the activation radio call, say what the pilot must do on arrival, and distinguish the half-hour overdue threshold that initiates overdue-aircraft procedures from an automatic full search-and-rescue operation.
why_it_matters: A forgotten cancellation can initiate overdue-aircraft procedures for an airplane that landed safely. The pilot remains responsible for closing the plan, and an activated flight plan gives Flight Service an ETA and other information to use when the aircraft is overdue; it does not mean that every overdue threshold automatically becomes a full search-and-rescue operation.
evaluation_methods.follow_up: If you forget to close it, what overdue-aircraft procedures may begin after the ETA threshold, and why is that not automatically the same as a full search-and-rescue operation?
common_misconceptions[1].correction: Radar traffic advisory service and a flight plan are separate. An activated flight plan gives Flight Service an ETA and information for overdue-aircraft procedures; the 30-minute threshold does not automatically mean a full search-and-rescue operation.
```

### Reason and claim disposition

The candidate corrects the earlier absolute “search and rescue procedures are started” phrasing to distinguish the 30-minute overdue threshold and overdue-aircraft procedures from an automatic full search-and-rescue operation. It also keeps the activation/closure sequence and gives an explicit activation call.

- **Fully supported claim:** the repository's candidate cites AIM 5-1-5 for pilot responsibility to activate a VFR flight plan and AIM 5-1-14 for the fact that control towers do not automatically close VFR flight plans.
- **Partly supported claim:** the candidate's overdue-aircraft/search-and-rescue distinction is directionally corrected, but the exact current timing and Flight Service terminology must be checked against the current AIM and applicable Flight Service guidance before approval.
- **Unresolved claim:** whether every sentence's current AIM paragraph reference and the “within the continental United States” qualification are current as written; whether the example radio call is pedagogically and operationally appropriate.

**Explicit CFI decisions required:**

1. Verify the 30-minute threshold and the exact terms “overdue-aircraft procedures” and “search-and-rescue operation” against current AIM/Flight Service text.
2. Confirm AIM 5-1-5 and 5-1-14 are the correct current paragraph references for activation and tower closure.
3. Decide whether the activation example is sufficiently realistic and whether a closure/diversion example is needed.
4. Record a separate CFI review decision; the wording change itself is not approval.

## 4. Official-source ledger and retrieval notes

The following source records are copied from the repository's ACS-004 source-resolution notes (`content/acs-sources/resolutions.json`, especially rows 391–445 and unresolved row 459 onward) and `docs/acs-004/README.md`. They are source evidence, not approval.

| Source | Exact official URL / text reference | Retrieval and support note |
|---|---|---|
| 14 CFR 1.1 | https://www.ecfr.gov/current/title-14/section-1.1 | Official eCFR page. The repository records eCFR issue `2026-12-11`; HTML presented a CAPTCHA in the prior retrieval, so the official versioner API response was decompressed and read locally. Text reference: “Operational control” is “the exercise of authority over initiating, conducting or terminating a flight.” |
| 14 CFR 110.2 | https://www.ecfr.gov/current/title-14/section-110.2 | Official eCFR page, same `2026-12-11` versioner retrieval. Text reference: “Noncommon carriage” is an aircraft operation for compensation or hire that does not involve holding out to others. The repository explicitly records that 110.2 does not independently define common carriage or holding out. |
| 14 CFR 119.1 | https://www.ecfr.gov/current/title-14/section-119.1 | Official eCFR page, same `2026-12-11` versioner retrieval. Text was read for applicability, certification/operating requirements, and exceptions; it does not decide either sparse scenario without additional facts. |
| 14 CFR 135.1 | https://www.ecfr.gov/current/title-14/section-135.1 | Official eCFR page, same `2026-12-11` versioner retrieval. Text was read for Part 135 applicability to commuter/on-demand operations of persons holding or required to hold a Part 119 certificate; it is not proof that pilot compensation alone triggers Part 135. |
| AC 120-12A | https://www.faa.gov/documentLibrary/media/Advisory_Circular/AC%20120-12A.pdf | Official FAA PDF, dated `1986-04-24`, retrieved via the percent-encoded URL and read with OCR/text extraction. Repository note: the unencoded `AC+120-12A.pdf` form returned HTTP 404. Paragraphs 3–4 support advisory definitions of common/private carriage and holding out, including selected customers without holding out. Currency/supersession was not verified. |
| FAA Walden/Aerial Banners legal interpretation | https://www.faa.gov/media/13926 | Official FAA URL recorded in the repository. Read for the limited proposition that operational-control analysis is fact-specific. Banner-towing facts do not resolve common carriage or either scenario's certificate status. |
| AIM 5-1-5, 5-1-14, 5-1-12 | https://www.faa.gov/air_traffic/publications/atpubs/aim_html/chap5_section_1.html (official FAA AIM Chapter 5, Section 1) | Prior repository review records AIM 5-1-5 for pilot responsibility to activate a VFR flight plan and AIM 5-1-14 for no automatic tower closure. The Phase 4 CFI must re-check the current official AIM/Flight Service publication and exact paragraph text before approval; this packet does not upgrade an index/title match into substantive approval. |

**Common-carriage source limitation:** the repository's unresolved ledger explicitly leaves unresolved (a) whether `CAS-Q-I-A-004` is common carriage or requires a Part 119/135 certificate or exception, (b) whether `CAS-Q-I-A-005` may state that private carriage can require certification, (c) who exercises operational control in the sparse facts, (d) the “FSDO or aviation attorney” recommendation, and (e) AC 120-12A currency.

## 5. Gate and handoff

- **Content status:** three candidate revisions documented; no item is approved.
- **Required next step:** qualified CFI review and written decisions for each item, followed by any requested edits and rerun of content/source validators.
- **Production boundary:** no production content, database, seed, publication, or release state was changed by this packet.
- **Branch boundary:** this packet is isolated on `review/apex-acs-phase4-cfi-packet`; the active `feature/apex-acs-phase3-remediation` worktree was not modified.
