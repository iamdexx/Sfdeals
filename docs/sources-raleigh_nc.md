# Raleigh (Wake County) sources

Working, free, unattended:
- Wake County `maps.wakegov.com/arcgis/rest/services/Property/Parcels/MapServer/0` (440k; `REID`, `PIN_NUM`, owner, mailing address in `ADDR1`/`ADDR2`/`ADDR3`, `SITE_ADDRESS`, `CITY_DECODE`, `ZIPNUM`, `HEATEDAREA`, `YEAR_BUILT`, `TOTAL_VALUE_ASSD`, `SALE_DATE`, `TOTSALPRICE`). Single family is `TYPE_USE_DECODE = 'SINGLFAM'` (362k). Absentee pulled server side as `ADDR1 <> SITE_ADDRESS OR CITY = 'RAL'` (161k rows, about 2.5 minutes for the whole run). The `CITY = 'RAL'` half keeps every Raleigh house so city signals can match by address.
- City of Raleigh `services.arcgis.com/v400IkDOw1ad7Yad/arcgis/rest/services/Ask_Raleigh_Requests/FeatureServer/0` (19.5k service requests). Used `SERVICE = 'Unsafe Housing Conditions'` (183) and `SERVICE = 'Public Nuisance'` (2,848). No parcel id, matched by `ADDRESS`.
- City of Raleigh `.../Fire_Incidents_Public/FeatureServer/0`. Building, structural and room fires in the last 730 days (392). Matched by `address`.
- County record page: `https://services.wake.gov/realestate/Account.asp?id={REID}`.

Result of the test run: 67,895 leads, 1,181 hot, median value 383,375. Leads carrying a signal: nuisance 985, fire 158, unsafe housing 63. 137 cash buyers.

Gotchas:
- The parcel layer metadata reports no `objectIdField`, but `OBJECTID` exists and paging works.
- Mailing address is split: `ADDR1` street, `ADDR2` "CITY ST ZIP" in one string. About 5.7k single family parcels use three lines (c/o or suite in `ADDR1`/`ADDR2`, "CITY ST ZIP" in `ADDR3`), so `mail_city` maps `ADDR2` + `ADDR3` to keep the full locality. PO box mailings show as absentee.
- There is no separate mailing state field, so `mail_state` is empty, no lead gets the "out of state" points, and that filter is left out of `ui.sigs`. About 21.6k single family parcels have a non NC mailing line. Fixing it needs the engine to parse the state out of the locality string.
- Fire addresses carry a tail like `Raleigh, NC 27610`, sometimes with a district first (`Southeast Raleigh Raleigh, NC`). `addr_strip` on the fire signal removes it. 168 of 392 fire rows match a parcel; the rest are apartments, commercial buildings and intersections.
- Service requests are complaints, not confirmed violations, so the labels say "complaint".
- Signals are Raleigh only. Cary, Apex, Wake Forest and the other towns get absentee and cash buyers only.

Dead ends:
- Raleigh `Energov/Energov/MapServer/15` (Housing) and `/39` (Zoning Code Enforcement) are inspector regions (113 polygons), not cases.
- No Wake County delinquent tax or tax foreclosure layer found on the county ArcGIS server or Hub.
- Franklin County: no parcel service found in a short Hub search. Not added.

Next: Raleigh `Vacant_Property/FeatureServer/0` (1,629 rows, found but not checked or wired in), Wake tax foreclosure list (county attorney), Clerk of Court foreclosure notices (judicial hearing, power of sale), code cases in Cary and the other towns, Franklin County parcels.
