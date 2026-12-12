#!/usr/bin/env bash
# Check that the extension files at one commit on GitHub match the hashes
# committed in extensions/aegis-governance/<ver>.sha256. This is the integrity
# check a UIPlugin lacks (the CR has no hash field).
#   scripts/verify-published.sh <40-hex commit> [owner/repo]
set -euo pipefail
cd "$(dirname "$0")/.."
COMMIT=${1:?usage: verify-published.sh <40-hex commit> [owner/repo]}
REPO=${2:-Aegis-Designs/aegis-governance-ui}
[[ "$COMMIT" =~ ^[0-9a-f]{40}$ ]] || { echo "commit must be 40 hex characters" >&2; exit 2; }
VER=$(node -p "require('./pkg/aegis-governance/package.json').version")
BASE="https://raw.githubusercontent.com/${REPO}/${COMMIT}/extensions/aegis-governance"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
curl -fsSL "${BASE}/${VER}.sha256" -o "${TMP}/remote.sha256"
diff -u "extensions/aegis-governance/${VER}.sha256" "${TMP}/remote.sha256"
fail=0
while read -r sum path; do
  mkdir -p "${TMP}/$(dirname "$path")"
  curl -fsSL "${BASE}/${path}" -o "${TMP}/${path}"
  got=$(shasum -a 256 "${TMP}/${path}" | cut -d' ' -f1)
  if [[ "$got" == "$sum" ]]; then echo "ok   ${path}"; else echo "FAIL ${path}"; fail=1; fi
done < "${TMP}/remote.sha256"
# files.txt must list exactly the plugin files in the hash list
diff <(sed "s#^#${VER}/#" "${TMP}/${VER}/files.txt") <(grep "/plugin/" "${TMP}/remote.sha256" | awk '{print $2}') >/dev/null || { echo "FAIL files.txt does not match the hash list"; fail=1; }
exit $fail
