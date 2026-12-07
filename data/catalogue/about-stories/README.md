# About stories (research drafts)

Short "About" texts and open-licence photo candidates for published school pages.
One file per batch: `batch-1.json`, `batch-2.json`, ...

**Status: research drafts. Nothing here is loaded into the database yet.** The
catalogue importer does not read this folder. A later, reviewed change will
decide how and whether these texts are loaded. The Arabic text still needs a
native reader.

**Canonical copies.** The files in this folder on the branch
`daily/about-stories-load-1` are now the canonical stories. The
`daily/about-batch-N` branches are superseded: five Arabic texts were corrected
here (digits, Wi-Fi and one programme name written in Arabic, a street name
dropped from IH Malta, and two claims at BROWNS and Galway now attributed to
the school), so do not copy a file back from those branches.

## Folding the stories into a merged file (later, by the owner's decision)

Nothing reads this folder on its own: not the importer, not the deploy. Only
`scripts/merge-catalogue.ts` reads it, and only when asked:

```bash
pnpm catalogue:merge --out /tmp/merged-with-stories.json --about-stories
pnpm catalogue:validate /tmp/merged-with-stories.json
```

There is no default output path. Writing the result over
`data/catalogue/schools.merged.json` gives that file a new fingerprint, and the
next approved load (D-0067) then re-applies the whole file, so do that only as
part of the planned load (`docs/design/ABOUT_STORIES_LOAD_PLAN.md`), never by
accident. The merge copies `slug`, `about_en`, `about_ar`, `about_ar_status`,
`checked_on` and `source_urls`; `photos` and `notes` are never copied. A story
must match its school row (same name, website and country, and the row must be
`ready`) or the merge stops. The output file is written only when the dataset
has no violations.

**For the data PR that does the load.** This PR deliberately leaves out the
plan's "regenerated merged file". The merge writes `JSON.stringify` output,
which is byte-different from the committed, Prettier-formatted
`schools.merged.json`: run `pnpm exec prettier --write` on the regenerated file
before computing its sha256 (D-0067), and compute the fingerprint from the
formatted bytes that will be committed.

## Fields (each batch is an array of objects)

| Key               | Meaning                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `slug`            | School slug in `data/catalogue/schools.merged.json`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `school_name`     | Name as in the catalogue.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `country`         | Country of the school.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `website_url`     | The school's website address from the catalogue.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `source_urls`     | The exact pages of the school's own site that the text was written from. No other site is used as a source of facts.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `checked_on`      | Date the pages were read (YYYY-MM-DD).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `about_en`        | 80 to 150 words where the page body supports it (shorter is fine; never padded), plain English, in our own words, third person. Every statement rests on facts stated in the body or footer of the school's own page; never navigation-menu labels (course lists, exam or teacher-training programme names, accommodation types, handbook or programme labels), which are left out. A fact taken from the footer (street address, disclaimer) is noted in `notes`. No superlatives, accreditation claims, prices, rankings or quotes. The line "Summary based on the school's website, checked on ..." is added by the site later and is not in this text.                               |
| `about_ar`        | Arabic version of the same facts. Western digits; a language school is «معهد» (glossary G-21); every Latin name or term (school, place, programme, exam) is isolated with U+2068 before and U+2069 after (`docs/ARABIC_STYLE.md` section 11), written as `\u2068` and `\u2069` escapes in the JSON; passes `checkString` in `tests/unit/arabic-style-check.ts`.                                                                                                                                                                                                                                                                                                                          |
| `about_ar_status` | Always `"awaiting native read"` until a native Arabic reader has checked it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `photos`          | Either an array of photo candidates or the string `"none found"`. A candidate has the Commons file page URL, licence, licence URL, author, `credit` (the Commons credit line), size in pixels, date, `commons_description` (the file's Commons description), and `shows_school` (whether it clearly shows that school, with caveats). Only CC0, CC BY, CC BY-SA or public domain with a named author are listed. Nothing is downloaded into the repo; a candidate needs a human check before use. Images from a school's own site are never used. A file whose identity cannot be confirmed is not listed as a candidate: it is recorded in `notes` as REJECTED, with its licence facts. |
| `notes`           | Confidence notes: robots.txt result, what was left out and why, anything not verified, and any difference from the existing catalogue data.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

## Method

For each school: robots.txt read first and obeyed, at least 3 seconds between
requests to one host, at most 4 pages per school. Commons searches were run at
no more than one request per 10 seconds.

## Status (2026-12-07)

The data and loader step 1 are ready for review. Nothing is loaded: `schools.merged.json` is unchanged, so the live site shows none of these stories. Before any load, three things must still happen: a native Arabic reader checks the Arabic text; loader PR 2 adds migration 0027 (`description_checked_on`) and the importer; and PR 3 adds the page label.
