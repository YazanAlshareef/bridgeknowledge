/**
 * CLI for the school-page fixture (see `school-page-fixture-lib.ts` for what
 * the schools are).
 *
 *   pnpm e2e:school-page add
 *   pnpm e2e:school-page remove
 */
import { addFixture, removeFixture } from "./school-page-fixture-lib";

const action = process.argv[2];
const run =
  action === "add"
    ? addFixture()
    : action === "remove"
      ? removeFixture()
      : Promise.reject(new Error("Usage: pnpm e2e:school-page add | remove"));

run
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
