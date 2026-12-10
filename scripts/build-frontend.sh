#!/usr/bin/env bash
# Builds the React frontend and copies the production assets into the
# backend's classpath (backend/src/main/resources/static), where Spring
# Boot serves them inside the JavaFX WebView.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT/frontend"
if [ ! -d node_modules ]; then
  npm install --no-audit --no-fund
fi
npm run build
rm -rf "$ROOT/backend/src/main/resources/static"
mkdir -p "$ROOT/backend/src/main/resources/static"
cp -r dist/. "$ROOT/backend/src/main/resources/static/"
echo "Frontend assets copied to backend/src/main/resources/static/"
