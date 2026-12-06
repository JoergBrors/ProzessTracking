#!/usr/bin/env bash
# Usage: notarize.sh <ProzessTracking.app|file.dmg>. Uploads the file to Apple. App first, then the DMG built from it.
source "$(dirname "$0")/lib.sh"
artifact="${1:?artifact required}"
# Captured first: grep -q on a pipe fails under pipefail.
info="$(codesign --display --verbose=4 "$artifact" 2>&1)"
grep -q '^Timestamp=' <<<"$info" || die "not signed with a secure timestamp"
notary_auth
upload="$artifact"
if [[ "$artifact" == *.app ]]; then upload="build.noindex/notarize.zip"; ditto -c -k --keepParent "$artifact" "$upload"; fi
result="$(xcrun notarytool submit "$upload" "${AUTH[@]}" --wait --output-format json)"
echo "$result"
grep -Eq '"status" *: *"Accepted"' <<<"$result" || die "not accepted"
xcrun stapler staple "$artifact"
xcrun stapler validate "$artifact"
