import { describe, expect, it } from "vitest";

import {
  missingMigrations,
  scrubSecrets,
} from "../../scripts/catalogue-load-lib";

describe("scrubSecrets", () => {
  const url =
    "postgresql://dbuser9:s3cr3t-pw@ep-a-1.eu.aws.neon.tech/neondb?sslmode=require";

  it("removes the whole address, the password, the user and the host", () => {
    const text = `connecting ${url}\nuser dbuser9 pw s3cr3t-pw host ep-a-1.eu.aws.neon.tech ok`;
    const out = scrubSecrets(text, [url]);
    for (const secret of [
      url,
      "dbuser9",
      "s3cr3t-pw",
      "ep-a-1.eu.aws.neon.tech",
    ]) {
      expect(out).not.toContain(secret);
    }
    expect(out).toContain("[hidden]");
  });

  it("handles a url-encoded password and several secrets", () => {
    const encoded = "postgresql://u123:p%40ss%21@h.example.com/db";
    const out = scrubSecrets("p@ss! and p%40ss%21 and u123", [encoded, url]);
    expect(out).not.toContain("p@ss!");
    expect(out).not.toContain("p%40ss%21");
    expect(out).not.toContain("u123");
  });

  it("ignores empty and unreadable values and leaves other text alone", () => {
    expect(scrubSecrets("nothing here", ["", "not a url"])).toBe(
      "nothing here",
    );
    expect(scrubSecrets("Applied 20 schools", [url])).toBe(
      "Applied 20 schools",
    );
  });

  it("does not blank out short fragments (a 2-letter user would erase text)", () => {
    const out = scrubSecrets("an Applied note", [
      "postgresql://an:pw@host.example.com/db",
    ]);
    expect(out).toContain("an Applied note");
  });
});

describe("missingMigrations", () => {
  const journal = [
    { idx: 23, tag: "0023_agent_org_control_plane", when: 1000 },
    { idx: 24, tag: "0024_catalogue_provenance", when: 2000 },
    { idx: 25, tag: "0025_enrolment_fee_published", when: 3000 },
    { idx: 26, tag: "0026_catalogue_loads", when: 4000 },
  ];

  it("passes when 0024, 0025 and 0026 are recorded (as numbers or strings)", () => {
    expect(missingMigrations(journal, [1000, 2000, 3000, 4000])).toEqual([]);
    expect(
      missingMigrations(journal, ["1000", "2000", "3000", "4000"]),
    ).toEqual([]);
  });

  it("names each missing one", () => {
    expect(missingMigrations(journal, [1000, 2000, 3000])).toEqual([
      "0026_catalogue_loads",
    ]);
    expect(missingMigrations(journal, [1000])).toEqual([
      "0024_catalogue_provenance",
      "0025_enrolment_fee_published",
      "0026_catalogue_loads",
    ]);
  });

  it("fails closed when the journal does not list them", () => {
    expect(missingMigrations(journal.slice(0, 1), [1000])).toEqual([
      "0024_catalogue_provenance",
      "0025_enrolment_fee_published",
      "0026_catalogue_loads",
    ]);
  });
});
