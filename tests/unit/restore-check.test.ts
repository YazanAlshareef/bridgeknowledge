import { describe, expect, it } from "vitest";

import {
  EXPECTED_MIGRATIONS,
  checkReading,
  type DatabaseReading,
} from "../../scripts/restore-check-lib";

function reading(overrides: Partial<DatabaseReading> = {}): DatabaseReading {
  return {
    takenAt: "2026-12-06T10:00:00.000Z",
    migrations: { applied: EXPECTED_MIGRATIONS, expected: EXPECTED_MIGRATIONS },
    rows: { schools: 62, users: 5, applications: 2 },
    newest: {
      schools: "2026-12-01T00:00:00.000Z",
      users: "2026-12-05T09:00:00.000Z",
      applications: null,
    },
    publishedSchools: 42,
    ...overrides,
  };
}

describe("checkReading", () => {
  it("passes a whole copy and names the newest row", () => {
    const result = checkReading(reading(), reading());
    expect(result).toEqual({
      ok: true,
      problems: [],
      notes: [],
      newestRow: "2026-12-05T09:00:00.000Z",
    });
  });

  it("fails a copy that is missing migrations", () => {
    const result = checkReading(
      reading({ migrations: { applied: 3, expected: EXPECTED_MIGRATIONS } }),
    );
    expect(result.ok).toBe(false);
    expect(result.problems[0]).toMatch(/^Migrations: 3 of/);
  });

  it("only notes a copy newer than this checkout", () => {
    const result = checkReading(
      reading({
        migrations: {
          applied: EXPECTED_MIGRATIONS + 1,
          expected: EXPECTED_MIGRATIONS,
        },
      }),
    );
    expect(result.ok).toBe(true);
    expect(result.notes).toHaveLength(1);
  });

  it("fails an empty database, one without schools, and an empty catalogue", () => {
    expect(checkReading(reading({ rows: {} })).problems).toEqual([
      "No tables at all in the public schema.",
    ]);
    expect(checkReading(reading({ rows: { users: 1 } })).problems).toEqual([
      "The schools table is missing.",
    ]);
    expect(checkReading(reading({ publishedSchools: 0 })).ok).toBe(false);
  });

  it("fails a missing table and notes row differences against the reading before", () => {
    const before = reading({
      rows: { schools: 62, users: 5, applications: 2, documents: 1 },
    });
    const restored = reading({
      rows: { schools: 62, users: 4, applications: 2, extra: 0 },
    });
    const result = checkReading(restored, before);
    expect(result.ok).toBe(false);
    expect(result.problems).toEqual([
      "Table documents is missing from the copy.",
    ]);
    expect(result.notes).toEqual([
      "users: 5 rows before, 4 in the copy (-1).",
      "Table extra is only in the copy.",
    ]);
  });
});
