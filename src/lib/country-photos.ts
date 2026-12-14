import type { CityPhoto } from "./city-photos";

/**
 * One calm landscape or landmark photograph per destination country, shown as
 * a banner above the city tiles. Same rules as the city photographs: CC0, CC BY
 * or CC BY-SA from Wikimedia Commons, self-hosted under public/photos/countries,
 * credited here and on /photo-credits. A country with no entry shows no banner.
 * Keys are lowercase ISO 3166-1 alpha-2 codes. The Arabic alt text is awaiting
 * a native read.
 */
export const COUNTRY_PHOTOS: Record<string, CityPhoto> = {
  au: {
    file: "/photos/countries/au.webp",
    width: 1024,
    height: 576,
    author: "Dietmar Rabich",
    licence: "CC BY-SA 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Princetown_(AU),_Port_Campbell_National_Park,_Twelve_Apostles_--_2019_--_1043.jpg",
    retrieved: "2026-12-12",
    alt: {
      en: "Limestone sea stacks and surf on the Great Ocean Road coast",
      ar: "أعمدة صخرية كلسية وأمواج على ساحل طريق المحيط العظيم",
    },
  },
  ca: {
    file: "/photos/countries/ca.webp",
    width: 1024,
    height: 576,
    author: "Dietmar Rabich",
    licence: "CC BY-SA 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Banff_National_Park_(AB,_Canada),_Lake_Louise_--_2022_--_2197.jpg",
    retrieved: "2026-12-12",
    alt: {
      en: "Lake Louise with snow-capped mountains and a boathouse",
      ar: "بحيرة لويز مع جبال مكسوة بالثلوج ومرسى للقوارب",
    },
  },
  gb: {
    file: "/photos/countries/gb.webp",
    width: 1024,
    height: 576,
    author: "Julian Herzog",
    licence: "CC BY-SA 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Strandshag_Bay_Derwentwater_Lake_District_2025_01.jpg",
    retrieved: "2026-12-12",
    alt: {
      en: "A white cottage by the still water of Derwentwater in the Lake District",
      ar: "كوخ أبيض عند مياه ديروينتووتر الهادئة في منطقة البحيرات",
    },
  },
  ie: {
    file: "/photos/countries/ie.webp",
    width: 1024,
    height: 576,
    author: "Berthold Werner",
    licence: "CC BY-SA 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Ireland_Cliffs_of_Moher_BW_2025-09-11_14-27-51.jpg",
    retrieved: "2026-12-12",
    alt: {
      en: "O'Brien's Tower on the green clifftop of the Cliffs of Moher",
      ar: "برج أوبراين على قمة جرف أخضر في جروف موهير",
    },
  },
  mt: {
    file: "/photos/countries/mt.webp",
    width: 1024,
    height: 576,
    author: "Frank Vincentz",
    licence: "CC BY-SA 3.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/3.0",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Malta_-_Ghajnsielem_-_Comino_-_Blue_Lagoon_(Comino)_04_ies.jpg",
    retrieved: "2026-12-12",
    alt: {
      en: "Clear turquoise water below limestone cliffs on Comino",
      ar: "مياه فيروزية صافية تحت جروف كلسية في جزيرة كومينو",
    },
  },
  nz: {
    file: "/photos/countries/nz.webp",
    width: 1024,
    height: 576,
    author: "Krzysztof Golik",
    licence: "CC BY-SA 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Milford_Sound_in_Fiordland_National_Park_12.jpg",
    retrieved: "2026-12-12",
    alt: {
      en: "Mitre Peak and mountains rising above Milford Sound",
      ar: "قمة مايتر والجبال المرتفعة فوق ميلفورد ساوند",
    },
  },
  us: {
    file: "/photos/countries/us.webp",
    width: 1024,
    height: 576,
    author: "Mgimelfarb",
    licence: "CC0",
    licenceUrl: "http://creativecommons.org/publicdomain/zero/1.0/deed.en",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Grand_Canyon_South_Rim_at_Sunset.jpg",
    retrieved: "2026-12-12",
    alt: {
      en: "The Grand Canyon rim glowing at sunset",
      ar: "حافة غراند كانيون متوهجة عند الغروب",
    },
  },
};

export function countryPhoto(code: string): CityPhoto | undefined {
  return COUNTRY_PHOTOS[code.toLowerCase()];
}
