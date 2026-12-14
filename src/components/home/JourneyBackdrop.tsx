import { getImageProps } from "next/image";

import { ScrollBackdrop } from "@/components/visual/ScrollBackdrop";
import { CITY_PHOTOS } from "@/lib/city-photos";

/**
 * Three city photographs behind the journey band (D-0078), already credited on
 * the photo credits page through `CITY_PHOTOS`. The first shows with no
 * script; `ScrollBackdrop` crossfades to the others as the band is scrolled.
 * Plain `<img>` from `getImageProps` with the files as they are (already
 * webp), lazy because the band is below the fold: the hero keeps the only
 * high-priority image. `bg-hero-scrim` sits over all of them at an opacity
 * `tests/unit/scroll-backdrop.test.tsx` measures against the brightest pixel.
 */
export const BACKDROP_CITIES = ["oxford", "toronto", "sydney"] as const;

const passThrough = ({ src }: { src: string }) => src;

export function JourneyBackdrop() {
  return (
    <ScrollBackdrop count={BACKDROP_CITIES.length}>
      {BACKDROP_CITIES.map((city, index) => {
        const photo = CITY_PHOTOS[city];
        const { props } = getImageProps({
          src: photo.file,
          alt: "",
          width: photo.width,
          height: photo.height,
          sizes: "100vw",
          loader: passThrough,
          loading: "lazy",
        });
        return (
          // eslint-disable-next-line @next/next/no-img-element -- the optimiser is bypassed on purpose (passThrough)
          <img
            key={city}
            {...props}
            alt=""
            data-slide={index}
            className="bk-backdrop-slide absolute inset-0 size-full object-cover"
          />
        );
      })}
      <div className="bg-hero-scrim absolute inset-0 opacity-90" />
    </ScrollBackdrop>
  );
}
