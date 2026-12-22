-- Corrects 15 Private Pilot answers confirmed wrong, outdated or materially
-- incomplete (docs/checkride-prep/PRIORITY_REVIEW.md). Question ids are kept, so
-- student progress still applies. Previous rows are saved first; all 15 must
-- still hold the reviewed text or nothing changes.
create table if not exists public.dpe_question_revision_backup (
  id bigint generated always as identity primary key,
  question_id text not null,
  replaced_at timestamptz not null default now(),
  applied_item_id uuid unique,
  previous jsonb not null
);
alter table public.dpe_question_revision_backup enable row level security;
revoke all on public.dpe_question_revision_backup from anon, authenticated;

do $do$
declare
  v_fixes jsonb := $fix$[
 {
  "id": "elig-1",
  "old_md5": "e7ffe5bd55924a03adae386c8e7efff2",
  "question": "What are the eligibility requirements to apply for a Private Pilot Certificate?",
  "model_answer": "I must be at least 17, able to read, speak, write and understand English, and already hold a student, sport or recreational pilot certificate. I need an instructor's endorsement for the knowledge test and a passing result, flight training and an endorsement for the practical test, the aeronautical experience in 61.109 before I apply, and then a passing practical test. Medical qualification is handled separately from this eligibility list.",
  "common_mistakes": "Leaving out the requirement to already hold a student, sport or recreational certificate. Treating the medical certificate as the whole eligibility test.",
  "dpe_evaluating": "Whether the applicant can state the certification requirements completely.",
  "real_world_application": "A missing certificate or endorsement is found during the document review and can stop the test before it starts."
 },
 {
  "id": "aw-16",
  "old_md5": "207917e1c83e6fff785cb16617d03fd5",
  "question": "What does it mean for an aircraft alteration to be a \"major alteration,\" and how does that affect the aircraft's airworthiness documentation?",
  "model_answer": "A major alteration is one not listed in the aircraft, engine or propeller specifications that either might appreciably affect weight, balance, structural strength, performance, powerplant operation, flight characteristics or other airworthiness qualities, or is not done by accepted practices or elementary operations. Either branch is enough. I would expect properly approved data, commonly recorded on FAA Form 337, a maintenance record entry, and any revised weight and balance, equipment list or flight manual supplement.",
  "common_mistakes": "Requiring both an airworthiness effect and unusual methods before calling it major. Assuming good workmanship makes approval paperwork unnecessary.",
  "dpe_evaluating": "Whether the applicant can connect alterations to the records that show the airplane remains airworthy.",
  "real_world_application": "Before flying a newly modified rental, look for the approval and the new weight and balance."
 },
 {
  "id": "priv-1",
  "old_md5": "c6db4313fa51ba18bb6967d8250283d7",
  "question": "What is required to remain current to carry passengers?",
  "model_answer": "First I need a flight review or a qualifying substitute within 24 calendar months. For passengers I need three takeoffs and three landings within 90 days, as sole manipulator, in the same category, class and type if required. Touch-and-goes can count by day in a tricycle-gear airplane, but in a tailwheel airplane the landings must be full stop. From one hour after sunset to one hour before sunrise, I need three full-stop takeoffs and landings made in that period.",
  "common_mistakes": "Saying all day landings may be touch-and-go, including tailwheel. Counting the 90-day window in calendar months.",
  "dpe_evaluating": "Whether the applicant can apply each recency rule and distinguish currency from proficiency.",
  "real_world_application": "Check dates in your logbook before inviting anyone, not at the airplane."
 },
 {
  "id": "priv-19",
  "old_md5": "4558623cad16c0b92df227d6886aa5de",
  "question": "When are occupants of an aircraft required to have their seatbelts fastened, and does that requirement differ for shoulder harnesses if the aircraft is equipped with them?",
  "model_answer": "Before takeoff I make sure everyone has been briefed on how to fasten and unfasten belts and harnesses. I notify each person to fasten them before moving on the surface, taking off or landing, and each person on board must have the belt and, if installed, the shoulder harness secured during taxi, takeoff and landing. As a required crewmember I keep my belt fastened while at my station and wear my harness for takeoff and landing unless it would prevent required duties. The main exception is a child under two, who may be held by an adult occupying an approved seat.",
  "common_mistakes": "Saying harnesses are mandatory only for the pilot. Skipping the briefing with a familiar passenger.",
  "dpe_evaluating": "Whether the applicant knows the briefing and use requirements for safety restraints.",
  "real_world_application": "Demonstrate the latch and release; a passenger may need it in an emergency without your help."
 },
 {
  "id": "priv-20",
  "old_md5": "520647cb8e01571db7f0302f2890f78c",
  "question": "Can passengers use their phones or tablets during your flight, and does the same rule apply to your own use of an electronic flight bag app?",
  "model_answer": "The portable electronic device prohibition in 91.21 applies to aircraft operated by air carrier or operating certificate holders and to other aircraft operated under IFR. Under it, a device may be used if the operator or PIC has determined it will not interfere with navigation or communication. So 91.21 does not restrict my private VFR flight, but as PIC I would still stop any device that causes interference or distraction. Under IFR I must make that determination. The same standard covers my own electronic flight bag: under IFR it is one of the devices I must determine will not interfere.",
  "common_mistakes": "Stating 91.21 applies to every private VFR flight. Ignoring distraction because no rule prohibits the device.",
  "dpe_evaluating": "Whether the applicant manages portable devices with both the rule and sound judgment.",
  "real_world_application": "Audible interference in the headset or a magnetic compass swinging near a tablet are reasons to act."
 },
 {
  "id": "priv-35",
  "old_md5": "3f8d2c691992d60dd7c3056c32398f44",
  "question": "What is generally required for a private pilot to add a new category or class rating?",
  "model_answer": "For an added class rating I need an instructor's endorsement that I am competent and proficient, and I must pass the practical test. I generally need not meet the certificate's specified training-time requirements, and as an airplane-rated private pilot I need no additional knowledge test. Adding a category, such as rotorcraft, does require the applicable training time and aeronautical experience as well as endorsement and practical test, with knowledge-test relief as the regulation provides.",
  "common_mistakes": "Saying every added rating needs the full experience minimums. Saying every added rating needs a new knowledge test.",
  "dpe_evaluating": "Whether the applicant understands how privileges are extended.",
  "real_world_application": "Insurance and school requirements may ask for more time than the regulation does."
 },
 {
  "id": "asp-12",
  "old_md5": "a97059806989a55a79388d2b1393bc54",
  "question": "Your route crosses a charted restricted area that you believe is not active. How do you verify that before flying through it?",
  "model_answer": "The chart shows the area's altitudes, times of use and controlling agency, but not whether it is active right now. I check NOTAMs and the briefing, and contact the controlling agency or ATC or Flight Service for current status before entering. If I cannot positively confirm it is inactive or get permission, I remain clear. If I find myself inside unexpectedly, I contact ATC and exit by the safest way.",
  "common_mistakes": "Reading published hours as proof of current status. Assuming silence from a frequency means cold.",
  "dpe_evaluating": "Whether the applicant manages special use airspace status before and during flight.",
  "real_world_application": "Plan a route around it first, then shorten it only if status is confirmed."
 },
 {
  "id": "asp-14",
  "old_md5": "ef85d8d31aff117ce9917bf327f8f28c",
  "question": "You're planning a flight that will pass directly over the top of a Class C airspace at 6,500 feet, above its ceiling, without ever talking to that facility. Is that legal, and is it a good idea?",
  "model_answer": "I need no communication to overfly above the ceiling, but I still need an operating transponder with altitude reporting and ADS-B Out: both are required above the ceiling and within the lateral boundaries of a Class C area up to 10,000 feet MSL. I confirm the ceiling on the chart for that airport. Because climbing and arriving traffic is concentrated there, I would use flight following if available and keep scanning.",
  "common_mistakes": "Saying no requirements apply above the ceiling. Assuming every Class C tops out at the same MSL altitude.",
  "dpe_evaluating": "Whether the applicant separates equipment, communication and collision-risk questions.",
  "real_world_application": "An inoperative transponder can change your route even when you never intended to enter Class C."
 },
 {
  "id": "asp-30",
  "old_md5": "64022c00f962cadde307fa57d56e6db4",
  "question": "Where is ADS-B Out equipment generally required to operate, separate from the older Mode C transponder requirement?",
  "model_answer": "Class A, B and C; within 30 nautical miles of the airports in Appendix D section 1, from the surface to 10,000 feet MSL; above Class B and C ceilings within their lateral limits up to 10,000 feet MSL; Class E over the 48 states and D.C. at and above 10,000 feet MSL, excluding at and below 2,500 feet above the surface; and Class E at and above 3,000 feet MSL over the Gulf of America out to 12 nautical miles. Class A requires 1090 MHz extended squitter equipment. ATC authorizations and listed exceptions apply.",
  "common_mistakes": "Assuming ADS-B and transponder rules match exactly. Forgetting the area above Class B and C ceilings.",
  "dpe_evaluating": "Whether the applicant knows where the equipment is required.",
  "real_world_application": "If installed, ADS-B Out must be transmitting even outside required airspace."
 },
 {
  "id": "wx-2",
  "old_md5": "e3cfc17fa59b0f505204fbf955b8d140",
  "question": "How is a TAF different from a METAR?",
  "model_answer": "A METAR is an observation at a time. A TAF is a forecast for the area within 5 statute miles of the airport's runway complex, usually valid 24 hours, 30 at some major airports. FM starts a new, complete set of conditions that replaces what came before. TEMPO describes temporary fluctuations during a period, and PROB30 a 30 percent chance of thunderstorms or precipitation. National Weather Service TAFs do not use BECMG, although you may see it in other forecasts. I compare my arrival time against each group and use METARs to see whether it is verifying.",
  "common_mistakes": "Applying a TAF to the whole route or region. Dismissing TEMPO conditions when planning arrival.",
  "dpe_evaluating": "Whether the applicant can use a TAF for a timing decision.",
  "real_world_application": "Plan for the TEMPO weather if it would be unacceptable when you arrive."
 },
 {
  "id": "aeromed-10",
  "old_md5": "23db92dffa4fe9358b3a1a9101ed21f1",
  "question": "What restrictions apply to flying after scuba diving?",
  "model_answer": "Recommended waits depend on the dive and the flight altitude. Up to 8,000 feet MSL, wait at least 12 hours after a dive that did not require a controlled ascent and at least 24 hours after one that did. For flight above 8,000 feet, wait at least 24 hours after any scuba dive. These are actual flight altitudes, even in a pressurized cabin. I ask passengers about diving in advance.",
  "common_mistakes": "Using 12 hours for any non-decompression dive regardless of altitude. Asking only about yourself and not passengers.",
  "dpe_evaluating": "Whether the applicant knows the risk of dissolved nitrogen and plans around it.",
  "real_world_application": "Vacation trips often pair diving with a flight home."
 },
 {
  "id": "aeromed-16",
  "old_md5": "237f2de7939f9c31a32b3d93b077036d",
  "question": "Why must a pilot self-ground for a condition even if it doesn't rise to the level of requiring FAA medical certificate action?",
  "model_answer": "A medical certificate reflects my health on the day of the exam, not today, so the rule makes fitness my responsibility before every flight. Holding a certificate under 61.53(a), I may not act as PIC or a required crewmember while I know or have reason to know of a condition that would make me unable to meet the standards for that medical, or while medication or treatment does so. Under 61.53(b) and (c), a pilot using a driver's license, such as under BasicMed, may not fly while knowing of a condition that makes them unable to operate safely. Either way, a valid date does not clear me.",
  "common_mistakes": "Flying until the next exam because the certificate has not expired. Giving one identical standard for every pilot.",
  "dpe_evaluating": "Whether the applicant understands the continuing duty to ground themselves.",
  "real_world_application": "Ask an aviation medical examiner before the next flight when unsure."
 },
 {
  "id": "ppl-aero-23",
  "old_md5": "c581b8b23cc5a593c52721f79b37d245",
  "question": "Explain the aerodynamic difference between a forward slip and a skid. Which one is commonly used intentionally, and which one is especially dangerous near a stall?",
  "model_answer": "In a slip there is too much bank for the rate of turn; in a skid there is too much rate of turn for the bank. Intentional slips cross the controls, aileron one way and opposite rudder, to lose height without gaining speed or to hold the centerline in a crosswind. In a skid, usually excess inside rudder, the nose is pushed toward the inside of the turn while the airplane slides toward the outside, often with opposite aileron holding the bank. A stall from a skid can roll abruptly into a spin, so I never skid to fix an overshoot.",
  "common_mistakes": "Calling all crossed controls a skid. Saying any slip will spin. Tightening a base-to-final turn with rudder.",
  "dpe_evaluating": "Whether you understand coordination and the different risks of slips and skids.",
  "real_world_application": "The skidding base-to-final turn happens low, where there is little altitude to recover."
 },
 {
  "id": "xc-14",
  "old_md5": "f1e84cc8ace2507cbc9c823b9c924da6",
  "question": "You're 40 miles into a cross-country and notice a NOTAM you missed during planning: a large TFR has gone into effect over the second half of your route. What do you do?",
  "model_answer": "First I make sure I will not enter it: I hold outside, turn away or divert with a generous margin. I ask ATC or Flight Service for the boundaries, altitudes and times. If I might already be inside, I contact ATC or 121.5 at once, follow instructions and leave as directed. I route around only when I know the exact limits and have fuel and weather for it; otherwise I land and sort it out. I watch for intercept signals and afterwards consider filing an ASRS report.",
  "common_mistakes": "Continuing while looking it up. Assuming flight following clears you through. Guessing the radius.",
  "dpe_evaluating": "Whether you protect the airspace first and then solve the problem.",
  "real_world_application": "Briefing TFRs again just before departure prevents most of these."
 },
 {
  "id": "adm-30",
  "old_md5": "adbc9931d98c5c2957c460816fe97425",
  "question": "You're flying with a more experienced, higher-time pilot friend in the right seat as a passenger, and they suggest a course of action you're not fully comfortable with. How do you handle this while remaining PIC?",
  "model_answer": "I thank them, ask for their reasoning, and decide on my own assessment. If I am PIC, I have final authority and responsibility for the flight, whatever their hours and whichever seat either of us is in. Before takeoff we should agree who is PIC, who flies and how a transfer of controls is announced. If I am uncomfortable I decline and use the more conservative option. If they see a real hazard I have missed, I listen; using them as a resource is good SRM.",
  "common_mistakes": "Saying the left seat decides. Deferring because of hours. Ignoring a valid warning to assert authority.",
  "dpe_evaluating": "Whether you keep authority while using available resources.",
  "real_world_application": "Settle roles on the ground, not during a disagreement on final."
 }
]$fix$;
  v_count integer;
begin
  insert into public.dpe_question_revision_backup (question_id, previous)
  select q.id, to_jsonb(q)
  from public.dpe_questions q
  join jsonb_to_recordset(v_fixes) f(id text, old_md5 text) on f.id = q.id
  where q.exam_type = 'private_pilot'
    and md5(q.question || q.model_answer || coalesce(q.common_mistakes, '') ||
            coalesce(q.dpe_evaluating, '') || coalesce(q.real_world_application, '')) = f.old_md5;
  get diagnostics v_count = row_count;
  if v_count <> 15 then
    raise exception 'Expected 15 unchanged rows, found %', v_count;
  end if;

  update public.dpe_questions q set
    question = f.question,
    model_answer = f.model_answer,
    common_mistakes = f.common_mistakes,
    dpe_evaluating = f.dpe_evaluating,
    real_world_application = f.real_world_application
  from jsonb_to_recordset(v_fixes) f(id text, question text, model_answer text,
    common_mistakes text, dpe_evaluating text, real_world_application text)
  where q.id = f.id and q.exam_type = 'private_pilot';
end
$do$;
