# New Orleans, LA (neworlea_la) sources

Status: live with Orleans Parish (City of New Orleans) only. Jefferson Parish, the principal county, is parked: no public layer carries owner names.

Last run: 42,533 parcels pulled, 2,906 signal rows, 592 hot leads out of 41,362, median hot value $178,950, about 3 minutes.

## Working sources

### Parcels: City of New Orleans tax parcels
`https://gis.nola.gov/arcgis/rest/services/GovernmentServices/LandBaseServices/MapServer/0` (ArcGIS 10.4, 161,893 rows, max 2,500 per page)

- `TAXBILLID` (tag, the city tax bill number), `SITEADDR` (clean street address), `SITEZIP`, `OWNERNME1`, `PSTLADDRESS`, `PSTLCITY`, `PSTLSTATE`, `PSTLZIP5`, `CNTASSDVAL` (assessor total value, full dollars, not the 10% assessed figure), `LNDVALUE`, `PRPRTYDSCRP` (legal description).
- Filter used: value 60k to 1.5M, value above land value (so there is a building), no condo unit, and mailing address out of state or not containing the situs house number. 42,533 rows.
- Gotcha: paged queries (`resultRecordCount` / `resultOffset`) return `400 Failed to execute query` unless `OBJECTID` is in `outFields`. The config lists `OBJECTID` in `extra` (parcels) and in each signal `map` for that reason.
- Gotcha: `SITEADDRESS` carries a ", LA, 70116" tail; use `SITEADDR`.
- Empty in this layer: `USECD`, `USEDSCRP`, `CLASSCD`, `RESYRBLT`, `RESFLRAREA`, `BUILDING`, tax owed fields. So there is no land use filter, year built, living area, or homestead flag. Some small commercial buildings get through the value filter.
- No sale date or price, so `buyers.json` is empty.
- Same data, other views: `apps/property3/MapServer/15`, `apps/WhereYa_Taxbill/MapServer/1`.

### Signals: New Orleans 311 open cases
`https://gis.nola.gov/arcgis/rest/services/apps/Open311Cases/MapServer/0` (66,269 open requests, all agencies)

- `upkeep_complaint` (weight 20): `Request_Type = 'Property Maintenance'`, agency Department of Code Enforcement, created in the last 730 days. About 2,400 rows, all status Pending.
- `rental_complaint` (weight 20): `Request_Type = 'Healthy Homes'` (rental condition complaints), about 500 rows, all pending.
- No parcel id. Matching is by address (`Address` vs `SITEADDR`), which lines up after normalizing. `Service_Request` is used as the tag only so the row is kept.
- These are complaints, not adjudicated violations, hence the lower weight.
- Hot leads by signal: 474 upkeep, 133 rental.

## Dead ends

- Jefferson Parish GIS `https://eweb.jeffparish.net/arcgis/rest/services/JPFeatures2025/MapServer/8` (155,080 parcels): lot, square, subdivision, zoning only. No owner, mailing address, or value.
- `https://services.arcgis.com/FqQ2BQIKVGpUWqAa/arcgis/rest/services/Jefferson_Parish_Tax_Parcels/FeatureServer/0` (156,471): geometry and ids, no owner or value.
- `https://services6.arcgis.com/1fGAZVgZnPx4zcNH/arcgis/rest/services/Jefferson_Parish_Tax_Parcels/FeatureServer/0`: token required.
- `https://eweb.jeffparish.net/arcgis/rest/services/CODE/Code_Enforcement/MapServer`: district maps, no case layer.
- Jefferson Parish Assessor: no bulk or ArcGIS layer with owners found. Its search site was not scraped.
- New Orleans code enforcement cases, violations, hearings, inspections are on Socrata only (`data.nola.gov`: `u6yx-v2tw`, `8pqz-ftzc`, `3ehi-je3s`, `44ct-56tr`, `uh5a-f7uw`). The engine reads ArcGIS only.
- `apps/CE_BlightCheck/MapServer/0`: street photo points, not cases.
- `AdjudicatedProperties/FeatureServer/0` (services.arcgis.com/VhMjCzR3cIjEkh7L, 7,152 rows): 2020 snapshot, stale.
- `VacantParcels_View/FeatureServer/0` (same org, 28,017 rows): vacant parcels, no building to wholesale. Not used.

## Next

- Add a Socrata reader, then use Code Enforcement Active Pipeline (`8pqz-ftzc`) and All Violations for real adjudicated blight cases and demolition orders at higher weights.
- Find a land use and sale source for Orleans (Assessor) to drop commercial parcels and fill the buyer list.
- Jefferson Parish: ask the Assessor for a bulk roll, or check the Louisiana statewide parcel efforts.
- Orleans tax sale and adjudicated lists (CivicSource) are web auctions, not checked for bulk access.
