// MEM-036: connects the signed-in session to systems-lab-sw.js. On a public loader page it opens the lab; inside a
// delivered lab page it keeps the worker's token current. Access is decided by the Edge Function, never here.
(function () {
  var FUNCTION_URL = 'https://wqzfhcjsfzwrimvsudxy.supabase.co/functions/v1/systems-lab-assets/';
  var RELOADED = 'apex-systems-lab-reload';
  var loader = document.body.hasAttribute('data-lab-loader');
  var workers = navigator.serviceWorker;

  function send(worker, token) {
    return new Promise(function (resolve) {
      var channel = new MessageChannel();
      channel.port1.onmessage = resolve;
      worker.postMessage({ type: 'apex-lab-session', token: token }, [channel.port2]);
    });
  }

  function follow() {
    window.apexSupabase.auth.onAuthStateChange(function (_event, session) {
      if (workers.controller) send(workers.controller, session ? session.access_token : null);
    });
  }

  function say(text, locked) {
    var gate = document.getElementById('lab-gate');
    gate.textContent = text;
    if (locked) gate.classList.add('lab-gate--locked');
  }

  async function open() {
    var page = location.pathname.replace(/^\/systems-lab\/?/, '').replace(/\.html$/, '') || 'index';
    var login = '/portal-login.html?dest=' + (page === 'index' ? 'systems-lab' : 'systems-lab-' + page);
    var session = (await window.apexSupabase.auth.getSession()).data.session;
    if (!session) {
      var registration = workers && await workers.getRegistration('/systems-lab/');
      if (registration && registration.active) await send(registration.active, null);
      location.replace(login);
      return;
    }
    var res = await fetch(FUNCTION_URL + page + '.html', { headers: { Authorization: 'Bearer ' + session.access_token }, cache: 'no-store' });
    if (res.status === 401) return location.replace(login);
    if (res.status === 403) return say('Systems Lab is included with Apex Advantage All-Access at $19.99/month. Your saved progress is preserved.', true);
    if (!res.ok) return say('Systems Lab is temporarily unavailable. Please try again later.');
    if (!workers) return say('This browser cannot open Systems Lab. Use a current browser outside private browsing.');
    await workers.register('/systems-lab-sw.js', { scope: '/systems-lab/' });
    await send((await workers.ready).active, session.access_token);
    // One reload hands the page to the worker. A second one in quick succession means it did not take.
    if (Date.now() - Number(sessionStorage.getItem(RELOADED) || 0) < 10000) return say('Systems Lab could not start. Reload the page to try again.');
    sessionStorage.setItem(RELOADED, String(Date.now()));
    location.reload();
  }

  if (loader) {
    open().catch(function () { say('Systems Lab is temporarily unavailable. Please try again later.'); });
  } else if (workers && workers.controller && window.apexSupabase) {
    window.apexSupabase.auth.getSession().then(function (result) {
      if (result.data.session) send(workers.controller, result.data.session.access_token);
    });
    follow();
  }
})();
