/**
 * `pnpm db:seed`: load the demo catalogue into the database in
 * `DATABASE_URL`. The data and the rules about it live in
 * `scripts/seed-catalogue.ts`.
 */
import { db } from "@/server/db/client";

import { seedCatalogue } from "./seed-catalogue";

seedCatalogue(db())
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exit(1);
  });
