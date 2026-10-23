import type { Locale } from "@/lib/locale";

/**
 * Switching language without a page reload.
 *
 * The toggle used to be a plain form post that answered with a redirect, so
 * every switch was a full reload: the scroll position and anything half typed
 * were lost, and, because the webfonts are `font-display: optional`, the other
 * language's fonts were only asked for AFTER the reload. A face that is not
 * there within the browser's short block period is not used for that view, so
 * the first page in the new language was drawn in the fallback face and then
 * kept it. (The fonts stay `optional` on purpose: a late swap re-wraps
 * headlines and moved the layout, D-0035.)
 *
 * The fix is to do the work in the right order, in the page you are already on:
 *
 *  1. Ask for the new language's fonts, and at the same time tell the server
 *     (which sets the cookie and the account's language).
 *  2. Wait for both, but never longer than `maxWaitMs` for the fonts: a slow
 *     network shows the old language a moment longer, not a broken page.
 *  3. Go to the same page in the other language's address, in place (no
 *     reload, no scroll to the top). The fonts are already loaded faces on this
 *     document, so the new render uses them at once, and the scroll position,
 *     focus and typed values are kept; the address bar, a reload and a copied
 *     link now all name the new language.
 *
 * If anything fails (no `fetch`, the server refuses, the network is down) the
 * ordinary form post is used, exactly as before, so the switch always works. It
 * also works with no JavaScript at all.
 */

/** One face to have ready before the language changes. */
export interface FontToWarm {
  family: string;
  weight: number;
  /** A character in the face's `unicode-range`, so the right file is chosen. */
  sample: string;
}

const WEIGHTS = [400, 500, 600] as const;

/**
 * What a page in `locale` draws its text in. Arabic pages also set digits and
 * Latin words in Plex Sans, at 400 and 600 (see the preloads in the layout).
 */
export function fontsFor(locale: Locale): FontToWarm[] {
  if (locale === "ar") {
    return [
      ...WEIGHTS.map((weight) => ({
        family: "IBM Plex Sans Arabic",
        weight,
        sample: "ن",
      })),
      { family: "IBM Plex Sans", weight: 400, sample: "A" },
      { family: "IBM Plex Sans", weight: 600, sample: "A" },
    ];
  }
  return WEIGHTS.map((weight) => ({
    family: "IBM Plex Sans",
    weight,
    sample: "A",
  }));
}

export interface FontSetLike {
  load(font: string, text?: string): Promise<unknown>;
}

/** Start loading every face for `locale`. Never rejects. */
export function warmFonts(
  locale: Locale,
  fonts: FontSetLike | null | undefined,
): Promise<void> {
  if (!fonts) return Promise.resolve();
  return Promise.all(
    fontsFor(locale).map((face) =>
      fonts
        .load(`${face.weight} 1rem "${face.family}"`, face.sample)
        .catch(() => undefined),
    ),
  ).then(() => undefined);
}

export interface LocaleSwitchEnv {
  fonts: FontSetLike | null | undefined;
  /** Tell the server. Resolves true only when it accepted the change. */
  post: (locale: Locale) => Promise<boolean>;
  /**
   * Show the page again in the new language, in place: move to the same page
   * at the other language's address (D-0057) and refresh it there, scroll and
   * typed values kept. Neither alone does it: a refresh asks for the address
   * the router is ON, where the proxy renders `/ar/...` Arabic whatever the
   * cookie says; a move alone leaves the layout, `<html lang>` included, as it
   * was, because the route's tree has not changed.
   */
  navigate: () => void;
  /** The plain form post: a full reload, the pre-JavaScript behaviour. */
  submitForm: () => void;
  /** Resolves after `ms`. */
  wait: (ms: number) => Promise<void>;
}

/** The longest the old language is held while its replacement's fonts load. */
export const FONT_WAIT_MS = 800;

/**
 * Switch to `target`. Returns how it was done, for tests.
 */
export async function switchLocale(
  target: Locale,
  env: LocaleSwitchEnv,
  maxWaitMs: number = FONT_WAIT_MS,
): Promise<"switched" | "form"> {
  let accepted = false;
  try {
    const fontsReady = Promise.race([
      warmFonts(target, env.fonts),
      env.wait(maxWaitMs),
    ]);
    const [ok] = await Promise.all([env.post(target), fontsReady]);
    accepted = ok;
  } catch {
    accepted = false;
  }

  if (!accepted) {
    env.submitForm();
    return "form";
  }
  env.navigate();
  return "switched";
}
