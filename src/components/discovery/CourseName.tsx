import { cn } from "@/lib/cn";
import type { Locale } from "@/lib/locale";

import { courseTypeLabel } from "./catalog-labels";

/**
 * A course's name for the reader's language (IMP-028).
 *
 * Course names are the schools' own official English titles, stored once; the
 * catalogue has no Arabic course name, and this product does not translate an
 * official name. So on an Arabic page the main line is the Arabic label of the
 * course TYPE (from the same table the type badges use), and the school's
 * English title follows as a second, left-to-right line in its own `<bdi>`.
 * On an English page it is the title, as before.
 *
 * `typeShown` is for a list already grouped under that type's Arabic heading:
 * repeating the label on every row adds nothing, so only the English title is
 * drawn. `tone="band"` is for the ink band (course page header).
 *
 * The English line sits in a block that keeps the page's direction, so it
 * lines up with the Arabic line above it instead of jumping to the other
 * edge; the `<bdi dir="ltr">` inside keeps the Latin run in order.
 */
export function CourseName({
  name,
  courseType,
  locale,
  typeShown = false,
  tone = "paper",
  className,
}: {
  name: string;
  courseType: string;
  locale: Locale;
  typeShown?: boolean;
  tone?: "paper" | "band";
  className?: string;
}) {
  if (locale !== "ar") return <bdi className={className}>{name}</bdi>;

  const english = (
    <bdi dir="ltr" lang="en">
      {name}
    </bdi>
  );
  if (typeShown) return <span className={className}>{english}</span>;

  return (
    <span className={className}>
      <span>{courseTypeLabel(courseType, true)}</span>
      <span
        data-course-name-en
        className={cn(
          "mt-0.5 block text-sm font-normal",
          tone === "band" ? "text-band-muted" : "text-ink-muted",
        )}
      >
        {english}
      </span>
    </span>
  );
}
