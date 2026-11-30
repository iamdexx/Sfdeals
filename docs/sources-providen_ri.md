# Providence, RI (Providence County) sources

Rhode Island has no county government, assessor or GIS. Parcels are city by city. This metro covers the cities of Providence and Cranston, 1 to 5 family houses.

Working, free, unattended:
- City of Providence `services6.arcgis.com/wv9mHoqblhTsnqdG/arcgis/rest/services/Parcels_with_CAMA/FeatureServer/0` (44,161 parcels, RIGIS CAMA format, 2024 tax roll, last edited May 2025; owner, mailing address, assessed value, year built, living area, units, last sale). `MuniUseCode` 01 = Single Family (14,739), 02 = 2-5 Family (13,903). Id is `PROPID` (`059-0291-0000`, plat-lot-unit). All numbers are strings. 6,403 of the 28,642 houses pass the absentee filter.
- Providence `.../Violations_Code_Enforcement_/FeatureServer/0` (999 cases with violations found, first inspections 2022 to May 2024, last edited March 2024; 666 Active, 12 condemned, 18 abandoned property complaints). `Mbl` matches `PROPID` exactly. `objectIdField` is `FID`, so each signal sets `"order": "FID"`.
- Providence `.../Vacant_Properties_Layer/FeatureServer/0` (722 rows, 2023; 407 are use code 01 or 02). Has `PROPID`. `objectIdField` is `OID`.
- City of Cranston `arcgisserver.cranstonri.org/arcgis/rest/services/Parcels/FeatureServer/54` (36,632 parcels, same RIGIS format with `CAMAExtract_` prefixes, 2026 tax roll, sales through October 2026). `CAMAExtract_StateUse` 01 and 02 are 1 to 4 family (23,766). Id is `CAMAExtract_PropID` (`15-1418-0`). No situs zip field. `NumUnits` is -99 when unknown, so it is not mapped.

Test run (2026-11-29, 9 seconds): 10,690 parcels, 1,096 signal rows, 9,582 leads, 1,151 hot (905 Providence, 246 Cranston), median assessed value $328,600. Hot by signal: open code violation 533, vacant list 394, estate 246, abandoned 15, condemned 11.

Gotchas:
- The Providence signal lists are old (2023 and early 2024) and the city has not refreshed them. The labels carry the year. A case that was open then may be closed now.
- The violation layer has no land use field, and parcels with a signal are fetched by id whatever their use. About 100 of the 905 Providence hot leads are apartments, mixed use, commercial or industrial (`landuse` on the card says so). One of the top 10 on the test run was a $5.5M commercial building owned by the Providence Redevelopment Agency. A land use filter on signal fetched parcels needs an engine change.
- No homestead or owner occupied flag on either layer. Absentee is mailing street vs situs street. The `where` drops rows where the first two characters match and the mailing address contains characters 5 to 7 of the situs, which catches `36 Gallatin St` vs `36-38 Gallatin St`, `466 Broadway St` vs `466 BROADWAY` and doubled spaces. A house fetched because it has a signal skips that filter, so an owner occupied two family with a range mailing address can still show as absentee (22 of 536 absentee hot leads on the test run).
- Providence owner names are mixed case and often "Last First". Mailing fields mix upper and title case; compare with `UPPER()`.
- Cranston estate rule is `contains " ESTATE"` on owner 1. It also hits life estates (24 of 246) and companies with REAL ESTATE in the name (23, they also get the investor owned tag). The `where` keeps owner occupied true estates only (not life estates or real estate companies).
- Cash buyers come from Cranston only. Providence sale dates stop in May 2025, outside the 18 month window. The Cranston `where` also pulls every house sold in the last 550 days for $10,000 or more (977 rows), so a buyer whose mailing address is the house itself still counts. Two buyers on the test run.
- `webgis.providenceri.gov/server/rest/services` (the city's own ArcGIS Server, holds `Tax/Parcels/MapServer/10`) times out from cloud addresses. The ArcGIS Online copies above are used instead.

Dead ends:
- Providence "Tax sale list" dashboard on ArcGIS Online (2023): the map behind it is private.
- Providence vacant property list is now a PDF on the GIS hub (updated October 2026), not a layer.
- Providence open data (Socrata, `data.providenceri.gov`): yearly property tax rolls up to 2025 (`6ub4-iebe`), no code enforcement, tax sale or vacant sets. Socrata, not ArcGIS.
- Pawtucket: only a 63 parcel redevelopment layer is public. East Providence, Woonsocket: no public ArcGIS parcel layer with owners found.
- Warwick tax title layer (`services5.arcgis.com/UUWM43GOOZc20QEh/.../Tax_Title_with_Eco_and_Adjacency`) needs a token.
- Land evidence records are kept by each city clerk; the Providence search site returned 503 to scripts.

Next:
- Cranston's server also publishes `JohnstonParcels_Download/FeatureServer`, `WarwickParcels/MapServer` (Kent County) and `WestWarwickParcels/MapServer`; check for owner fields and add them.
- A PDF reader for the current Providence vacant list, and a Socrata reader for the 2025 Providence tax roll (fresher owners and values).
- Providence and Cranston tax sale notices (PDF, once a year, from each tax collector).
- Bristol County, MA (Fall River, New Bedford, Taunton, Attleboro) is in MassGIS: reuse the `boston_ma` parcel source with those `TOWN_ID`s.
