# Fix spec: Atlanta (`atlanta_ga`) — wire a distress layer (0 hot leads today)

Data Engineer (Product Scout) fix spec. Draft only, no code. Re-verified live 2026-12-13 about 5:05 AM CT; earlier research in `/workspace/sf-deals/metro-distress-specs.md` (2026-12-11).

**Classification: config-only for layer 1; code change (one `norm_addr` rule) for layer 2.** Signal weights belong to the Data Analyst (Competitive Intelligence); the weights below are placeholders.

## Why it publishes nothing
`sfdeals/metro/configs/atlanta_ga.json` on main (`8a2dda8`) has one Fulton County parcel layer (`Tax_Parcels_2026/FeatureServer/1`, absentee filter) and **0 signals**. Hot needs at least one non-tag signal, so the market scores 45,944 parcels with 0 hot (status ok, freshness fine).

## Layer 1: Alpharetta open code-enforcement complaints (config-only)
- URL: `https://alphagis.alpharetta.ga.us/arcgis/rest/services/OpenData/OpenData_PCE_Full/FeatureServer/0`
- Live 2026-12-13: `where=STATUS_CODE = 'OPEN' AND CASE_TYPE_DESC = 'Code Enforcement-Complaints'` count **103**. A page query ordered by `CA_OBJECT_ID` works; the default `OBJECTID` order fails, so `order` must be set.
- `DATE_ENTERED` is epoch ms (e.g. 1663259990000). `Location` is a street address such as "2005 Hembree Road". There is no parcel id, so the signal is address-only.
- Proposed block (existing format):

      {"name": "code_case", "weight": 20, "label": "open city code complaint (Alpharetta)",
       "url": "https://alphagis.alpharetta.ga.us/arcgis/rest/services/OpenData/OpenData_PCE_Full/FeatureServer/0",
       "where": "STATUS_CODE = 'OPEN' AND CASE_TYPE_DESC = 'Code Enforcement-Complaints'",
       "order": "CA_OBJECT_ID", "addr_only": true,
       "map": {"addr": "Location", "case": "CASE_NUMBER", "date": "DATE_ENTERED"}}

- **Also required:** add `"addr_field": "Address"` to the Fulton parcel spec. Without it, address-only signals only match parcels already pulled by the absentee filter, because the situs backfill in `parcels.py` runs only when `addr_field` is set.
- Terms: ArcGIS Server with no item license; robots.txt 404; no terms of use found. **Unclear, not banned.**
- Payoff is small: 103 cases, Alpharetta only.

## Layer 2: City of Atlanta in-rem demolition list (code change)
- URL: `https://services5.arcgis.com/5RxyIIJ9boPdptdo/arcgis/rest/services/InRem_Properties02202026/FeatureServer/6` (layer name `InRem_Properties02202026_ExportFeatures`).
- Live: count **106**, last edit 1772728415046 = 2026-03-05.
- Fields: OBJECTID, NUM, ADDRESS, FULLADDR, CITY, STATE, Street, Cityzip. **There is no date field**, so use the layer's last-edit date as a fallback (see `fix-signal-dates.md`).
- Join problem: "607 Magnolia Street NW" normalizes to `607 MAGNOLIA STREET NW`, while Fulton has `607 MAGNOLIA ST NW`. Main's `akey()` (score.py) does not abbreviate a street suffix that is followed by a quadrant.
  - **Code change:** one rule in `norm_addr` / `akey` to abbreviate the suffix before NW/NE/SW/SE.
  - At least one source row has a typo ("Elm Streert") that will never match.
- **Flag:** the item is owned by a personal account (`pthomas7285`), not the city org. It is unofficial with no license, so it needs a Deaven terms decision before use. Until then, leave it out.

## Proposed order
1. Ship layer 1 plus `addr_field` (config-only). Atlanta should then publish a few dozen hot leads at most.
2. Layer 2 only after Deaven clears the unofficial source and the `norm_addr` rule lands.
3. A real Atlanta distress feed (City of Atlanta code enforcement) is not public as a live layer; the 2021–2023 export is stale. That is a sourcing gap for CEO Advisor.
