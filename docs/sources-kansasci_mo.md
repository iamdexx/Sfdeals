# Kansas City, MO (kansasci_mo) sources

Scope: the City of Kansas City, MO (mostly Jackson County, with parts of Clay, Platte and Cass). Run time about 40 seconds.

## Working

### Parcels: City of Kansas City parcel viewer layer
`https://maps2.kcmo.org/kcgis/rest/services/ParcelViewer/PV_Parcels/MapServer/0`

- 205,226 parcels. Land use 1111 (single family) is 141,843. Other codes: 1122 and 1121 (two family), 1125 (apartments), 9500 (vacant land), 16,384 null.
- Fields used: `KIVAPIN` (city parcel id, integer), `ADDRESS` (situs), `ADDR` (house number), `OWN_NAME`, `OWN_ADDR`, `OWN_CITY`, `OWN_STATE`, `OWN_ZIP`, `LANDUSECODE`, `ASSESSED_IMPROVE_VALUE`.
- Filter: `LANDUSECODE = 1111 AND OWN_ADDR <> ADDRESS AND (OWN_STATE <> 'MO' OR OWN_ADDR NOT LIKE CAST(ADDR AS VARCHAR(10)) || ' %')`. About 38,000 rows.
- Gotcha, mailing address: owner mailing addresses are typed loosely ("3336 BALES" for "3336 BALES AVE", "1413 108TH TER" for "1413 E 108TH TER"). A plain `OWN_ADDR <> ADDRESS` filter returns about 51,000 rows and about 13,000 of them are owner occupied. The house number test above removes those from the main pull.
- Gotcha, value: the layer has assessed value only, no market value. Missouri assesses residential at 19 percent of market. `value` is the assessed improvement (building) value, so `min_value` is 8000 (about 42,000 of building at market). Multiply by about 5 for market.
- No year built, living area, sale date or sale price. Missouri is a non-disclosure state, so there is no cash buyer list.
- `APN` is the county parcel number; `KIVAPIN` is what the code cases use.

### Signals: Kansas City open code cases
`https://maps2.kcmo.org/kcgis/rest/services/ParcelViewer/CodeCases/MapServer/0`

- 9,704 open cases. `PARCELNUMBER` equals the parcel layer's `KIVAPIN`: 8,003 of 8,004 signal rows matched by id.
- Fields: `CASENUMBER`, `CASETYPE`, `CASESTATUS`, `OPENEDDATE`, `ADDRESS`, `PARCELNUMBER`, `DESCRIPTION`, `ZIP`.
- Signals used (rows at the time of the run):
  - `dangerous` (45): `CASETYPE = 'NPD - Dangerous Buildings'`, 356
  - `fire` (35): `CASETYPE = 'CPIN - Fire Damage'`, 93
  - `vacant_case` (30): `NPD - Board Up`, or a description with "Failure to Register Vacant" or "Open to Entry", 70
  - `housing_case` (25): `NPD - Property Violations` with "Other Property Maintenance" in the description and no vacancy wording, 2,162
  - `nuisance_case` (15): the remaining `NPD - Property Violations` (weeds, litter, outside storage, junk vehicles, graffiti), 5,316
- Permit and development compliance case types are left out.

## Known problems (need a shared code change, parked)

- Parcels that carry a signal are fetched by id with no land use filter, so apartments (1125) and some commercial parcels with code cases appear in the hot list. About 78 percent of the top 2,500 are single family (1111).
- The same by-id fetch brings back owner occupied houses whose mailing address is typed loosely, and the scorer marks them absentee. About 12 percent of absentee flags in the hot list share the house number with the situs address. Fix: a per metro mailing address normalizer, or a land use and house number check in the scorer.

## Not used

- Jackson County assessor table `https://jcgis.jacksongov.org/arcgis/rest/services/ParcelViewer/ParcelsAscendRelate/MapServer/2` (300,626 rows, order by `parcel_number`, OID is `ESRI_OID`). It is the better source: `Market_Value_Total`, `year_built`, `tot_sqf_l_area`, `num_families`, `landuse_cd` (1110 single family 209,731, 1111 townhouse, 1112 condo, 1120 duplex), all cities in the county. Blocked because the mailing address is one combined field (`address_compl`, "2404 ROCHESTER ST KANSAS CITY, MO 64120", several owners joined with " | ") and the engine cannot split it or strip the city from a mailing address. Its parcel number also differs from `KIVAPIN`, so code cases would match by address. Some field combinations return a 400 error.
- `ParcelViewer/Code_Cases_All/MapServer/0` (214,479 rows): history, mostly closed cases.
- `https://services.arcgis.com/4o5uMWTHuOhUVJPd/arcgis/rest/services/KCMO_Conditions_dangerous/FeatureServer/0` (375) and `KCMO_Conditions_demolitions` (325): address only, no parcel id, and they overlap the dangerous building cases.
- `Vacant_Private_Parcels_Jan2026` (15,288) and `Potentially_Vacant` (15,323) on the same ArcGIS Online org: join and meaning not checked.
- `AGOL/MapServer/6` on maps2.kcmo.org: a second copy of the parcel layer, 203,697 rows.

## Dead ends

- Jackson County delinquent tax page: HTTP 403 to scripts. No delinquent tax or tax sale layer found on the county ArcGIS server.
- Kansas City Land Bank site: login page.
- `Data_Layers/Parcels/MapServer/0` on maps2.kcmo.org: count query fails with "Invalid definition expression".
- Missouri Secretary of State business search blocks scripts (Cloudflare). It is used as a link only.

## Next

- Jackson County delinquent land tax sale list (the county runs an August sale) as a parcel keyed list.
- Jackson County assessor table once the engine can parse a combined mailing address. That adds market value, year built, living area and Independence, Lee's Summit and Blue Springs.
- Johnson County, KS (AIMS) and Wyandotte County, KS parcels. Kansas would need its own state code and law copy.
- Independence, MO code enforcement.
