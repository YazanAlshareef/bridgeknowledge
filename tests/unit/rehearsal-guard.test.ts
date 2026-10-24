import { describe, expect, it } from "vitest";

import {
  endpointKey,
  maskHost,
  planJournal,
  rehearsalProblem,
  scrub,
} from "../../scripts/rehearsal-guard";

const BRANCH =
  "postgresql://owner:s3cretPassw0rd@ep-branch-111111.eu-central-1.aws.neon.tech/neondb?sslmode=require";
const REAL =
  "postgresql://owner:another0ne@ep-real-222222-pooler.eu-central-1.aws.neon.tech/neondb";

describe("rehearsalProblem", () => {
  it("refuses when the variable is missing, blank or not an address", () => {
    expect(rehearsalProblem({})).toMatch(/not set/);
    expect(rehearsalProblem({ REHEARSAL_DATABASE_URL: "  " })).toMatch(
      /not set/,
    );
    expect(rehearsalProblem({ REHEARSAL_DATABASE_URL: "nonsense" })).toMatch(
      /address/,
    );
    expect(
      rehearsalProblem({
        REHEARSAL_DATABASE_URL: "mysql://u:p@ep-a.neon.tech/x",
      }),
    ).toMatch(/postgres/);
  });

  it("accepts a Neon branch and a local database", () => {
    expect(rehearsalProblem({ REHEARSAL_DATABASE_URL: BRANCH })).toBeNull();
    expect(
      rehearsalProblem({
        REHEARSAL_DATABASE_URL: "postgres://u:p@127.0.0.1:5432/scratch",
      }),
    ).toBeNull();
  });

  it("refuses a host that is neither local nor Neon", () => {
    expect(
      rehearsalProblem({
        REHEARSAL_DATABASE_URL: "postgres://u:p@db.example.com/app",
      }),
    ).toMatch(/neither this machine nor a Neon host/);
  });

  it("refuses the real database under any of its names, pooled or direct", () => {
    for (const name of [
      "DATABASE_URL",
      "DATABASE_URL_UNPOOLED",
      "POSTGRES_URL",
      "POSTGRES_URL_NON_POOLING",
    ]) {
      const pooledAndDirect = [REAL, REAL.replace("-pooler", "")];
      for (const real of pooledAndDirect) {
        const sameEndpointAsRehearsal = real.replace(
          "ep-real-222222",
          "ep-branch-111111",
        );
        // The rehearsal address IS the real endpoint.
        const message = rehearsalProblem({
          REHEARSAL_DATABASE_URL: sameEndpointAsRehearsal.replace(
            "-pooler",
            "",
          ),
          [name]: sameEndpointAsRehearsal,
        });
        expect(message, name).toMatch(new RegExp(`same endpoint as ${name}`));
      }
    }
    expect(
      rehearsalProblem({
        REHEARSAL_DATABASE_URL: BRANCH,
        DATABASE_URL: REAL,
      }),
    ).toBeNull();
  });

  it("refuses an explicitly named production host", () => {
    expect(
      rehearsalProblem({
        REHEARSAL_DATABASE_URL: BRANCH,
        REHEARSAL_PRODUCTION_HOST:
          "ep-branch-111111.eu-central-1.aws.neon.tech",
      }),
    ).toMatch(/REHEARSAL_PRODUCTION_HOST/);
  });

  it("never puts the address, user or password in a message", () => {
    const messages = [
      rehearsalProblem({
        REHEARSAL_DATABASE_URL:
          "postgres://owner:s3cretPassw0rd@db.example.com/app",
      }),
      rehearsalProblem({
        REHEARSAL_DATABASE_URL: BRANCH,
        DATABASE_URL: BRANCH,
      }),
    ].join("\n");
    expect(messages).not.toContain("s3cretPassw0rd");
    expect(messages).not.toContain("owner");
    expect(messages).not.toContain(
      "ep-branch-111111.eu-central-1.aws.neon.tech",
    );
  });
});

describe("helpers", () => {
  it("treats pooled and direct endpoints as one", () => {
    expect(endpointKey("ep-a-1-pooler.eu.aws.neon.tech")).toBe(
      endpointKey("EP-A-1.eu.aws.neon.tech"),
    );
  });

  it("masks a host so it can be compared but not used", () => {
    const masked = maskHost("ep-branch-111111.eu-central-1.aws.neon.tech");
    expect(masked).toMatch(/^ep-bran…/);
    expect(masked).not.toContain("111111");
  });

  it("scrubs the address, password and host out of an error text", () => {
    const text = `connect failed for ${BRANCH}: password s3cretPassw0rd rejected by ep-branch-111111.eu-central-1.aws.neon.tech`;
    const cleaned = scrub(text, BRANCH);
    expect(cleaned).not.toContain("s3cretPassw0rd");
    expect(cleaned).not.toContain("ep-branch-111111");
    expect(cleaned).not.toContain(BRANCH);
  });
});

describe("planJournal", () => {
  const repository = [0, 1, 2, 3].map((idx) => ({
    idx,
    tag: `000${idx}_x`,
    when: 1000 + idx,
  }));

  it("plans the migrations after the recorded prefix", () => {
    expect(planJournal(repository, [1000, 1001])).toEqual({
      plan: { applied: 2, pending: ["0002_x", "0003_x"] },
    });
  });

  it("stops on an empty, longer, different or finished history", () => {
    const problem = (recorded: number[]) => {
      const result = planJournal(repository, recorded);
      return "problem" in result ? result.problem : null;
    };
    expect(problem([])).toMatch(/no migrations/);
    expect(problem([1000, 1001, 1002, 1003, 1004])).toMatch(/not a copy/);
    expect(problem([1000, 9999])).toMatch(/history differs/);
    expect(problem([1000, 1001, 1002, 1003])).toMatch(/already applied/);
  });
});
