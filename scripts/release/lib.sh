# shellcheck shell=bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"
_team="${APPLE_TEAM_ID:-}" _identity="${APPLE_SIGNING_IDENTITY:-}" _profile="${APPLE_NOTARY_PROFILE:-}"
# shellcheck disable=SC1091
source config/signing.env.example
# shellcheck disable=SC1091
[ -f config/signing.env ] && source config/signing.env
APPLE_TEAM_ID="${_team:-$APPLE_TEAM_ID}"
APPLE_SIGNING_IDENTITY="${_identity:-$APPLE_SIGNING_IDENTITY}"
APPLE_NOTARY_PROFILE="${_profile:-$APPLE_NOTARY_PROFILE}"
die() { echo "error: $*" >&2; exit 1; }

# SHA-1 of the single valid Developer ID identity of the team.
fingerprint() {
  local hits
  hits="$(security find-identity -v -p codesigning | LC_ALL=C grep -F "Developer ID Application: " | LC_ALL=C grep -F "($APPLE_TEAM_ID)" | awk '{print $2}' | sort -u || true)"
  [ -n "$hits" ] || die "no valid 'Developer ID Application' identity for team $APPLE_TEAM_ID"
  [ "$(printf '%s\n' "$hits" | wc -l | tr -d ' ')" = 1 ] || die "several identities for team $APPLE_TEAM_ID"
  echo "$hits"
}

notary_auth() {
  if [ -n "${NOTARY_KEY:-}" ]; then AUTH=(--key "$NOTARY_KEY" --key-id "$NOTARY_KEY_ID" --issuer "$NOTARY_ISSUER_ID")
  else AUTH=(--keychain-profile "$APPLE_NOTARY_PROFILE"); fi
}
