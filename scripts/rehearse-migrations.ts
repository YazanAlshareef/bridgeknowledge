/**
 * `pnpm db:rehearse` — apply the unapplied migrations to a COPY of the
 * production database (a Neon branch) and check the result, so nothing is
 * tried for the first time on the real one. docs/MIGRATION_REHEARSAL.md.
 *
 * It never touches any database but REHEARSAL_DATABASE_URL, refuses the real
 * one (scripts/rehearsal-guard.ts), prints the migration journal and row counts
 * before and after, and never prints the connection string.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

import {
  type JournalEntry,
  maskHost,
  planJournal,
  rehearsalProblem,
  scrub,
} from "./rehearsal-guard";

/** The triggers migrations 0017-0023 add; each is a rule the database itself enforces. */
const EXPECTED_TRIGGERS = [
  "price_change_events_no_update",
  "care_task_events_no_update",
  "marketing_draft_events_no_update",
  "marketing_drafts_freeze_copy",
  "admin_audit_events_no_update",
  "admin_audit_events_no_remove_row",
  "admin_audit_events_no_remove_all",
  "users_role_change_revokes_sessions",
  "ai_agents_parent_placement",
  "ai_agent_tasks_tree_guard",
  "ai_agent_decisions_append_only",
  "ai_agent_contacts_guard",
  "ai_agent_code_changes_guard",
];

/** Tables the migrations create; each must exist afterwards. */
const EXPECTED_NEW_TABLES = [
  "ai_agent_jobs",
  "price_change_proposals",
  "care_tasks",
  "marketing_drafts",
  "admin_credentials",
  "admin_audit_events",
  "ai_agent_tasks",
];

const line = (text = "") => console.warn(text);

async function tableCounts(client: postgres.Sql): Promise<Map<string, number>> {
  const tables = await client<{ table_name: string }[]>`
    select table_name from information_schema.tables
    where table_schema = 'public' and table_type = 'BASE TABLE'
    order by table_name`;
  const counts = new Map<string, number>();
  for (const { table_name } of tables) {
    const [row] = await client.unsafe<{ n: number }[]>(
      `select count(*)::int as n from "${table_name.replace(/"/g, '""')}"`,
    );
    counts.set(table_name, Number(row?.n ?? 0));
  }
  return counts;
}

async function recordedStamps(client: postgres.Sql): Promise<number[]> {
  const [table] = await client<{ name: string | null }[]>`
    select to_regclass('drizzle.__drizzle_migrations')::text as name`;
  if (!table?.name) return [];
  const rows = await client<{ created_at: string }[]>`
    select created_at from drizzle.__drizzle_migrations order by id`;
  return rows.map((row) => Number(row.created_at));
}

function printJournal(
  title: string,
  repository: JournalEntry[],
  stamps: number[],
) {
  line(title);
  repository.forEach((entry, i) => {
    const applied = i < stamps.length && stamps[i] === entry.when;
    line(
      `  ${applied ? "applied " : "pending "} ${entry.tag}  (${new Date(entry.when).toISOString()})`,
    );
  });
}

