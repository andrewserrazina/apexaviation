/*
 * AA-UX-002 engagement tracking core. Shared by web and native.
 *
 * Pure logic only: validation against dictionary.json, dedupe, the kill
 * switch, the per-session rate cap and the offline queue. All I/O
 * (auth lookup, insert, storage) is injected, so the same code runs in the
 * browser (site/engagement-core.js is a generated copy, see
 * scripts/sync-engagement-web.mjs), in React Native and in tests.
 *
 * Guarantees, each covered by tests:
 *  - mode 'off' (the default everywhere) never touches storage or network;
 *  - only dictionary events with source 'client' can be emitted, so
 *    purchase/conversion and Systems Lab events cannot come from here;
 *  - unknown properties are dropped and every value must match its type,
 *    so free text, answers, names and emails cannot be sent;
 *  - track() never throws and never rejects: analytics cannot block study.
 *
 * Written in ES5 with a UMD wrapper because the web portal has no build step.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ApexEngagementCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MODES = ['off', 'dry_run', 'on'];

  function resolveMode(value) {
    return MODES.indexOf(value) === -1 ? 'off' : value;
  }

  function hasOwn(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  function checkValue(spec, value, formats) {
    if (spec.type === 'enum') return typeof value === 'string' && spec.values.indexOf(value) !== -1;
    if (spec.type === 'boolean') return typeof value === 'boolean';
    if (spec.type === 'integer') {
      return typeof value === 'number' && Math.floor(value) === value &&
        (spec.min === undefined || value >= spec.min) && (spec.max === undefined || value <= spec.max);
    }
    if (spec.type === 'slug' || spec.type === 'uuid') {
      return typeof value === 'string' && new RegExp(formats[spec.type]).test(value);
    }
    return false;
  }

  // Returns { ok: true, properties } with only declared, valid properties,
  // or { ok: false, reason }. A declared property with an invalid value
  // rejects the whole event rather than silently sending a partial row.
  function validateEvent(dictionary, name, props) {
    var def = dictionary.events[name];
    if (!def) return { ok: false, reason: 'unknown_event' };
    if (def.source !== 'client') return { ok: false, reason: 'not_client_event' };
    var input = props && typeof props === 'object' ? props : {};
    var out = {};
    for (var key in def.properties) {
      if (!hasOwn(def.properties, key) || !hasOwn(input, key)) continue;
      var value = input[key];
      if (value === null || value === undefined) continue;
      if (!checkValue(def.properties[key], value, dictionary.string_formats)) {
        return { ok: false, reason: 'invalid_property:' + key };
      }
      out[key] = value;
    }
    for (var i = 0; i < def.required.length; i++) {
      if (!hasOwn(out, def.required[i])) return { ok: false, reason: 'missing_property:' + def.required[i] };
    }
    return { ok: true, properties: out };
  }

  function dedupeKey(def, name, properties) {
    var parts = [name];
    for (var i = 0; i < def.dedupe.keys.length; i++) parts.push(String(properties[def.dedupe.keys[i]]));
    return parts.join('|');
  }

  function fallbackId() {
    var hex = '';
    for (var i = 0; i < 32; i++) hex += Math.floor(Math.random() * 16).toString(16);
    return hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-4' + hex.slice(13, 16) + '-a' + hex.slice(17, 20) + '-' + hex.slice(20, 32);
  }

  function safeResolve(fn) {
    try { return Promise.resolve(fn()); } catch (e) { return Promise.reject(e); }
  }

  /*
   * options:
   *   dictionary       parsed dictionary.json
   *   platform         'web' | 'ios' | 'android'
   *   getMode()        current mode string (re-read on every call: the kill switch)
   *   getProfileId()   promise of the signed-in user id, or null
   *   insert(row)      promise; rejects on failure
   *   storage          { get(key), set(key, value) } returning values or promises (optional)
   *   newId()          UUID generator (optional)
   *   now()            ms clock (optional)
   *   appVersion       string (optional)
   *   log(msg, data)   dry-run and diagnostics sink (optional)
   *   queueEnabled     keep failed inserts for replay (optional, default false)
   */
  function createTracker(options) {
    var dictionary = options.dictionary;
    var limits = dictionary.limits;
    var newId = options.newId || fallbackId;
    var now = options.now || function () { return Date.now(); };
    var storage = options.storage || null;
    var log = options.log || function () {};
    var sessionId = newId();
    var sessionKeys = {};
    var lastByEvent = {};
    var sentThisSession = 0;
    var persistentKey = 'apx_eng_seen_v1';
    var queueKey = 'apx_eng_queue_v1';

    function readList(key) {
      if (!storage) return Promise.resolve([]);
      return safeResolve(function () { return storage.get(key); }).then(function (raw) {
        if (!raw) return [];
        var parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        return Array.isArray(parsed) ? parsed : [];
      }).catch(function () { return []; });
    }

    function writeList(key, list) {
      if (!storage) return Promise.resolve();
      return safeResolve(function () { return storage.set(key, JSON.stringify(list)); }).catch(function () {});
    }

    function isDuplicate(def, key, properties) {
      var scope = def.dedupe.scope;
      if (scope === 'session') return Promise.resolve(!!sessionKeys[key]);
      if (scope === 'consecutive') return Promise.resolve(lastByEvent[key.split('|')[0]] === key);
      if (scope === 'persistent') {
        return readList(persistentKey).then(function (seen) { return seen.indexOf(key) !== -1; });
      }
      return Promise.resolve(false);
    }

    function remember(def, key) {
      var scope = def.dedupe.scope;
      sessionKeys[key] = true;
      lastByEvent[key.split('|')[0]] = key;
      if (scope !== 'persistent') return Promise.resolve();
      return readList(persistentKey).then(function (seen) {
        seen.push(key);
        return writeList(persistentKey, seen.slice(-500));
      });
    }

    function enqueue(row) {
      if (!options.queueEnabled) return Promise.resolve();
      return readList(queueKey).then(function (queue) {
        queue.push({ row: row, queued_at: now() });
        return writeList(queueKey, queue.slice(-limits.offline_queue_max_events));
      });
    }

    // Server answers that retrying cannot change (AA-UX-003, v187):
    //   23505 unique_violation: this client_event_id is already stored, so
    //         the event was delivered (e.g. a reply lost on a flaky network).
    //   42501 insufficient_privilege / RLS, 23514 check, 22P02 bad input:
    //         the server refuses this row; keeping it queued would retry it
    //         for a week for nothing.
    function insertOutcome(err) {
      var code = err && err.code;
      if (code === '23505') return 'delivered';
      if (code === '42501' || code === '23514' || code === '22P02') return 'rejected';
      return 'retry';
    }

    // Replays queued rows for the signed-in profile only. A row leaves the
    // queue when its insert succeeds, when the server says it is already
    // stored (unique client_event_id, v187), or when the server permanently
    // refuses it; expired rows are dropped.
    function flush() {
      if (resolveMode(options.getMode()) !== 'on' || !options.queueEnabled) return Promise.resolve(0);
      var maxAge = limits.offline_queue_max_age_hours * 3600000;
      return safeResolve(options.getProfileId).then(function (profileId) {
        if (!profileId) return 0;
        return readList(queueKey).then(function (queue) {
          var keep = [];
          var sent = 0;
          var chain = Promise.resolve();
          queue.forEach(function (item) {
            if (!item || !item.row || now() - item.queued_at > maxAge) return;
            if (item.row.profile_id !== profileId) { keep.push(item); return; }
            chain = chain.then(function () {
              return safeResolve(function () { return options.insert(item.row); })
                .then(function () { sent++; }, function (err) {
                  var outcome = insertOutcome(err);
                  if (outcome === 'delivered') sent++;
                  else if (outcome === 'retry') keep.push(item);
                });
            });
          });
          return chain.then(function () { return writeList(queueKey, keep); }).then(function () { return sent; });
        });
      }).catch(function () { return 0; });
    }

    function track(name, props) {
      var mode = resolveMode(options.getMode());
      if (mode === 'off') return Promise.resolve('skipped:off');
      try {
        var result = validateEvent(dictionary, name, props);
        if (!result.ok) { log('engagement: dropped ' + name, result.reason); return Promise.resolve('skipped:' + result.reason); }
        var def = dictionary.events[name];
        var platformOk = def.platforms.indexOf(options.platform) !== -1;
        if (!platformOk) return Promise.resolve('skipped:platform');
        if (sentThisSession >= limits.max_events_per_session) return Promise.resolve('skipped:rate_cap');
        var key = dedupeKey(def, name, result.properties);
        return isDuplicate(def, key, result.properties).then(function (dup) {
          if (dup) return 'skipped:duplicate';
          var properties = result.properties;
          properties.schema_version = dictionary.schema_version;
          properties.platform = options.platform;
          properties.client_event_id = newId();
          properties.session_id = sessionId;
          if (options.appVersion) properties.app_version = String(options.appVersion).slice(0, 32);
          if (JSON.stringify(properties).length > limits.max_properties_bytes) return 'skipped:too_large';
          sentThisSession++;
          return remember(def, key).then(function () {
            if (mode === 'dry_run') { log('engagement dry_run: ' + name, properties); return 'dry_run'; }
            return safeResolve(options.getProfileId).then(function (profileId) {
              if (!profileId) return 'skipped:signed_out';
              var row = { event_name: name, profile_id: profileId, properties: properties };
              return safeResolve(function () { return options.insert(row); }).then(function () {
                flush();
                return 'sent';
              }, function (err) {
                var outcome = insertOutcome(err);
                if (outcome === 'delivered') return 'sent';
                if (outcome === 'rejected') { log('engagement: server rejected ' + name, err && err.code); return 'skipped:rejected'; }
                return enqueue(row).then(function () { return options.queueEnabled ? 'queued' : 'skipped:insert_failed'; });
              });
            });
          });
        }).catch(function () { return 'skipped:error'; });
      } catch (e) {
        return Promise.resolve('skipped:error');
      }
    }

    return { track: track, flush: flush, sessionId: sessionId };
  }

  return { resolveMode: resolveMode, validateEvent: validateEvent, createTracker: createTracker };
});
