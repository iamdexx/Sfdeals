# Sources: Grand Rapids, MI (Kent County)

Status: parcels plus one signal read from the parcel layer (estates). No open code enforcement, tax or vacancy layer exists yet.

## Working

### Parcels: Kent County parcels served by the City of Grand Rapids
`https://maps.grcity.us/arcgis/rest/services/Accela/AccelaGIS_Public/MapServer/0`

- County wide (all Kent County units, not just the city). 273,217 rows, 214,186 with `PROPERTYCLASS = '401'` (residential improved). Live: latest `EDATE` was 6 days before the pull.
- Max 1,000 rows per page, pagination works, order by `OBJECTID`.
- Fields used: `PPN_TEXT` (12 digit parcel number, text), `PROPERTYADDRESS`, `PROPADDRESSCITY`, `OWNERNAME1`, `OWNERNAME2`, `OWNERADDRESS`, `OWNERCITY`, `OWNERSTATE`, `OWNERZIPCODE`, `PROPERTYCLASS`, `SEVTRIBUNAL1` (state equalized value, half of market).
- Not on the layer: year built, living area, sale date, sale price, homestead (PRE) flag. So no cash buyer list and no `occ_field`.
- Filter: `PROPERTYCLASS = '401' AND SEVTRIBUNAL1 >= 25000 AND (OWNERSTATE <> 'MI' OR OWNERZIPCODE NOT LIKE CONCAT(SUBSTRING(PROPADDRESSSTATE_ZIPCODE,3,5),'%'))`. 24,352 distinct parcels, pull takes about 30 seconds.
- `min_value` is 40000 assessed, about 80,000 market.

### Signal: estate (weight 25)
Same layer, `where` on the owner name: ends in ` ESTATE`, or has ` ESTATE &` or `ESTATE OF `, and is not `REAL ESTATE` or `LIFE ESTATE` (a life estate holder is alive). 147 rows, 142 hot after the value floor. It is a signal layer rather than a `derived` rule because `derived` only supports `contains`, and `contains ESTATE` also hits about 240 "REAL ESTATE LLC" owners.

## Result
142 hot, 19,916 total leads, median assessed value of hot leads 127,100. Signals: estate 147.

## Gotchas
- String fields are space padded (`'401  '`, owner names to 35 chars). Equality and `LIKE '% ESTATE'` still work server side.
- `PROPADDRESSSTATE_ZIPCODE` is state and zip glued together (`MI49504`), so `zip` is not mapped. The situs zip is only used inside the filter.
- The server rejects a street level absentee filter (`OWNERADDRESS NOT LIKE CONCAT(TRIM(PROPADDRESSNUMBER),' %')` returns error 400). Pulling all 213k residential rows works (4.5 minutes) but outside the city the mailing address drops the NE/NW/SE/SW quadrant and spells out COURT, TRAIL, so about half of the address mismatches were owner occupants. The zip or state filter avoids that; it misses landlords who live in the same zip as the rental.
- `PPN_TEXT` repeats across about 29k rows (213,248 rows, 184,498 distinct); the pull dedupes by tag.
- The hosted copy `services2.arcgis.com/L81TiOwAPO1ZvU9b/.../Parcels_and_Condos/FeatureServer/0` accepts the street level filter (30,464 rows) but its data was last edited in October 2024. Not used.
- `www.accesskent.com/Property/` (county record search) returns 403 to scripts. Used only as a link for people.

## Dead ends
- `Accela/AccelaGIS_operations/MapServer/14` "Code Compliance" is a group of inspector area polygons, not cases. Code cases live in Accela Citizen Access only (no open layer).
- `Vacancy/FeatureServer/1` and `/2` (vacant building and lot points, 2,364 and 2,460 rows, keyed by `PPN_TEXT`): last edited May 2018. Too old.
- `2018_Forclosure_Parcels` (22 rows, 2018), `Demolished_Property_Map` (231 rows, houses already gone), `ConstructionAndDemoData` (834 permits, already demolished), `City_of_Grand_Rapids_Eviction_Data` (tract level), `Structure_Fires_June_2023___May_2024` (262 rows, address only, old), `Ordinance_Rec_Mar_Parcels` (cannabis zoning), `Enforcement_Times_New2` (parking).
- Kent County server `gis.kentcountymi.gov/agisprod`: services directory disabled; `ParcelsPublicView` has no owner fields; guessed treasurer and foreclosure service names need a token.
- `data.grandrapidsmi.gov` is decommissioned. ArcGIS Online search found no Kent County tax foreclosure, land bank, Wyoming or Kentwood code layers. No public ArcGIS server found for Wyoming or Kentwood.

## Look for next
- Kent County Treasurer tax foreclosure list (published yearly as PDF or on a third party auction site) and forfeited parcel list.
- Grand Rapids code compliance or vacant building registry if the city republishes it on `grdata-grandrapids.opendata.arcgis.com`.
- A sale history source (BS&A Online is per unit and blocks scripts) for the cash buyer list.
- Ottawa County (second county in the metro) was not started.
