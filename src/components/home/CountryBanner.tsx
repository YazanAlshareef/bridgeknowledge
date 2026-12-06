import { countryPhoto } from "@/lib/country-photos";
import type { CityPhoto } from "@/lib/city-photos";
import type { Locale } from "@/lib/locale";

import { HOME_COPY } from "./home-copy";

/**
 * A 21:9 photograph of the selected country with its credit underneath.
 * Renders nothing when the country has no photograph. Decorative-adjacent but
 * not hidden: the photo has real alt text in the page's language.
 */
export function CountryBanner({
  code,
  countryName,
  locale,
  photo = countryPhoto(code),
}: {
  code: string;
  countryName: string;
  locale: Locale;
  photo?: CityPhoto;
}) {
  if (!photo) return null;
  const copy = HOME_COPY[locale];
  return (
    <figure className="mt-8">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={photo.file}
        width={photo.width}
        height={photo.height}
        alt={photo.alt[locale]}
        loading="lazy"
        decoding="async"
        className="border-line rounded-card aspect-[21/9] w-full overflow-hidden border object-cover"
      />
      <figcaption className="text-ink-muted mt-2 text-xs">
        {copy.countryPhotoCredit(countryName, photo.author, photo.licence)}
      </figcaption>
    </figure>
  );
}
