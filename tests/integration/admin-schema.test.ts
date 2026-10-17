import { createHash, randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { db } from "@/server/db/client";

/**
 * The database itself refuses what the administrator sign-in design relies on
 * (D-0052): raw statements, so a future service that forgets a check is still
 * stopped. Each rejection names its constraint.
 */

const database = db();
const hash = (seed: string) => createHash("sha256").update(seed).digest("hex");

async function expectRejected(run: () => Promise<unknown>, constraint: string) {
  let thrown: unknown;
  try {
    await run();
  } catch (error) {
    thrown = error;
  }
  expect(thrown, `expected ${constraint} to reject`).toBeDefined();
  const names: string[] = [];
  for (
    let current: unknown = thrown;
    current instanceof Error;
    current = current.cause
  ) {
    const name = (current as { constraint_name?: string }).constraint_name;
    if (name) names.push(name);
  }
  expect(names).toContain(constraint);
}

let userId: string;
let auditId: string;

beforeAll(async () => {
  userId = randomUUID();
  await database.execute(
    sql`insert into users (id, email, role) values (${userId}, ${`bk-adminschema-${userId}@example.test`}, 'admin')`,
  );
  auditId = randomUUID();
  await database.execute(
    sql`insert into admin_audit_events (id, event_type, outcome, user_id, fingerprint)
        values (${auditId}, 'sign_in_succeeded', 'success', ${userId}, 'abcdef012345')`,
  );
});

afterAll(async () => {
  // Removing the user nulls the audit row's user_id (the one allowed change).
  await database.execute(sql`delete from users where id = ${userId}`);
});

describe("admin_audit_events", () => {
  it("refuses UPDATE and DELETE, naming the constraint", async () => {
    await expectRejected(
      () =>
        database.execute(
          sql`update admin_audit_events set outcome = 'failure' where id = ${auditId}`,
        ),
      "admin_audit_events_append_only",
    );
    await expectRejected(
      () =>
        database.execute(
          sql`update admin_audit_events set user_id = null, event_type = 'sign_out' where id = ${auditId}`,
        ),
      "admin_audit_events_append_only",
    );
    await expectRejected(
      () =>
        database.execute(
          sql`delete from admin_audit_events where id = ${auditId}`,
        ),
      "admin_audit_events_append_only",
    );
  });

  it("only knows the listed events and outcomes", async () => {
    await expectRejected(
      () =>
        database.execute(
          sql`insert into admin_audit_events (event_type, outcome) values ('made_up', 'success')`,
        ),
      "admin_audit_events_type_known",
    );
    await expectRejected(
      () =>
        database.execute(
          sql`insert into admin_audit_events (event_type, outcome) values ('sign_out', 'maybe')`,
        ),
      "admin_audit_events_outcome_known",
    );
  });

  it("refuses a fingerprint that could be an address, an email or a code", async () => {
    for (const bad of [
      "203.0.113.9",
      "a@example.test",
      "ABCDEF012345",
      "abc",
    ]) {
      await expectRejected(
        () =>
          database.execute(
            sql`insert into admin_audit_events (event_type, outcome, fingerprint) values ('sign_out', 'success', ${bad})`,
          ),
        "admin_audit_events_fingerprint_shape",
      );
    }
  });
});

describe("admin_audit_events: the review additions", () => {
  it("refuses TRUNCATE", async () => {
    await expectRejected(
      () => database.execute(sql`truncate admin_audit_events`),
      "admin_audit_events_append_only",
    );
  });

  it("marks who an event is about, and an unattributed one names no account", async () => {
    await database.execute(
      sql`insert into admin_audit_events (event_type, outcome, attribution) values ('bootstrap_failed', 'failure', 'unattributed')`,
    );
    await expectRejected(
      () =>
        database.execute(
          sql`insert into admin_audit_events (event_type, outcome, attribution, user_id) values ('throttled', 'failure', 'unattributed', ${userId})`,
        ),
      "admin_audit_events_unattributed_has_no_user",
    );
    await expectRejected(
      () =>
        database.execute(
          sql`insert into admin_audit_events (event_type, outcome, attribution) values ('throttled', 'failure', 'sort of')`,
        ),
      "admin_audit_events_attribution_known",
    );
  });

  it("will not let the attribution be rewritten when an account is erased", async () => {
    const other = randomUUID();
    await database.execute(
      sql`insert into users (id, email, role) values (${other}, ${`bk-adminschema-${other}@example.test`}, 'admin')`,
    );
    const event = randomUUID();
    await database.execute(
      sql`insert into admin_audit_events (id, event_type, outcome, user_id) values (${event}, 'throttled', 'failure', ${other})`,
    );
    await expectRejected(
      () =>
        database.execute(
          sql`update admin_audit_events set user_id = null, attribution = 'unattributed' where id = ${event}`,
        ),
      "admin_audit_events_append_only",
    );
    await database.execute(sql`delete from users where id = ${other}`);
    const [row] = await database.execute(
      sql`select user_id, attribution from admin_audit_events where id = ${event}`,
    );
    expect(row).toMatchObject({ user_id: null, attribution: "account" });
  });
});

describe("admin_enrolment_codes", () => {
  it("is one short-lived, hash-shaped code per user", async () => {
    const other = randomUUID();
    await database.execute(
      sql`insert into users (id, email, role) values (${other}, ${`bk-adminschema-${other}@example.test`}, 'admin')`,
    );
    const insert = (
      hashValue: string,
      expires = sql`now() + interval '24 hours'`,
    ) =>
      database.execute(
        sql`insert into admin_enrolment_codes (user_id, code_hash, expires_at) values (${other}, ${hashValue}, ${expires})`,
      );
    await expectRejected(
      () => insert("not-a-hash"),
      "admin_enrolment_codes_hash_shape",
    );
    await expectRejected(
      () => insert(hash("e1"), sql`now() + interval '30 days'`),
      "admin_enrolment_codes_short_lived",
    );
    await insert(hash("e1"));
    await expectRejected(
      () => insert(hash("e2")),
      "admin_enrolment_codes_pkey",
    );
    await database.execute(sql`delete from users where id = ${other}`);
  });
});

describe("a change of role", () => {
  it("ends the account's sessions, whoever changed it", async () => {
    const person = randomUUID();
    await database.execute(
      sql`insert into users (id, email, role) values (${person}, ${`bk-adminschema-${person}@example.test`}, 'student')`,
    );
    await database.execute(
      sql`insert into sessions (user_id, token_hash, expires_at) values (${person}, ${hash(`s1${person}`)}, now() + interval '1 hour')`,
    );
    await database.execute(
      sql`update users set role = 'admin' where id = ${person}`,
    );
    const [row] = await database.execute(
      sql`select revoked_at from sessions where user_id = ${person}`,
    );
    expect(row?.revoked_at).not.toBeNull();

    // Changing something else does not.
    await database.execute(
      sql`insert into sessions (user_id, token_hash, expires_at) values (${person}, ${hash(`s2${person}`)}, now() + interval '1 hour')`,
    );
    await database.execute(
      sql`update users set preferred_locale = 'ar' where id = ${person}`,
    );
    const rows = await database.execute(
      sql`select revoked_at from sessions where user_id = ${person} and token_hash = ${hash(`s2${person}`)}`,
    );
    expect(rows[0]?.revoked_at).toBeNull();
    await database.execute(sql`delete from users where id = ${person}`);
  });
});

describe("admin_login_challenges", () => {
  const insert = (
    token: string,
    attempts: number,
    expires = sql`now() + interval '5 minutes'`,
  ) =>
    database.execute(
      sql`insert into admin_login_challenges (user_id, token_hash, attempts, expires_at)
          values (${userId}, ${token}, ${attempts}, ${expires})`,
    );

  it("bounds the attempts it tolerates", async () => {
    await insert(hash("ok-five"), 5);
    await expectRejected(
      () => insert(hash("six"), 6),
      "admin_login_challenges_attempts_bounded",
    );
    await expectRejected(
      () => insert(hash("minus"), -1),
      "admin_login_challenges_attempts_bounded",
    );
  });

  it("must be short-lived", async () => {
    await expectRejected(
      () => insert(hash("long"), 0, sql`now() + interval '2 hours'`),
      "admin_login_challenges_short_lived",
    );
    await expectRejected(
      () => insert(hash("past"), 0, sql`now() - interval '1 minute'`),
      "admin_login_challenges_short_lived",
    );
  });

  it("has a unique token hash", async () => {
    await insert(hash("dup"), 0);
    await expectRejected(
      () => insert(hash("dup"), 0),
      "admin_login_challenges_token_hash_unique",
    );
  });
});

describe("admin_recovery_codes and admin_credentials", () => {
  it("stores a hash-shaped value, once", async () => {
    await expectRejected(
      () =>
        database.execute(
          sql`insert into admin_recovery_codes (user_id, code_hash) values (${userId}, 'abcd-efgh-2345')`,
        ),
      "admin_recovery_codes_hash_shape",
    );
    await database.execute(
      sql`insert into admin_recovery_codes (user_id, code_hash) values (${userId}, ${hash("rc1")})`,
    );
    await expectRejected(
      () =>
        database.execute(
          sql`insert into admin_recovery_codes (user_id, code_hash) values (${userId}, ${hash("rc1")})`,
        ),
      "admin_recovery_codes_code_hash_unique",
    );
  });

  it("keeps one credential row per user, and no replay step before enrolment", async () => {
    await expectRejected(
      () =>
        database.execute(
          sql`insert into admin_credentials (user_id, totp_secret_enc, last_totp_step) values (${userId}, 'x', 5)`,
        ),
      "admin_credentials_step_after_enrolment",
    );
    await database.execute(
      sql`insert into admin_credentials (user_id, totp_secret_enc) values (${userId}, 'x')`,
    );
    await expectRejected(
      () =>
        database.execute(
          sql`insert into admin_credentials (user_id, totp_secret_enc) values (${userId}, 'y')`,
        ),
      "admin_credentials_pkey",
    );
    await expectRejected(
      () =>
        database.execute(
          sql`update admin_credentials set enrolled_at = now(), last_totp_step = -1 where user_id = ${userId}`,
        ),
      "admin_credentials_step_nonnegative",
    );
  });
});

describe("account removal", () => {
  it("removes credentials, codes and challenges but keeps the audit row, unlinked", async () => {
    const other = randomUUID();
    await database.execute(
      sql`insert into users (id, email, role) values (${other}, ${`bk-adminschema-${other}@example.test`}, 'admin')`,
    );
    await database.execute(
      sql`insert into admin_credentials (user_id, totp_secret_enc) values (${other}, 'x')`,
    );
    await database.execute(
      sql`insert into admin_recovery_codes (user_id, code_hash) values (${other}, ${hash("gone")})`,
    );
    const event = randomUUID();
    await database.execute(
      sql`insert into admin_audit_events (id, event_type, outcome, user_id) values (${event}, 'sign_out', 'success', ${other})`,
    );

    await database.execute(sql`delete from users where id = ${other}`);

    const credentials = await database.execute(
      sql`select 1 from admin_credentials where user_id = ${other}`,
    );
    const codes = await database.execute(
      sql`select 1 from admin_recovery_codes where user_id = ${other}`,
    );
    const audit = await database.execute(
      sql`select user_id from admin_audit_events where id = ${event}`,
    );
    expect(credentials).toHaveLength(0);
    expect(codes).toHaveLength(0);
    expect(audit).toHaveLength(1);
    expect(audit[0]?.user_id).toBeNull();
  });
});
