#!/usr/bin/env bash
#
# PreToolUse hook: refuse hand edits to committed migrations.
#
# A migration that is in git may already have run somewhere (CI, a
# teammate, production), so editing it changes nothing there and splits
# the databases. Change the schema and run `pnpm db:generate` instead.
# A migration that is not committed yet can still be edited, which is how
# a backfill is added before a default changes (see 0005).

set -uo pipefail

file=$(jq -r '.tool_input.file_path // empty' 2>/dev/null) || exit 0
[[ -n "$file" ]] || exit 0

root="${CLAUDE_PROJECT_DIR:-$(pwd)}"
relative="${file#"$root"/}"

case "$relative" in
  drizzle/[0-9]*.sql | drizzle/meta/*) ;;
  *) exit 0 ;;
esac

if git -C "$root" ls-files --error-unmatch -- "$relative" >/dev/null 2>&1; then
  echo "Blocked: $relative is a committed migration. Edit the schema in src/server/db/schema/ and run \`pnpm db:generate --name <change>\` for a new one (see the new-migration skill)." >&2
  exit 2
fi
exit 0
