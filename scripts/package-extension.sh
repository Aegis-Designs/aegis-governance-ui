#!/usr/bin/env bash
# Build the tree Rancher fetches for a UIPlugin, in the layout its plugin cache
# reads (rancher/rancher pkg/controllers/dashboard/plugin/fscache.go):
#
#   extensions/aegis-governance/<ver>/files.txt        list of plugin/... paths
#   extensions/aegis-governance/<ver>/plugin/...       the built package
#   extensions/aegis-governance/<ver>.tgz              same tree, top directory <ver>/
#   extensions/aegis-governance/<ver>.sha256           sha256 of files.txt, every listed file and the .tgz
#
# The bundle analyzer report and source maps are left out. The .tgz is built
# reproducibly (sorted names, fixed mtime, owner 0, no gzip timestamp), so the
# same source gives the same hash.
set -euo pipefail

cd "$(dirname "$0")/.."
PKG=aegis-governance
VER=$(node -p "require('./pkg/${PKG}/package.json').version")
OUT="extensions/${PKG}"
DIR="${OUT}/${VER}"

yarn -s build-pkg "${PKG}" >/dev/null

rm -rf "${DIR}" "${OUT}/${VER}.tgz" "${OUT}/${VER}.sha256"
mkdir -p "${DIR}/plugin"
rsync -a --exclude 'report.html' --exclude '*.map' "dist-pkg/${PKG}-${VER}/" "${DIR}/plugin/"

(cd "${DIR}" && find plugin -type f | LC_ALL=C sort > files.txt)

# Reproducible tarball: GNU-style options are not on macOS tar, so build the
# file list ourselves and normalise metadata with bsdtar flags.
(
  cd "${OUT}"
  find "${VER}" -exec touch -h -t 202601010000 {} +
  LIST=$(mktemp)
  LC_ALL=C find "${VER}" -print | LC_ALL=C sort > "$LIST"
  # COPYFILE_DISABLE and --no-mac-metadata keep macOS AppleDouble (._*) files out of the archive;
  # 0.1.0 shipped 9 of them, which Rancher's untar writes into its plugin cache as plain files.
  COPYFILE_DISABLE=1 tar --no-mac-metadata --uid 0 --gid 0 --uname root --gname root --no-recursion -cf - -T "$LIST" | gzip -n -9 > "${VER}.tgz"
  if tar tzf "${VER}.tgz" | grep -q '/\._\|^\._'; then echo 'AppleDouble entries in the tarball' >&2; exit 1; fi
  rm -f "$LIST"
)

(
  cd "${OUT}"
  { echo "${VER}/files.txt"; sed "s#^#${VER}/#" "${VER}/files.txt"; echo "${VER}.tgz"; } \
    | while read -r f; do shasum -a 256 "$f"; done > "${VER}.sha256"
)

echo "packaged ${DIR} ($(wc -l < "${DIR}/files.txt" | tr -d ' ') files) and ${OUT}/${VER}.tgz"
