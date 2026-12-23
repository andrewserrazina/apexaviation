// Pure helpers for checkride-study.html. No DOM or network access.
// areaReadiness() mirrors computeReadiness() in the checkride-prep function;
// portal/test/checkrideStudy.test.js keeps the two identical.
(function (root) {
  'use strict';
  var ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

  function byNumber(a, b) { return a.key.localeCompare(b.key, 'en', { numeric: true }); }

  // Areas and tasks that have at least one question, in ACS order. A question
  // citing two tasks appears under both.
  function acsTree(questions, outline) {
    var areas = {};
    questions.forEach(function (q) {
      (q.body.acs || []).forEach(function (code) {
        var parts = String(code).split('.');
        var area = areas[parts[1]] || (areas[parts[1]] = {});
        var task = area[parts[2]] || (area[parts[2]] = {});
        task[q.key] = q;
      });
    });
    var named = {};
    (outline || []).forEach(function (a) { named[a.area] = a; });
    return Object.keys(areas)
      .sort(function (a, b) { return ROMAN.indexOf(a) - ROMAN.indexOf(b); })
      .map(function (id) {
        var info = named[id] || {};
        var titles = {};
        (info.tasks || []).forEach(function (t) { titles[t.task] = t.title; });
        return {
          area: id,
          title: info.title || '',
          tasks: Object.keys(areas[id]).sort().map(function (letter) {
            var items = Object.keys(areas[id][letter]).map(function (k) { return areas[id][letter][k]; }).sort(byNumber);
            return { task: letter, title: titles[letter] || '', questions: items };
          }),
        };
      });
  }

  // Study coverage from the student's own self-ratings. Not a prediction.
  function areaReadiness(questions, progress) {
    var ratings = {};
    progress.forEach(function (p) { ratings[p.item_key] = p.self_rating; });
    var areas = {};
    questions.forEach(function (q) {
      var seen = {};
      (q.body.acs || []).forEach(function (code) {
        var id = String(code).split('.')[1];
        if (seen[id]) return;
        seen[id] = true;
        var row = areas[id] || (areas[id] = { area: id, total: 0, practiced: 0, confident: 0, needsWork: 0, status: 'not_started' });
        row.total += 1;
        var rating = ratings[q.key];
        if (rating) row.practiced += 1;
        if (rating === 'confident') row.confident += 1;
        if (rating === 'needs_work') row.needsWork += 1;
      });
    });
    return Object.keys(areas)
      .sort(function (a, b) { return ROMAN.indexOf(a) - ROMAN.indexOf(b); })
      .map(function (id) {
        var row = areas[id];
        if (row.practiced === 0) row.status = 'not_started';
        else if (row.needsWork / row.practiced > 0.25) row.status = 'needs_work';
        else if (row.practiced / row.total >= 0.8 && row.confident / row.practiced >= 0.8) row.status = 'on_track';
        else row.status = 'building';
        return row;
      });
  }

  root.ApexCheckrideStudy = { acsTree: acsTree, areaReadiness: areaReadiness };
})(typeof window !== 'undefined' ? window : globalThis);
