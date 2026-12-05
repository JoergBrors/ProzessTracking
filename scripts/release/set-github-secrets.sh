#!/usr/bin/env bash
# Run this yourself. Sets the five Apple secrets in the protected environment "release-signing".
# Values are read from your files and hidden prompts and piped to GitHub; nothing is stored or printed.
# usage: set-github-secrets.sh <DeveloperID_Application.p12> <AuthKey_XXXXXXXXXX.p8>
set -euo pipefail
p12="${1:?path to the exported .p12}" p8="${2:?path to the App Store Connect .p8}"
repo="${REPO:-JoergBrors/ProzessTracking}"
[ -f "$p12" ] && [ -f "$p8" ] || { echo "file not found" >&2; exit 1; }
gh api "repos/$repo/environments/release-signing" --jq '.protection_rules[].type' | grep -q required_reviewers \
  || { echo "environment release-signing has no required reviewer; stopping" >&2; exit 1; }
read -rsp "Password of the .p12: " password; echo
read -rp "Notary Key ID: " key_id
read -rp "Notary Issuer ID: " issuer
set_secret() { gh secret set "$1" --env release-signing --repo "$repo"; }
base64 -i "$p12" | set_secret DEVELOPER_ID_CERT_P12_BASE64
printf '%s' "$password" | set_secret DEVELOPER_ID_CERT_PASSWORD
base64 -i "$p8" | set_secret NOTARY_KEY_P8_BASE64
printf '%s' "$key_id" | set_secret NOTARY_KEY_ID
printf '%s' "$issuer" | set_secret NOTARY_ISSUER_ID
gh secret list --env release-signing --repo "$repo"
echo "Done. Now delete the exported .p12 or move it to a secure backup."
