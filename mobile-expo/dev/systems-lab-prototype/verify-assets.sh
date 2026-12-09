#!/usr/bin/env bash
# Deterministic check that the Systems Lab feasibility prototype's vendored
# copies (assets/systems-lab/) have not drifted from the authoritative,
# released site/systems-lab/ source. Run this after any refresh of the
# vendored copies, and regenerate embedded-assets.generated.ts afterward
# (node dev/systems-lab-prototype/generate-embedded-assets.js) if it
# reports a mismatch you intend to accept.
#
# Usage: bash dev/systems-lab-prototype/verify-assets.sh
# Exit code 0 = every file identical. Non-zero = drift found, listed below.

set -u
cd "$(dirname "$0")/../.." || exit 1  # mobile-expo/

AUTH_ROOT="../site/systems-lab"
VENDOR_ROOT="dev/systems-lab-prototype/assets/systems-lab"

FILES=(
  app.js
  systems-lab.css
  content/pitot-static-lesson.json
  lib/diagram.js
  lib/instruments.js
  lib/lesson.js
  lib/pitot-static-sim.js
  lib/progress.js
  lib/viewer3d.js
  vendor/three/three.module.min.js
  vendor/three/addons/controls/OrbitControls.js
  vendor/three/addons/loaders/GLTFLoader.js
  vendor/three/addons/utils/BufferGeometryUtils.js
  packages/pitot-static/0.1.0/manifest.json
  packages/pitot-static/0.1.0/scenarios.json
  packages/pitot-static/0.1.0/model/pa28-140.glb
)

status=0
for rel in "${FILES[@]}"; do
  auth="$AUTH_ROOT/$rel"
  vendor="$VENDOR_ROOT/$rel"
  if [ ! -f "$auth" ]; then
    echo "MISSING AUTHORITATIVE SOURCE: $auth"
    status=1
    continue
  fi
  if [ ! -f "$vendor" ]; then
    echo "MISSING VENDORED COPY: $vendor"
    status=1
    continue
  fi
  auth_hash=$(shasum -a 256 "$auth" | cut -d' ' -f1)
  vendor_hash=$(shasum -a 256 "$vendor" | cut -d' ' -f1)
  if [ "$auth_hash" != "$vendor_hash" ]; then
    echo "DRIFT: $rel"
    echo "  authoritative sha256: $auth_hash"
    echo "  vendored      sha256: $vendor_hash"
    status=1
  fi
done

if [ "$status" -eq 0 ]; then
  echo "OK: all ${#FILES[@]} vendored Systems Lab files match their authoritative source exactly."
fi
exit $status
