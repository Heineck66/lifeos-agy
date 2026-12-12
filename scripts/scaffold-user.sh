#!/usr/bin/env bash
# Non-destructive LifeOS USER scaffold for the lifeos-agy Antigravity plugin.
#
# Copies plugin/LIFEOS/USER_TEMPLATE/** into ${LIFEOS_CONFIG_DIR:-$HOME/.config/LIFEOS}/USER/
# ONLY where the target file does not already exist. Existing (user-authored) files are
# never overwritten, truncated, or deleted.
#
# LifeOS is by Daniel Miessler — https://github.com/danielmiessler/LifeOS (MIT).
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TEMPLATE_DIR="${LIFEOS_USER_TEMPLATE_DIR:-${REPO_ROOT}/plugin/LIFEOS/USER_TEMPLATE}"
CONFIG_DIR="${LIFEOS_CONFIG_DIR:-${HOME}/.config/LIFEOS}"
TARGET_DIR="${CONFIG_DIR}/USER"
DRY_RUN=0

usage() {
  cat <<'USAGE'
Usage: scripts/scaffold-user.sh [--dry-run]

Copies LifeOS USER template files into ${LIFEOS_CONFIG_DIR:-$HOME/.config/LIFEOS}/USER/
without overwriting any file that already exists.

Options:
  --dry-run   Show what would be copied; write nothing
  -h, --help  Show this help

Environment:
  LIFEOS_CONFIG_DIR           LifeOS config root (default: ~/.config/LIFEOS)
  LIFEOS_USER_TEMPLATE_DIR    Template source (default: plugin/LIFEOS/USER_TEMPLATE)
USAGE
}

while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run) DRY_RUN=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown option: $1" >&2; usage >&2; exit 2 ;;
  esac
done

if [ ! -d "$TEMPLATE_DIR" ]; then
  echo "Template directory not found: $TEMPLATE_DIR" >&2
  exit 1
fi

copied=0
skipped=0

while IFS= read -r -d '' src; do
  rel="${src#"${TEMPLATE_DIR}/"}"
  dest="${TARGET_DIR}/${rel}"
  if [ -e "$dest" ] || [ -L "$dest" ]; then
    skipped=$((skipped + 1))
    continue
  fi
  if [ "$DRY_RUN" -eq 1 ]; then
    echo "would create: $dest"
  else
    mkdir -p "$(dirname "$dest")"
    # -n: belt-and-braces guard against overwriting if the file appeared meanwhile.
    cp -n -p "$src" "$dest"
    echo "created: $dest"
  fi
  copied=$((copied + 1))
done < <(find "$TEMPLATE_DIR" -type f -print0 | sort -z)

if [ "$DRY_RUN" -eq 1 ]; then
  echo "Dry run: ${copied} file(s) would be created, ${skipped} existing file(s) left untouched in ${TARGET_DIR}"
else
  [ "$copied" -gt 0 ] && chmod 700 "$CONFIG_DIR" "$TARGET_DIR" 2>/dev/null || true
  echo "Done: ${copied} file(s) created, ${skipped} existing file(s) left untouched in ${TARGET_DIR}"
  echo "Next: fill in TELOS/PRINCIPAL_TELOS.md, PRINCIPAL/PRINCIPAL_IDENTITY.md, DIGITAL_ASSISTANT/DA_IDENTITY.md,"
  echo "      PROJECTS.md and CONFIG/OPERATIONAL_PREFERENCES.md, then uncomment the identity block in plugin/rules/AGENTS.md."
fi
