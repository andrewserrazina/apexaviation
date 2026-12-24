// Student Checkride Prep for released, certificate-scoped products. The
// server decides what this account can see; nothing here grants access, and
// unreleased products are not returned to students at all.
(function () {
  'use strict';
  var core = window.ApexCheckrideStudy;
  var db = window.apexSupabase;
  var TABS = [['study', 'ACS study'], ['scenarios', 'Scenarios'], ['quick_reference', 'Quick reference'], ['progress', 'Progress']];
  var RATINGS = [['needs_work', 'Needs work'], ['partial', 'Partly there'], ['confident', 'Confident']];
  var state = { userId: null, products: [], certificate: null, tab: 'study', items: [], outline: [], progress: {}, preview: false, open: {}, request: 0 };

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') node.textContent = attrs[k];
      else if (k === 'onclick') node.addEventListener('click', attrs[k]);
      else if (k === 'ontoggle') node.addEventListener('toggle', attrs[k]);
      else if (attrs[k] !== null && attrs[k] !== undefined && attrs[k] !== false) node.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
    });
    (children || []).forEach(function (c) { if (c) node.appendChild(c); });
    return node;
  }
  var $ = function (id) { return document.getElementById(id); };
  function say(message) { $('cs-status').textContent = message || ''; }

  function invoke(action, payload) {
    var body = { action: action };
    Object.keys(payload || {}).forEach(function (k) { body[k] = payload[k]; });
    return db.functions.invoke('checkride-prep', { body: body }).then(function (res) {
      if (res.error) throw res.error;
      return res.data;
    });
  }

  function labelled(label, value) {
    if (!value || (Array.isArray(value) && !value.length)) return null;
    var content = Array.isArray(value)
      ? el('ul', {}, value.map(function (v) { return el('li', { text: v }); }))
      : el('p', { text: value });
    return el('div', { class: 'cs-block' }, [el('h4', { text: label }), content]);
  }

  // A <details> that stays open across re-renders.
  function disclosure(id, summary, build, cls) {
    var node = el('details', { class: cls || 'cs-card', open: !!state.open[id], ontoggle: function () {
      state.open[id] = node.open;
      if (node.open && node.childNodes.length === 1) build().forEach(function (c) { if (c) node.appendChild(c); });
    } }, [el('summary', { text: summary })]);
    if (state.open[id]) build().forEach(function (c) { if (c) node.appendChild(c); });
    return node;
  }

  function rate(key, rating) {
    var certificate = state.certificate;
    var previous = state.progress[key];
    var row = { item_key: key, self_rating: rating, times_practiced: ((previous && previous.times_practiced) || 0) + 1 };
    db.from('checkride_item_progress').upsert({
      profile_id: state.userId, certificate_key: certificate, item_key: key,
      self_rating: rating, times_practiced: row.times_practiced, updated_at: new Date().toISOString(),
    }).then(function (res) {
      if (res.error) return say('Your rating was not saved. Please try again.');
      if (certificate !== state.certificate) return undefined;
      state.progress[key] = row;
      say('Saved.');
      return render();
    });
  }

  function question(q, where) {
    var rating = state.progress[q.key] && state.progress[q.key].self_rating;
    var label = q.body.question + (rating ? ' (' + rating.replace('_', ' ') + ')' : '');
    return disclosure(where + q.key, label, function () {
      return [
        labelled('Model answer', q.body.model_answer),
        labelled('Why', q.body.explanation),
        labelled('Common mistakes', q.body.common_mistakes),
        labelled('What is being evaluated', q.body.dpe_evaluating),
        labelled('On a real flight', q.body.real_world),
        labelled('Exceptions and limits', q.body.caveats),
        labelled('Follow-up questions', q.body.follow_ups),
        labelled('Sources', (q.body.sources || []).map(function (s) { return s.note ? s.ref + ' (' + s.note + ')' : s.ref; })),
        el('div', { class: 'cs-row', role: 'group', 'aria-label': 'How well did you answer?' }, RATINGS.map(function (r) {
          return el('button', { type: 'button', class: 'cs-btn', 'aria-pressed': rating === r[0] ? 'true' : 'false', text: r[1], onclick: function () { rate(q.key, r[0]); } });
        })),
      ];
    });
  }

  function of(collection) { return state.items.filter(function (i) { return i.collection === collection; }); }

  function views() {
    if (state.tab === 'study') {
      return core.acsTree(of('questions'), state.outline).map(function (a) {
        return disclosure('area' + a.area, 'Area ' + a.area + (a.title ? '. ' + a.title : ''), function () {
          return a.tasks.map(function (t) {
            var id = a.area + '.' + t.task;
            return disclosure('task' + id, 'Task ' + t.task + (t.title ? '. ' + t.title : '') + ' (' + t.questions.length + ')', function () {
              return t.questions.map(function (q) { return question(q, id); });
            }, 'cs-task');
          });
        });
      });
    }
    if (state.tab === 'scenarios') {
      return of('scenarios').map(function (s) {
        return disclosure(s.key, s.body.title, function () {
          return [labelled('Situation', s.body.situation)].concat((s.body.decision_points || []).map(function (d, i) {
            return disclosure(s.key + i, 'Decision ' + (i + 1) + ': ' + d.prompt, function () {
              return [labelled('Strong response', d.strong_response), labelled('Red flags', d.red_flags)];
            }, 'cs-task');
          }), [labelled('Debrief', s.body.debrief)]);
        });
      });
    }
    if (state.tab === 'quick_reference') {
      return of('quick_reference').map(function (r) {
        return disclosure(r.key, r.body.title, function () {
          return (r.body.rows || []).map(function (row) {
            return labelled(row.item, row.source ? row.detail + ' [' + row.source + ']' : row.detail);
          });
        });
      });
    }
    var rows = core.areaReadiness(of('questions'), Object.keys(state.progress).map(function (k) { return state.progress[k]; }));
    var titles = {};
    state.outline.forEach(function (a) { titles[a.area] = a.title; });
    return [el('p', { text: 'Study coverage from your own ratings. It does not predict a checkride result.' })].concat(rows.map(function (r) {
      return el('section', { class: 'cs-card' }, [
        el('h3', { text: 'Area ' + r.area + (titles[r.area] ? '. ' + titles[r.area] : '') }),
        el('progress', { max: r.total, value: r.practiced, 'aria-label': 'Questions practiced' }),
        el('p', { text: r.status.replace(/_/g, ' ') + ': ' + r.practiced + ' of ' + r.total + ' practiced, ' + r.confident + ' confident, ' + r.needsWork + ' need work' }),
      ]);
    }));
  }

  function chooser(list, current, pick) {
    return list.map(function (o) {
      return el('button', { type: 'button', class: 'cs-btn', 'aria-pressed': o[0] === current ? 'true' : 'false', disabled: !!o[2], text: o[1], onclick: function () { pick(o[0]); } });
    });
  }

  function render() {
    $('cs-products').replaceChildren.apply($('cs-products'), chooser(
      state.products.map(function (p) { return [p.certificateKey, p.unlocked ? p.title : p.title + ' (locked)', !p.unlocked]; }),
      state.certificate, open));
    $('cs-tabs').replaceChildren.apply($('cs-tabs'), state.certificate
      ? chooser(TABS, state.tab, function (tab) { state.tab = tab; render(); })
      : []);
    var content = state.certificate && state.items.length ? views() : [];
    $('cs-content').replaceChildren.apply($('cs-content'), content);
    $('cs-preview').hidden = !state.preview;
  }

  function open(certificate) {
    var request = ++state.request;
    state.certificate = certificate;
    state.items = []; state.progress = {}; state.open = {}; state.outline = []; state.preview = false;
    render();
    say('Loading…');
    Promise.all([
      invoke('content', { certificateKey: certificate }),
      db.from('checkride_item_progress').select('item_key, self_rating, times_practiced').eq('profile_id', state.userId).eq('certificate_key', certificate),
    ]).then(function (res) {
      if (request !== state.request) return;
      if (res[1].error) throw res[1].error;
      state.items = res[0].items; state.outline = res[0].acsOutline || []; state.preview = !!res[0].preview;
      res[1].data.forEach(function (p) { state.progress[p.item_key] = p; });
      say(state.items.length ? '' : 'No study material is available yet.');
      render();
    }).catch(function () {
      if (request === state.request) say('This could not be loaded. Please refresh and try again.');
    });
  }

  function start() {
    if (!db) return say('This page could not connect. Please refresh.');
    say('Loading…');
    return db.auth.getSession().then(function (res) {
      var session = res && res.data && res.data.session;
      if (!session) { say(''); $('cs-signin').hidden = false; return undefined; }
      state.userId = session.user.id;
      return invoke('catalog').then(function (data) {
        state.products = data.products || [];
        var first = state.products.filter(function (p) { return p.unlocked; })[0];
        if (first) return open(first.certificateKey);
        say(state.products.length ? 'None of these products is unlocked on your account.' : 'There is nothing new here yet. Your current Checkride Prep is in your portal.');
        return render();
      });
    }).catch(function () { say('This could not be loaded. Please refresh and try again.'); });
  }

  start();
})();
