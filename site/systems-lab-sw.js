// MEM-036: Systems Lab delivery. Premium lab files are not static assets; this worker fetches them from the
// authenticated systems-lab-assets Edge Function at their original URLs, so relative imports keep working.
// It decides nothing: the function authorizes every request, and there is no static fallback for an asset.
const FUNCTION_URL = 'https://wqzfhcjsfzwrimvsudxy.supabase.co/functions/v1/systems-lab-assets/';
const SCOPE = '/systems-lab/';
const SESSION_CACHE = 'apex-systems-lab-session';
const SESSION_KEY = self.location.origin + SCOPE + '__session';
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8',
  json: 'application/json; charset=utf-8', glb: 'model/gltf-binary' };

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

// The page owns the Supabase session and hands over the current access token (null on sign-out). It is kept in
// Cache Storage because the browser may stop this worker between a lab's lazy requests.
self.addEventListener('message', (event) => {
  if (event.data?.type !== 'apex-lab-session') return;
  event.waitUntil((async () => {
    const cache = await caches.open(SESSION_CACHE);
    if (event.data.token) await cache.put(SESSION_KEY, new Response(event.data.token));
    else await cache.delete(SESSION_KEY);
    event.ports[0]?.postMessage('ok');
  })());
});

/** The bundle key for a same-origin URL path, or null when the static site serves it. */
function assetKey(pathname) {
  if (!pathname.startsWith(SCOPE)) return null;
  const rel = pathname.slice(SCOPE.length);
  if (rel.startsWith('vendor/') || rel === 'systems-lab.css' || rel === 'o360.css') return null;
  if (rel === '') return 'index.html';
  return /\.[a-z0-9]+$/i.test(rel) ? rel : rel + '.html';
}

async function serve(request, key) {
  const navigation = request.mode === 'navigate';
  const stored = await (await caches.open(SESSION_CACHE)).match(SESSION_KEY);
  const token = stored ? await stored.text() : null;
  // A navigation that cannot be authorized falls back to the public loader page, which explains why.
  const refuse = (status) => (navigation ? fetch(request) : new Response(null, { status }));
  if (!token) return refuse(401);
  let res;
  try {
    res = await fetch(FUNCTION_URL + key, { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store' });
  } catch {
    return refuse(503);
  }
  if (!res.ok) return refuse(res.status);
  // The type is set here: Supabase serves HTML from its default domain as text/plain.
  const headers = { 'Content-Type': TYPES[key.split('.').pop()] || 'application/octet-stream',
    'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin' };
  return new Response(res.body, { status: 200, headers });
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  const key = assetKey(url.pathname);
  if (key) event.respondWith(serve(event.request, key));
});
