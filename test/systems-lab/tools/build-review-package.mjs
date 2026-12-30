// Builds docs/systems-lab-v0.2/INSTRUCTOR_REVIEW_PACKAGE.md from the lab content files, so every quoted
// student-facing string is exactly what the lab shows. Re-run after any content change:
//   node test/systems-lab/tools/build-review-package.mjs
// Decision fields stay blank unless docs/systems-lab-v0.2/instructor-approval-record.json holds an owner-provided
// approval AND every approved file's instructional content still matches its approved digest (approval-digest.mjs). Claude never originates an approval.
import fs from 'node:fs';
import { approvalDigest } from './approval-digest.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const C = (f) => JSON.parse(fs.readFileSync(path.join(root, 'premium/systems-lab/content', f), 'utf8'));
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'premium/systems-lab/packages/o360-engine/0.1.1/manifest.json'), 'utf8'));
const psDx = C('pitot-static-diagnose.json'), psLesson = C('pitot-static-lesson.json');
const oDx = C('o360-four-stroke-diagnose.json'), oLesson = C('o360-four-stroke-lesson.json'), oComp = C('o360-four-stroke-components.json');

// Owner-provided approval record (if any), valid only while the approved blobs are unchanged.
const recordPath = path.join(root, 'docs/systems-lab-v0.2/instructor-approval-record.json');
const record = fs.existsSync(recordPath) ? JSON.parse(fs.readFileSync(recordPath, 'utf8')) : null;
const digestOf = (rel) => approvalDigest(rel, JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8')));
const drift = record ? record.content.filter((c) => digestOf(c.file) !== c.content_sha256).map((c) => c.file) : [];
const approved = !!record && record.decision === 'approve' && drift.length === 0;
const initials = approved ? record.approver.name.split(/s+/).map((p) => p[0]).join('.') + '.' : '';

const out = [];
const w = (s = '') => out.push(s);
const q = (s) => String(s).split('\n').map((l) => `> ${l}`).join('\n');
const decision = (note = '') => {
  w('| Instructor decision | Initials / date | Comments |');
  w('|---|---|---|');
  if (approved) w(`| ☒ Approve ☐ Approve with changes ☐ Reject | ${initials} / ${record.recorded} (owner-provided, recorded by Claude; §E) | ${note || 'Approved as reviewed.'} |`);
  else w('| ☐ Approve ☐ Approve with changes ☐ Reject | | |');
  w();
};
const ENGINE_NOTE = 'Approved as reviewed. Does not waive the engine release gates (TCDS current revision, Rev comparison, R7).';
const verdictMark = { best: 'BEST', plausible: 'PLAUSIBLE (partial credit)', incorrect: 'INCORRECT' };

function scenario(s, screenshot, proposal, note) {
  w(`#### ${s.id}: ${s.title}`);
  w();
  w(`**${s.simulated ? 'SIMULATED' : 'DESCRIBED ONLY (not simulated)'}** · ACS task tags: ${s.acs.join(', ')} · Screenshot: ${screenshot}`);
  w();
  w('Objective, configuration and initial conditions (student-facing):');
  w();
  w(q([s.objective, s.configuration, s.initial_conditions].filter(Boolean).join('\n\n')));
  w();
  if (s.simulated) {
    w(`Simulation state (lab setup actions): \`${JSON.stringify(s.setup)}\``);
    w();
  }
  w('Observations shown to the student' + (s.simulated ? ' (a `check` means an automated test confirms the simulator really shows it):' : ':'));
  w();
  for (const o of s.observations || []) w(`- ${o.text}${o.check ? `  \`check ${o.check.metric} ${o.check.op} ${o.check.value ?? o.check.ref}${o.check.margin ? ` ±${o.check.margin}` : ''}\`` : ''}`);
  w();
  for (const st of s.steps) {
    w(`Question: **${st.prompt}**`);
    w();
    w('| Choice | Verdict | Feedback shown |');
    w('|---|---|---|');
    for (const c of st.choices) w(`| ${c.id}. ${c.text} | ${verdictMark[c.verdict] || c.verdict} | ${c.feedback.replace(/\|/g, '\\|')} |`);
    w();
  }
  w('Debrief:');
  w();
  w(q(Object.entries(s.debrief).map(([k, v]) => `**${k}:** ${v}`).join('\n\n')));
  w();
  w(`Sources cited: ${s.sources.join('; ')}`);
  if (s.limitations?.length) w(`\nStated limitations: ${s.limitations.join(' ')}`);
  w();
  w(`Proposed disposition (Claude's proposal, not a decision): ${proposal}`);
  w();
  decision(note);
}

w('# Systems Lab v0.2: instructor technical review package');
w();
if (approved) {
  w(`**Owner approval recorded ${record.recorded}.** ${record.approver.name} (${record.approver.credentials}), the owner, approved the`);
  w('complete package against the exact content blobs listed in §E. Claude entered the decision fields from that owner');
  w('instruction; Claude did not perform an independent technical review. The approval promotes nothing by itself and does');
  w('not waive the open engine source gates, physical-device acceptance or production release requirements (§E).');
} else {
  w('**Nothing in this package is approved.** Decision fields are blank and must be completed by the reviewer (a');
  w('certificated flight instructor). Claude has not originated, and must not originate, any approval.');
  if (drift.length) w(`An approval record exists, but these files changed after it and need re-review: ${drift.join(', ')}.`);
}
w();
w('Generated from the lab content files by `test/systems-lab/tools/build-review-package.mjs`; quoted text is exactly');
w('what students see. Content that is not promoted is left out of the production artifact by the release packager');
w('(`scripts/systems-lab/package-site.mjs`; FINAL_INTEGRATION_REVIEW.md, acceptance addendum).');
w();
w(`Content versions: pitot Diagnose ${psDx.version} (${psDx.status}); engine lesson ${oLesson.version} (${oLesson.status}); engine components ${oComp.version} (${oComp.status}); engine Diagnose ${oDx.version} (${oDx.status}); engine package ${pkg.version}.`);
w();
w('## How to review (about 60-90 minutes)');
w();
w('1. Open the preview deploy of `claude/systems-lab-v0.2` (URLs in FINAL_INTEGRATION_REVIEW.md §8) so DRAFT modes show.');
w('2. For each item: read the quoted text, reproduce the state in the lab (Diagnose sets it up for you), tick one box.');
w('3. "Approve with changes": write the change in Comments; Claude makes it in a follow-up commit and the item is re-reviewed.');
w('4. Return the file (or a photo of it). Promotion to `released` is a separate owner step (DEPLOYMENT_AND_ROLLBACK_PLAN.md).');
w();
w('Screenshots referred to are in `docs/systems-lab-v0.2/screenshots/`. ACS: task-level tags only. Element-level');
w('codes (K/R/S) are **not** proposed because the FAA-S-ACS-6C PDF could not be retrieved (see FINAL_INTEGRATION_REVIEW.md §6).');
w();

// ------------------------------------------------------------------------------------------------ pitot
w('## A. Lab 001 Pitot-Static System');
w();
w('### A1. Normal behaviour, failure modes and instrument responses (Explore states)');
w();
w(`Already instructor-reviewed in v0.1 (${psLesson.review.date}); unchanged in v0.2. Listed so the Diagnose scenarios can be`);
w('checked against them; re-approval optional.');
w();
for (const [id, st] of Object.entries(psLesson.states)) {
  w(`#### PS-STATE-${id}: ${st.title}`);
  w();
  w(q(`${st.short}\n\n${st.explain}`));
  w();
  w(`Source: ${st.source}`);
  w();
}
w('#### PS-ALT-STATIC: alternate static source limitation');
w();
w('The lab does **not** model the alternate static source (TECHNICAL_REFERENCE_REGISTER.md, "Not modelled"). It appears only');
w('in described scenario ps-dx-06 and as a distractor in ps-dx-01; no aircraft-specific values are shown; students are sent');
w('to the POH/AFM.');
w();
decision();
w('### A2. Diagnose scenarios (DRAFT)');
w();
const psShot = { 'ps-dx-01': '08 / 09 (feedback layout)' };
for (const s of psDx.scenarios) {
  const proposal = s.simulated
    ? 'Approve if the wording and verdicts match how you teach it. Every `check` observation is verified against the APOS-parity simulator by `test/systems-lab/v02-framework.test.mjs`.'
    : 'Approve as a described scenario only if the generic wording is acceptable without aircraft values; otherwise reject and keep it out of v0.2.';
  scenario(s, psShot[s.id] || 'none; reproduce on preview', proposal);
}

// ------------------------------------------------------------------------------------------------ engine
w('## B. Lab 002 Inside the Engine (CANDIDATE)');
w();
w('### B1. Engine specification');
w();
w(`Model: ${pkg.engine.model}. ${pkg.engine.installed_in}.`);
w();
w('| Item | Value | Status | Source |');
w('|---|---|---|---|');
for (const [k, v] of Object.entries(pkg.spec)) w(`| ${k} | ${v.value} | ${v.status} | ${v.source} |`);
w();
w(`Modelled: firing order ${pkg.model.firing_order.join('-')}; cycle offsets ${JSON.stringify(pkg.model.cycle_offsets)} crank degrees; spark ${pkg.model.spark_btc_deg}° BTC.`);
w();
w('Proposed disposition: **Hold** until TCDS E-286 Rev 21 is compared with Rev 20 (open release gate `tcds_latest_compared`).');
w('All values above cite Rev 20.');
w();
decision(ENGINE_NOTE);
w('### B2. Modelling assumptions shown or implied to students');
w();
for (const [i, a] of pkg.approximations.entries()) w(`${i + 1}. ${a}`);
w();
w(`Educational valve events (not Lycoming camshaft data): ${JSON.stringify(pkg.model.educational)}`);
w();
w('Lesson disclaimer (student-facing):');
w();
w(q(oLesson.disclaimer));
w();
w('Proposed disposition: Approve if these simplifications are acceptable for private-pilot ground instruction.');
w();
decision(ENGINE_NOTE);
w('### B3. Strokes, timing modes, numbering, firing order and rotation (lesson text)');
w();
for (const [id, p] of Object.entries(oLesson.phases)) {
  w(`#### ENG-PHASE-${id}: ${p.title}`);
  w();
  w(q(`${p.short}\n\n${p.explain}`));
  w();
  if (p.source) w(`Source: ${p.source}`), w();
}
for (const [id, t] of Object.entries(oLesson.timing_modes)) {
  w(`#### ENG-TIMING-${id}: ${t.title}`);
  w();
  w(q(t.explain));
  w();
  if (t.source) w(`Source: ${t.source}`), w();
}
w('Proposed disposition: Approve if accurate; R7 (AMT Powerplant handbook) edition/section still to be confirmed by you.');
w();
decision(ENGINE_NOTE);
w(`### B4. Guided lesson: ${oLesson.guided.title} (screenshot 12)`);
w();
for (const st of oLesson.guided.steps) {
  w(`#### ENG-LEARN-${st.id}: ${st.title}`);
  w();
  w(q(`${st.body}${st.explain ? `\n\n${st.explain}` : ''}`));
  w();
  w(`Simulation state: \`${JSON.stringify(st.actions)}\``);
  w();
}
w('Proposed disposition: Approve if accurate. Crank positions and stroke labels are checked by `test/systems-lab/o360-lesson.test.mjs`.');
w();
decision(ENGINE_NOTE);
w(`### B5. Knowledge check (${oLesson.quiz.questions.length} questions, pass mark ${oLesson.quiz.pass_score})`);
w();
for (const qq of oLesson.quiz.questions) {
  w(`#### ENG-CHECK-${qq.id}: ${qq.prompt}`);
  w();
  for (const c of qq.choices) w(`- ${c.id === qq.answer ? '**' : ''}${c.id}. ${c.text}${c.id === qq.answer ? '** (keyed correct)' : ''}`);
  w();
  w(`Feedback: ${qq.feedback}${qq.source ? `  \nSource: ${qq.source}` : ''}`);
  w();
}
decision(ENGINE_NOTE);
w('### B6. Component descriptions (DRAFT, screenshots 10 / 11)');
w();
w('| ID | Part | Function (student-facing) | Relationships (student-facing) | Source |');
w('|---|---|---|---|---|');
for (const [id, c] of Object.entries(oComp.components)) w(`| ENG-COMP-${id} | ${c.name} | ${c.function} | ${c.relationships} | ${c.source} |`);
w();
w('Proposed disposition: Approve if accurate; PHAK ch. 7 page references to be confirmed.');
w();
decision(ENGINE_NOTE);
w('### B7. Diagnose scenarios (DRAFT)');
w();
for (const s of oDx.scenarios) {
  const cites32 = s.sources.some((x) => x.includes('8083-32'));
  const proposal = !s.simulated
    ? `Described only. ${cites32 ? 'Hold until the FAA-H-8083-32 (AMT Powerplant) edition and section are confirmed (R7). ' : ''}Approve only if acceptable as a described scenario.`
    : 'Approve if accurate; the crank position and stroke shown are checked against the cycle model by `test/systems-lab/v02-framework.test.mjs`.';
  scenario(s, s.id === 'o3-dx-01' ? '13' : 'none; reproduce on preview', proposal, ENGINE_NOTE);
}

// ------------------------------------------------------------------------------------------------ cross-cutting + sign-off
w('## C. Cross-cutting');
w();
w('| ID | Item | Decision | Comments |');
w('|---|---|---|---|');
const xbox = approved ? '☒ Approve ☐ Change' : '☐ Approve ☐ Change';
const xnote = approved ? `${initials} / ${record.recorded} (owner-provided)` : '';
for (const [id, item] of [
  ['X1', 'Self-check wording: lab results are not ACS evidence and do not change readiness'],
  ['X2', 'ACS tags at task level only (PA.I.G both labs; PA.IX.C pitot); no element codes shown'],
  ['X3', 'Hub "In development" wording promises no dates'],
  ['X4', 'Safety framing: "fly pitch and power", "use the POH/AFM", no checklists in the lab'],
]) w(`| ${id} | ${item} | ${xbox} | ${xnote} |`);
w();
w('## D. Sign-off (reviewer completes)');
w();
const who = approved ? `${record.approver.name}, ${record.approver.credentials} (owner-provided approval)` : '';
const when = approved ? record.recorded : '';
w('| Scope | Reviewer (name, certificate type) | Date | Result |');
w('|---|---|---|---|');
w(`| A. Pitot Diagnose ps-dx-01 … 06 | ${who} | ${when} | ${approved ? 'Approved. Ready for separate promotion; not promoted.' : ''} |`);
w(`| B. Engine lab (spec after Rev 21 comparison; content) | ${who} | ${when} | ${approved ? 'Content approved. Release still blocked: TCDS current revision and comparison, R7.' : ''} |`);
w(`| C. Cross-cutting | ${who} | ${when} | ${approved ? 'Approved.' : ''} |`);
w();
if (record) {
  w('## E. Approval record');
  w();
  w(`Source: ${record.source}`);
  w();
  w(`Scope: ${record.scope}`);
  w();
  w(`Reviewed package: \`${record.reviewed_package.file}\` at commit ${record.reviewed_package.commit} (blob \`${record.reviewed_package.blob}\`); code candidate ${record.reviewed_code_candidate}. Record: \`docs/systems-lab-v0.2/instructor-approval-record.json\`.`);
  w();
  w('Instructional content (release status and review metadata excluded) must still match the approved digest; the guard is');
  w('`test/systems-lab/release-package.test.mjs`.');
  w();
  w('| File | Version | Approved git blob | Content now |');
  w('|---|---|---|---|');
  for (const c of record.content) {
    const now = digestOf(c.file) === c.content_sha256 ? 'unchanged' : '**changed: re-review**';
    w(`| \`${c.file}\` | ${c.version} | \`${c.blob}\` | ${now} |`);
  }
  w();
  w('Not waived by this approval:');
  w();
  for (const n of record.not_waived) w(`- ${n}`);
  w();
  w(`Release effect: ${record.release_effect}`);
  w();
}
fs.writeFileSync(path.join(root, 'docs/systems-lab-v0.2/INSTRUCTOR_REVIEW_PACKAGE.md'), out.join('\n'));
console.log(`wrote ${out.length} lines`);
