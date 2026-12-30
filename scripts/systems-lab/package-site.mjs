#!/usr/bin/env node
// Release packager for the static site (docs/SYSTEMS_LAB.md).
//
// Premium Systems Lab files live in premium/systems-lab/, outside the static site. site/systems-lab/ holds only
// the public loader pages, stylesheets and vendor code, so publishing site/ as-is exposes nothing premium.
//
//   production: copies site/ to the output directory. Premium files are never copied. The released ones are
//               delivered by the systems-lab-assets Edge Function (premiumBundle, build-asset-bundle.mjs).
//   preview:    site/ with premium/systems-lab/ laid over it, for review mode on a branch-preview host.
//
//   node scripts/systems-lab/package-site.mjs [--src site] [--out dist] [--channel production|preview]
//
// Channel: --channel, else SYSTEMS_LAB_CHANNEL, else Cloudflare Pages' CF_PAGES_BRANCH ("main" = production, any
// other branch = preview). With none of these it packages for production (fail closed). A non-main Cloudflare
// branch with SYSTEMS_LAB_REVIEW_BUILD=1 is packaged as preview whatever --channel says. Any inconsistency
// (missing asset, import of an excluded file, premium file under site/, unknown status) exits non-zero.
import fs from 'node:fs';
import path from 'node:path';

const LAB_DIR = 'systems-lab';
const STATUSES = new Set(['released', 'candidate', 'draft']);
/** The only files allowed under site/systems-lab/. Everything there is world-readable. */
const PUBLIC_FILES = ['index.html', 'pitot-static.html', 'o360-engine.html', 'systems-lab.css', 'o360.css', 'vendor/'];

export function resolveChannel({ arg, env = process.env } = {}) {
  if (env.SYSTEMS_LAB_REVIEW_BUILD === '1' && env.CF_PAGES_BRANCH && env.CF_PAGES_BRANCH !== 'main') return 'preview';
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

const premiumDir = (src, premium) => path.resolve(premium || path.join(src, '..', 'premium', LAB_DIR));

/** Splits the lab into released and unreleased files and checks the released set is complete and self-contained. */
function releasePlan(src, premium) {
  const publicFiles = walk(path.join(src, LAB_DIR));
  const premiumFiles = walk(premium);
  const errors = publicFiles.filter((f) => !inAllowlist(f, PUBLIC_FILES))
    .map((f) => `${f} is under site/${LAB_DIR}/ and therefore public; premium files belong in premium/${LAB_DIR}/`);

  const registry = JSON.parse(fs.readFileSync(path.join(premium, 'content/labs.json'), 'utf8'));
  if (!registry.packaging?.framework?.length) throw new Error('content/labs.json has no packaging.framework allowlist');
  const { keep, excludedLabs } = productionAllowlist(registry);
  const labFiles = [...new Set([...publicFiles, ...premiumFiles])];
  for (const k of keep) if (!labFiles.some((f) => (k.endsWith('/') ? f.startsWith(k) : f === k))) errors.push(`allowlisted asset not found: ${k}`);

  const kept = new Set(labFiles.filter((f) => inAllowlist(f, keep)));
  for (const f of kept) {
    if (!/\.(js|mjs|html|css)$/.test(f) || f.startsWith('vendor/')) continue;
    const source = premiumFiles.includes(f) ? path.join(premium, f) : path.join(src, LAB_DIR, f);
    for (const r of references(f, fs.readFileSync(source, 'utf8'))) {
      if (r === '' || r.endsWith('/')) continue;
      if (kept.has(r) || [...kept].some((k) => k.startsWith(r + '/'))) continue;
      // A URL may name a mode's content file whose mode is not released: the code only fetches it when the registry
      // lists that mode, and the production registry does not. Anything else must be kept.
      const gated = registry.labs.some((l) => Object.values(l.modes || {}).some((m) => m.content === `/systems-lab/${r}`));
      if (!gated) errors.push(`${f} refers to ${r}, which the production artifact leaves out`);
    }
  }
  if (errors.length) throw new Error('production package is inconsistent:\n  ' + errors.join('\n  '));
  return { registry, excludedLabs, kept, premiumFiles };
}

/** The Edge Function's explicit allowlist: released premium files only, as bundle key -> base64. */
export function premiumBundle({ src, premium }) {
  src = path.resolve(src);
  premium = premiumDir(src, premium);
  const { registry, kept, premiumFiles } = releasePlan(src, premium);
  return Object.fromEntries(premiumFiles.filter((f) => kept.has(f)).sort().map((f) => {
    let data = fs.readFileSync(path.join(premium, f));
    if (f === 'content/labs.json') data = Buffer.from(JSON.stringify(productionRegistry(registry), null, 2) + '\n');
    // Added at delivery, not in the source, so owner-pinned page hashes are unaffected.
    if (f.endsWith('.html')) data = Buffer.from(data.toString('utf8').replace('</body>', '<script src="/systems-lab-gate.js"></script>\n</body>'));
    return [f, data.toString('base64')];
  }));
}

export function packageSite({ src, out, channel, premium }) {
  src = path.resolve(src); out = path.resolve(out);
  premium = premiumDir(src, premium);
  if (out === src || out.startsWith(src + path.sep) || src.startsWith(out + path.sep)) throw new Error('--out must be outside --src');
  if (premium === out || premium.startsWith(out + path.sep)) throw new Error('--out must not contain the premium sources');
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  const files = walk(src);
  const report = { channel, copied: 0, excluded: [], redirects: [] };
  const copy = (from, to) => { fs.mkdirSync(path.dirname(path.join(out, to)), { recursive: true }); fs.copyFileSync(from, path.join(out, to)); report.copied++; };

  if (channel === 'preview') {
    const premiumFiles = walk(premium);
    for (const f of files) if (!premiumFiles.some((p) => f === `${LAB_DIR}/${p}`)) copy(path.join(src, f), f);
    for (const p of premiumFiles) copy(path.join(premium, p), `${LAB_DIR}/${p}`);
    return report;
  }

  const { excludedLabs, kept, premiumFiles } = releasePlan(src, premium);
  report.excluded.push(...premiumFiles.filter((f) => !kept.has(f)).map((f) => `${LAB_DIR}/${f}`));
  for (const f of files) {
    if (f.startsWith(LAB_DIR + '/') && !kept.has(f.slice(LAB_DIR.length + 1))) { report.excluded.push(f); continue; }
    copy(path.join(src, f), f);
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
