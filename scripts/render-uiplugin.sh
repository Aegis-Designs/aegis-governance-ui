#!/usr/bin/env bash
# Print the UIPlugin manifest for one published commit of this repo.
#   scripts/render-uiplugin.sh <40-hex commit> [owner/repo]
set -euo pipefail
cd "$(dirname "$0")/.."
COMMIT=${1:?usage: render-uiplugin.sh <40-hex commit> [owner/repo]}
REPO=${2:-Aegis-Designs/aegis-governance-ui}
[[ "$COMMIT" =~ ^[0-9a-f]{40}$ ]] || { echo "commit must be 40 hex characters" >&2; exit 2; }
VER=$(node -p "require('./pkg/aegis-governance/package.json').version")
sed -e "s#@COMMIT@#${COMMIT}#g" -e "s#@REPO@#${REPO}#g" -e "s#@VERSION@#${VER}#g" deploy/uiplugin.yaml.tmpl
