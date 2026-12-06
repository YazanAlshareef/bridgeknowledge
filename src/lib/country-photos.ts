import type { CityPhoto } from "./city-photos";

/**
 * One calm landscape or landmark photograph per destination country, shown as
 * a banner above the city tiles. Same rules as the city photographs: CC0, CC BY
 * or CC BY-SA from Wikimedia Commons, self-hosted under public/photos/countries,
 * credited here and on /photo-credits. A country with no entry shows no banner.
 * Keys are lowercase ISO 3166-1 alpha-2 codes. The Arabic alt text is awaiting
 * a native read.
 */
export const COUNTRY_PHOTOS: Record<string, CityPhoto> = {};

export function countryPhoto(code: string): CityPhoto | undefined {
  return COUNTRY_PHOTOS[code.toLowerCase()];
}
