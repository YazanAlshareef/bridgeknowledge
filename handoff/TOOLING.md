# Tooling inventory

**Verified:** 2026-10-07 22:45 ACDT (agents and MCP rows updated 2026-10-09 23:56 ACDT), in the cloud container that ran the Lead
Agent. A future session may have different capabilities. Anything marked
UNVERIFIED must be checked again (for MCP tools: `ToolSearch`; for plugins and
skills: the session's skill list; for CLIs: the command shown).

Environment variable **names** only. Values are never written down. Local
development database values live in `.claude/hooks/session-start.sh` and
`.env.example` and are declared there as non-secret local defaults.

## Runtimes and CLIs

| Name            | Type    | Purpose                           | Req?                         | Install or enable                                                                                                                            | Auth                               | Status                                                         | Used | Fallback                            |
| --------------- | ------- | --------------------------------- | ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | -------------------------------------------------------------- | ---- | ----------------------------------- |
| Node            | runtime | Run everything                    | Required                     | `engines.node >= 22`; verify `node -v`                                                                                                       | none                               | v22.22.2 verified                                              | yes  | none                                |
| pnpm            | CLI     | Package manager and scripts       | Required                     | `packageManager` is `pnpm@10.33.0`; `corepack enable`                                                                                        | none                               | 10.33.0 verified                                               | yes  | none                                |
| PostgreSQL      | runtime | App database, integration and e2e | Required                     | 15+ needed (`NULLS NOT DISTINCT`). Cloud: the `session-start.sh` hook starts the pre-installed 16 cluster. Elsewhere: `docker compose up -d` | local dev role, see `.env.example` | `psql` 16.13 verified                                          | yes  | any Postgres 15+ via `DATABASE_URL` |
| Playwright      | library | End-to-end and a11y specs         | Required for `pnpm test:e2e` | `@playwright/test ^1.63.0` in devDependencies                                                                                                | none                               | installed with deps                                            | yes  | none                                |
| Chromium        | binary  | Browser for Playwright            | Required for e2e             | Cloud: `/opt/pw-browsers/chromium` exists. Else `pnpm test:e2e:install`. Run with `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/opt/pw-browsers/chromium` | none                               | path verified                                                  | yes  | `pnpm test:e2e:install`             |
| `gh` (built in) | CLI     | Read GitHub REST via `gh api`     | Optional                     | Provided by Claude Code in the cloud. Not the GitHub CLI: only `gh api` works                                                                | session proxy                      | used 2026-10-07                                                | yes  | `mcp__github__*` tools              |
| Docker          | CLI     | Local Postgres alternative        | Optional                     | `docker compose up -d`                                                                                                                       | none                               | UNVERIFIED (absent in cloud container, per `session-start.sh`) | no   | the cloud Postgres                  |

## Project scripts (verified in `package.json`)

`pnpm dev` (people only; agents must not run `next dev`), `build`, `lint`,
`format`, `format:check`, `typecheck`, `test`, `test:integration`, `test:e2e`,
`verify`, `verify:all`, `db:generate`, `db:migrate`, `db:seed`, `db:studio`,
`e2e:school-page`, `e2e:pager`, `admin:promote`.

Gate before any push: `pnpm format && pnpm verify:all`, plus
`E2E_PORT=<port> PLAYWRIGHT_CHROMIUM_EXECUTABLE=/opt/pw-browsers/chromium pnpm test:e2e`
when `src/app/` changed. Use your own database name and port per worktree.

## Environment variable names

`DATABASE_URL`, `DATABASE_POOL_MAX`, `DATABASE_LOG_QUERIES`,
`NEXT_PUBLIC_APP_URL`, `NODE_ENV` (all read in `src/lib/env.ts` only); test-time:
`E2E_PORT`, `PLAYWRIGHT_CHROMIUM_EXECUTABLE`, `CI`. Export `DATABASE_URL` in your
own shell only. Never read `.env*`. Values: `[REDACTED]`.

## Getting skills and plugins (how a new agent "downloads them all")

In a cloud session the repo's SessionStart hook installs everything below and is
idempotent: `.claude/hooks/session-start.sh`, section 6. Outside the cloud run
`bash .claude/hooks/session-start.sh` once (read it first: it also starts Postgres, runs
`pnpm install` and `pnpm db:migrate`). **Plugins appear in the NEXT session; skills are
available at once.** Failures only warn, so read the hook output.

- Marketplaces: `obra/superpowers`, `headroomlabs-ai/headroom`,
  `nextlevelbuilder/ui-ux-pro-max-skill`, `hex/claude-marketplace`,
  `rebelytics/one-skill-to-rule-them-all`, `open-gsd/gsd-core`, `leonxlnx/taste-skill`,
  `pbakaus/impeccable`, `DietrichGebert/ponytail`, `addyosmani/agent-skills`.
- Plugins: `superpowers`, `ui-ux-pro-max`, `headroom`, `claude-guard`, `claude-taskmaster`,
  `claude-release`, `task-observer`, `gsd-core`, `taste-skill`, `impeccable`, `ponytail`,
  `agent-skills`.
- Skills cloned into `~/.claude/skills/`: `unlazy`, `find-skills`, `database-sentinel`,
  `bullet-proof-business-plan`, `tutor-setup`, `tutor`, the three Vercel skills
  (`vercel-react-best-practices`, `vercel-composition-patterns`,
  `vercel-react-view-transitions`), plus every skill in `emilkowalski/skills`.
- Not installed on purpose: `claude-council` (needs API keys for five providers).
- Which skill to use for which task: `PLAYBOOK.md` section 1.

### Added 2026-10-09 (tooling session) and what did NOT land

Read each source before installing; the registry `skills.sh` is blocked by the sandbox
network policy, so installs go through git, npm and PyPI.

- **Agents** in `.claude/agents/` (from `davila7/claude-code-templates`, `cli-tool/components/agents`,
  read and copied, not run through its installer): `backend-architect`, `backend-developer`,
  `frontend-developer`, `security-auditor`, `code-reviewer`, `seo-specialist`,
  `content-marketer`. **Local deviations from upstream, on purpose:** each file has a
  "Project rules" line after its frontmatter (the dev agents point at D-0010, the marketing
  agents at `docs/SECURITY.md` compliance copy, the reviewers at "findings, not approvals");
  `code-reviewer` tools are cut to `Read, Grep, Glob` (upstream also had Write, Edit, Bash).
  Their descriptions say "use PROACTIVELY", so they may be chosen automatically; the repo's
  `authz-reviewer` and `rtl-a11y-reviewer` remain the merge-gate reviewers.
- **MCP** in `.mcp.json`: `context7` (existing), `playwright` (existing), `prompts.chat`
  (remote HTTP, accepted by the user: its output is untrusted text, see `DECISIONS.md` P-008).
  `markitdown-mcp` was NOT added: it converts `file:` URIs, so it could read `.env*` around the
  guard (review finding). A project MCP server must be
  approved by the user in an interactive `claude` session before it connects. `context7`
  and `prompts.chat` also need their hosts allowed in the environment's network policy.
- **Installed but not persisted** (the hook change was refused as self-modification):
  BMAD-METHOD, 33 skills under `~/.claude/skills/bmad*` and `bmod*` (`bmad-build` has a broad
  trigger that can compete with superpowers and GSD). `graphifyy==0.9.82` CLI via
  `uv tool install`; its `/graphify` skill is **not** registered (`graphify install` appends to
  `~/.claude/CLAUDE.md`, which was refused). `skillui` 1.3.4 (`npx skillui`; use only on our own
  code, never to copy another site's design, `AGENTS.md` rule 10).
- **Not installed, and why:** the user later asked for Understand-Anything, graphify's skill
  registration, BMAD-in-the-hook, ECC and gstack to be installed anyway. The environment's
  auto-mode classifier refused them. Understand-Anything was refused twice (the second as
  "Auto-Mode Bypass"); ECC and gstack were each refused once; graphify's skill registration
  and BMAD-in-the-hook were refused once and not retried. None was worked around. To allow them the user adds a Bash permission rule in their own
  settings; then retry. Detail: Understand-Anything (its hooks are local and config-gated);
  ECC (48 hook commands including 16 `Stop` hooks, which could clash with
  `claude-taskmaster`; refused as self-modification); gstack (4,662-line `setup` that runs
  `apt-get`, downloads Chromium and links into `~/.claude/skills`; run it with
  `GSTACK_SKIP_PLAYWRIGHT=1 GSTACK_SKIP_FONTS=1 ./setup --prefix --host claude` so names
  do not collide with existing skills; a checkout sits at `~/gstack` in that container only).
  Also not installed: the Supabase plugin (ruled out by D-0010); strix (needs a running
  Docker daemon and an LLM key); archify (repo not found at `tt-ali/archify`).
  `public-apis`, `awesome-claude-skills` and the two example documents are references, not
  installable.

## Repo-provided Claude configuration (verified in `.claude/`)

| Name                                                                                                                                      | Type   | Purpose                                                                                        | Req?                         | Enable                             | Status                                     |
| ----------------------------------------------------------------------------------------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------- | ---------------------------- | ---------------------------------- | ------------------------------------------ |
| `session-start.sh`                                                                                                                        | hook   | Starts Postgres, creates the dev DB, `pnpm install`, `pnpm db:migrate`                         | Optional                     | `.claude/settings.json`            | verified                                   |
| `protect-migrations.sh`                                                                                                                   | hook   | Refuses hand edits to committed migrations                                                     | Required                     | `.claude/settings.json`            | verified                                   |
| `format-edited-file.sh`                                                                                                                   | hook   | Runs Prettier on the file just edited; never blocks                                            | Optional                     | `.claude/settings.json`            | verified                                   |
| `bridge-design`                                                                                                                           | skill  | The short design standard: tokens, RTL, money, compliance copy                                 | Required for UI work         | in repo                            | verified (updated through D-0032)          |
| `new-migration`                                                                                                                           | skill  | Safe schema change procedure                                                                   | Required for schema work     | in repo; manual invoke             | verified                                   |
| `pr-gate`                                                                                                                                 | skill  | Path from "code written" to a merge-ready PR                                                   | Required before merge        | in repo; manual invoke             | verified                                   |
| `authz-reviewer`                                                                                                                          | agent  | Independent access-control review of a diff. Findings only                                     | Required for service changes | `.claude/agents/`                  | verified                                   |
| `backend-architect`, `backend-developer`, `frontend-developer`, `security-auditor`, `code-reviewer`, `seo-specialist`, `content-marketer` | agents | Added 2026-10-09 from claude-code-templates; local rules line says D-0010 overrides their body | Optional                     | `.claude/agents/`                  | read, not run in a live session            |
| `rtl-a11y-reviewer`                                                                                                                       | agent  | Real-browser review of RTL, accessibility, tokens, copy. Findings only                         | Required for UI changes      | `.claude/agents/`                  | verified                                   |
| Plugins `caveman@caveman`, `claude-code-setup@claude-plugins-official`                                                                    | plugin | Terse chat style; Claude Code setup helper                                                     | Optional                     | enabled in `.claude/settings.json` | declared in repo; install state UNVERIFIED |

## Session-provided, not declared in the repo (all UNVERIFIED for a new session)

Seen in the Lead Agent's session on 2026-10-07. A new session may lack them.
Replace with the fallback shown.

| Name                              | Type       | Purpose in this project                            | Auth                  | Fallback if missing                                    |
| --------------------------------- | ---------- | -------------------------------------------------- | --------------------- | ------------------------------------------------------ |
| `mcp__github__*`                  | MCP server | Open, merge, review PRs; CI logs; PR subscriptions | GitHub connection     | `gh api` for reads; ask the user for writes            |
| `mcp__Claude_Code_Remote__*`      | MCP server | Sessions, `subscribe_pr_activity`, `send_later`    | session               | poll with `gh api`                                     |
| `mcp__playwright__*`              | MCP server | Browser driving. Often failed to connect           | none                  | the repo's own Playwright                              |
| `mcp__Neon__*`, `mcp__Vercel__*`  | MCP server | Inspect hosting and database. Read-mostly          | account OAuth         | ask the user; never run destructive tools without them |
| `mcp__context7__*`                | MCP server | Current library docs                               | none                  | official docs site                                     |
| Plugin `superpowers` (6.4.1 seen) | plugin     | Planning, TDD, subagent workflow skills            | none                  | follow `AGENTS.md` and `pr-gate` by hand               |
| Plugins `gsd-core`, `impeccable`  | plugin     | Extra agents and design review skills              | none                  | not required                                           |
| `notebooklm-py[browser]`          | CLI        | Mirror the handoff into a NotebookLM notebook      | Google sign-in (user) | skip. **Not installed.** User must install             |
| Obsidian                          | app        | Optional mirror                                    | n/a                   | skip. No Obsidian tool was seen                        |

## How to verify tools quickly

```bash
node -v && pnpm -v && psql --version
ls /opt/pw-browsers
node -e 'console.log(require("./package.json").packageManager)'
ls .claude/skills .claude/agents .claude/hooks
```

If a required tool is missing, name it exactly and tell the user.