async function main(): Promise<number> {
  const rawUrl = process.env.REHEARSAL_DATABASE_URL;
  const problem = rehearsalProblem(process.env);
  if (problem) {
    console.error(`[rehearse] ${problem}`);
    return 2;
  }
  const host = new URL(rawUrl!).hostname;
  line(
    `[rehearse] Database: ${maskHost(host)}  (compare with the branch in Neon; the address itself is never printed)`,
  );

  const journal = JSON.parse(
    readFileSync(
      path.join(process.cwd(), "drizzle/meta/_journal.json"),
      "utf8",
    ),
  ) as { entries: JournalEntry[] };
  const repository = journal.entries;

  const client = postgres(rawUrl!, { max: 1, onnotice: () => {} });
  let failures = 0;
  const check = (name: string, ok: boolean, detail = "") => {
    line(`  ${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
    if (!ok) failures++;
  };
  try {
    const before = await recordedStamps(client);
    const planned = planJournal(repository, before);
    if ("problem" in planned) {
      console.error(`[rehearse] ${planned.problem}`);
      return 2;
    }
    const { plan } = planned;
    printJournal("\n[rehearse] Migration journal BEFORE", repository, before);
    if (!plan.pending[0]!.startsWith("0017")) {
      console.error(
        `[rehearse] The first migration to apply is ${plan.pending[0]}, not 0017. This rehearsal is for the 0017-0023 step; stop and ask.`,
      );
      return 2;
    }
    line(`\n[rehearse] Will apply: ${plan.pending.join(", ")}`);
    const countsBefore = await tableCounts(client);

    // One transaction for all of them (drizzle's migrator): a failure leaves nothing behind.
    const database = drizzle(client);
    await migrate(database, {
      migrationsFolder: path.join(process.cwd(), "drizzle"),
    });

    const after = await recordedStamps(client);
    printJournal("\n[rehearse] Migration journal AFTER", repository, after);
    const countsAfter = await tableCounts(client);

    line("\n[rehearse] Row counts (before -> after)");
    const names = [
      ...new Set([...countsBefore.keys(), ...countsAfter.keys()]),
    ].sort();
    for (const name of names) {
      const b = countsBefore.get(name);
      const a = countsAfter.get(name);
      line(
        `  ${name.padEnd(36)} ${b === undefined ? "(new)" : String(b).padStart(6)} -> ${String(a ?? "gone").padStart(6)}`,
      );
    }

    line("\n[rehearse] Smoke checks");
    const [one] = await client<{ ok: number }[]>`select 1 as ok`;
    check("the database answers", one?.ok === 1);
    check(
      "every migration in the code is recorded",
      after.length === repository.length,
      `${after.length} of ${repository.length}`,
    );
    const changed = names.filter(
      (name) =>
        countsBefore.has(name) &&
        countsBefore.get(name) !== countsAfter.get(name),
    );
    check(
      "no existing table lost or gained rows",
      changed.length === 0,
      changed.length ? changed.join(", ") : "all counts equal",
    );
    const missingTables = EXPECTED_NEW_TABLES.filter(
      (n) => !countsAfter.has(n),
    );
    check(
      "the new tables exist",
      missingTables.length === 0,
      missingTables.join(", "),
    );
    const triggers = await client<{ tgname: string }[]>`
      select tgname from pg_trigger where not tgisinternal`;
    const have = new Set(triggers.map((t) => t.tgname));
    const missingTriggers = EXPECTED_TRIGGERS.filter((n) => !have.has(n));
    check(
      "the rule triggers exist (append-only histories, guards)",
      missingTriggers.length === 0,
      missingTriggers.join(", "),
    );
    // Running the migrator again must change nothing.
    await migrate(database, {
      migrationsFolder: path.join(process.cwd(), "drizzle"),
    });
    const again = await recordedStamps(client);
    check("running it again changes nothing", again.length === after.length);
    const [schools] = await client<
      { n: number }[]
    >`select count(*)::int as n from schools`;
    check(
      "the catalogue is still readable",
      Number(schools?.n) >= 0,
      `${schools?.n} schools`,
    );
  } finally {
    await client.end({ timeout: 5 });
  }
  line(
    failures === 0
      ? "\n[rehearse] RESULT: PASS"
      : `\n[rehearse] RESULT: ${failures} FAILED`,
  );
  return failures === 0 ? 0 : 1;
}

main()
  .then((code) => process.exit(code))
  .catch((error: unknown) => {
    const message = error instanceof Error ? `${error.message}` : String(error);
    console.error(
      "[rehearse] Failed (nothing from a failed migration stays, they run in one transaction):",
      scrub(message, process.env.REHEARSAL_DATABASE_URL),
    );
    process.exit(1);
  });
