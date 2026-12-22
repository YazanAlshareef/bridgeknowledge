# AI Agent Command Center

A local dashboard for the AI agent ecosystem around this project. Code: `tools/command-center/`. Decision: D-0084.

## 1. Environment audit (2026-12-22)

What a web app can and cannot read, checked from a Claude Code session in this repository.

| Thing                                                        | Where it lives                                                        | Readable by an app?                                                                                           |
| ------------------------------------------------------------ | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Agent definitions (12)                                       | `.claude/agents/*.md` (front matter: name, description, tools, model) | Yes, files                                                                                                    |
| Skills (15)                                                  | `.claude/skills/*/SKILL.md`                                           | Yes, files. No category field, so categories are inferred                                                     |
| Hooks, plugin sources                                        | `.claude/settings.json`                                               | Yes, files                                                                                                    |
| MCP servers (3 declared)                                     | `.mcp.json`                                                           | Yes, names and hosts only (env, headers, args are never read)                                                 |
| Commits and branches                                         | git                                                                   | Yes, real activity                                                                                            |
| The site's own AI agents (support agent, runtime, approvals) | `/admin/agents`, `src/server/services/ai-agent-*`                     | Yes, but they are the school-marketplace product's agents, behind admin auth and Postgres. Not this ecosystem |
| Claude threads, sessions, scheduled triggers                 | Claude's cloud (tools inside a session)                               | **No.** No HTTP API is available to this app. Only a Claude session can read them                             |
| Connected apps (Gmail, Drive, Calendar and so on)            | Claude connectors                                                     | **No**, same reason                                                                                           |
| Token use and cost                                           | none found                                                            | **No source**                                                                                                 |
| Workflow runs                                                | none found                                                            | **No source**                                                                                                 |

## 2. Architecture

- Standalone Next.js app (App Router, route handlers), its own `package.json`, excluded from the site's lint, typecheck,
  format and build. Runs on `127.0.0.1:3100`, no sign-in, so it is not to be exposed to a network.
- **Adapters** (`src/server/adapters/`) each read one source and return typed records tagged with their provenance. A
  missing source is reported as "not connected", never filled in.
  `repo-agents`, `repo-skills`, `git-activity`, `integrations`: real today. `snapshot`: reads `data/snapshots/*.json`
  written by a Claude session (schema `snapshotSchema` in `src/lib/types.ts`, validated, invalid files shown on Logs).
- `src/server/registry.ts` combines the adapters. Pages are server components; Live Activity polls `/api/activity` every 15 s.
- Tasks are the only thing the app writes (`data/local/tasks.json`, atomic write). There is **no executor**, so a task
  stays `pending` and its history says so. Allowed changes: cancel a pending task, retry a failed or cancelled one.
- Secrets: `src/lib/redact.ts` scrubs credential patterns from git and snapshot text. MCP env, headers and args are not read.

## 3. What is built (milestone 1)

Overview, Agents (+ detail), Skills & Tools (+ agent to tool diagram), Tasks, Live Activity (filters, polling),
Logs & Errors (connection health, rejected snapshots, error events), Integrations, Settings (read-only), command palette
(Ctrl/Cmd+K), dark and light themes. Workflows and Projects are labelled gaps, not mock-ups.

Not offered because nothing could honour them: activate or deactivate an agent, pause or stop a run, edit instructions
from the UI, workflow builder, cost and success-rate figures.

## 4. Missing integrations and next steps

1. **Session exporter**: a Claude session writes a snapshot (threads, connected apps, events). Extend `snapshotSchema`
   with runs, workflows and usage. This is what makes Agents show status, history and success rate.
2. **Executor**: a worker that picks up `pending` tasks (a scheduled Claude session) and writes status back.
3. Projects: add a `project` field to tasks and group by it.
4. Authentication before any non-local hosting; per-agent permissions view from `settings.json`.
5. Skill to agent links: only if agent files start declaring skills.
6. The "agent ecosystem" thread's inventory (`/mnt/project-files`, when it lands) should be loaded through the snapshot adapter.

## 5. Run it

```bash
cd tools/command-center
pnpm install --ignore-workspace
pnpm dev        # http://127.0.0.1:3100
pnpm test && pnpm typecheck && pnpm build
```

`COMMAND_CENTER_REPO_ROOT` and `COMMAND_CENTER_DATA_DIR` override where it reads.
