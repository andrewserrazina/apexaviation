// AA-UX-004 QA harness: a fixture stand-in for portal-supabase.js.
// Nothing here talks to a network. Every read returns fixture rows; every
// write is recorded in window.__qaWrites and resolves without effect.
// The scenario comes from window.__QA (set by an init script).
(function () {
  var QA = window.__QA || { tier: 'free', snapshot: 'none' };
  var UID = QA.tier === 'paid' ? '00000000-0000-4000-8000-00000000a002' : '00000000-0000-4000-8000-00000000a001';
  var EMAIL = QA.tier === 'paid' ? 'qa-paid@example.test' : 'qa-free@example.test';
  window.__qaWrites = [];

  var CATS = [
    { id: 'weather', label: 'Weather', section_label: 'Area I', intro: 'Fixture' },
    { id: 'airspace', label: 'Airspace', section_label: 'Area I', intro: 'Fixture' },
    { id: 'performance', label: 'Performance', section_label: 'Area I', intro: 'Fixture' },
    { id: 'eligibility', label: 'Documents & Eligibility', section_label: 'Area I', intro: 'Fixture' }
  ];
  var QUESTIONS = [];
  CATS.forEach(function (c, ci) {
    for (var i = 0; i < 5; i++) {
      QUESTIONS.push({
        id: c.id + '-q' + i, category: c.id, sort_order: ci * 10 + i,
        question: 'Fixture ' + c.label + ' question ' + (i + 1),
        model_answer: 'Fixture model answer.', common_mistakes: 'Fixture.', dpe_evaluating: 'Fixture.',
        acs_reference: 'PA.I.A', real_world_application: 'Fixture application.', is_scenario: i === 0, scenario_order: ci
      });
    }
  });
  // Coverage: airspace and performance well studied, weather least.
  var PROGRESS = QA.tier === 'paid' ? [
    'airspace-q0', 'airspace-q1', 'airspace-q2', 'performance-q0', 'performance-q1', 'performance-q2', 'performance-q3', 'eligibility-q0', 'eligibility-q1', 'weather-q0'
  ].map(function (id) { return { profile_id: UID, question_id: id, completed: true, favorited: false }; }) : [];

  var SNAPSHOTS = {
    evidence: {
      overall_score: 64, algorithm_version: 'v3', created_at: new Date().toISOString(),
      category_breakdown: [
        { category: 'weather', label: 'Weather', score: 72, evidence_level: 'developing', weak_task_count: 1 },
        { category: 'airspace', label: 'Airspace', score: 81, evidence_level: 'strong', weak_task_count: 0 },
        { category: 'performance', label: 'Performance', score: 40, evidence_level: 'limited', weak_task_count: 2 },
        { category: 'eligibility', label: 'Documents & Eligibility', score: 90, evidence_level: 'strong', weak_task_count: 0 }
      ]
    },
    allstrong: {
      overall_score: 91, algorithm_version: 'v3', created_at: new Date().toISOString(),
      category_breakdown: CATS.map(function (c) { return { category: c.id, label: c.label, score: 92, evidence_level: 'strong', weak_task_count: 0 }; })
    },
    none: null
  };

  function tableRows(table) {
    if (table === 'profiles') {
      return [{
        id: UID, full_name: QA.tier === 'paid' ? 'QA Paid Fixture' : 'QA Free Fixture', email: EMAIL, role: 'student',
        certificate_status: 'Student Pilot', created_at: '2026-01-01T00:00:00Z',
        checkride_prep_unlocked: QA.tier === 'paid', private_pilot_ground_school_pack_unlocked: false,
        training_stage: QA.tier === 'paid' ? 'checkride_soon' : 'pre_solo', checkride_timing: null,
        current_rating: 'private', total_xp: 120, current_rank: 'student_pilot', streak_freezes_banked: 0,
        email_marketing_opt_out: true
      }];
    }
    if (table === 'portal_question_progress') return PROGRESS;
    return [];
  }

  function builder(table) {
    var state = { single: false, write: null };
    var b = new Proxy({}, {
      get: function (_t, prop) {
        if (prop === 'then') {
          return function (res, rej) {
            var out;
            if (state.write) {
              window.__qaWrites.push({ table: table, op: state.write });
              out = { data: null, error: null };
            } else {
              var rows = tableRows(table);
              out = state.single ? { data: rows[0] || null, error: null } : { data: rows, error: null, count: rows.length };
            }
            return Promise.resolve(out).then(res, rej);
          };
        }
        if (prop === 'catch') return function (f) { return b.then(null, f); };
        return function () {
          if (prop === 'single' || prop === 'maybeSingle') state.single = true;
          if (['insert', 'update', 'upsert', 'delete'].indexOf(prop) !== -1) state.write = prop;
          return b;
        };
      }
    });
    return b;
  }

  var RPC = {
    get_daily_question: function () {
      return [{ id: 'airspace-q4', category_label: 'Airspace', question: 'Fixture daily oral exam question', model_answer: 'Fixture model answer.', dpe_evaluating: 'Fixture.', real_world_application: 'Fixture.' }];
    },
    member_has_active_membership: function () { return false; },
    get_challenge_day_questions: function () { return []; }
  };

  window.apexSupabase = {
    auth: {
      getSession: function () { return Promise.resolve({ data: { session: { access_token: 'qa-fixture', user: { id: UID, email: EMAIL } } }, error: null }); },
      getUser: function () { return Promise.resolve({ data: { user: { id: UID, email: EMAIL } }, error: null }); },
      onAuthStateChange: function () { return { data: { subscription: { unsubscribe: function () {} } } }; },
      signOut: function () { return Promise.resolve({ error: null }); }
    },
    from: function (table) { return builder(table); },
    rpc: function (name) {
      var data = RPC[name] ? RPC[name]() : null;
      if (!RPC[name]) window.__qaWrites.push({ rpcRead: name });
      var p = Promise.resolve({ data: data, error: null });
      return p;
    },
    functions: {
      invoke: function (name, opts) {
        if (name === 'get-premium-content' && QA.tier === 'paid') {
          return Promise.resolve({ data: { categories: CATS, questions: QUESTIONS, quickReference: [], lessons: [] }, error: null });
        }
        if (name === 'mobile-readiness' && QA.tier === 'paid') {
          return Promise.resolve({ data: { snapshot: SNAPSHOTS[QA.snapshot] || null }, error: null });
        }
        window.__qaWrites.push({ fn: name });
        return Promise.resolve({ data: null, error: { message: 'qa fixture: ' + name } });
      }
    },
    storage: { from: function () { return { getPublicUrl: function () { return { data: { publicUrl: '' } }; }, list: function () { return Promise.resolve({ data: [], error: null }); } }; } },
    channel: function () { var c = { on: function () { return c; }, subscribe: function () { return c; } }; return c; },
    removeChannel: function () {}
  };
})();
