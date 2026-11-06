/**
 * Photographs of CITIES (not of any school), self-hosted under public/photos/cities
 * and recorded here with who took them, under which licence and where from
 * (docs/design/V2_DIRECTION.md, photo policy tier 1). Every file is CC0, CC BY or
 * CC BY-SA from Wikimedia Commons; tests/unit/city-photos.test.ts holds the list
 * to that. A city with no entry keeps the designed gradient tile. The Arabic
 * alt text and credit are awaiting a native read.
 */
export type CityPhoto = {
  file: string;
  width: number;
  height: number;
  author: string;
  licence: string;
  licenceUrl: string;
  sourceUrl: string;
  retrieved: string;
  alt: { en: string; ar: string };
};

export const CITY_PHOTOS: Record<string, CityPhoto> = {
  london: {
    file: "/photos/cities/london.webp",
    width: 1200,
    height: 675,
    author: "Diliff",
    licence: "CC BY-SA 3.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/3.0",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:City_of_London_skyline_from_London_City_Hall_-_Oct_2008.jpg",
    retrieved: "2026-11-01",
    alt: {
      en: "The City of London skyline across the River Thames in daylight",
      ar: "أفق مدينة لندن عبر نهر التيمز في وضح النهار",
    },
  },
  edinburgh: {
    file: "/photos/cities/edinburgh.webp",
    width: 1200,
    height: 675,
    author: "Ad Meskens",
    licence: "CC BY-SA 3.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/3.0",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Edinburgh_Castle_17.jpg",
    retrieved: "2026-11-01",
    alt: {
      en: "Edinburgh Castle on its rock under a blue sky",
      ar: "قلعة إدنبرة فوق صخرتها تحت سماء زرقاء",
    },
  },
  manchester: {
    file: "/photos/cities/manchester.webp",
    width: 1200,
    height: 675,
    author: "Anthony Parkes",
    licence: "CC BY-SA 2.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/2.0",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Manchester_Skyline_-_geograph.org.uk_-_7577148.jpg",
    retrieved: "2026-11-01",
    alt: {
      en: "The Manchester city centre skyline under a blue sky with light clouds",
      ar: "أفق وسط مدينة مانشستر تحت سماء زرقاء",
    },
  },
  oxford: {
    file: "/photos/cities/oxford.webp",
    width: 1200,
    height: 675,
    author: "Emma Reynolds",
    licence: "CC BY-SA 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:The_Radcliffe_Camera,_Oxford_02.jpg",
    retrieved: "2026-11-01",
    alt: {
      en: "The Radcliffe Camera in Oxford against a blue sky",
      ar: "مبنى رادكليف كاميرا في أكسفورد أمام سماء زرقاء",
    },
  },
  brighton: {
    file: "/photos/cities/brighton.webp",
    width: 1200,
    height: 675,
    author: "Arild Vågen",
    licence: "CC BY-SA 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Palace_Pier_April_2018_02.jpg",
    retrieved: "2026-11-01",
    alt: {
      en: "Brighton Palace Pier reaching out over the sea",
      ar: "رصيف برايتون بالاس الممتد فوق البحر",
    },
  },
  dublin: {
    file: "/photos/cities/dublin.webp",
    width: 1024,
    height: 576,
    author: "Yvonne Wakefield",
    licence: "CC BY-SA 2.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/2.0",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Ha%27penny_Bridge,_Dublin_-_geograph.org.uk_-_2823635.jpg",
    retrieved: "2026-11-01",
    alt: {
      en: "The Ha'penny Bridge over the River Liffey in Dublin at dusk",
      ar: "جسر هابني فوق نهر ليفي في دبلن عند الغسق",
    },
  },
  sliema: {
    file: "/photos/cities/sliema.webp",
    width: 1200,
    height: 675,
    author: "Chris Olszewski",
    licence: "CC BY-SA 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Views_of_Valletta_from_Sliema,_Malta,_2026,_01.jpg",
    retrieved: "2026-11-01",
    alt: {
      en: "An evening view across the harbour from Sliema towards Valletta and its lit dome",
      ar: "منظر مسائي عبر الميناء من سليمة باتجاه فاليتا وقبتها المضيئة",
    },
  },
  toronto: {
    file: "/photos/cities/toronto.webp",
    width: 1200,
    height: 675,
    author: "Maksim Sokolov",
    licence: "CC BY-SA 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Toronto_skyline_viewed_from_Trillium_Park.jpg",
    retrieved: "2026-11-01",
    alt: {
      en: "The Toronto skyline and the CN Tower across the water on a clear day",
      ar: "أفق تورنتو وبرج سي إن عبر المياه في يوم مشمس",
    },
  },
  vancouver: {
    file: "/photos/cities/vancouver.webp",
    width: 1024,
    height: 576,
    author: "Suspencewl",
    licence: "CC0",
    licenceUrl: "http://creativecommons.org/publicdomain/zero/1.0/deed.en",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Vancouver_Skyline_September.jpg",
    retrieved: "2026-11-01",
    alt: {
      en: "Downtown Vancouver towers with mountains behind them",
      ar: "أبراج وسط فانكوفر وخلفها الجبال",
    },
  },
  montreal: {
    file: "/photos/cities/montreal.webp",
    width: 1024,
    height: 576,
    author: "abdallahh",
    licence: "CC BY 2.0",
    licenceUrl: "https://creativecommons.org/licenses/by/2.0",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Montreal_skyline_2011.jpg",
    retrieved: "2026-11-01",
    alt: {
      en: "The downtown Montreal skyline beside the St Lawrence River",
      ar: "أفق وسط مونتريال إلى جانب نهر سانت لورانس",
    },
  },
  sydney: {
    file: "/photos/cities/sydney.webp",
    width: 1024,
    height: 576,
    author: "Kgbo",
    licence: "CC BY-SA 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Skyline_of_Sydney_CBD_and_International_Towers_Sydney_across_Cockley_Bay,_Darling_Harbour_in_2016,_01.jpg",
    retrieved: "2026-11-01",
    alt: {
      en: "A Sydney Harbour ferry with the city towers behind it on a sunny day",
      ar: "عبّارة في ميناء سيدني وخلفها أبراج المدينة في يوم مشمس",
    },
  },
  melbourne: {
    file: "/photos/cities/melbourne.webp",
    width: 1024,
    height: 576,
    author: "Donaldytong",
    licence: "CC BY-SA 3.0",
    licenceUrl: "http://creativecommons.org/licenses/by-sa/3.0/",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Melbourne_skyline.jpg",
    retrieved: "2026-11-01",
    alt: {
      en: "The Melbourne skyline across the bay, with sailing boats",
      ar: "أفق ملبورن عبر الخليج مع قوارب شراعية",
    },
  },
  auckland: {
    file: "/photos/cities/auckland.webp",
    width: 1200,
    height: 675,
    author: "Simon_sees",
    licence: "CC BY 2.0",
    licenceUrl: "https://creativecommons.org/licenses/by/2.0",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Skyline_of_Auckland_2012_flickr.jpg",
    retrieved: "2026-11-01",
    alt: {
      en: "The Auckland skyline and the Sky Tower under a clear blue sky",
      ar: "أفق أوكلاند وبرج سكاي تحت سماء زرقاء صافية",
    },
  },
  "new-york": {
    file: "/photos/cities/new-york.webp",
    width: 1200,
    height: 675,
    author: "Percival Kestreltail",
    licence: "CC BY-SA 3.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/3.0",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Lower_Manhattan,_New_York_skyline_from_Liberty_Island_2021.jpg",
    retrieved: "2026-11-01",
    alt: {
      en: "The Lower Manhattan skyline across the water",
      ar: "أفق جنوب مانهاتن عبر المياه",
    },
  },
  boston: {
    file: "/photos/cities/boston.webp",
    width: 1200,
    height: 675,
    author: "Nkon21",
    licence: "CC BY 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by/4.0",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Skyline_of_Downtown_Boston_20240702.jpg",
    retrieved: "2026-11-01",
    alt: {
      en: "Boston harbourfront towers on a sunny day",
      ar: "أبراج واجهة ميناء بوسطن في يوم مشمس",
    },
  },
};

/** The photo for a city slug, or undefined. */
export function cityPhoto(slug: string): CityPhoto | undefined {
  return CITY_PHOTOS[slug];
}
