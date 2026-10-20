import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * D-0040: the platform sends nothing to a college. This is a guard on the source,
 * not on behaviour: no email library, no mail link, no outbound request, and no
 * send tool, anywhere in the Admissions agent. When sending is built it must be a
 * deliberate change to this test and to the decision record.
 */
const root = join(__dirname, "..", "..");
const files = [
  "src/server/domain/admissions.ts",
  "src/server/services/admissions.service.ts",
  "src/server/db/schema/admissions.ts",
  ...readdirSync(join(root, "src/components/admissions")).map(
    (f) => `src/components/admissions/${f}`,
  ),
];

describe("the Admissions agent cannot send", () => {
  for (const file of files) {
    it(`${file} has no sending code`, () => {
      const source = readFileSync(join(root, file), "utf8");
      for (const forbidden of [
        /nodemailer/i,
        /\bsmtp\b/i,
        /sendgrid|postmark|mailgun|resend\.com|ses\.amazonaws/i,
        /mailto:/i,
        /message\.send_college/,
        /customer_record\.modify/,
        /fetch\(\s*["'`]https?:/,
      ]) {
        // The decision comments may name the tools; code must not use them.
        const code = source
          .split("\n")
          .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line))
          .join("\n");
        expect(code, String(forbidden)).not.toMatch(forbidden);
      }
    });
  }
});
