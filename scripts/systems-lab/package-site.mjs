#!/usr/bin/env node
// Release packager for the static site (docs/systems-lab-v0.2/FINAL_INTEGRATION_REVIEW.md, acceptance addendum).
//
// Copies site/ to an output directory. For the production channel, site/systems-lab/ is reduced to an allowlist
// built from content/labs.json: the framework files plus the assets of labs and modes whose status is "released".
// Everything else under site/systems-lab/ (draft or candidate content, unreleased labs) is left out of the artifact,
// so it cannot be fetched from production by any URL. Hidden navigation is not relied on. Every file outside
// site/systems-lab/ is copied byte for byte, except _redirects, which gains one rule per unreleased lab page.
//
//   node scripts/systems-lab/package-site.mjs [--src site] [--out dist] [--channel production|preview]
//
// Channel: --channel, else SYSTEMS_LAB_CHANNEL, else Cloudflare Pages' CF_PAGES_BRANCH ("main" = production, any
// other branch = preview). With none of these it packages for production (fail closed). Any inconsistency
// (missing asset, import of an excluded file, unknown status) exits non-zero, which fails the build.
import fs from 'node:fs';
import path from 'node:path';

const LAB_DIR = 'systems-lab';
const STATUSES = new Set(['released', 'candidate', 'draft']);

export function resolveChannel({ arg, env = process.env } = {}) {
  const pick = arg || env.SYSTEMS_LAB_CHANNEL;
  if (pick) {
    if (pick !== 'production' && pick !== 'preview') throw new Error(`unknown channel "${pick}"`);
    return pick;
  }
  if (env.CF_PAGES_BRANCH && env.CF_PAGES_BRANCH !== 'main') return 'preview';
  return 'production';
}

/** Pure: the production allowlist (paths relative to site/systems-lab/, "dir/" = whole directory). */
export function productionAllowlist(registry) {
  const keep = [...(registry.packaging?.framework || [])];
  const excludedLabs = [];
  for (const lab of registry.labs) {
    if (!STATUSES.has(lab.status)) throw new Error(`lab ${lab.id}: unknown status "${lab.status}"`);
    if (lab.status !== 'released') { excludedLabs.push(lab); continue; }
    keep.push(...(lab.assets || []));
    for (const [name, mode] of Object.entries(lab.modes || {})) {
      if (!STATUSES.has(mode.status)) throw new Error(`lab ${lab.id} mode ${name}: unknown status "${mode.status}"`);
      if (mode.status !== 'released') continue;
      if (mode.content) keep.push(mode.content.replace(/^\/systems-lab\//, ''));
      keep.push(...(mode.assets || []));
    }
  }
  return { keep, excludedLabs };
}

/** Pure: the registry as production sees it. Unreleased labs keep only their name ("In technical review" on the hub). */
export function productionRegistry(registry) {
  const out = structuredClone(registry);
  delete out.packaging;
  out.channel = 'production';
  out.labs = registry.labs.map((lab) => {
    if (lab.status !== 'released') {
      return { id: lab.id, number: lab.number, title: lab.title, summary: lab.summary, status: 'review', modes: {} };
    }
    const copy = structuredClone(lab);
    delete copy.assets;
    copy.modes = Object.fromEntries(Object.entries(lab.modes || {}).filter(([, m]) => m.status === 'released').map(([k, m]) => {
      const mm = { ...m };
      delete mm.assets;
      return [k, mm];
    }));
    return copy;
  });
  return out;
}

const inAllowlist = (rel, keep) => keep.some((k) => (k.endsWith('/') ? rel.startsWith(k) : rel === k));

function walk(dir, base = dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p, base) : [path.relative(base, p).split(path.sep).join('/')];
  });
}

