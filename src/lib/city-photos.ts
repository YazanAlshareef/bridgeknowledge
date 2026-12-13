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
  adelaide: {
    file: "/photos/cities/adelaide.webp",
    width: 1024,
    height: 576,
    author: "Yu Chu Chin",
    licence: "CC BY-SA 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Adelaide_CBD_skyline_across_the_River_Torrens,_July_2026_(028A8463).jpg",
    retrieved: "2026-12-12",
    alt: {
      en: "The Adelaide city skyline across the River Torrens on a clear day",
      ar: "أفق مدينة أديلايد عبر نهر تورنس في يوم صافٍ",
    },
  },
  austin: {
    file: "/photos/cities/austin.webp",
    width: 1024,
    height: 576,
    author: "Quintin Soloviev",
    licence: "CC BY 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by/4.0",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Skyline_of_Austin,_Texas_(cropped).jpg",
    retrieved: "2026-12-12",
    alt: {
      en: "Downtown Austin towers beside the river seen from above",
      ar: "أبراج وسط أوستن بجانب النهر من الأعلى",
    },
  },
  boulder: {
    file: "/photos/cities/boulder.webp",
    width: 1024,
    height: 576,
    author: "Tyler Cipriani",
    licence: "CC BY-SA 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Flatirons_Sunrise.jpg",
    retrieved: "2026-12-12",
    alt: {
      en: "The Flatirons rock slabs above Boulder glowing at sunrise",
      ar: "صخور فلاترونز فوق بولدر تتوهج عند الشروق",
    },
  },
  brisbane: {
    file: "/photos/cities/brisbane.webp",
    width: 1200,
    height: 675,
    author: "King Eliot",
    licence: "CC0",
    licenceUrl: "http://creativecommons.org/publicdomain/zero/1.0/deed.en",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Brisbane_skyline_from_Kangaroo_Point.jpg",
    retrieved: "2026-12-12",
    alt: {
      en: "The Brisbane skyline lit up beside the river at night",
      ar: "أفق بريزبن المضاء بجانب النهر ليلًا",
    },
  },
  calgary: {
    file: "/photos/cities/calgary.webp",
    width: 1200,
    height: 675,
    author: "CocoRoux",
    licence: "CC BY-SA 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Bow_River_Bridge_and_Calgary_Skyline.jpg",
    retrieved: "2026-12-12",
    alt: {
      en: "The Calgary skyline seen across a footbridge over the Bow River",
      ar: "أفق كالغاري من فوق جسر للمشاة على نهر باو",
    },
  },
  canterbury: {
    file: "/photos/cities/canterbury.webp",
    width: 1024,
    height: 576,
    author: "Suicasmo",
    licence: "CC BY-SA 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Canterbury_cathedral_20160901.jpg",
    retrieved: "2026-12-12",
    alt: {
      en: "The towers of Canterbury Cathedral against a blue sky",
      ar: "أبراج كاتدرائية كانتربري أمام سماء زرقاء",
    },
  },
  christchurch: {
    file: "/photos/cities/christchurch.webp",
    width: 1024,
    height: 576,
    author: "Michal Klajban",
    licence: "CC BY-SA 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Christchurch_Arts_Centre,_Christchurch,_New_Zealand.jpg",
    retrieved: "2026-12-12",
    alt: {
      en: "The Gothic Revival Arts Centre in Christchurch at dusk",
      ar: "مركز الفنون القوطي في كرايستشيرش عند الغروب",
    },
  },
  cork: {
    file: "/photos/cities/cork.webp",
    width: 1200,
    height: 675,
    author: "KlausFoehl",
    licence: "CC BY-SA 3.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/3.0",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Cork_City_Hall01_2009-04-30.jpg",
    retrieved: "2026-12-12",
    alt: {
      en: "Cork City Hall beside the River Lee in evening light",
      ar: "قاعة مدينة كورك بجانب نهر لي في ضوء المساء",
    },
  },
  galway: {
    file: "/photos/cities/galway.webp",
    width: 1024,
    height: 576,
    author: "Marathon",
    licence: "CC BY-SA 2.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/2.0",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:The_Spanish_Arch,_Galway_-_geograph.org.uk_-_7612775.jpg",
    retrieved: "2026-12-12",
    alt: {
      en: "The medieval Spanish Arch in Galway",
      ar: "القوس الإسباني القروسطي في غالواي",
    },
  },
  "gold-coast": {
    file: "/photos/cities/gold-coast.webp",
    width: 1200,
    height: 675,
    author: "Donaldytong",
    licence: "CC BY-SA 3.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/3.0",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Surfers_Paradise_Dec_2013.JPG",
    retrieved: "2026-12-12",
    alt: {
      en: "Gold Coast high-rise towers against a deep blue sky",
      ar: "أبراج شاهقة في غولد كوست أمام سماء زرقاء داكنة",
    },
  },
  halifax: {
    file: "/photos/cities/halifax.webp",
    width: 1024,
    height: 576,
    author: "Dennis Sylvester Hurd",
    licence: "CC0",
    licenceUrl: "http://creativecommons.org/publicdomain/zero/1.0/deed.en",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Day_4_-_Halifax,_Nova_Scotia_(48746022388).jpg",
    retrieved: "2026-12-12",
    alt: {
      en: "The Halifax waterfront and harbour on a clear day",
      ar: "الواجهة البحرية والميناء في مدينة نوفا سكوشا في يوم مشمس",
    },
  },
  lancaster: {
    file: "/photos/cities/lancaster.webp",
    width: 1024,
    height: 576,
    author: "The wub",
    licence: "CC BY-SA 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Lancaster_Castle_-_2023-03-25.jpg",
    retrieved: "2026-12-12",
    alt: {
      en: "The gatehouse of Lancaster Castle under a blue sky",
      ar: "البوابة الرئيسية لقلعة لانكستر تحت سماء زرقاء",
    },
  },
  liverpool: {
    file: "/photos/cities/liverpool.webp",
    width: 1024,
    height: 576,
    author: "Beverley Goodwin",
    licence: "CC BY 2.0",
    licenceUrl: "https://creativecommons.org/licenses/by/2.0",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Liverpool_Pier_Head_from_ALbert_Dock.jpg",
    retrieved: "2026-12-12",
    alt: {
      en: "The Royal Liver Building and the Albert Dock in Liverpool",
      ar: "مبنى رويال ليفر ورصيف ألبرت في ليفربول",
    },
  },
  "mount-maunganui": {
    file: "/photos/cities/mount-maunganui.webp",
    width: 1200,
    height: 675,
    author: "Bahnfrend",
    licence: "CC BY-SA 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Mount_Maunganui_Main_Beach,_2013_(05).jpg",
    retrieved: "2026-12-12",
    alt: {
      en: "Main Beach at Mount Maunganui with the island beyond",
      ar: "الشاطئ الرئيسي في ماونت مونغانوي وخلفه الجزيرة",
    },
  },
  ottawa: {
    file: "/photos/cities/ottawa.webp",
    width: 1024,
    height: 576,
    author: "David Samuel",
    licence: "CC BY-SA 3.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/3.0",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Parliament_Hill,_Ottawa.jpg",
    retrieved: "2026-12-12",
    alt: {
      en: "Parliament Hill above the Ottawa River",
      ar: "تلة البرلمان فوق نهر أوتاوا",
    },
  },
  perth: {
    file: "/photos/cities/perth.webp",
    width: 1024,
    height: 576,
    author: "Dietmar Rabich",
    licence: "CC BY-SA 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Perth_(AU),_Elizabeth_Quay_Bridge_--_2019_--_0346-8_(crop_2).jpg",
    retrieved: "2026-12-12",
    alt: {
      en: "The Perth skyline and Elizabeth Quay bridge lit at night",
      ar: "أفق بيرث وجسر إليزابيث كي المضاء ليلًا",
    },
  },
  philadelphia: {
    file: "/photos/cities/philadelphia.webp",
    width: 1024,
    height: 576,
    author: "Pierre Blaché",
    licence: "CC0",
    licenceUrl: "http://creativecommons.org/publicdomain/zero/1.0/deed.en",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Philadelphia_skyline_panorama.jpg",
    retrieved: "2026-12-12",
    alt: {
      en: "The Philadelphia skyline reflected in the water at dusk",
      ar: "أفق فيلادلفيا منعكسًا على الماء عند الغسق",
    },
  },
  riyadh: {
    file: "/photos/cities/riyadh.webp",
    width: 1200,
    height: 675,
    author: "B.alotaby",
    licence: "CC BY-SA 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Riyadh_Skyline.jpg",
    retrieved: "2026-12-12",
    alt: {
      en: "The Riyadh skyline with its towers lit at dusk",
      ar: "أفق الرياض وأبراجها المضاءة عند الغسق",
    },
  },
  rotorua: {
    file: "/photos/cities/rotorua.webp",
    width: 1024,
    height: 576,
    author: "Krzysztof Golik",
    licence: "CC BY-SA 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Government_Gardens_in_Rotorua_05.jpg",
    retrieved: "2026-12-12",
    alt: {
      en: "Lawns in the Government Gardens in Rotorua",
      ar: "المروج في حدائق الحكومة في روتوروا",
    },
  },
  "san-diego": {
    file: "/photos/cities/san-diego.webp",
    width: 1200,
    height: 675,
    author: "Eric youtse",
    licence: "CC0",
    licenceUrl: "http://creativecommons.org/publicdomain/zero/1.0/deed.en",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:San_Diego_Skyline_Image.jpg",
    retrieved: "2026-12-12",
    alt: {
      en: "The San Diego skyline across the bay",
      ar: "أفق سان دييغو عبر الخليج",
    },
  },
  southampton: {
    file: "/photos/cities/southampton.webp",
    width: 1200,
    height: 675,
    author: "Colin Park",
    licence: "CC BY-SA 2.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/2.0",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Southampton_-_Bar_Gate_%5E_Guildhall_-_geograph.org.uk_-_7667856.jpg",
    retrieved: "2026-12-12",
    alt: {
      en: "The medieval Bargate in Southampton in winter sun",
      ar: "بوابة بارغيت القروسطية في ساوثهامبتون تحت شمس الشتاء",
    },
  },
  "st-julians": {
    file: "/photos/cities/st-julians.webp",
    width: 1024,
    height: 576,
    author: "Diego Delso",
    licence: "CC BY-SA 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Bah%C3%ADa_de_Spinola,_San_Juli%C3%A1n,_isla_de_Malta,_Malta,_2021-08-25,_DD_14.jpg",
    retrieved: "2026-12-12",
    alt: {
      en: "Small boats in Spinola Bay in St Julian's",
      ar: "قوارب صغيرة في خليج سبينولا في سانت جوليانز",
    },
  },
  victoria: {
    file: "/photos/cities/victoria.webp",
    width: 1024,
    height: 576,
    author: "DXR",
    licence: "CC BY-SA 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:The_Empress_and_Inner_Harbour,_Victoria,_southwest_view_20240827_2.jpg",
    retrieved: "2026-12-12",
    alt: {
      en: "The Empress Hotel above the Inner Harbour in Victoria",
      ar: "فندق إمبريس فوق الميناء الداخلي في فيكتوريا",
    },
  },
};

/** The photo for a city slug, or undefined. */
export function cityPhoto(slug: string): CityPhoto | undefined {
  return CITY_PHOTOS[slug];
}
