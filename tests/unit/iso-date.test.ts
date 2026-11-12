import { describe, expect, it } from "vitest";

import { isIsoDate } from "@/components/discovery/requirements";

describe("isIsoDate rejects dates that only parse because Date rolls them over", () => {
  it("rejects 31 February, 31 April, a non-leap 29 February and year 0", () => {
    for (const bad of [
      "2026-02-31",
      "2026-04-31",
      "2027-02-29",
      "0000-01-01",
      "2026-13-01",
      "2026-00-10",
      "2026-1-5",
      "",
      " 2027-01-05",
    ]) {
      expect(isIsoDate(bad), bad).toBe(false);
    }
  });

  it("accepts real dates, including a leap day", () => {
    for (const good of ["2028-02-29", "2026-11-20", "2027-12-31"]) {
      expect(isIsoDate(good), good).toBe(true);
    }
  });
});
