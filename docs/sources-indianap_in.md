# Indianapolis (Marion County) sources

All on the city-county ArcGIS server `https://gis.indy.gov/server/rest/services` (free, no login). Every layer below has maxRecordCount 1000, so each entry sets `"page": 1000`.

Working, free, unattended:
- Parcels `MapIndy/MapIndyProperty/MapServer/10` (347.5k; same table as `Notifications/NotificationsDynamic/MapServer/3`). `PARCEL_C` is the 7 digit local parcel number as text (`PARCEL_I` is the same as an integer), situs address in parts (`STNUMBER, PRE_DIR, STREET_NAME, SUFFIX, SUF_DIR`), `FULLOWNERNAME`, owner mailing address, `PROPERTY_SUB_CLASS` (510 one family 248k, 511 unplatted one family 16k, 520/521 two family, 530 three family, 550 condo 19k), `ASSESSORYEAR_TOTALAV`. Improved residential is 292.6k; the absentee filter (out of state, or mailing address does not start with the situs house number) leaves about 71k. About 4 seconds per 1000 rows, so a full residential pull would take 20 minutes; the absentee pull takes about 6.
- Tax sale `TaxSaleViewer/TaxSaleParcels_BuildingBlocks/MapServer/0` (62.4k, every sale since 2008). Key `PARCEL_I`. `STATUSNAME` for the 2025 pay 2026 sale: Sold 902, County Lien 65, Payment Plan 230, Satisfied 1076, Owner Redeemed 81. Used: Sold or County Lien with `STATUSDATE` in the last 400 days (1,033), and Payment Plan in the last 730 days (486). `MINIMUMBID` is the amount owed.
- Code enforcement `OpenData/OpenData_NonSpatial/MapServer/1` (1.06M cases, table, updated daily from Accela). No parcel id, so it matches by `streetaddress` ("3855 N POST RD", same style as the parcel address). `casetype` is `Enforcement/Violation/<kind>/NA`. Used, open statuses only: Demolition 215, Repair and Repair No Hearing 1,408, Vacant Board Order and Vacancy 181, Building violations opened in the last 3 years 1,736. High weeds, trash, zoning and vehicle cases are left out.
- Abandoned and vacant list `MapIndy/MapIndyProperty/MapServer/11` (7,116; Abandoned 5,705, Vacant 1,411). Key `PARCEL_I`. No date field, so its freshness is unknown; weight kept at 20.

Gotchas:
- Code cases carry no parcel id, so a case on an owner-occupied house only shows when that parcel is also pulled for a tax sale or abandoned record. Tax sale and abandoned parcels are fetched by id and never missed.
- `FULLOWNERNAME` comes as "JACKSON, MELVIN, , , " with empty trailing name slots.
- No year built, living area, sale date or sale price on any public layer, so the house test is the street number plus an improvement value above zero, and buyers.json is empty.
- No deep link to a property card was found; the lookup opens MapIndy, where the parcel number is searched.
- A few commercial parcels arrive through the by-id fetch when they are on the tax sale or abandoned list.

Not used:
- `MapIndy/MapIndyProperty/MapServer/27` registered landlord properties (11.9k, keyed `PARCEL_C`): a rental flag, not distress.
- `SurplusProperties/SurplusPropertiesFeatures2/MapServer/5` county surplus parcels (417): county owned.
- `OpenData/OpenData_NonSpatial/MapServer/12` parcel bill codes (375k): lien and "sold for taxes" codes, but the newest year is 2023 pay 2024.
- `Accela/HHC_ParcelOwner/MapServer/1` (411k, max 10000 per page) has owner and mailing address but no situs address.
- `Collector` and `SO` (sheriff) folders need a token.

Next: sale dates and prices from the Indiana sales disclosure downloads (gateway.ifionline.org) for a buyer list, Marion County sheriff sale list (judicial foreclosures), Hamilton County parcels (Carmel, Fishers, Noblesville), a property card deep link.
