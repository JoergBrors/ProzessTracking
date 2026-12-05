#!/usr/bin/env bash
# Signed app -> notarize and staple -> DMG from that app -> sign, notarize, staple -> verify. Publishes nothing.
# usage: release-mac.sh [arm64|x64]   (uploads the build to Apple for notarization)
source "$(dirname "$0")/lib.sh"
arch="${1:-arm64}"
rm -rf build.noindex
scripts/release/package-mac.sh signed "$arch"
if [ "$arch" = arm64 ]; then app=build.noindex/mac-arm64/ProzessTracking.app; else app=build.noindex/mac/ProzessTracking.app; fi
scripts/release/notarize.sh "$app"
rm -f build.noindex/*.dmg build.noindex/*.blockmap
CSC_IDENTITY_AUTO_DISCOVERY=false npx electron-builder --mac "--$arch" --prepackaged "$app" --publish never -c.mac.identity=null
dmg="$(ls build.noindex/*.dmg)"
codesign --sign "$(fingerprint)" --timestamp "$dmg"
scripts/release/notarize.sh "$dmg"
scripts/release/verify.sh "$app"
spctl --assess --type open --context context:primary-signature "$dmg"
(cd build.noindex && shasum -a 256 "$(basename "$dmg")" > "$(basename "$dmg").sha256")
echo "Notarized and verified: $dmg"
