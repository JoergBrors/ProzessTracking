#!/usr/bin/env bash
# Usage: package-mac.sh [unsigned|signed] [arm64|x64]   Output: build.noindex/
source "$(dirname "$0")/lib.sh"
mode="${1:-unsigned}" arch="${2:-arm64}"
npm run build
CSC_IDENTITY_AUTO_DISCOVERY=false npx electron-builder --mac "--$arch" --dir --publish never -c.mac.identity=null
app="$(ls -d build.noindex/mac*/ProzessTracking.app | head -1)"
[ "$arch" = arm64 ] && app=build.noindex/mac-arm64/ProzessTracking.app
[ "$arch" = x64 ] && app=build.noindex/mac/ProzessTracking.app
if [ "$mode" = signed ]; then node scripts/release/sign.mjs "$app" "$(fingerprint)"
else codesign --force --deep --sign - "$app"; fi
CSC_IDENTITY_AUTO_DISCOVERY=false npx electron-builder --mac "--$arch" --prepackaged "$app" --publish never -c.mac.identity=null
