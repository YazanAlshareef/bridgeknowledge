# City photo candidates

A candidate list only. Nothing here is on the website. Each entry in `cities.json`
is a real Wikimedia Commons file. Licence fields are copied from the Commons API
(`extmetadata`, re-read on 1 Dec 2026). Each entry has a `verdict` from a visual
check of a 1000 px thumbnail, and any crop or condition is in its `crop` and
`concern` fields.

## Policy applied

- Tier 1 only: photographs of **cities**, never of a school (`docs/design/V2_DIRECTION.md`, photo policy).
- Licences accepted: CC0, Public domain, CC BY (any version) and CC BY-SA (any version, `share_alike: true`). NC, ND and unknown licences rejected.
- At least 2400 px wide, landscape, real photographs, daytime or golden-hour light, no recognisable close-up faces, no visible advertising, logos, watermarks or text overlays, not a collage.
- Verdicts: `usable` (fits without conditions), `usable_with_condition` (only with the crop, card-only or owner condition given), `reject` (not used).
- BY-SA photos used as resized tiles are adaptations. `/photo-credits` must keep stating the BY-SA version and link the licence.

## Counts

- 28 entries: 27 city tiles across 16 cities, plus 1 London hero alternative.
- Of the 27 tiles: 7 usable, 11 usable with a condition, 9 rejected.
- Cities with at least one usable or conditional tile (15): Austin, Boulder, Brisbane, Calgary, Canterbury, Cork, Galway, Gold Coast, Halifax, Liverpool, Ottawa, Perth, Philadelphia, St Julian's, Victoria.
- Cities with none found (7): Adelaide (both candidates rejected: 1926 and 1933 black-and-white glass negatives), Southampton, Lancaster, Hamilton, Mount Maunganui, Christchurch, Rotorua. Reasons are in `none_found`.

## Ranked best per city

1. Brisbane: Brisbane Skytower and Skylines of Brisbane CBD from Kangaroo Point, Queensland 02 (hero-grade; crop 4:3 to 16:9)
2. Gold Coast: Gold Coast Skyline Dec 2013 (hero-capable)
3. Ottawa: Ottawa skyline 2018 (crop bottom 20%)
4. Calgary: Downtown Calgary skyline (hero-capable under a scrim)
5. Halifax: Halifax skyline (clean winter aerial)
6. Austin: Austin, Texas Skyline 2018 (crop to 5320x2993)
7. Liverpool: Liverpool Skyline 5384542 (crop bottom 30%)
8. Canterbury: Canterbury Cathedral 8239838 (card; crop 16:9)
9. Boulder: Pearl Street, Downtown Boulder (card only; crop 16:9)
10. Philadelphia: Philadelphia Skyline as seen from McNeil Building (card only; crop bottom 25%)
11. Cork: View of Cork City from Bell's Field (card only; crop lower 60%)
12. Perth: Perth CBD from Mill Point (16:9 crop around the towers; dusk light)
13. St Julian's: Saint Julians Malta panoramio (5) (crop x 20% to 100%, y 0% to 78%)
14. Galway: Cathedral and Salmon Weir Bridge (crop 16:9)
15. Victoria: Waterfront and skyline of Victoria, BC (owner call; not for the hero)

## Existing photos on main

The 15 self-hosted city photos on main are: London, Oxford, Dublin, Toronto, Sydney, Melbourne, Auckland, Edinburgh, Manchester, Brighton, Sliema, Vancouver, Montreal, New York, Boston. None of the candidate cities above has one, except London. The London candidate here is a hero alternative only. It is the same City Hall viewpoint as the current London tile (Diliff, 2008), so it is a new year, not a new view.

## Owner decisions

1. Which tier 1 city photos to add. Nothing is added until the owner chooses.
2. London hero alternative: same viewpoint as the current London tile. Under the hero scrim it is very pale next to the Thames sunrise. Decide whether to replace the hero.
3. Victoria: the legible "EMPRESS" hotel sign and the crowds mean it is an owner call. Not for the hero.
4. School photos stay blocked until the owner decides. No school photo is in this list.
5. The Arabic alt text and label for any new photo await a native read (D-0070).

## How to check

Each entry's `commons_page_url` opens the Commons page with its licence. A checker should confirm the licence there and in the API, not from this file.
