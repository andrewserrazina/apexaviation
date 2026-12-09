# decode-uri-component-cjs (vendored)

A CommonJS repackaging of one upstream npm package, kept only because of a
module-format incompatibility (see below). **MIT licensed** — see `LICENSE`
(original copyright retained unchanged).

## Upstream

- **Package:** `decode-uri-component`
- **Version:** `0.5.1`
- **Repository:** https://github.com/SamVerschueren/decode-uri-component
- **Original `index.js` SHA-256:** `6a86ac891edf15c5efa0841ebb31935e3669d58b98318b57d7b08a4530317cb0`
  (hash of the file as published in the `decode-uri-component@0.5.1` npm
  tarball, before any transformation below)

## Why this exists

`decode-uri-component@0.5.1` ships as `"type": "module"` with no `require`
export condition. `query-string@7.1.3` (a dependency of `expo-router`) loads
its decoder with a plain CommonJS `require()`, which resolves to the ESM
namespace object (`{ __esModule: true, default: fn }`) instead of a callable
function, crashing with `decodeComponent is not a function`. This package
exists solely to restore a CommonJS-callable export of the exact same,
already-security-patched logic.

## Security advisories fixed by this code

- **GHSA-vcc3-ghjq-m6fr** — DoS via exponential decoding of malformed
  percent-encoded input
- **GHSA-qr28-fpjm-wq7f** — DoS via quadratic replacement of percent-encoded
  runs

An older, CommonJS-native `decode-uri-component` release is **not** a
substitute: per both advisories, only `0.5.1` contains the fix.

## Exact transformation performed

`index.js` here is upstream's `index.js`, produced by `cp` followed by a
single `sed` substitution — not retyped, not reimplemented:

```sh
cp node_modules/decode-uri-component/index.js  vendor/decode-uri-component-cjs/index.js
sed -i 's/^export default function decodeUriComponent(encodedURI) {$/module.exports = function decodeUriComponent(encodedURI) {/' \
  vendor/decode-uri-component-cjs/index.js
```

That is the **only** line changed, plus this provenance header comment
prepended to the file. No regex, control flow, or decoding behavior was
altered.

## Verifying upstream equivalence yourself

```sh
npm pack decode-uri-component@0.5.1 -o /tmp
tar xzf /tmp/decode-uri-component-0.5.1.tgz -C /tmp
sha256sum /tmp/package/index.js   # must print the hash above
diff <(tail -n +21 vendor/decode-uri-component-cjs/index.js \
        | sed 's/^module.exports = function decodeUriComponent/export default function decodeUriComponent/') \
     /tmp/package/index.js        # must print nothing
```

(`tail -n +21` skips this repackaging's header comment block; adjust the
line count if the header above is edited.)

## When to remove this workaround

**Reassess and remove this vendored package** as soon as any of the
following becomes true, replacing the `decode-uri-component` entry in
`mobile-expo/package.json`'s `overrides` accordingly:

- `query-string` publishes a release that imports its decoder via dynamic
  `import()` or otherwise tolerates an ESM-only dependency, or
- `decode-uri-component` publishes a release with a `require` export
  condition (dual CJS/ESM), or
- `expo-router` upgrades past its current `query-string@^7.1.3` dependency
  to a version with neither problem.

Check this on every `expo-router` or `query-string` version bump.