/** Relative module imports and same-site asset URLs a kept text file refers to (for the closure check). */
function references(rel, text) {
  const refs = [];
  const dir = path.posix.dirname(rel);
  for (const m of text.matchAll(/(?:import\s[^'"]*?from\s*|import\s*\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g)) refs.push(path.posix.normalize(path.posix.join(dir, m[1])));
  for (const m of text.matchAll(/['"(]\/systems-lab\/([^'"?#)\s]+)/g)) refs.push(m[1]);
  return refs;
}

export function packageSite({ src, out, channel }) {
  src = path.resolve(src); out = path.resolve(out);
  if (out === src || out.startsWith(src + path.sep) || src.startsWith(out + path.sep)) throw new Error('--out must be outside --src');
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  const files = walk(src);
  const report = { channel, copied: 0, excluded: [], redirects: [] };

  if (channel === 'preview') {
    for (const f of files) { fs.mkdirSync(path.dirname(path.join(out, f)), { recursive: true }); fs.copyFileSync(path.join(src, f), path.join(out, f)); }
    report.copied = files.length;
    return report;
  }

  const registry = JSON.parse(fs.readFileSync(path.join(src, LAB_DIR, 'content/labs.json'), 'utf8'));
  if (!registry.packaging?.framework?.length) throw new Error('content/labs.json has no packaging.framework allowlist');
  const { keep, excludedLabs } = productionAllowlist(registry);
  const labFiles = files.filter((f) => f.startsWith(LAB_DIR + '/')).map((f) => f.slice(LAB_DIR.length + 1));
  const errors = [];
  for (const k of keep) if (!labFiles.some((f) => (k.endsWith('/') ? f.startsWith(k) : f === k))) errors.push(`allowlisted asset not found: ${k}`);

  const kept = new Set(labFiles.filter((f) => inAllowlist(f, keep)));
  for (const f of kept) {
    if (!/\.(js|mjs|html|css)$/.test(f) || f.startsWith('vendor/')) continue;
    for (const r of references(f, fs.readFileSync(path.join(src, LAB_DIR, f), 'utf8'))) {
      if (r === '' || r.endsWith('/')) continue;
      if (kept.has(r) || [...kept].some((k) => k.startsWith(r + '/'))) continue;
      // A URL may name a mode's content file whose mode is not released: the code only fetches it when the registry
      // lists that mode, and the production registry does not. Anything else must be kept.
      const gated = registry.labs.some((l) => Object.values(l.modes || {}).some((m) => m.content === `/systems-lab/${r}`));
      if (!gated) errors.push(`${f} refers to ${r}, which the production artifact leaves out`);
    }
  }
  if (errors.length) throw new Error('production package is inconsistent:\n  ' + errors.join('\n  '));

  for (const f of files) {
    const isLab = f.startsWith(LAB_DIR + '/');
    const rel = isLab ? f.slice(LAB_DIR.length + 1) : null;
    if (isLab && !kept.has(rel)) { report.excluded.push(f); continue; }
    const dest = path.join(out, f);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    if (isLab && rel === 'content/labs.json') fs.writeFileSync(dest, JSON.stringify(productionRegistry(registry), null, 2) + '\n');
    else fs.copyFileSync(path.join(src, f), dest);
    report.copied++;
  }

  // Unreleased lab pages (and the .html spelling) go to the hub instead of the 404 page, so existing links
  // (portal Progress, sign-in destinations) still land somewhere useful.
  const rules = excludedLabs.filter((l) => l.href).flatMap((l) => [`${l.href}  /systems-lab/  302`, `${l.href}.html  /systems-lab/  302`]);
  if (rules.length) {
    const redirectsPath = path.join(out, '_redirects');
    const before = fs.existsSync(redirectsPath) ? fs.readFileSync(redirectsPath, 'utf8') : '';
    const eol = before.includes('\r\n') ? '\r\n' : '\n';
    // Cloudflare Pages uses the first matching rule, so these go before any catch-all.
    const lines = before.split(/\r?\n/);
    const catchAll = lines.findIndex((l) => /^\/\*\s/.test(l.trim()));
    const block = ['# Systems Lab release packager: labs not released to production redirect to the hub.', ...rules];
    if (catchAll === -1) lines.push(...block); else lines.splice(catchAll, 0, ...block);
    fs.writeFileSync(redirectsPath, lines.join(eol));
    report.redirects = rules;
  }
  return report;
}

function main(argv) {
  const opt = (name, dflt) => { const i = argv.indexOf(`--${name}`); return i >= 0 ? argv[i + 1] : dflt; };
  const channel = resolveChannel({ arg: opt('channel') });
  const report = packageSite({ src: opt('src', 'site'), out: opt('out', 'dist'), channel });
  console.log(`systems-lab packager: channel=${report.channel} copied=${report.copied} excluded=${report.excluded.length}`);
  for (const e of report.excluded) console.log(`  excluded ${e}`);
  for (const r of report.redirects) console.log(`  redirect ${r}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))) {
  try { main(process.argv.slice(2)); } catch (e) { console.error(`systems-lab packager FAILED: ${e.message}`); process.exit(1); }
}
