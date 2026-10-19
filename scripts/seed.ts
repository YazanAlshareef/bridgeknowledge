/**
 * `pnpm db:seed`: load the demo catalogue into the database in
 * `DATABASE_URL`. The data and the rules about it live in
 * `scripts/seed-catalogue.ts`.
 */
import { serverEnv } from "@/lib/env";
import { db } from "@/server/db/client";

import { seedCatalogue } from "./seed-catalogue";
import { remoteSeedProblem } from "./seed-guard";

const problem = remoteSeedProblem(serverEnv().DATABASE_URL, process.env);
if (problem) {
  console.error(problem);
  process.exit(1);
}

seedCatalogue(db())
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exit(1);
  });
