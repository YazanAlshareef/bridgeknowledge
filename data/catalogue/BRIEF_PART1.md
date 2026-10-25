# Catalogue v0, Part 1: the research brief

For a fresh session started from the Claude app on the branch `claude/catalogue-v0-research` (read this file, then
`AGENTS.md` and `CLAUDE.md`). Labels in every answer: VERIFIED = you fetched or ran it and read the output; REPORTED =
someone said it; UNVERIFIED = nobody checked. This session is research and a reviewable data file only: **no database,
no migration, no schema change, no importer, nothing on production.** Migrations are owned by one session at a time.
Do not merge anything. Do not open a pull request. Never read `.env*` files. No secrets anywhere.

## Goal (the owner's)

Replace the 20 invented demo schools with a small set of real schools, so the site works as an MVP the owner can show to
schools being contracted. Contracts are not signed yet, so public information only.

## Rules (non-negotiable)

- Facts only from each school's **own official site** and, for accreditation, the **accreditor's own public register**.
  Record the exact source URL and the date checked for every fact group.
- Competitor and aggregator sites (Masiratna, Edvoy, LSI and the like) are **not sources**; their text and design are
  never copied.
- Descriptions in your **own words** from the facts. Never copy a school's marketing text.
- Money: integer minor units in the school's **own currency**, exactly as published. No conversion. A "from" price, or a
  per-week price with conditions, is stored with that meaning; if unclear, mark UNVERIFIED and write no number.
- No invented ratings, reviews, rankings, start dates, accreditations or "partner" claims. Every school carries the
  visible label "Information from the school's website, checked on <date>. Not yet an official partner." (EN and AR; the
  Arabic is awaiting a native read.)
- A school's photos and logos belong to the school: **do not download or copy them.** Record only candidates: open-licence
  images (Wikimedia Commons CC0 / CC BY / CC BY-SA) with author, licence, link and attribution, or destination photos
  labelled as the city. Otherwise `media` is empty and the page keeps its generated tile.
- Fetch politely (a few requests per site), respect `robots.txt` and the terms. If a site blocks fetching, record that;
  do not guess.

## Network

First check which hosts answer (a short `curl -sS -o /dev/null -w '%{http_code}'` per host) and report reachable and
unreachable ones. If a host you need is blocked, say the exact host; the owner adds it under the cloud environment's
Network access (Allowed domains) and starts a new session from the app.

Hosts the owner has allowed (check each): commons.wikimedia.org, upload.wikimedia.org, creativecommons.org,
www.britishcouncil.org, www.englishuk.com, www.languagescanada.ca, www.englishaustralia.com.au, www.neas.org.au,
www.mei.ie, www.qqi.ie, www.feltom.com, www.eltcouncil.edu.mt, www.cea-accredit.org, www.bellerbys.com,
www.embassyenglish.com, www.kaplaninternational.com, www.atlaslanguageschool.com, www.corkenglishcollege.ie,
www.ecenglish.com, www.ilac.com, www.ilsc.com, www.els.edu.

## Tasks

1. Choose 8-10 real, well-established language schools or colleges that serve Gulf students, over at least 4 destinations
   and at least 2 school types, with 3 lines each on why. Prefer clearly published prices and an accreditation you can
   verify on the accreditor's own register. (`schools.v0.json` already lists candidates by name and site only, picked
   from general knowledge; every fact in it is UNVERIFIED until you check it.)
2. Fill `data/catalogue/schools.v0.json` (fields as in `schools.v0.template.json` and the README), each fact with its
   source URL and `checkedOn`, and a VERIFIED / UNVERIFIED mark per field group.
3. Check the schema-fit and API-shape analysis in `data/catalogue/README.md` against `src/server/db/schema/catalog.ts`
   and the `/api/v1/schools` mapper; correct it where it is wrong.
4. Report everything you could not verify and any school whose site blocked fetching. Do not guess.
5. Validate the JSON files parse. Add a validation script under `scripts/` only if it is trivial and needs no database.

## Git

Commit with descriptive messages ending with:

```
Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01KQeDdZrLWAoLox1qJHAbhv
```

Push only to `claude/catalogue-v0-research` and prove it with `git ls-remote`. Run `pnpm format` on files you add if the
toolchain is installed.

## Return (plain, short, for a non-coder owner)

The schools with why chosen; reachable and unreachable hosts; VERIFIED vs UNVERIFIED per school; the schema-fit table;
the smallest schema change; the branch and head SHA; and the one thing the owner must do next.
