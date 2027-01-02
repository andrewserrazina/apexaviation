#!/usr/bin/env node
// Local owner/CFI preview of the LAB003 review candidate. Runs the real candidate page with a stand-in signed-in
// member, on this machine only. No Supabase project is contacted and nothing is saved or deployed.
//
//   node review-artifacts/sl003/serve.mjs [port]      then open http://127.0.0.1:4173/systems-lab/carburetion
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const ROOTS = { premium: path.join(ROOT, 'premium'), site: path.join(ROOT, 'site') };
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.svg': 'image/svg+xml' };
const STUB = `window.apexSupabase = {
  auth: { getSession: async () => ({ data: { session: { user: { id: 'local-review' } } } }), onAuthStateChange() {} },
  rpc: async () => ({ data: true, error: null }),
};`;

function locate(pathname) {
  const candidates = [];
  if (pathname.startsWith('/systems-lab/')) candidates.push([ROOTS.premium, pathname]);
  candidates.push([ROOTS.site, pathname]);
  for (const [base, rel] of candidates) {
    for (const suffix of ['', '.html']) {
      const file = path.join(base, rel + suffix);
      if (file.startsWith(base + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) return file;
    }
  }
  return null;
}

export const createPreviewServer = () => http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://local').pathname);
  if (pathname === '/portal-supabase.js') { res.writeHead(200, { 'content-type': MIME['.js'] }); return res.end(STUB); }
  const file = locate(pathname);
  if (!file) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
  if (file.endsWith('carburetion.html')) {
    // The CDN client is not needed: the stub above stands in for it.
    return res.end(fs.readFileSync(file, 'utf8').replace(/<script src="https:\/\/cdn\.jsdelivr\.net[^"]*"><\/script>/, ''));
  }
  fs.createReadStream(file).pipe(res);
});

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.argv[2]) || 4173;
  createPreviewServer().listen(port, '127.0.0.1', () => console.log(`LAB003 preview: http://127.0.0.1:${port}/systems-lab/carburetion`));
}
