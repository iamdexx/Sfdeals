# Fix spec: Atlanta (`atlanta_ga`), interim Alpharetta code cases, labeled as Alpharetta

Data Engineer (Product Scout) fix spec. Draft only, no code. Revised 2026-12-13 about 5:08 AM CT with the PM (CEO Advisor) decision:
- **Don't use the unofficial in-rem list.** An unlicensed source in production isn't OK.
- **Alpharetta code cases are fine as an interim, but label them Alpharetta, not Atlanta.** This is the same trust rule as the market relabels (`docs/drafts/fix-market-labels.md`).

Re-verified live 2026-12-13 about 5:05 AM CT. Market key `atlanta_ga` stays unchanged.

**Classification:**
- Config-only for the Alpharetta signal, `addr_field` and the label text.
- Adding a new filter-chip name to the market `ui.sigs` list needs a check of the front-end label maps (see section 3).

Signal weights belong to the Data Analyst. Code Engineer's review (`review/fix-atlanta_ga.review.md`) says the weights stay **tag-only, not hot, until the Data Analyst sets them**.

## Why it publishes nothing
`sfdeals/metro/configs/atlanta_ga.json` on main has one Fulton County parcel layer (`Tax_Parcels_2026/FeatureServer/1`, absentee filter) and **0 signals**. Hot needs at least one non-tag signal, so the market scores 45,944 parcels with 0 hot. Status is ok.

## Interim signal: Alpharetta open code-enforcement complaints (config-only)
- URL: `https://alphagis.alpharetta.ga.us/arcgis/rest/services/OpenData/OpenData_PCE_Full/FeatureServer/0`
- Live 2026-12-13: `where=STATUS_CODE = 'OPEN' AND CASE_TYPE_DESC = 'Code Enforcement-Complaints'` count **103**. A page query ordered by `CA_OBJECT_ID` works; the default `OBJECTID` order fails, so `order` must be set.
- `DATE_ENTERED` is epoch ms. `Location` is a street address such as "2005 Hembree Road". There is no parcel id, so the signal is address-only.
- Proposed block. `label` names Alpharetta, because it is the text shown on the lead:

      {"name": "alpharetta_code_case", "weight": 20, "label": "open code enforcement complaint (City of Alpharetta)",
       "url": "https://alphagis.alpharetta.ga.us/arcgis/rest/services/OpenData/OpenData_PCE_Full/FeatureServer/0",
       "where": "STATUS_CODE = 'OPEN' AND CASE_TYPE_DESC = 'Code Enforcement-Complaints'",
       "order": "CA_OBJECT_ID", "addr_only": true,
       "map": {"addr": "Location", "case": "CASE_NUMBER", "date": "DATE_ENTERED"}}

  - The signal name `alpharetta_code_case` (not `code_case`) keeps the chip text from reading as Atlanta-wide.
  - If the Data Analyst keeps it tag-only for now, add `"tag_only": true`.
- **Also required:** add `"addr_field": "Address"` to the Fulton parcel spec. Without it, address-only signals only match parcels already pulled by the absentee filter, because the situs backfill in `parcels.py` runs only when `addr_field` is set.
- Terms: ArcGIS Server with no item license; robots.txt 404; no terms of use found. Unclear, not banned.
- Payoff is small: 103 cases, Alpharetta only. Alpharetta is in north Fulton County, so the Fulton parcels cover it.

## Labels: every user-facing label must say Alpharetta
| Where | Today | Change |
|---|---|---|
| Signal `label` (shown on lead cards and detail) | none | `"open code enforcement complaint (City of Alpharetta)"` |
| Filter chip / `why` text, from the signal `name` via `human()` in `metro-template.js` and `web/lib/labels.ts` | none | name it `alpharetta_code_case`, which humanizes to "alpharetta code case". Add an explicit label "Alpharetta code case" to both label maps if humanize output is unclear |
| Market `ui.sigs` (filter list in `data/markets.json`) | `["all", "absentee", "out of state"]` | add `"alpharetta code case"` only if the chip must appear |
| `ui.sources` | "Fulton County Tax Parcels 2026 layer (...). Distress layers parked, see docs/sources-atlanta_ga.md." | append "Code cases: City of Alpharetta open code enforcement complaints (Alpharetta only, not City of Atlanta)." |
| `ui.prefc` | "... No code enforcement, tax sale or demolition list is matched yet; ..." | replace that sentence with "Code cases shown are <b>City of Alpharetta</b> open code complaints only. No City of Atlanta code, tax sale or demolition list is matched." |
| Market name `ui.name` + `ui.st` (Next `/m/atlanta_ga` title and H1, classic dropdown) | "Atlanta, GA" | **Yes, change the display name** to **"Atlanta area (Alpharetta code cases)"**, so the market isn't presented as Atlanta distress data. Keep `ui.st` "GA". The key, URLs (`/m/atlanta_ga`) and saved data stay as they are; they use the key. Final wording is the PM's, as with the relabels. |

`data/markets.json` is rebuilt from the configs by `sfdeals/metro/ui.py` on the heartbeat, so the `ui` changes reach the site on the next run. Don't hand-edit `data/`.

## Rejected sources
| Source | Reason |
|---|---|
| City of Atlanta in-rem demolition list, `https://services5.arcgis.com/5RxyIIJ9boPdptdo/arcgis/rest/services/InRem_Properties02202026/FeatureServer/6` (106 rows, last edit 2026-03-05) | **Rejected by the PM on 2026-12-13.** Unofficial and unlicensed: the item is owned by a personal account (`pthomas7285`), not the city. Not allowed in production. Removed from this spec; do not build. The earlier `norm_addr` quadrant fix is not needed for Atlanta. |

## Sourcing gap
A live City of Atlanta code-enforcement layer is not public; the 2021–2023 export is stale. That gap goes to CEO Advisor.
