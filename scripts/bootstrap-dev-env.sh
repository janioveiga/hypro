#!/usr/bin/env bash
set -euo pipefail

echo "==> BayGym Dev Environment Bootstrap"
echo "Node: $(node -v 2>/dev/null || echo 'MISSING (need >= 22)')"
node -e 'if (+process.versions.node.split(".")[0] < 22) throw Error("Node 22 or newer is required")'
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

echo "==> Web verification complete."
if javac -version 2>&1 | grep -q "^javac 21\." && [[ -f "${ANDROID_HOME:-}/platforms/android-35/android.jar" ]]; then
  echo "==> Found JDK 21 and Android SDK 35. Verify the APK separately."
else
  echo "==> Android requires JDK 21 and SDK 35. Check JAVA_HOME and ANDROID_HOME." >&2
fi
