import { describe, expect, it } from "vitest";

import { remoteSeedProblem } from "../../scripts/seed-guard";

/**
 * `pnpm db:seed` run from a laptop whose settings point at a real (remote)
 * database must stop. The demo schools are invented; the environment check
 * cannot see which database a laptop is aimed at, the address can (D-0054).
 */
describe("remoteSeedProblem", () => {
  it("lets a local database through", () => {
    for (const host of [
      "127.0.0.1",
      "localhost",
      "[::1]",
      "postgres", // the CI service container
      "db", // docker compose
    ]) {
      expect(
        remoteSeedProblem(`postgresql://u:p@${host}:5432/app`, {}),
        host,
      ).toBeNull();
    }
  });

  it("stops a remote database unless it was asked for in so many words", () => {
    const url =
      "postgresql://u:p@ep-cool-name-123.eu-central-1.aws.neon.tech/app";
    expect(remoteSeedProblem(url, {})).toMatch(/not a local database/);
    expect(remoteSeedProblem(url, { ALLOW_REMOTE_DEMO_SEED: "yes" })).toMatch(
      /not a local database/,
    );
    expect(remoteSeedProblem(url, { ALLOW_REMOTE_DEMO_SEED: "1" })).toBeNull();
  });

  it("never prints the password", () => {
    const message = remoteSeedProblem(
      "postgresql://user:hunter2secret@db.example.org/app",
      {},
    );
    expect(message).not.toContain("hunter2secret");
    expect(message).toContain("db.example.org");
  });

  it("stops what it cannot read", () => {
    expect(remoteSeedProblem("not a url", {})).toMatch(/cannot read/);
  });
});
