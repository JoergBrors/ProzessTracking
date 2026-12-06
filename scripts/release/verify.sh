#!/usr/bin/env bash
# Usage: verify.sh <ProzessTracking.app>. Reports every check; exit 1 if any fails.
source "$(dirname "$0")/lib.sh"
app="${1:?app required}" failed=0
check() { local label="$1"; shift; if "$@" >/dev/null 2>&1; then echo "  PASS  $label"; else echo "  FAIL  $label"; failed=1; fi; }
info="$(codesign --display --verbose=4 "$app" 2>&1 || true)"
ent="$(codesign --display --entitlements - "$app" 2>/dev/null || true)"
has() { grep -Eq -- "$2" <<<"$1"; }
check "signature (deep, strict)" codesign --verify --deep --strict "$app"
check "Developer ID" has "$info" '^Authority=Developer ID Application: '
check "team $APPLE_TEAM_ID" has "$info" "^TeamIdentifier=$APPLE_TEAM_ID\$"
check "bundle identifier" has "$info" '^Identifier=app\.prozesstracking\.ProzessTracking$'
check "hardened runtime" has "$info" 'flags=.*runtime'
check "secure timestamp" has "$info" '^Timestamp='
check "allow-jit entitlement" has "$ent" 'com\.apple\.security\.cs\.allow-jit'
no_extra() { ! has "$ent" 'get-task-allow|allow-unsigned-executable-memory|disable-library-validation'; }
check "no development or extra exception entitlements" no_extra
check "notarization ticket stapled" xcrun stapler validate "$app"
check "Gatekeeper" spctl --assess --type execute "$app"
exit "$failed"
