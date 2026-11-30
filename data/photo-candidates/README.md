# City photo candidates

A candidate list only. Nothing here is on the website. Each entry in `cities.json`
is a real Wikimedia Commons file, with its licence, author and date copied from
the Commons API response (`extmetadata`). Nothing was invented or edited.

## Policy applied

- Tier 1 only: photographs of **cities**, never of a school (`docs/design/V2_DIRECTION.md`, photo policy).
- Licences accepted: CC0, Public domain, CC BY (any version) and CC BY-SA (any version, recorded as `share_alike: true`). NC, ND and unknown licences rejected.
- At least 2400 px wide, landscape, real photographs (not illustrations), daytime or golden-hour light, no recognisable close-up faces, no visible advertising, logos, watermarks or text overlays, not a collage.
- Two Commons searches per city. A city with nothing that passed is listed under `none_found` rather than loosening a rule.
- Each image was viewed as a 1000 px thumbnail before it was listed.

## Counts

- 25 candidates across 14 cities (Cork 1, Victoria 1, Halifax 3, Ottawa 2, Calgary 2, Brisbane 2, Adelaide 2, Perth 1, Philadelphia 2, Austin 2, St Julian's 2, Liverpool 2, Gold Coast 2). Plus 1 London hero alternative.
- No candidates: Boulder, Galway, Southampton, Lancaster, Canterbury, Hamilton, Mount Maunganui, Christchurch, Rotorua. Reasons are in `none_found`.

## Not reviewed

- The 7 published cities that already have a self-hosted photo on `main` (London, Oxford, Dublin, Toronto, Sydney, Melbourne, Auckland) were not compared against their current photo. They get no candidates here. The current photos stay.
- Brisbane, Adelaide, Liverpool and Halifax have many more files than were reviewed. Only the top results were checked.
- The Adelaide files are CC0 State Government historic scans in black and white. They are not current colour photographs.
- The London hero: only one alternative passes (City Hall view). The Waterloo Bridge view and the Canary Wharf night shot fail on light and visible logos.

## Owner decisions needed

1. Whether tier 1 city photos should expand to the cities listed above. Nothing is added until the owner chooses.
2. School photos stay blocked until the owner decides. No school photo is in this list.
3. Whether to replace the current London hero (Thames at sunrise) with the City Hall alternative. D-0070 says a replacement is two webp files and an edit to `src/lib/hero-photo.ts`.
4. Whether to accept the monochrome historic Adelaide scans, or pick colour photos instead.
5. The Arabic alt text and label for any new photo await a native read (D-0070).

## How to check

Each entry's `commons_page_url` opens the Commons page with the licence. A checker should re-read the licence from that page and the API, not from this file.
