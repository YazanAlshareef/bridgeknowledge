#!/usr/bin/env bash
#
# PostToolUse hook: run Prettier on the file Claude just edited.
#
# CI fails on `pnpm format:check`, and formatting by hand after every edit
# was the most repeated step in past sessions. Never blocks: a formatting
# problem is reported by CI, not by stopping the edit.

set -uo pipefail

file=$(jq -r '.tool_input.file_path // empty' 2>/dev/null) || exit 0
[[ -n "$file" && -f "$file" ]] || exit 0

case "$file" in
  *.ts | *.tsx | *.js | *.mjs | *.cjs | *.json | *.md | *.css | *.yml | *.yaml) ;;
  *) exit 0 ;;
esac

root="${CLAUDE_PROJECT_DIR:-$(pwd)}"
# Only files inside this project; .prettierignore decides the rest.
[[ "$(cd "$(dirname "$file")" && pwd)" == "$root"* ]] || exit 0
[[ -x "$root/node_modules/.bin/prettier" ]] || exit 0

cd "$root" && node_modules/.bin/prettier --write --log-level warn \
  --ignore-unknown "$file" >&2 || true
exit 0
