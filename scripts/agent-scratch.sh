#!/usr/bin/env bash
# A per-agent scratch folder (agent workflow audit, A4).
#
#   scripts/agent-scratch.sh <agent-label> [scratchpad-dir]
#
# Creates <scratchpad>/<label>-<YYYYMMDD>/ and prints its path (only the path
# on stdout, so `DIR=$(scripts/agent-scratch.sh r7-photos)` works). Use a label
# that names the role and the task, e.g. `researcher-batch7`; never a generic
# name such as `pages` or `search`. Work only inside the folder you were given
# and never read another agent's folder.
#
# The scratchpad is, in order: the second argument, $AGENT_SCRATCH_BASE, then
# $HOME/.cache/bridgeknowledge/agent-scratch. Pass the session scratchpad from
# your prompt. This script is the only tool that trusts $AGENT_SCRATCH_BASE;
# save-page-text.ts ignores it and writes only under the system temp folder or
# ./tmp.
#
# Folders are created private (mode 700). The script refuses a base that is a
# symlink or is not owned by you, tightens an existing one you own to 700 when
# others can read or write it, and never creates a folder directly under "/".
# If the folder already exists, the path is still printed, with a warning on
# stderr: two agents sharing a label share a folder, so give each its own.
set -euo pipefail

label="${1:-}"
if [ -z "$label" ]; then
  echo "Usage: scripts/agent-scratch.sh <agent-label> [scratchpad-dir]" >&2
  exit 2
fi

# Letters, digits, dot, dash and underscore only; no leading dot (no hidden or ".." names).
safe="$(printf '%s' "$label" | tr -c 'A-Za-z0-9._-' '-' | sed 's/^[.-]*//')"
if [ -z "$safe" ]; then
  echo "The label \"$label\" has no usable letters or digits." >&2
  exit 2
fi

default_base="${HOME:-}/.cache/bridgeknowledge/agent-scratch"
base="${2:-${AGENT_SCRATCH_BASE:-$default_base}}"
base="${base%/}"
if [ -z "$base" ] || [ "$base" = "/.cache/bridgeknowledge/agent-scratch" ]; then
  echo "No scratchpad folder: pass one, set AGENT_SCRATCH_BASE, or set HOME." >&2
  exit 2
fi
case "$base" in
  /*) ;;
  *) echo "The scratchpad folder must be an absolute path: $base" >&2; exit 2 ;;
esac
# Never a folder directly under "/" (so never "/" itself or "/tmp-like" top levels we would create).
parent="$(dirname "$base")"
if [ "$parent" = "/" ] && [ ! -d "$base" ]; then
  echo "Refusing to create a folder directly under /: $base" >&2
  exit 2
fi

owner_of() { stat -c %u "$1" 2>/dev/null || stat -f %u "$1"; }
mode_of() { stat -c %a "$1" 2>/dev/null || stat -f %Lp "$1"; }
check_folder() {
  if [ -L "$1" ]; then
    echo "Refusing a symlink: $1" >&2
    exit 2
  fi
  if [ -e "$1" ] && [ "$(owner_of "$1")" != "$(id -u)" ]; then
    echo "Refusing a folder you do not own: $1" >&2
    exit 2
  fi
  # A folder you own that others can read or write is tightened to 700.
  if [ -d "$1" ] && [ $(( 0$(mode_of "$1") & 077 )) -ne 0 ]; then
    chmod 700 "$1"
    echo "Note: tightened $1 to mode 700 (it was readable or writable by others)." >&2
  fi
}
check_folder "$base"

dir="$base/${safe}-$(date -u +%Y%m%d)"
check_folder "$dir"

if [ -d "$dir" ]; then
  echo "Note: $dir already exists; another agent may be using it." >&2
fi
# Private folders (mode 700): only the owner can read another agent's scratch.
(umask 077; mkdir -p -m 700 "$base"; mkdir -p -m 700 "$dir")
check_folder "$base"
printf '%s\n' "$dir"
