# AA-UX-001: Information architecture, wireframes and pathway integration

Part of #399. Read `AA-UX-001_AUDIT.md` first; finding ids (F1…) refer to its friction log.
Labels: **[E]** evidence, **[H]** hypothesis, **[D]** owner decision. Nothing here is built.

## 1. Principles

1. **Home answers one question: what should I do next, and why.** One primary action, one reason line.
2. **Group by what the student is doing**, not by product: read/explore (Learn), answer (Practice), see how
   I'm doing (Progress), buy time with an instructor (Book), manage my account (Account).
3. **Navigation is never access control.** Gates stay server-side (audit §5.1).
4. **Honest labels.** Use the agreed learning states — Viewed, Reviewed, Self-check passed, Demonstrated —
   and say what a number is based on (audit §5.2).
5. **No broken URLs.** Every current hash (`#dpe-library`, `#checkride-prep` …), `?dest=` value, public page
   and Expo route keeps working; new structure is layered on top.

## 2. Unified IA and glossary

Proposed destinations. Item names in *italics* are working names; final names are an owner decision [D]
(audit open question 1).

| Destination | Contains (current section → proposed place) | Web hash kept | Native route kept |
|---|---|---|---|
| **Home** | Next action, today's habit (QOTD / Today's Drill), streak, readiness summary, countdown | `#dashboard` | `(app)/index` |
| **Learn** | ACS Lessons (`checkride-prep`), Module Workbook (`guided-notes`), legacy Ground School, **Systems Lab**, Study Packs, Free Resources (radio, spin, W&B) | all existing | `library/*`, `ground-school/*` |
| **Practice** | DPE Question Bank (`dpe-library`), Scenarios (`scenarios`), AI Oral (`ai-dpe-practice`), Review Queue, Today's Drill / Daily Question, Rapid Fire | all existing | `practice/*`, `oral/*`, `review/*` |
| **Progress** | Readiness & ACS (`progress`), Missions, Pilot Journey, Achievements, Training Report, Checkride Binder | all existing | `acs`, `training-report` |
| **Book** (web) | Mock Oral (`mock-oral`), Private Instruction (`private-instruction`) | existing | link out [D] |
| **Account** | Profile, purchases, billing history, Download Vault, referral, notifications, Success Wall, delete account | `#account`, `#vault`, `#success-wall` | `profile`, `delete-account` |

Why Checkride Binder moves to Progress: it is a checkride planning tracker (`renderCheckrideBinderHome`,
`portal-stable.js:11155`), not question practice [E]. Why Study Packs move to Learn: they are reading
material with optional checks [E] (`get-study-pack-content`), and native already files them under Library.

**Glossary proposal (one name per thing, both clients)** [D]:

| Concept | Web today | Native today | Proposed |
|---|---|---|---|
| Question bank | DPE Question Bank | DPE Question Library | *DPE Question Bank* |
| Scenarios | Scenario Center | Scenario Training Center | *Scenarios* |
| AI oral | AI Oral Exam Practice | Oral / Oral Exam Prep | *AI Oral Practice* |
| Readiness + ACS | Readiness & Analytics | ACS / ACS Explorer | *Readiness* (with an *ACS breakdown* view) |
| Course reading | ACS Lessons, Module Workbook | Ground School | keep names; group under Learn |
| Packs | Study Packs | Library | *Study Packs* |

## 3. Navigation model

### 3.1 Mobile: five tabs (recommended) vs six vs adaptive

| Option | Tabs | Assessment |
|---|---|---|
| **A. Five (recommended)** | Home · Learn · Practice · Progress · Account | Matches today's five-tab budget [E]; each tab maps to a real native route group; Systems Lab lives in Learn and surfaces on Home when it is the next action |
| B. Six | Home · Learn · Practice · Systems Lab · Progress · Account | Expo Router `Tabs` will render six, but each label gets ~62 pt on a 375 pt-wide phone at 11 pt type [H: verify on iPhone SE]; platform guidance favours 3–5 tabs; one lab on native today makes a whole tab thin [E] |
| C. Adaptive | Five tabs; the 4th slot switches between *Progress* and *Book* by stage | Clever but unpredictable; muscle memory breaks [H]. Not recommended |

Mapping today's native tabs to option A: Home → Home; Practice → Practice (absorbs Oral); ACS → Progress
(absorbs Training Report); Library → Learn; hidden Profile → Account tab. All existing routes keep their
paths; only the tab registrations change (`app/(app)/_layout.tsx`).

### 3.2 Web: sidebar groups

Keep the sidebar (desktop) and hamburger (mobile web) but reduce to six groups, collapse items under each,
and pin "Continue: <next action>" at the top of the sidebar. 17 visible items become ≤ 14, none of them
purchases inside Practice (F4).

## 4. Home next-action resolver

