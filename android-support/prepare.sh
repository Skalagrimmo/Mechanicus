#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
test -f dist/index.html || { echo 'Build web dist first (npm run build).'; exit 1; }
if [ ! -d android/app ]; then
  npx --no-install cap add android
fi
npx --no-install cap sync android
python3 android-support/prepare.py
