/**
 * Icon path data for `Icon` (src/components/ui/icon.tsx).
 *
 * Traced from Lucide (https://lucide.dev), licensed ISC; some of the icons
 * below derive from Feather (MIT). Both licence texts are in
 * THIRD_PARTY_NOTICES.md at the repository root.
 *
 * Every icon is drawn on a 24 x 24 grid and is a list of SVG path `d`
 * strings. The source SVGs also use `<circle>` and `<rect>`; those are
 * rewritten here as equivalent arcs so the whole set is one shape (a string
 * list), which keeps the component trivial and the test loop honest.
 *
 * Adding an icon: copy the shapes from lucide.dev, add the name here, and add
 * it to DIRECTIONAL in icon.tsx only if it points somewhere (arrows, chevrons).
 */
export const ICON_PATHS = {
  search: [
    "m21 21-4.34-4.34",
    // circle cx=11 cy=11 r=8
    "M3 11a8 8 0 1 0 16 0a8 8 0 1 0-16 0",
  ],
  x: ["M18 6 6 18", "m6 6 12 12"],
  eye: [
    "M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0",
    // circle cx=12 cy=12 r=3
    "M9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0",
  ],
  "eye-off": [
    "M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49",
    "M14.084 14.158a3 3 0 0 1-4.242-4.242",
    "M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143",
    "m2 2 20 20",
  ],
  check: ["M20 6 9 17l-5-5"],
  plus: ["M5 12h14", "M12 5v14"],
  minus: ["M5 12h14"],
  "chevron-down": ["m6 9 6 6 6-6"],
  "chevron-up": ["m18 15-6-6-6 6"],
  "chevron-left": ["m15 18-6-6 6-6"],
  "chevron-right": ["m9 18 6-6-6-6"],
  "arrow-left": ["m12 19-7-7 7-7", "M19 12H5"],
  "arrow-right": ["M5 12h14", "m12 5 7 7-7 7"],
  "external-link": [
    "M15 3h6v6",
    "M10 14 21 3",
    "M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6",
  ],
  heart: [
    "M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5",
  ],
  "sliders-horizontal": [
    "M10 5H3",
    "M12 19H3",
    "M14 3v4",
    "M16 17v4",
    "M21 12h-9",
    "M21 19h-5",
    "M21 5h-7",
    "M8 10v4",
    "M8 12H3",
  ],
  "map-pin": [
    "M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0",
    // circle cx=12 cy=10 r=3
    "M9 10a3 3 0 1 0 6 0a3 3 0 1 0-6 0",
  ],
  calendar: [
    "M8 2v3",
    "M16 2v3",
    // rect x=3 y=3 width=18 height=18 rx=2
    "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z",
    "M3 9h18",
  ],
  clock: [
    // circle cx=12 cy=12 r=10
    "M2 12a10 10 0 1 0 20 0a10 10 0 1 0-20 0",
    "M12 6v6l4 2",
  ],
  "book-open": [
    "M12 5v16",
    "M20.001 19A2 2 0 0 0 22 17V5a2 2 0 0 0-1.999-2L16 3.002A5 5 0 0 0 12 5a5 5 0 0 0-4-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 1.999 2H8a5 5 0 0 1 4 2 5 5 0 0 1 4-2z",
  ],
  "graduation-cap": [
    "M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z",
    "M22 10v6",
    "M6 12.5V16a6 3 0 0 0 12 0v-3.5",
  ],
  "bed-double": [
    "M2 20v-8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8",
    "M4 10V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4",
    "M12 4v6",
    "M2 18h20",
  ],
  user: [
    "M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2",
    // circle cx=12 cy=7 r=4
    "M8 7a4 4 0 1 0 8 0a4 4 0 1 0-8 0",
  ],
  menu: ["M4 5h16", "M4 12h16", "M4 19h16"],
  languages: [
    "m5 8 6 6",
    "m4 14 6-6 2-3",
    "M2 5h12",
    "M7 2h1",
    "m22 22-5-10-5 10",
    "M14 18h6",
  ],
  "message-square": [
    "M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z",
  ],
  info: [
    // circle cx=12 cy=12 r=10
    "M2 12a10 10 0 1 0 20 0a10 10 0 1 0-20 0",
    "M12 16v-4",
    "M12 8h.01",
  ],
  // Lucide renamed this one `triangle-alert`; the product name stays the
  // brief's `alert-triangle`.
  "alert-triangle": [
    "m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3",
    "M12 9v4",
    "M12 17h.01",
  ],
  copy: [
    // rect x=8 y=8 width=14 height=14 rx=2
    "M10 8h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2z",
    "M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2",
  ],
  loader: [
    "M12 2v4",
    "m16.2 7.8 2.9-2.9",
    "M18 12h4",
    "m16.2 16.2 2.9 2.9",
    "M12 18v4",
    "m4.9 19.1 2.9-2.9",
    "M2 12h4",
    "m4.9 4.9 2.9 2.9",
  ],
} as const satisfies Record<string, readonly string[]>;

export type IconName = keyof typeof ICON_PATHS;
