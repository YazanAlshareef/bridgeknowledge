import Link from "next/link";

import { courseTypeLabel } from "@/components/discovery/catalog-labels";
import { Container } from "@/components/ui/container";
import { HeroVisual } from "@/components/visual/HeroVisual";
import { Reveal } from "@/components/visual/Reveal";
import { anonymousActor } from "@/server/auth/context";
import { COURSE_TYPES, JOURNEY_STAGES } from "@/server/domain/enums";
import { DestinationsService } from "@/server/services/destinations.service";

/** Reads a live database on every request, so it must not be prerendered. */
export const dynamic = "force-dynamic";

const destinations = new DestinationsService();

/**
 * A one-line, plain-English gloss for each course type — not a claim about
 * how many schools offer it (nothing here counts that) and not marketing
 * copy, just what the industry term means, so the card is legible to someone
 * who has never seen "EAP" or "IELTS preparation" before.
 */
const COURSE_TYPE_BLURB: Record<(typeof COURSE_TYPES)[number], string> = {
  general_english:
    "Everyday fluency — speaking, listening, reading and writing.",
  intensive_english: "More hours a week, for faster progress.",
  business_english: "Vocabulary and communication for the workplace.",
  english_for_academic_purposes:
    "Prepares you for study in an English-speaking university.",
  ielts_preparation: "Structured practice toward a target IELTS band.",
  toefl_preparation: "Structured practice for the TOEFL test.",
  junior_programme: "Courses designed for school-age students.",
  private_tuition: "One-to-one lessons, paced to you.",
};

/**
 * What Bridge Knowledge actually does, grounded in features that exist —
 * never a claim the platform can't back. See `bridge-design` skill §5: no
 * invented ratings, no borrowed testimonials, nothing the codebase can't
 * prove.
 */
const WHY_FEATURES: { title: string; body: string }[] = [
  {
    title: "Compare schools side by side",
    body: "Filter by destination, course type and price, then compare the courses and accommodation that matter to you.",
  },
  {
    title: "Prices you can trust",
    body: "Every price is shown in the currency the school actually bills in — never converted, never estimated.",
  },
  {
    title: "Reviewed by the school, not a call centre",
    body: "Your application goes straight to that school's own dashboard. They review it and move it forward themselves.",
  },
  {
    title: "Accreditations, labelled honestly",
    body: "Every accreditation shown is the school's own claim. We don't independently verify it, and we say so on every listing.",
  },
];

/**
 * What Bridge Knowledge actually does for each stage.
 *
 * Worded against the compliance rules in `docs/SECURITY.md`: the platform
 * guides and prepares, it does not grant, approve or secure anything. "We'll
 * help you prepare your visa documents" is true; "we'll get you a visa" is a
 * claim about an authority this platform is not.
 */
const STAGES: Record<
  (typeof JOURNEY_STAGES)[number],
  { label: string; detail: string }
> = {
  discovery: {
    label: "Find a school",
    detail: "Compare schools, courses and prices in one place.",
  },
  application: {
    label: "Apply",
    detail: "One application, sent to the school with your documents.",
  },
  acceptance: {
    label: "Offer",
    detail: "Track the school's decision and what it asks for next.",
  },
  visa: {
    label: "Visa",
    detail: "Guidance on the documents your appointment will need.",
  },
  accommodation: {
    label: "Accommodation",
    detail: "Choose from the housing the school itself offers.",
  },
  flight: {
    label: "Flights",
    detail: "Record your travel so arrival details line up.",
  },
  pre_departure: {
    label: "Before you fly",
    detail: "A checklist of what to carry and what to expect.",
  },
  arrival: {
    label: "Arrival",
    detail: "Where to go on day one, and who to ask for.",
  },
  study: {
    label: "Study",
    detail: "Your course, your accommodation, your dates, in one place.",
  },
};

