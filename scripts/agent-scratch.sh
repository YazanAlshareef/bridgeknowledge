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
# ${TMPDIR:-/tmp}/agent-scratch. Pass the session scratchpad from your prompt.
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

base="${2:-${AGENT_SCRATCH_BASE:-${TMPDIR:-/tmp}/agent-scratch}}"
dir="${base%/}/${safe}-$(date -u +%Y%m%d)"

if [ -d "$dir" ]; then
  echo "Note: $dir already exists; another agent may be using it." >&2
fi
# Private folders (mode 700): only the owner can read another agent's scratch.
(umask 077; mkdir -p "$base" "$dir")
printf '%s\n' "$dir"
