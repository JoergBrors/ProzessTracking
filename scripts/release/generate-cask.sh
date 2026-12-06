#!/usr/bin/env bash
# Prints a Homebrew cask for released DMGs. Writes and pushes nothing; publishing to a tap needs separate approval.
# usage: generate-cask.sh <version> <sha256 arm64> <sha256 x64>
set -euo pipefail
version="${1:?version}" arm="${2:?arm64 sha256}" intel="${3:?x64 sha256}"
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "invalid version" >&2; exit 1; }
for sum in "$arm" "$intel"; do [[ "$sum" =~ ^[0-9a-f]{64}$ ]] || { echo "invalid sha256" >&2; exit 1; }; done
cat <<CASK
cask "prozesstracking" do
  arch arm: "arm64", intel: "x64"

  version "$version"
  sha256 arm: "$arm",
         intel: "$intel"

  url "https://github.com/JoergBrors/ProzessTracking/releases/download/v#{version}/ProzessTracking-#{version}-#{arch}.dmg"
  name "ProzessTracking"
  desc "Offline process tracking with projects and backups"
  homepage "https://github.com/JoergBrors/ProzessTracking"

  app "ProzessTracking.app"
end
CASK