Replaces the three engines in F1 with one pure, deterministic function. The existing engines become
*inputs* (they already compute the right signals); the resolver only ranks. Same rules on web and native;
the server could later return the result in `mobile-bootstrap` so both clients agree [H].

### 4.1 Inputs (all already loaded today)

`unlocked` (checkride_prep), `classImminent`, `qotd` done?, due review items with `acs_category`,
latest `readiness_snapshots.category_breakdown`, coverage fallback, `checkrideDays`, `training_stage`,
`memberReadinessContext` (linked assessment), last activity (resume point), Systems Lab progress.

### 4.2 Rules, first match wins

| # | Condition | Action | Reason line shown | Source today |
|---|---|---|---|---|
| R1 | Registered class starts ≤ 24 h | Join class | "Your class starts at 7:00 PM" | `computeTrainingPlan` [E] |
| R2 | Unfinished session (practice, oral, lesson step) touched < 72 h ago | Resume it | "Pick up where you left off: Q7 of 10" | `activePracticeStorage`, `practice_resume` (v119), recent training [E] |
| R3 | Today's habit not done (Drill if available, else QOTD) | Do it | "2 minutes · keeps your 5-day streak" | QOTD [E], Drill (native) [E] |
| R4 | Unlocked, review items due in weakest **evidence** category | Review N items | "Based on your answers in Weather" | Sprint 2 rule [E] |
| R5 | Unlocked, weakest category has `evidence_level` none/limited | Short targeted practice (5 Q) on that category | "We don't have enough answers in Airspace yet" | snapshot [E] |
| R6 | Unlocked, weak task has a mapped lesson not yet Viewed | Open the lesson | "Review the lesson, then practise" | `content_acs_mappings` [E] |
| R7 | Unlocked, weak task has a mapped Systems Lab not yet Self-checked | Open the lab | "See it in the lab (doesn't change readiness)" | lab mapping (new, §5) |
| R8 | Unlocked, no AI oral in 7 days and readiness evidence ≥ developing | AI oral session | "Practise saying it out loud" | `computeTrainingPlan` [E] |
| R9 | Free, readiness assessment not linked | Take the free assessment | "Find your weak areas in 10 minutes" | `memberReadinessContext` [E] |
| R10 | Free, assessment linked | Free action from readiness route (e.g. free resources); Systems Lab requires All-Access | "Your weakest area was Aircraft Systems" | `computeReadinessRoute` [E] |
| R11 | Fallback | Browse Practice / Learn | "Choose what to study" | — |

Upgrade prompts are **not** rules. For free members a single, labelled upgrade card sits *below* the next
action (fixes F5): the primary action is always something they can do now.

### 4.3 Explainability and honesty

- Every action carries `rule_id` and a one-line reason; "Why this?" expands to the inputs used.
- Readiness copy: "Readiness is based on your answers to questions in 19 FAA tasks we can assess online. It
  is not a prediction of your checkride." (paraphrases the existing definition in
  `SPRINT_3_UNIFIED_READINESS_REPORT.md`; final words are the owner's).
- Systems Lab items always say "self-check" and "doesn't change readiness".
- If inputs fail to load, fall to the next rule that can be evaluated; never show an empty Home.

## 5. Pathway integration: lessons → Systems Lab → practice → progress

Goal: from any weak task, the student can go read, explore, practise and see the result, using mappings
that already exist. No new evidence source.

```
  ACS task (acs_tasks)  ◄── content_acs_mappings ──►  dpe_question · scenario · module_quiz_question · checkride_corner
        │                                                         (exists, v112/v126/v133/v138)
        ├── lesson (ACS Lessons / Module Workbook)  ── via the same mappings
        ├── Systems Lab  ── NEW read-only map: lab_id → acs task codes (static JSON in the lab package)
        ▼
  practice → task_evidence → readiness_snapshots → weak task → back to top
```

| Step | Change | Data impact |
|---|---|---|
| P-a | "Study this" strip on each weak area/task: Lesson · Lab · Practice 5 · Scenarios | Read only |
| P-b | Lesson footer: "Practise this task" (5 mapped questions) and "See it in the lab" | Read only |
| P-c | Lab completion screen: "Now practise: 5 questions on PA.I.G Aircraft Systems" | Read only; lab result stays in `systems_lab_attempts` |
| P-d | Practice summary: "Readiness updated: Aircraft Systems, Limited → Developing" | Reads snapshot |
| P-e | Lab → ACS map shipped as data in `site/systems-lab/packages/*/manifest.json` (or a lab content file), reviewed by an instructor | **Never** written to `content_acs_mappings` or `task_evidence` |

Guardrail: `portal/test/labEvidenceIsolation.test.js` stays green; add a test that the resolver never treats
a lab self-check as Demonstrated.

## 6. Wireframes (low fidelity)

Text wireframes only: no visual changes are proposed in this issue, and branding/colours are unchanged.

