#!/usr/bin/env bash
# Validates identity, private key access, entitlements and notary credentials. Changes nothing.
source "$(dirname "$0")/lib.sh"
fp="$(fingerprint)"
echo "  ok  identity of team $APPLE_TEAM_ID"
tmp="$(mktemp -d)"
cp /usr/bin/true "$tmp/probe"
codesign --force --sign "$fp" "$tmp/probe" || die "private key not usable"
rm -f "${tmp:?}/probe"; rmdir "${tmp:?}"
echo "  ok  private key usable"
unexpected="$(grep -Eo '<key>[^<]+</key>' build-resources/entitlements.mac.plist | grep -v 'com.apple.security.cs.allow-jit' || true)"
[ -z "$unexpected" ] || die "unexpected entitlements: $unexpected"
echo "  ok  entitlements: allow-jit only"
notary_auth
if xcrun notarytool history "${AUTH[@]}" >/dev/null 2>&1; then echo "  ok  notary credentials accepted"
else echo "  MISSING  notary credentials (needed for notarize.sh)"; fi
