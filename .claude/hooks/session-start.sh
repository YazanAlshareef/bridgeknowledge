#!/usr/bin/env bash
#
# SessionStart hook — Bridge Knowledge
#
# Brings a fresh Claude Code on the web container to the point where
# `pnpm test:integration` works without anyone starting a database by hand:
#
#   1. start the pre-installed PostgreSQL 16 cluster (no Docker in the web
#      container, so docker-compose.yml is not an option there)
#   2. create the role and database that .env.example points at
#   3. copy .env.example to .env.local if it is not already there
#   4. pnpm install
#   5. pnpm db:migrate
#
# Every step is idempotent, and the script never touches a PostgreSQL that is
# already accepting connections — it uses it as-is.
#
# It is deliberately noisy on failure. A half-configured container that looks
# healthy is worse than one that stops and says why.

# -E so the ERR trap fires inside functions too, not just at the top level.
set -Eeuo pipefail

# --- Credentials --------------------------------------------------------
# These mirror .env.example and docker-compose.yml. They are local-only
# development values and are not secrets; see the header of .env.example.
readonly DB_ROLE="bridgeknowledge"
readonly DB_PASSWORD="local_dev_only"
readonly DB_NAME="bridgeknowledge"
readonly DB_HOST="127.0.0.1"
readonly DB_PORT="5432"

readonly PG_VERSION="16"
readonly PG_CLUSTER="main"
readonly PG_BIN="/usr/lib/postgresql/${PG_VERSION}/bin"

PROJECT_DIR="${CLAUDE_PROJECT_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)}"
readonly PROJECT_DIR

# --- Output -------------------------------------------------------------
# Everything goes to stderr. A SessionStart hook's stdout is reserved for the
# JSON control channel, and writing prose there is how a hook ends up silently
# ignored.

step() { printf '\n[session-start] %s\n' "$*" >&2; }
info() { printf '[session-start]   %s\n' "$*" >&2; }

warn() { printf '[session-start]   ! %s\n' "$*" >&2; }

die() {
  printf '\n' >&2
  printf '========================================================================\n' >&2
  printf 'SESSION START HOOK FAILED\n' >&2
  printf '========================================================================\n' >&2
  printf '%s\n' "$*" >&2
  printf '\n' >&2
  printf 'The container is NOT ready. `pnpm test:integration` will fail until\n' >&2
  printf 'this is resolved. Re-run manually to reproduce:\n' >&2
  printf '\n' >&2
  printf '  CLAUDE_CODE_REMOTE=true ./.claude/hooks/session-start.sh\n' >&2
  printf '========================================================================\n' >&2
  exit 1
}

on_error() {
  local exit_code=$? line=$1
  die "Unhandled failure at ${BASH_SOURCE[0]}:${line} (exit ${exit_code}).
Command: ${BASH_COMMAND}"
}
trap 'on_error $LINENO' ERR

# --- Guards -------------------------------------------------------------
# CI provisions its own PostgreSQL service and its own environment. Running
# this there would fight the workflow rather than help it.
if [ -n "${CI:-}" ] || [ -n "${GITHUB_ACTIONS:-}" ]; then
  info "CI detected — nothing to do."
  exit 0
fi

# Only the web container is ours to set up. A developer's own machine has its
# own PostgreSQL, its own ports and its own .env.local, and this script has no
# business reaching into any of them. Set BK_SESSION_HOOK_FORCE=1 to opt in.
if [ "${CLAUDE_CODE_REMOTE:-}" != "true" ] && [ "${BK_SESSION_HOOK_FORCE:-}" != "1" ]; then
  info "Not a Claude Code on the web session — skipping."
  info "Run with BK_SESSION_HOOK_FORCE=1 to force it locally."
  exit 0
fi

cd "$PROJECT_DIR"

# --- 1. PostgreSQL ------------------------------------------------------

postgres_is_up() {
  pg_isready --host="$DB_HOST" --port="$DB_PORT" --quiet 2>/dev/null
}

