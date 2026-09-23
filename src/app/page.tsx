import { Container } from "@/components/ui/container";
import { JOURNEY_STAGES } from "@/server/domain/enums";

/**
 * Placeholder homepage.
 *
 * Its job right now is to prove the toolchain renders and to make the journey
 * model visible. The real marketing homepage is a later task, and the visual
 * direction is still open — see docs/DESIGN_SYSTEM.md.
 */

const STAGE_LABELS: Record<(typeof JOURNEY_STAGES)[number], string> = {
  discovery: "Discover",
  application: "Apply",
  acceptance: "Acceptance",
  visa: "Visa support",
  accommodation: "Accommodation",
  flight: "Flights",
  pre_departure: "Pre-departure",
  arrival: "Arrival",
  study: "Study",
};

export default function HomePage() {
  return (
    <main className="flex flex-1 flex-col">
      <Container className="py-16 sm:py-24">
        <p className="text-primary text-sm font-medium tracking-wide uppercase">
          Bridge Knowledge
        </p>

        <h1 className="mt-4 max-w-3xl text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
          Study English abroad, without guessing your way through it.
        </h1>

        <p className="text-ink-muted mt-6 max-w-2xl text-lg">
          Compare accredited English language schools, apply in a few steps, and
          follow every stage afterwards — from your offer to your first day of
          class.
        </p>

        <section aria-labelledby="journey-heading" className="mt-16">
          <h2
            id="journey-heading"
            className="text-ink-muted text-sm font-semibold tracking-wide uppercase"
          >
            The journey we manage
          </h2>

          <ol className="mt-4 flex flex-wrap gap-2">
            {JOURNEY_STAGES.map((stage, index) => (
              <li
                key={stage}
                className="border-border-subtle bg-surface-muted flex items-center gap-2 rounded-[--radius-token] border px-3 py-2 text-sm"
              >
                <span className="text-ink-muted tabular-nums">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span>{STAGE_LABELS[stage]}</span>
              </li>
            ))}
          </ol>
        </section>

        <p className="border-border-subtle bg-surface-muted text-ink-muted mt-16 max-w-2xl rounded-[--radius-token] border p-4 text-sm">
          <strong className="text-ink font-semibold">
            Development preview.
          </strong>{" "}
          Accounts, search and applications are not built yet. Bridge Knowledge
          is an independent platform and is not a government authority; it does
          not grant visas or issue government approvals.
        </p>
      </Container>
    </main>
  );
}
