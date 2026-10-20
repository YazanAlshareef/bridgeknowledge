/**
 * Page-level search-engine settings shared by more than one page.
 *
 * A signed-in page, a sign-in form or a person's saved list has nothing for a
 * search engine to index, and an indexed `/dashboard` is only ever a login
 * redirect. `robots.txt` asks crawlers to stay out; this tells the ones that
 * arrive anyway (from a link) to leave the page out of results.
 */
export const NO_INDEX = { index: false, follow: false } as const;
