# Cincinnati (Hamilton County, OH) sources

All on the CAGIS ArcGIS server, `https://cagisonline.hamilton-co.org/arcgis/rest/services` (free, no login, no CAPTCHA).

Working, free, unattended:
- Hamilton County Auditor table `COUNTYWIDE/HCE_Parcels_With_Auditor_Data/MapServer/3` ("Auditor Attributes", 239k rows with `CLASS = 510` single family). Owner, owner address split into street, city, state, zip (`OWNAD1`, `OWNADCITY`, `OWNADSTATE`, `OWNADZIP`), situs as `ADDRNO` + `ADDRST` + `ADDRSF`, `MKT_TOTAL_VAL`, last sale (`SALDAT` epoch ms, `SALAMT`, deed type `INSTTY`), taxes (`ANNUAL_TAXES`, `TAXES_PAID`, `DELQ_TAXES`, `DELQ_TAXES_PD`).
  - It is a table with no object id, so paging needs `"order": "PARCELID"` and `"page": 1000` (maxRecordCount 1000).
  - Absentee filter: `RED_25_FLAG = 'N'` (no owner occupancy tax credit, 44.7k) and the owner address not starting with the house number. Pull is about 29k rows, the whole run takes about 1 minute.
  - `MLADR*` is the tax bill mailing address and is often the mortgage company, so the owner address fields are used instead.
  - 24k rows have every value field null (secondary parcels of a group); the filter drops them.
  - No year built, living area, situs zip or city on this table, so the "real house" test is the street number only.
- Behind on taxes: same table, `CLASS = 510 AND DELQ_TAXES - DELQ_TAXES_PD >= 500` (2,038). `DELQ_TAXES` alone is not the balance: 9.3k of the 11.6k rows with `DELQ_TAXES >= 500` have paid it in full (`DELQ_TAXES_PD`).
- City of Cincinnati `Cincinnati/CodeEnforcement/MapServer/0` vacant building cases (1,047; `PARCEL` is space padded, 12 characters, matches `PARCELID`). `NOTATION = 'CONDEMNATION'` is the condemned signal (387 after dropping `DUPLICAT`), the rest are orders to keep or make the building vacant (527).
- `Cincinnati/CodeEnforcement/MapServer/1` hazardous buildings (620, most already razed). Only the three live statuses are used (207). No parcel id, so it matches by address and only reaches parcels already pulled (152 matched).
- `Cincinnati/VacantBuildingLicenses/MapServer/1` vacant foreclosed property registry (744, `PARCEL_NO`): 554 "foreclosure filed, still occupied", 190 vacant. `MapServer/0` vacant building maintenance licenses (66, 44 residential).
- Deed type rules on the parcel record: executor, administrator, fiduciary, probate and certificate of transfer deeds (estate), sheriff and private selling officer deeds, quit claims, all within 2 years.

Gotchas:
- The four city layers fail with "Failed to execute query" for any `outFields` list that leaves out `ESRI_OID`, so every signal map carries `"oid": "ESRI_OID"` and `"order": "ESRI_OID"`.
- `COUNTYWIDE/AuditorParcelInformation/MapServer/15` has the same fields with geometry, but most counts and queries on it fail and `SALDAT` is an Excel day number. Not used.
- The auditor record page is `https://wedge.hcauditor.org/view/re/<PARCELID without its first 0, plus 00>`, which a `{tag}` link cannot build, so the card links to the auditor search and shows the parcel number.
- Known gap: about 160 of the 3,766 hot leads are owner occupied but labeled absentee, because the owner address is a spelling or suffix variant of the house address (`CR` vs `CIR`, `SEVENTY-SECOND` vs `72ND`, missing suffix). They are all on the list for a real signal. Fixing it needs fuzzy matching in the scorer.
- City signal layers cover every building type, so about 6% of the hot list is two and three family or small apartment buildings.
- Bulk portfolio sales put the whole portfolio price on each parcel (the top cash buyer shows a typical price of 10.5M).

Dead ends:
- `EACTIVITIES/eActCincOpenPMCE/MapServer/0-7` (40.9k open building code cases, 61k property cases, 1.3k demolition program) and `EACTIVITIES/eActHamOpenHCBI` (county cases): no parcel id and the address is split into number, direction and padded street name, which `signals.py` cannot join.
- `FORECL_FLAG` on the auditor table is 'N' for every row, `DLNQDT` is always null.
- `Cincinnati/PLAP_Law_Referrals` has 1 row.
- Hamilton County Clerk of Courts foreclosure dockets and the sheriff sale list: not on ArcGIS, not searched further.

Next: the eActivities code cases once the engine can join address parts, Hamilton County sheriff sale list and treasurer tax lien sale list, then Butler County (auditor ArcGIS) as the second county, and Kenton and Boone PVA data for the Kentucky side.

Update (2026-12-13): the city removed layer 0 of `Cincinnati/CodeEnforcement/MapServer` (only layers 1 "Hazardous Building Code Enforcement Cases", still used by `demolish`, and 2 "Lead Abatement" remain) and dropped `PARCEL` from `VacantBuildingLicenses/MapServer/0`.
- `vacant_order` now reads the public Socrata set `data.cincinnati-oh.gov/resource/cncm-znd6` (Code Enforcement, no app token, robots.txt Crawl-delay 1, anonymous reads), matched by address (`full_address`). Filter: `sub_type_desc` in the vacant/barricade values (VACANT RES BLDG-BARRC PRIORITY, VACANT COMM BLDG-BARRC, BARRICADE RESIDENTIAL, EMERGENCY BARRICADE CASE), opened in the last 730 days, and a `data_status` not in the closed set. Live test 2026-12-13: 340 rows, 338 with a street address. **The value lists are a proposal and need Data Analyst sign-off**; the signal is `optional`, so a wrong list cannot hold the market back.
- `condemned` has no replacement: the Socrata set has one condemnation row, from 2015 ("Building, condemn request com"). The signal is `optional` and keeps failing on the removed layer 0 until a source is found (layer 1 has no NOTATION or PARCEL field).
- `vacant_license`: `PARCEL` dropped from the map, `addr_only` set, same URL (43 rows).
- Address-only signals match only parcels already pulled: this parcel layer has no single situs address field (ADDRNO, ADDRST, ADDRSF), so the by-address parcel backfill (`addr_field`) cannot be used here.
