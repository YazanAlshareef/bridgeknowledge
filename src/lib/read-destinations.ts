import { cache } from "react";

import { anonymousActor } from "@/server/auth/context";
import type { DestinationsResult } from "@/server/services/destinations.types";
import { DestinationsService } from "@/server/services/destinations.service";

const destinations = new DestinationsService();

/**
 * The live catalogue (countries, cities, course types, with counts), read once
 * per request however many components ask. The root layout's header needs it
 * for its menus, and the home page and the search page need it too; each used
 * to run its own copy of the same handful of queries on every request. React's
 * `cache` shares one promise across the layout and the page of a request.
 */
export const readDestinations = cache((): Promise<DestinationsResult> =>
  destinations.list(anonymousActor),
);
