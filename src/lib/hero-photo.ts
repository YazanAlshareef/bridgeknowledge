/**
 * The photograph behind the homepage hero (D-0070), self-hosted under
 * public/photos/hero and recorded the way src/lib/city-photos.ts records the
 * city tiles: who took it, under which licence and where from. The licence is
 * CC0 (no obligation), but the hero still carries a visible label and a credit
 * link, because the photo policy asks for both. tests/unit/hero-photo.test.tsx
 * holds the record to CC0, CC BY or CC BY-SA, checks the files and sizes, and
 * measures the scrim over it. The Arabic alt text and label are awaiting a
 * native read.
 *
 * To replace it (the owner may, at any time): drop two webp files (1280 and
 * 1920 wide, at most 250 KB each) in public/photos/hero, and change this
 * record. Keep the label true: it says what the picture is.
 */
export type HeroPhoto = {
  /** Smallest first. The loader in Hero.tsx picks one per requested width. */
  files: ReadonlyArray<{ file: string; width: number; height: number }>;
  author: string;
  licence: string;
  licenceUrl: string;
  sourceUrl: string;
  retrieved: string;
  alt: { en: string; ar: string };
  /** The visible caption: what the picture is. */
  label: { en: string; ar: string };
  /** The Arabic strings above have not been read by a native speaker yet. */
  arabicAwaitingNativeRead: boolean;
};

export const HERO_PHOTO: HeroPhoto = {
  files: [
    { file: "/photos/hero/thames-sunrise-1280.webp", width: 1280, height: 720 },
    {
      file: "/photos/hero/thames-sunrise-1920.webp",
      width: 1920,
      height: 1080,
    },
  ],
  author: "Pierre Blaché",
  licence: "CC0",
  licenceUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
  sourceUrl:
    "https://commons.wikimedia.org/wiki/File:Thames_at_sunrise,_London.jpg",
  retrieved: "2026-11-21",
  alt: {
    en: "The River Thames in London at sunrise, with the riverside buildings in silhouette under a pink and orange sky",
    ar: "نهر التيمز في لندن عند الشروق، ومباني الضفة ظلال أمام سماء وردية وبرتقالية",
  },
  label: {
    en: "Photo of London, UK",
    ar: "صورة لمدينة لندن، المملكة المتحدة",
  },
  arabicAwaitingNativeRead: true,
};
