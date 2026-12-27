#!/usr/bin/env bash
set -euo pipefail

echo "==> BayGym Dev Environment Bootstrap"
echo "Node: $(node -v 2>/dev/null || echo 'MISSING (need >= 22)')"
echo "Java: $(java -version 2>&1 | head -n 1 || echo 'MISSING (need JDK 21 for Android)')"
echo "ANDROID_HOME: ${ANDROID_HOME:-unset}"

echo "==> Installing npm dependencies..."
npm install

if [ -f "node_modules/esbuild/install.js" ]; then
  echo "==> Ensuring esbuild native binary is ready..."
  node node_modules/esbuild/install.js || true
fi

echo "==> Running full verification suite (tests + typecheck + production build)..."
npm test
npm run typecheck
npm run build

echo "==> BayGym environment is 100% ready!"
