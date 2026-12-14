import type { Locale } from "@/lib/locale";

export type CreditsCopy = {
  metaTitle: string;
  metaDescription: string;
  eyebrow: string;
  title: string;
  lead: string;
  tableCity: string;
  heroRow: string;
  tableAuthor: string;
  tableLicence: string;
  tableSource: string;
  source: string;
  note: string;
};

const en: CreditsCopy = {
  metaTitle: "Photo credits",
  metaDescription:
    "Who took the city photographs on Bridge Knowledge, under which licence, and where to find the originals.",
  eyebrow: "Photo credits",
  title: "Photographs of the cities",
  lead: "The photographs on city tiles show the city, not any school. Each is shared under an open licence by the person who took it. Credit is printed on the tile, and the photograph behind the homepage search carries its own caption; the links to the originals and the licences are here.",
  tableCity: "City",
  heroRow: "Homepage banner (London)",
  tableAuthor: "Photographer",
  tableLicence: "Licence",
  tableSource: "Original",
  source: "Wikimedia Commons",
  note: "We resized, cropped and converted each photograph to WebP to fit the tile. A photograph under CC BY-SA keeps that licence; the licence applies to the photograph file only, not to the rest of this site.",
};

const ar: CreditsCopy = {
  metaTitle: "حقوق الصور",
  metaDescription:
    "من التقط صور المدن في بريدج نولدج، وبأي رخصة، وأين تجد الصور الأصلية.",
  eyebrow: "حقوق الصور",
  title: "صور المدن",
  lead: "الصور على بطاقات المدن تعرض المدينة نفسها، وليس أي معهد. كل صورة منشورة برخصة مفتوحة من مصوّرها. اسم المصوّر مكتوب على البطاقة، والصورة خلف البحث في الصفحة الرئيسية عليها تعليقها الخاص، وروابط الصور الأصلية والرخص هنا.",
  tableCity: "المدينة",
  // The two additions for the homepage banner (lead sentence, heroRow) are awaiting a native read.
  heroRow: "صورة الصفحة الرئيسية (لندن)",
  tableAuthor: "المصوّر",
  tableLicence: "الرخصة",
  tableSource: "الأصل",
  source: "ويكيميديا كومنز",
  note: "غيّرنا حجم كل صورة وقصصناها وحوّلناها إلى صيغة ⁦WebP⁩ لتناسب البطاقة. الصورة المنشورة برخصة \u2066CC BY-SA\u2069 تبقى بهذه الرخصة، وتسري الرخصة على ملف الصورة فقط، لا على بقية الموقع.",
};

export const CREDITS_COPY: Record<Locale, CreditsCopy> = { en, ar };
