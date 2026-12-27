#!/usr/bin/env bash
set -euo pipefail

KEYSTORE_OUT="${1:-baygym-release.keystore}"
KEY_ALIAS="${2:-baygym}"

echo "Generating Android Release Keystore at: ${KEYSTORE_OUT}"
echo "IMPORTANT: Keep this keystore and its passwords safe and NEVER commit them to git."
echo "Changing the signing key later breaks in-place Android upgrades for installed users."

keytool -genkeypair -v \
  -storetype PKCS12 \
  -keystore "${KEYSTORE_OUT}" \
  -alias "${KEY_ALIAS}" \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000