### 6.1 Desktop web, Home (paid member)

```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ Apex Advantage                                          Exit to site   (A) Member ▾  │
├──────────────┬───────────────────────────────────────────────────────────────────────┤
│ ▶ Continue:  │  NEXT UP                                                              │
│   Weather 3Q │  ┌─────────────────────────────────────────────────────────────────┐  │
│              │  │ Review 3 overdue Weather items                     [ Start → ]  │  │
│ Home         │  │ Based on your answers in Weather · ~4 min        Why this? ▾    │  │
│ Learn      ▸ │  └─────────────────────────────────────────────────────────────────┘  │
│ Practice   ▸ │  ┌─ Today ───────────────┐ ┌─ Readiness ───────────┐ ┌─ Checkride ─┐  │
│ Progress   ▸ │  │ Daily question  ✓     │ │ 62  Evidence: Developing│ │ 18 days     │  │
│ Book       ▸ │  │ Streak 5 days         │ │ Weakest: Weather        │ │ Set date    │  │
│ Account    ▸ │  └───────────────────────┘ │ ACS breakdown →         │ └─────────────┘  │
│              │                            └─────────────────────────┘                  │
│ Sign out     │  Study this: Weather   [Lesson] [Practise 5] [Scenarios]               │
│              │  Recent: PPL-M07 Weather Theory · 2 days ago                           │
│              │  ▸ More (missions, weekly progress, mock oral, refer a friend)          │
└──────────────┴───────────────────────────────────────────────────────────────────────┘
```

### 6.2 Desktop web, Home (free member)

```
  NEXT UP
  ┌──────────────────────────────────────────────────────────────────┐
  │ Answer today's oral exam question                [ Answer → ]    │
  │ Free · 2 minutes                                                 │
  └──────────────────────────────────────────────────────────────────┘
  ┌─ Free for you ───────────────┐  ┌─ Checkride Prep (locked) ─────────────────────┐
  │ Readiness assessment         │  │ What's inside: question bank, scenarios,      │
  │ Systems Lab: pitot-static    │  │ AI oral, readiness by ACS task.               │
  │ Radio calls · Spin · W&B     │  │ [ See what's inside ]                         │
  └──────────────────────────────┘  └───────────────────────────────────────────────┘
```

### 6.3 Mobile (native and narrow web), Home and tabs

```
┌───────────────────────────┐   ┌───────────────────────────┐   ┌───────────────────────────┐
│ Good evening, Pilot  (A)  │   │ Learn                     │   │ Progress                  │
│ ┌───────────────────────┐ │   │ ┌───────────────────────┐ │   │ Readiness 62              │
│ │ NEXT UP               │ │   │ │ Continue: PPL-M07     │ │   │ Evidence: Developing      │
│ │ Today's drill · 5 Q   │ │   │ └───────────────────────┘ │   │ Based on your answers in  │
│ │ Keeps your 5-day      │ │   │ ACS Lessons            >  │   │ 19 FAA tasks              │
│ │ streak     [Start →]  │ │   │ Ground School          >  │   │ ─────────────────────────│
│ └───────────────────────┘ │   │ Systems Lab        NEW >  │   │ Weather      Limited   >  │
│ Streak 5 · Readiness 62   │   │   Pitot-static (self-check)│  │ Airspace     Developing>  │
│ Checkride in 18 days      │   │ Study Packs            >  │   │ Systems      Strong    >  │
│ Study this: Weather    >  │   │ Free resources         >  │   │ Training report        >  │
│                           │   │                           │   │ Missions (web)         >  │
├───────────────────────────┤   ├───────────────────────────┤   ├───────────────────────────┤
│ Home Learn Practice Prog Acct│ │ Home Learn Practice Prog Acct│ │ Home Learn Practice Prog Acct│
└───────────────────────────┘   └───────────────────────────┘   └───────────────────────────┘
```

### 6.4 Locked section preview (web and native)

```
  DPE Question Bank                                    🔒 Part of Checkride Prep
  ─────────────────────────────────────────────────────────────────────────────
  What's inside: questions mapped to ACS tasks, with model answers.
  Sample question (free): "What documents must be on board…"   [ Reveal ]
  [ See Checkride Prep ]        (native: existing paywall / restore rules apply)
```

Preview content must come from data already public or free (e.g. `dpe-questions.html`, QOTD), never
from gated content delivered client-side [D: audit open question 2].

## 7. Accessibility and mobile requirements for any build phase

- Nav icons `aria-hidden="true"`; locked items announce "locked"; one `<h1>`/`<h2>` per section in order.
- Next-action card is a single link/button with the reason in its accessible name or `aria-describedby`.
- Tap targets ≥ 44 pt; tab labels ≥ 11 pt (native already 11 [E]); test at 200 % text and VoiceOver/TalkBack.
- No motion on Home beyond the existing readiness ring transition.
