#!/usr/bin/env bash
# Build the Android App Bundle for Google Play, against production. Usage: deploy/build-android.sh
# Needs app/android/key.properties and the upload keystore it points at (docs/DOCUMENTATION.md §14).
# Output: app/build/app/outputs/bundle/release/app-release.aab
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
source "$ROOT/deploy/production.env"   # URL, CLERK_KEY
[ -f "$ROOT/app/android/key.properties" ] || { echo "No app/android/key.properties: the bundle would be unsigned" >&2; exit 1; }
"$ROOT/scripts/fetch-satoshi.sh"
cd "$ROOT/app"
flutter build appbundle --release --dart-define=CONVEX_URL=$URL --dart-define=CLERK_PUBLISHABLE_KEY=$CLERK_KEY
echo "==> $ROOT/app/build/app/outputs/bundle/release/app-release.aab"