export default async function HomePage() {
  const catalogue = await destinations.list(anonymousActor);

  const totalSchools = catalogue.countries.reduce(
    (sum, country) => sum + country.schoolCount,
    0,
  );

  return (
    <main className="flex flex-1 flex-col">
      {/*
        The homepage's job is to start a search, so the search is the first
        thing on it — not a centred headline over a gradient with the real
        function two scrolls down. Plain GET to /schools, so it works before
        JavaScript loads and produces a linkable result.
      */}
      <Container className="py-12 sm:py-16">
        {/*
          Copy, search and the decorative panel on one row. The panel is
          LAST in the source order so a screen reader and the HTML parser
          both reach the headline and the search box before it.
        */}
        <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <div className="min-w-0">
            <p className="text-primary text-sm font-medium tracking-wide uppercase">
              Bridge Knowledge
            </p>
            <h1 className="text-ink mt-3 text-4xl font-bold tracking-tight text-balance sm:text-5xl">
              Study English abroad, without guessing your way through it.
            </h1>
            <p className="text-ink-muted mt-5 text-lg leading-relaxed">
              Compare English language schools, apply in a few steps, and follow
              every stage afterwards — from your offer to your first day of
              class.
            </p>

            <form
              action="/schools"
              method="get"
              className="border-border-subtle bg-surface-raised rounded-token-lg mt-8 border p-4 sm:p-5"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="min-w-0 flex-1">
                  <label
                    htmlFor="home-search-name"
                    className="text-ink mb-1 block text-sm font-medium"
                  >
                    Search by school name
                  </label>
                  <input
                    id="home-search-name"
                    name="name"
                    type="search"
                    placeholder="e.g. Kaplan"
                    className="border-border-subtle bg-surface text-ink placeholder-ink-muted focus:border-primary rounded-token w-full border px-3 py-2 text-base focus:outline-none"
                  />
                </div>

                <div className="min-w-0 sm:w-56">
                  <label
                    htmlFor="home-search-country"
                    className="text-ink mb-1 block text-sm font-medium"
                  >
                    Destination
                  </label>
                  <select
                    id="home-search-country"
                    name="country"
                    defaultValue=""
                    className="border-border-subtle bg-surface text-ink focus:border-primary rounded-token w-full border px-3 py-2 text-base focus:outline-none"
                  >
                    <option value="">All destinations</option>
                    {catalogue.countries.map((country) => (
                      <option key={country.code} value={country.code}>
                        {country.nameEn}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="submit"
                  className="bg-primary text-ink-inverted hover:bg-primary-hover rounded-token px-5 py-2 text-base font-semibold"
                >
                  Search
                </button>
              </div>
            </form>

            {/*
            A real count from the catalogue, or nothing. An approximate or
            rounded-up figure here would be an invented number, which
            docs/SECURITY.md forbids and which this project has no reason to
            need.
          */}
            {totalSchools > 0 && (
              <p className="text-ink-muted mt-3 text-sm">
                <span className="text-ink font-semibold tabular-nums">
                  {totalSchools}
                </span>{" "}
                {totalSchools === 1 ? "school" : "schools"} listed across{" "}
                <span className="text-ink font-semibold tabular-nums">
                  {catalogue.countries.length}
                </span>{" "}
                {catalogue.countries.length === 1
                  ? "destination"
                  : "destinations"}
                .
              </p>
            )}

            <Link
              href="/schools"
              className="text-primary mt-3 inline-block text-sm font-medium hover:underline"
            >
              Browse all schools →
            </Link>
          </div>

          <div className="min-w-0 lg:h-full lg:min-h-[24rem]">
            <HeroVisual />
          </div>
        </div>
      </Container>

      <Container className="pb-12 sm:pb-16">
        <section aria-labelledby="course-types-heading">
          <h2
            id="course-types-heading"
            className="text-ink text-xl font-semibold tracking-tight"
          >
            Find the right kind of course
          </h2>
          <p className="text-ink-muted mt-2 max-w-2xl text-base">
            Every school in the catalogue lists which of these it teaches — pick
            one to see schools that actually offer it.
          </p>

          <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {COURSE_TYPES.map((type, index) => (
              <li key={type}>
                <Reveal delay={Math.min(index, 5) * 0.05}>
                  <Link
                    href={`/schools?courseType=${type}`}
                    className="border-border-subtle bg-surface-raised hover:border-primary rounded-token-lg block h-full border p-4 transition-colors"
                  >
                    <span className="text-ink block text-sm font-semibold">
                      {courseTypeLabel(type, false)}
                    </span>
                    <span className="text-ink-muted mt-1 block text-sm leading-relaxed">
                      {COURSE_TYPE_BLURB[type]}
                    </span>
                  </Link>
                </Reveal>
              </li>
            ))}
          </ul>
        </section>
      </Container>

      {catalogue.countries.length > 0 && (
        <Container className="pb-12 sm:pb-16">
          <section aria-labelledby="destinations-heading">
            <h2
              id="destinations-heading"
              className="text-ink text-xl font-semibold tracking-tight"
            >
              Where you can study
            </h2>

            {/*
              Destinations differ in how many cities and schools they hold, so
              the list shows that rather than forcing every entry into an
              identical card. The number is the information; the box is not.
            */}
            <ul className="border-border-subtle divide-border-subtle mt-4 divide-y border-y">
              {catalogue.countries.map((country, index) => (
                <li key={country.code}>
                  {/* Capped so a long list never leaves the last row waiting
                      seconds for its turn. */}
                  <Reveal delay={Math.min(index, 5) * 0.05}>
                    <Link
                      href={`/schools?country=${country.code}`}
                      className="hover:bg-surface-muted -mx-2 flex items-baseline justify-between gap-4 px-2 py-4"
                    >
                      <span className="min-w-0">
                        <span className="text-ink block font-medium">
                          {country.nameEn}
                        </span>
                        <span className="text-ink-muted mt-0.5 block text-sm">
                          {country.cities
                            .slice(0, 4)
                            .map((city) => city.nameEn)
                            .join(" · ")}
                          {country.cities.length > 4 &&
                            ` · +${country.cities.length - 4} more`}
                        </span>
                      </span>
                      <span className="text-ink-muted shrink-0 text-sm tabular-nums">
                        {country.schoolCount}{" "}
                        {country.schoolCount === 1 ? "school" : "schools"}
                      </span>
                    </Link>
                  </Reveal>
                </li>
              ))}
            </ul>
          </section>
        </Container>
      )}

      <Container className="pb-12 sm:pb-16">
        <section aria-labelledby="why-heading">
          <h2
            id="why-heading"
            className="text-ink text-xl font-semibold tracking-tight"
          >
            Why Bridge Knowledge
          </h2>

          <ul className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
            {WHY_FEATURES.map((feature, index) => (
              <li key={feature.title}>
                <Reveal delay={Math.min(index, 5) * 0.05}>
                  <h3 className="text-ink font-semibold">{feature.title}</h3>
                  <p className="text-ink-muted mt-1.5 text-sm leading-relaxed">
                    {feature.body}
                  </p>
                </Reveal>
              </li>
            ))}
          </ul>
        </section>
      </Container>

      <Container className="pb-16 sm:pb-24">
        <section aria-labelledby="journey-heading">
          <h2
            id="journey-heading"
            className="text-ink text-xl font-semibold tracking-tight"
          >
            What happens after you choose
          </h2>
          <p className="text-ink-muted mt-2 max-w-2xl text-base">
            The part most families find hardest is everything between the offer
            and the first day of class. These are the stages Bridge Knowledge
            keeps track of for you.
          </p>

          <ol className="mt-6 grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
            {JOURNEY_STAGES.map((stage, index) => (
              <li key={stage}>
                <Reveal
                  delay={Math.min(index, 5) * 0.05}
                  className="flex gap-3"
                >
                  <span
                    aria-hidden="true"
                    className="text-ink-muted border-border-subtle rounded-token flex h-7 w-7 shrink-0 items-center justify-center border text-xs tabular-nums"
                  >
                    {index + 1}
                  </span>
                  <span className="min-w-0">
                    <span className="text-ink block font-medium">
                      {STAGES[stage].label}
                    </span>
                    <span className="text-ink-muted mt-0.5 block text-sm leading-relaxed">
                      {STAGES[stage].detail}
                    </span>
                  </span>
                </Reveal>
              </li>
            ))}
          </ol>
        </section>
      </Container>
    </main>
  );
}
