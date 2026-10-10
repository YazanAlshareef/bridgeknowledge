import { Container } from "@/components/ui/container";
import { Eyebrow, Heading } from "@/components/ui/heading";
import { TextLink } from "@/components/ui/text-link";
import type { Locale } from "@/lib/locale";

import {
  LEGAL_COPY,
  LEGAL_UPDATED,
  type LegalBlock,
  type LegalSlug,
} from "./legal-copy";

/**
 * A legal document: privacy notice, terms or cookie notice.
 *
 * Plain reading page on paper, with a contents list beside it on a wide
 * screen. No band, no pattern, no motion: it is something people read before
 * they decide to trust the site, and should look like it was written, not
 * decorated. Server-rendered; the contents list is plain anchor links.
 */
export function LegalView({
  slug,
  locale,
}: {
  slug: LegalSlug;
  locale: Locale;
}) {
  const copy = LEGAL_COPY[locale];
  const doc = copy.documents[slug];
  const updated = new Intl.DateTimeFormat(
    // Western digits in Arabic too, like every price and date on the site.
    locale === "ar" ? "ar-u-nu-latn-ca-gregory" : "en-GB",
    { dateStyle: "long", timeZone: "UTC" },
  ).format(new Date(LEGAL_UPDATED));

  return (
    <Container className="grid gap-10 py-12 sm:py-16 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:gap-16">
      <div className="min-w-0">
        <Eyebrow>{doc.eyebrow}</Eyebrow>
        <Heading level={1} size="h1" className="text-ink mt-3">
          {doc.title}
        </Heading>
        <p className="text-ink-muted mt-4 text-base leading-relaxed">
          {doc.lead}
        </p>
        <p className="text-ink-muted mt-4 text-sm tabular-nums">
          {copy.updated(updated)}
        </p>

        <nav aria-label={copy.contents} className="mt-8">
          <p className="text-eyebrow text-ink-muted font-medium uppercase rtl:tracking-normal rtl:normal-case">
            {copy.contents}
          </p>
          <ol className="border-line mt-3 border-t">
            {doc.sections.map((section) => (
              <li key={section.id} className="border-line border-b">
                <TextLink
                  href={`#${slug}-${section.id}`}
                  className="block py-2.5 text-sm no-underline hover:underline"
                >
                  {section.heading}
                </TextLink>
              </li>
            ))}
          </ol>
        </nav>
      </div>

      <div className="min-w-0 space-y-10">
        {doc.sections.map((section) => (
          <section
            key={section.id}
            id={`${slug}-${section.id}`}
            aria-labelledby={`${slug}-${section.id}-h`}
            className="scroll-mt-24"
          >
            <Heading
              level={2}
              size="h3"
              id={`${slug}-${section.id}-h`}
              className="text-ink"
            >
              {section.heading}
            </Heading>
            <div className="mt-3 space-y-4">
              {section.blocks.map((block, index) => (
                <Block key={index} block={block} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </Container>
  );
}

function Block({ block }: { block: LegalBlock }) {
  if ("p" in block) {
    return (
      <p className="text-ink max-w-2xl text-base leading-relaxed">{block.p}</p>
    );
  }
  if ("ul" in block) {
    return (
      <ul className="text-ink max-w-2xl list-disc space-y-2 ps-5 text-base leading-relaxed">
        {block.ul.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    );
  }
  return (
    <dl className="border-line max-w-2xl border-t">
      {block.dl.map(({ term, def }) => (
        <div
          key={term}
          className="border-line grid gap-1 border-b py-3 sm:grid-cols-[10rem_1fr] sm:gap-6"
        >
          <dt className="text-ink font-medium" dir="ltr">
            <code className="text-sm">{term}</code>
          </dt>
          <dd className="text-ink-muted text-base leading-relaxed">{def}</dd>
        </div>
      ))}
    </dl>
  );
}
