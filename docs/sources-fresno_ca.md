# Fresno, CA (fresno_ca) sources

Principal county only: Fresno County (1,017,162 people). Status: live, 2 signal layers.
Last run: 55,766 parcels pulled in about 30 seconds, 55,388 leads, 516 hot (295 city lien, 164 county code case, 58 life estate),
median assessed value of hot leads $211,000.

## Working sources

### Parcels: Fresno County FC_PARCEL_SELECT
https://gisprod10.co.fresno.ca.us/server/rest/services/FC_PARCEL_SELECT/MapServer/0

- The county's own ArcGIS server (found through the county portal search at `gisportal.co.fresno.ca.us/portal/sharing/rest/search`;
  the server root lists folders, the ASSESSOR folder needs a token, this layer does not). Reloaded by a SQL job, `CREATEDDATE` was November 2026.
- 439,626 rows. One row per parcel and site address, so an APN can repeat; the engine keeps the first. `SOURCE_LAYER = 'PARCELS'` drops
  mobile homes, possessory interests, mineral rights and upper floor rows.
- `USE_PRIMARY = 'S01'` is single family residence: 235,649 rows. 152,926 of them have `HOMEOWNER_EXEMP = 0`.
- Fields used: `APN` (8 digits, some end in S or T), `NAME1` owner, `ADDRESS1` mailing street, `ADDRESS2` mailing "CITY ST ZIP" in one field,
  `WORD_DESCRIPTION` situs as the assessor writes it ("6580 N WINERY FR": number, direction, street name, 2 letter city code, no street type),
  `SITEADDRESS2` situs "CITY ZIP" (mapped to muni), `TOTAL_ASSESSED_VALUE`, `HOMEOWNER_EXEMP` (7000 or 0), `RECORDING_DATE` (epoch ms, last recorded document).
- Server-side absentee filter: no homeowner exemption AND the first 5 characters of the mailing street differ from the situs. 55,766 parcels.
  The server accepts `SUBSTRING`, `CONCAT`, `CAST` and `LIKE '[1-9]%'`.

Gotchas
- `addr` is `WORD_DESCRIPTION` with the trailing city code stripped, because it is written the same way as the mailing street, so mail vs situs
  compares cleanly. `SITEADDRESS1` has the street type ("6580 N WINERY AVE") but is blank on about 5% of houses and never equals the mailing street.
- Mailing city, state and zip are one string, so `mail_state` and `mail_zip` are not mapped and "out of state" never fires. The card shows the whole string as the city.
- When `ADDRESS3` is filled (342 houses) `ADDRESS1` is a care-of line or a PO box and the city moves to `ADDRESS3`.
- Parcels fetched by id because they carry a signal skip the absentee filter. If the mailing street is written differently from the situs
  ("109 W BROWNING AVE" vs "109 W BROWNING", "SAMPSON" vs "SAMSON") the engine calls the owner absentee when they live there. 20 of the 516 hot leads.
- No year built, living area, unit count or sale price. Without a building field the engine cannot tell a house from a lot, so liened
  non-residential parcels over the $40,000 floor show as hot: 105 of 516 (50 are use code 000).
- Values are Prop 13 assessed values, far below market for long-held houses. `min_value` 40000.
- No sale price, so the cash buyer list is empty.

### Signal: City of Fresno code enforcement liens (weight 30)
https://services2.arcgis.com/WkBUojyNPhsWOk1W/arcgis/rest/services/CodeEnforcementLiens24/FeatureServer/0

- City of Fresno ArcGIS Online org, published by a city staff account in February 2025, data last edited April 2026. 352 parcels.
- Only field is `APN`, same format as the county layer (349 of 352 matched). Object id field is `OBJECTID_1`, so the config sets `order`.
- The item has no description. "Lien recorded by code enforcement, 2024 list" is read from the name, not from city documentation.

### Signal: Fresno County code violation cases (weight 25)
https://gisprod10.co.fresno.ca.us/server/rest/services/Hosted/Public_Records_Violations/FeatureServer/3

- County Public Works AMANDA cases, unincorporated areas (the `city` field is the postal city). 11,597 rows from 2000 to December 2025.
- Fields: `folderrsn` (object id and case number), `indate`, `statuscode`, `propertylocation`, `violationdescription`.
- `statuscode`: 5 = 9,346 rows, 13 = 1,716, 6 = 402, 22 = 132. No domain is published. 5 is treated as closed and everything else as open.
  This is a guess from the counts and worth confirming with the county.
- Config filter: not status 5, opened since 2022-01-01: 1,230 cases, 164 matched a single family parcel.
- No APN, so it joins on address. `addr_strip` removes a trailing street type and postal city ("3342 S GREENWOOD AVE SANGER") so it lines up with the assessor's situs.
  The county uses one address grid, but the same number and street name in two towns would cross match.
- This hosted layer does not accept `LIKE '[1-9]%'`.

### Derived
- `NAME1` contains "LIFE ESTATE" (339 houses): life estate on title, weight 15.

## Dead ends
- `Fresno_Parcels_From_County_220815_with_Data` (services1.arcgis.com/4usxdjWKL0Lq9x6D): a consultant's copy of the August 2022 roll. Has
  effective year, units and base year, but it is 4 years old and third party. Not used.
- City of Fresno `Parcels`, `Parcels_GIS_Hub`, `Addresses_GIS_Hub`: APN, zoning and land use only, no owners.
- `REGIONAL_PARCELS_VW` (services3.arcgis.com/ibgDyuD2DLBge82s) and county `Hosted/Parcels`: APN and agency only.
- City `Code_Enforcement_GIS_Hub` and `Code_Enforcement_Inspection_Areas`: inspector areas, not cases.
- County `Hosted/Code_Enforcement_Active_Record`: same fields as the violations layer, returns "Database error".
- `www.fresnocountyca.gov` and `www.fresno.gov` return 403 to scripts (Cloudflare). Not scraped. This covers the tax collector's
  delinquent and tax sale pages and the city's code enforcement pages.
- City code cases (FresGO / Accela) have no public layer.

## Look for next
- A tax defaulted or tax sale list from the Auditor-Controller/Treasurer-Tax Collector as a file.
- City of Fresno code cases, vacant building or rental registry (Rental Housing Improvement Act) as a layer.
- What the county `statuscode` values mean.
- `PublicWorks/PWP_AMANDA_Permits` (198,637 permits with APN) on the county server, for demolition or fire repair permits.
- Clovis code enforcement. Madera County is a separate metro.
