// Systems Lab analytics: a thin wrapper over the portal's window.apexTrack (site/analytics-events.js).
// No separate analytics platform. Learning milestones only: never animation frames, slider moves or hovers.
// Each (event, key) pair fires at most once per page load, so re-renders, retries and tab switches cannot
// inflate counts. apexTrack writes first-party rows (analytics_events) and forwards to gtag/fbq ONLY if those
// globals exist; lab pages load no third-party tags (guarded by test/systems-lab/v02-framework.test.mjs), so lab
// events stay first-party. The site has no consent mechanism (FINAL_INTEGRATION_REVIEW.md section 9).

export const LAB_EVENTS = Object.freeze([
  'systems_lab_hub_viewed',        // hub page opened
  'systems_lab_opened',            // a lab page opened (existing name, kept)
  'systems_lab_mode_entered',      // explore | learn | check | diagnose, once per mode per visit
  'systems_lab_lesson_started',    // guided lesson opened from step 1
  'systems_lab_lesson_resumed',    // guided lesson reopened at a saved step
  'systems_lab_lesson_completed',  // last guided step reached
  'systems_lab_quiz_completed',    // knowledge check submitted (existing name, kept)
  'systems_lab_scenario_started',  // diagnostic scenario opened
  'systems_lab_scenario_completed' // diagnostic scenario answered to the end
]);

/** Factory so the dedupe logic is testable without a browser. `sink(name, props)` does the sending. */
export function createTracker(sink) {
  const sent = new Set();
  let context = {};
  function send(name, props = {}) {
    if (!LAB_EVENTS.includes(name)) throw new Error(`unknown Systems Lab event ${name}`);
    try { sink(name, { ...context, ...props }); return true; } catch { return false; }
  }
  return {
    /** Fires once per page load for this key (default: the event name plus lab and mode/item). */
    once(name, props = {}, key = [name, props.lab, props.mode, props.lesson, props.scenario].filter(Boolean).join('|')) {
      if (sent.has(key)) return false;
      sent.add(key);
      return send(name, props);
    },
    /** For events that are naturally discrete user submissions (quiz, scenario completion). */
    always: send,
    /** Properties added to every event, e.g. { profile_id } once the session is known (as portal events do). */
    setContext(c) { context = { ...context, ...c }; },
    get sentKeys() { return [...sent]; },
  };
}

const browserSink = (name, props) => {
  const fn = typeof window !== 'undefined' ? window.apexTrack : null;
  if (typeof fn === 'function') fn(name, props);
};

export const labTracker = createTracker(browserSink);
