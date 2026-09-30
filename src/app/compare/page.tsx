import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { ComparisonTable } from "@/components/discovery/ComparisonTable";
import { Container } from "@/components/ui/container";
import type { Locale } from "@/lib/locale";
import { currentActor } from "@/lib/current-actor";
import { currentLocale } from "@/lib/locale-server";
import { ShortlistService } from "@/server/services/shortlist.service";

export const metadata: Metadata = { title: "Compare saved schools" };
export const dynamic = "force-dynamic";

const shortlistService = new ShortlistService();

const COPY = {
  en: {
    title: "Compare saved schools",
    lead: "Each price is in the currency that school bills in and is never converted, so compare prices only where the currency matches.",
    empty: "Save at least two schools and they will appear here side by side.",
    one: "You have saved one school. Save another to compare them side by side.",
    browse: "Browse schools",
    back: "Back to your dashboard",
  },
  ar: {
    title: "قارن المعاهد اللي حفظتها",
    lead: "كل سعر معروض بعملة المعهد نفسه وما نحوّله، فقارن الأسعار بس لما تكون العملة نفسها.",
    empty: "احفظ معهدين على الأقل، وبتلقاهم هنا جنب بعض.",
    one: "حفظت معهد واحد. احفظ معهد ثاني عشان تقارن بينهم.",
    browse: "تصفح المعاهد",
    back: "ارجع للوحتك",
  },
} satisfies Record<Locale, Record<string, string>>;

/**
 * The signed-in user's saved schools, side by side.
 *
 * Data comes from `ShortlistService.compare`, which the app can also reach at
 * `GET /api/v1/shortlist/compare`. The page only renders it. Translated, so
 * unlike most signed-in pages its <main> follows the chosen locale.
 */
export default async function ComparePage() {
  const actor = await currentActor();
  if (actor.kind !== "user") redirect("/login?next=/compare");

  const [schools, locale] = await Promise.all([
    shortlistService.compare(actor),
    currentLocale(),
  ]);
  const copy = COPY[locale];

  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <Container className="py-8 sm:py-12">
        <Link
          href="/dashboard"
          className="text-primary text-sm font-medium hover:underline"
        >
          {copy.back}
        </Link>
        <h1 className="text-ink mt-4 text-2xl font-bold tracking-tight sm:text-3xl">
          {copy.title}
        </h1>
        <p className="text-ink-muted mt-2 max-w-2xl text-base leading-relaxed">
          {copy.lead}
        </p>

        {schools.length < 2 && (
          <div className="border-border-subtle bg-surface-muted rounded-token-lg mt-8 border p-6">
            <p className="text-ink text-sm">
              {schools.length === 0 ? copy.empty : copy.one}
            </p>
            <Link
              href="/schools"
              className="text-primary mt-3 inline-block text-sm font-semibold hover:underline"
            >
              {copy.browse}
            </Link>
          </div>
        )}

        {schools.length > 0 && (
          <div className="mt-8">
            <ComparisonTable schools={schools} locale={locale} />
          </div>
        )}
      </Container>
    </main>
  );
}