start_postgres() {
  step "Starting PostgreSQL ${PG_VERSION}"

  if postgres_is_up; then
    info "Already accepting connections on ${DB_HOST}:${DB_PORT} — leaving it alone."
    return 0
  fi

  [ -d "$PG_BIN" ] || die "PostgreSQL ${PG_VERSION} is not installed at ${PG_BIN}.
This hook expects the pre-installed server in the Claude Code web image.
On a machine without it, start your own PostgreSQL 15+ on ${DB_HOST}:${DB_PORT}
(\`docker compose up -d\` does this) before opening a session."

  command -v pg_ctlcluster >/dev/null 2>&1 \
    || die "pg_ctlcluster is missing, so the Debian cluster tools are not available.
Cannot start PostgreSQL ${PG_VERSION} automatically."

  # `pg_createcluster` initialises the data directory. The image ships a
  # cluster already, so this is a fallback rather than the normal path.
  if ! pg_lsclusters --no-header 2>/dev/null | awk '{print $1, $2}' \
    | grep -qx "${PG_VERSION} ${PG_CLUSTER}"; then
    info "No ${PG_VERSION}/${PG_CLUSTER} cluster — creating it."
    pg_createcluster --port="$DB_PORT" "$PG_VERSION" "$PG_CLUSTER" >&2
  fi

  info "Starting cluster ${PG_VERSION}/${PG_CLUSTER}."
  # `start` on a running cluster exits non-zero, which the ERR trap would turn
  # into a failure; we already know it is down.
  pg_ctlcluster "$PG_VERSION" "$PG_CLUSTER" start >&2

  # pg_ctlcluster returns before the server finishes recovery.
  local waited=0
  while ! postgres_is_up; do
    [ "$waited" -lt 30 ] || die "PostgreSQL did not accept connections within 30s.
Cluster log: /var/log/postgresql/postgresql-${PG_VERSION}-${PG_CLUSTER}.log"
    sleep 1
    waited=$((waited + 1))
  done

  info "Accepting connections on ${DB_HOST}:${DB_PORT}."
}

# --- 2. Role and database ----------------------------------------------

# psql as a superuser over the local socket. As root that means becoming the
# `postgres` OS user, which peer authentication maps to the superuser.
psql_super() {
  if [ "$(id -u)" -eq 0 ]; then
    runuser -u postgres -- psql --no-psqlrc --port="$DB_PORT" "$@"
  else
    psql --no-psqlrc --port="$DB_PORT" --username=postgres --dbname=postgres "$@"
  fi
}

app_can_connect() {
  PGPASSWORD="$DB_PASSWORD" psql --no-psqlrc \
    --host="$DB_HOST" --port="$DB_PORT" \
    --username="$DB_ROLE" --dbname="$DB_NAME" \
    --quiet --tuples-only --command='SELECT 1' >/dev/null 2>&1
}

provision_database() {
  step "Provisioning role '${DB_ROLE}' and database '${DB_NAME}'"

  if app_can_connect; then
    info "Role and database already usable — nothing to create."
    return 0
  fi

  command -v runuser >/dev/null 2>&1 || [ "$(id -u)" -ne 0 ] \
    || die "runuser is not available, so this script cannot reach PostgreSQL as a superuser."

  psql_super --quiet --command="SELECT 1" >/dev/null 2>&1 \
    || die "Cannot connect to PostgreSQL as a superuser on port ${DB_PORT}.
A PostgreSQL is running there, but this script has no administrative access to
it, so it will not guess. Create the role and database by hand:

  CREATE ROLE ${DB_ROLE} LOGIN PASSWORD '${DB_PASSWORD}';
  CREATE DATABASE ${DB_NAME} OWNER ${DB_ROLE};"

  # CREATE ROLE has no IF NOT EXISTS. An existing role is left untouched
  # rather than having its password reset underneath whoever else uses it.
  if [ "$(psql_super --tuples-only --no-align \
    --command="SELECT 1 FROM pg_roles WHERE rolname = '${DB_ROLE}'")" != "1" ]; then
    info "Creating role '${DB_ROLE}'."
    psql_super --quiet --command="CREATE ROLE ${DB_ROLE} LOGIN PASSWORD '${DB_PASSWORD}'" >&2
  else
    info "Role '${DB_ROLE}' already exists."
  fi

  if [ "$(psql_super --tuples-only --no-align \
    --command="SELECT 1 FROM pg_database WHERE datname = '${DB_NAME}'")" != "1" ]; then
    info "Creating database '${DB_NAME}'."
    psql_super --quiet --command="CREATE DATABASE ${DB_NAME} OWNER ${DB_ROLE}" >&2
  else
    info "Database '${DB_NAME}' already exists."
  fi

  app_can_connect || die "Created the role and database, but '${DB_ROLE}' still cannot connect to
'${DB_NAME}' on ${DB_HOST}:${DB_PORT}.

The most likely cause is a pre-existing role of the same name with a different
password, which this script will not overwrite. Fix it with:

  ALTER ROLE ${DB_ROLE} WITH LOGIN PASSWORD '${DB_PASSWORD}';"

  info "Role and database ready."
}

# --- 3. .env.local ------------------------------------------------------

ensure_env_local() {
  step "Checking .env.local"

  if [ -f .env.local ]; then
    info ".env.local exists — left as-is."
    return 0
  fi

  [ -f .env.example ] || die ".env.example is missing, so .env.local cannot be created."

  cp .env.example .env.local
  info "Copied .env.example to .env.local."
}

# --- 4. Dependencies ----------------------------------------------------

install_dependencies() {
  step "Installing dependencies"

  command -v pnpm >/dev/null 2>&1 \
    || die "pnpm is not on PATH. This project pins pnpm via packageManager in package.json;
enable it with \`corepack enable\`."

  # Not --frozen-lockfile: the container image is cached after this hook runs,
  # so a warm install is the common case and should stay cheap.
  pnpm install >&2
  info "Dependencies installed."
}

# --- 5. Migrations ------------------------------------------------------

run_migrations() {
  step "Applying migrations"
  pnpm db:migrate >&2
  info "Migrations applied."
}

# --- 6. Plugins and third-party skills ----------------------------------
#
# A cloud session gets a fresh container, so anything installed by hand is
# gone the next time one starts. These are reinstalled here instead.
#
# DELIBERATELY NON-FATAL. The database work above is what this hook exists
# for; a GitHub outage or a renamed repository must not cost you a session
# that would otherwise be fine. Every failure here warns and moves on.

readonly PLUGIN_MARKETPLACES=(
  "obra/superpowers"
  "headroomlabs-ai/headroom"
  "nextlevelbuilder/ui-ux-pro-max-skill"
  "hex/claude-marketplace"
  "rebelytics/one-skill-to-rule-them-all"
  "open-gsd/gsd-core"
  "leonxlnx/taste-skill"
  "pbakaus/impeccable"
  "DietrichGebert/ponytail"
  "addyosmani/agent-skills"
  "ruvnet/ruflo"
  "thedotmack/claude-mem"
  "Egonex-AI/Understand-Anything"
  "affaan-m/ecc"
)

# claude-council is deliberately absent: it needs API keys for five external
# providers and does nothing without them.
readonly PLUGINS=(
  "superpowers@superpowers-dev"
  "ui-ux-pro-max@ui-ux-pro-max-skill"
  "headroom@headroom-marketplace"
  "claude-guard@hex-plugins"
  "claude-taskmaster@hex-plugins"
  "claude-release@hex-plugins"
  "task-observer@one-skill-to-rule-them-all"
  "gsd-core@gsd-core"
  "taste-skill@taste-skill"
  "impeccable@impeccable"
  "ponytail@ponytail"
  "agent-skills@addy-agent-skills"
  "ruflo-core@ruflo"
  "claude-mem@thedotmack"
  "understand-anything@understand-anything"
  "ecc@ecc"
)

# Plain skill repositories — no marketplace manifest, so `plugin install`
# cannot reach them. Format: "<repo> <path within repo> <installed name>".
readonly SKILL_REPOS=(
  "Leonxlnx/unlazy . unlazy"
  "vercel-labs/skills skills/find-skills find-skills"
  "Farenhytee/database-sentinel . database-sentinel"
  "amaynez/bulletproof-business-plan skills/bullet-proof-business-plan bullet-proof-business-plan"
  "bevibing/tutor-skills skills/tutor-setup tutor-setup"
  "bevibing/tutor-skills skills/tutor tutor"
  "vercel-labs/agent-skills skills/react-best-practices vercel-react-best-practices"
  "vercel-labs/agent-skills skills/composition-patterns vercel-composition-patterns"
  "vercel-labs/agent-skills skills/react-view-transitions vercel-react-view-transitions"
)

# Repos that ship many skills under one folder rather than one skill per repo.
# Cloned once; every immediate subdirectory of SUBDIR that has a SKILL.md is
# installed under its own name. Format: "<repo> <folder holding the skills>".
readonly SKILL_COLLECTIONS=(
  "emilkowalski/skills skills"
)

# Picked skills from repos that hold many. One clone per repo; only the listed
# skills are installed (a whole plugin repo would add hundreds of unrelated
# ones). Format: "<repo> <path>=<installed name> <path>=<installed name> ...".
readonly SKILL_PICKS=(
  "anthropics/skills skills/mcp-builder=mcp-builder skills/webapp-testing=webapp-testing skills/frontend-design=frontend-design skills/web-artifacts-builder=web-artifacts-builder skills/canvas-design=canvas-design skills/algorithmic-art=algorithmic-art skills/slack-gif-creator=slack-gif-creator skills/internal-comms=internal-comms skills/docx=docx skills/xlsx=xlsx skills/skill-creator=skill-creator"
  "coreyhaines31/marketingskills skills/seo-audit=seo-audit skills/programmatic-seo=programmatic-seo skills/ai-seo=ai-seo skills/cro=cro skills/ad-creative=ad-creative skills/marketing-psychology=marketing-psychology skills/social=social skills/copywriting=copywriting skills/content-strategy=content-strategy skills/video=video skills/emails=emails skills/pricing=pricing skills/launch=launch"
  "anthropics/financial-services-plugins plugins/vertical-plugins/financial-analysis/skills/dcf-model=dcf-model plugins/vertical-plugins/financial-analysis/skills/3-statement-model=3-statement-model plugins/vertical-plugins/financial-analysis/skills/lbo-model=lbo-model plugins/vertical-plugins/financial-analysis/skills/comps-analysis=comps-analysis"
  "anthropics/knowledge-work-plugins operations/skills/process-doc=process-doc operations/skills/runbook=runbook engineering/skills/incident-response=incident-response legal/skills/review-contract=review-contract legal/skills/triage-nda=triage-nda legal/skills/legal-risk-assessment=legal-risk-assessment legal/skills/compliance-check=compliance-check data/skills/sql-queries=sql-queries"
)

readonly SKILLS_DIR="${HOME}/.claude/skills"

install_plugins() {
  step "Installing plugins and third-party skills"

  if ! command -v claude >/dev/null 2>&1; then
    warn "The claude CLI is not on PATH — skipping plugins."
    return 0
  fi

  # The ERR trap would turn any failure below into a dead session. Off for
  # this block only; restored on the way out.
  trap - ERR

  local m p
  for m in "${PLUGIN_MARKETPLACES[@]}"; do
    if timeout 180 claude plugin marketplace add "$m" >/dev/null 2>&1; then
      info "marketplace: $m"
    else
      # Already present is the common case and is not a problem.
      info "marketplace: $m (already added, or unreachable)"
    fi
  done

  for p in "${PLUGINS[@]}"; do
    if timeout 300 claude plugin install "$p" >/dev/null 2>&1; then
      info "plugin: $p"
    else
      warn "plugin: $p FAILED — continuing without it."
    fi
  done

  mkdir -p "$SKILLS_DIR"

  # A skill folder must never carry the .git of the repo it was cut from
  # (submodule confusion inside this project's own git), nor the repo's own
  # tests/research directories, which are dead weight once the skill is
  # standing alone. ${1:?}/${2:?} keeps an unset argument from ever silently
  # becoming "/" or "/*" here.
  strip_extras() {
    rm -rf "${1:?}/${2:?}/.git" "${1:?}/${2:?}/tests" "${1:?}/${2:?}/research"
  }

  local entry repo subpath name tmp
  for entry in "${SKILL_REPOS[@]}"; do
    read -r repo subpath name <<<"$entry"

    if [ -d "${SKILLS_DIR}/${name}" ]; then
      info "skill: $name (already installed)"
      continue
    fi

    tmp="$(mktemp -d)"
    if timeout 180 git clone --depth 1 --quiet "https://github.com/${repo}" "$tmp" 2>/dev/null \
      && [ -f "${tmp}/${subpath}/SKILL.md" ]; then
      cp -r "${tmp}/${subpath}" "${SKILLS_DIR}/${name}"
      strip_extras "$SKILLS_DIR" "$name"
      info "skill: $name"
    else
      warn "skill: $name FAILED — continuing without it."
    fi
    rm -rf "$tmp"
  done

  # Collections: one clone, every SKILL.md-bearing subdirectory of $subdir
  # becomes its own installed skill. Saves N-1 redundant clones of the same
  # repo versus giving each of its skills its own SKILL_REPOS entry.
  local coll_entry coll_repo coll_subdir coll_tmp skill_dir skill_name
  for coll_entry in "${SKILL_COLLECTIONS[@]}"; do
    read -r coll_repo coll_subdir <<<"$coll_entry"

    coll_tmp="$(mktemp -d)"
    if ! timeout 180 git clone --depth 1 --quiet "https://github.com/${coll_repo}" "$coll_tmp" 2>/dev/null; then
      warn "skill collection: $coll_repo FAILED to clone — continuing without it."
      rm -rf "$coll_tmp"
      continue
    fi

    if [ ! -d "${coll_tmp}/${coll_subdir}" ]; then
      warn "skill collection: $coll_repo has no ${coll_subdir} — continuing without it."
      rm -rf "$coll_tmp"
      continue
    fi

    for skill_dir in "${coll_tmp}/${coll_subdir}"/*/; do
      [ -f "${skill_dir}SKILL.md" ] || continue
      skill_name="$(basename "$skill_dir")"
      if [ -d "${SKILLS_DIR}/${skill_name}" ]; then
        info "skill: $skill_name (already installed)"
        continue
      fi
      cp -r "$skill_dir" "${SKILLS_DIR}/${skill_name}"
      strip_extras "$SKILLS_DIR" "$skill_name"
      info "skill: $skill_name (from $coll_repo)"
    done
    rm -rf "$coll_tmp"
  done

  local pick_entry pick_repo pick_tmp pick pick_path pick_name
  for pick_entry in "${SKILL_PICKS[@]}"; do
    read -r pick_repo pick_rest <<<"$pick_entry"
    pick_tmp="$(mktemp -d)"
    if ! timeout 240 git clone --depth 1 --quiet "https://github.com/${pick_repo}" "$pick_tmp" 2>/dev/null; then
      warn "skill picks: $pick_repo FAILED to clone — continuing without them."
      rm -rf "$pick_tmp"
      continue
    fi
    for pick in $pick_rest; do
      pick_path="${pick%%=*}"
      pick_name="${pick##*=}"
      if [ -d "${SKILLS_DIR}/${pick_name}" ]; then
        info "skill: $pick_name (already installed)"
      elif [ -f "${pick_tmp}/${pick_path}/SKILL.md" ]; then
        cp -r "${pick_tmp}/${pick_path}" "${SKILLS_DIR}/${pick_name}"
        strip_extras "$SKILLS_DIR" "$pick_name"
        info "skill: $pick_name (from $pick_repo)"
      else
        warn "skill: $pick_name not found in $pick_repo — continuing without it."
      fi
    done
    rm -rf "$pick_tmp"
  done

  trap 'on_error $LINENO' ERR
  info "Plugins take effect in the NEXT session; skills are available immediately."
}

# --- Run ----------------------------------------------------------------

start_postgres
provision_database
ensure_env_local
install_dependencies
run_migrations
install_plugins

step "Ready. \`pnpm test:integration\` will now run against ${DB_HOST}:${DB_PORT}/${DB_NAME}."
