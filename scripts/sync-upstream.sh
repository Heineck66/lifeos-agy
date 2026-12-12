#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
UPSTREAM_DIR="${REPO_ROOT}/.upstream"
UPSTREAM_URL="https://github.com/danielmiessler/LifeOS.git"

if [ -d "${UPSTREAM_DIR}/.git" ]; then
  echo "Updating existing upstream clone in ${UPSTREAM_DIR}..."
  git -C "${UPSTREAM_DIR}" fetch --depth 1 origin main
  git -C "${UPSTREAM_DIR}" reset --hard origin/main
else
  echo "Shallow-cloning ${UPSTREAM_URL} into ${UPSTREAM_DIR}..."
  rm -rf "${UPSTREAM_DIR}"
  git clone --depth 1 --branch main "${UPSTREAM_URL}" "${UPSTREAM_DIR}"
fi

COMMIT_SHA="$(git -C "${UPSTREAM_DIR}" rev-parse HEAD)"
VERSION="$(cat "${UPSTREAM_DIR}/LifeOS/install/LIFEOS/VERSION" 2>/dev/null | tr -d '[:space:]' || echo "unknown")"

echo "UPSTREAM_COMMIT=${COMMIT_SHA}"
echo "UPSTREAM_VERSION=${VERSION}"
