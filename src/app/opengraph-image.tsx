import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { ImageResponse } from "next/og";

import { color } from "@/design/tokens";

/**
 * The picture a shared link shows (Open Graph and Twitter cards).
 *
 * Flat "Ink & Paper": the band colour, the brand in Plex, one line of what the
 * site does, a short accent rule. No gradient, no texture, no stock image. It
 * is English only: Arabic needs its own font and shaping inside this renderer,
 * and a card that shows the brand correctly beats one that shows Arabic badly.
 * Every colour comes from `src/design/tokens.ts`.
 */
export const alt =
  "Bridge Knowledge: find, compare and apply to English language schools";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * Read from the installed package at build time: this route has nothing
 * dynamic, so Next renders it once during `next build` and serves the PNG as a
 * static file. No font file is needed at runtime.
 */
const FONT_DIR = join(
  process.cwd(),
  "node_modules/@fontsource/ibm-plex-sans/files",
);

export default async function OpenGraphImage() {
  const [regular, semibold] = await Promise.all([
    readFile(join(FONT_DIR, "ibm-plex-sans-latin-400-normal.woff")),
    readFile(join(FONT_DIR, "ibm-plex-sans-latin-600-normal.woff")),
  ]);

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0 96px",
        background: color.band.light,
        color: color["band-ink"].light,
        fontFamily: "Plex",
      }}
    >
      <div
        style={{
          width: 96,
          height: 8,
          background: color["band-accent"].light,
        }}
      />
      <div
        style={{
          marginTop: 40,
          fontSize: 104,
          fontWeight: 600,
          letterSpacing: "-0.02em",
        }}
      >
        Bridge Knowledge
      </div>
      <div
        style={{
          marginTop: 28,
          fontSize: 44,
          lineHeight: 1.3,
          maxWidth: 900,
          color: color["band-muted"].light,
        }}
      >
        Find, compare and apply to English language schools abroad.
      </div>
    </div>,
    {
      ...size,
      fonts: [
        { name: "Plex", data: regular, weight: 400, style: "normal" },
        { name: "Plex", data: semibold, weight: 600, style: "normal" },
      ],
    },
  );
}
