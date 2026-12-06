#!/usr/bin/env bash
# Validates the local development and release environment. Changes nothing.
source "$(dirname "$0")/lib.sh"
for tool in node npm codesign security spctl hdiutil shasum; do command -v "$tool" >/dev/null || die "$tool missing"; echo "  ok  $tool"; done
for tool in notarytool stapler; do xcrun --find "$tool" >/dev/null || die "$tool missing"; echo "  ok  $tool"; done
node -e 'const [a,b]=process.versions.node.split(".").map(Number); process.exit(a>22||(a===22&&b>=15)?0:1)' || die "Node 22.15 or newer required"
[ -d node_modules ] || die "run: npm ci"
echo "Environment ok."
