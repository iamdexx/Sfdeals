# Salt Lake City, UT (saltlake_ut) sources

Salt Lake County only. Run: 28,643 parcels pulled, 28,370 leads, 34 hot, about 35 seconds.

## Working

### Parcels: Salt Lake County Assessor
`https://apps.saltlakecounty.gov/arcgis/rest/services/Land/MapServer/1` (layer "Parcels", about 399,069 rows, text id `parcel_id`, 14 digits no dashes, `OBJECTID` paging).

- `property_type = '111'` is single family: about 225,154 rows. Other residential codes seen: 119 (PUD house), 106, 103, 112, 113, 116 to 118. Only 111 is pulled so far.
- Absentee filter: `own_addr NOT LIKE CONCAT(prop_location,'%')` leaves about 28,642 rows. The `where` also keeps the two estate owner names so an estate whose tax mail still goes to the house is not dropped. `own_addr` is space padded, so a plain `<>` does not work. `+` concatenation and `RTRIM()` both return errors; `CONCAT()` works.
- Fields used: `prop_location` (situs, no city or zip), `own_name`, `own_addr`, `own_citystate`, `own_zip`, `property_type`, `num_housing_units`, `year_built`, `total_sq_ft`, `total_full_mkt` (market value).
- Median market value of the absentee pull: $525,300. `min_value` is 80000.
- Derived signals from `own_name`: `ESTATE OF` (3 hot) and `ESTATE NOT IDENTIFIED` (6 hot). A bare `ESTATE` match is wrong: it hits "REAL ESTATE" company names.
- Lookup page: `https://apps.saltlakecounty.gov/assessor/new/valuationInfoExpanded.cfm?parcel_id={tag}` (returns 200).

### Boarded and vacant buildings: Salt Lake City Civil Enforcement
`https://maps.slc.gov/server/rest/services/Hosted/Boarded_Vacant_Last5Years_Geocoded/FeatureServer/9` (175 rows, order field `objectid` in lower case).

- `user_status`: Boarded 128, Vacant 43, Active 4. All `user_record_type` = Boarding. Config splits it into `boarded` (Boarded, Active; weight 40) and `vacant` (weight 25).
- Fields: `user_parcel`, `user_address`, `user_record` (HAZ case number), `user_status`, `user_record_date` (string).
- Hot leads: 14 boarded, 11 vacant.

## Gotchas

- **The city list is a frozen snapshot.** Layer last edited 2024-09-04. Labels say "city list, 2024". Drive by before calling.
- **Parcel ids do not join.** The city writes `16-18-102-021-0000`, the county `16181020210000`, and the config has no way to strip dashes. Signals attach by address only. Of 172 distinct city parcels, 140 exist in the county layer, 43 are single family, and 25 land as hot leads. Lost: owner occupied boarded houses (not in the absentee pull and not fetched by id) and rows where the city address differs from the county situs (28 of 140, for example `1392 S STATE ST` vs `1400 S STATE ST`). Most of the list is commercial or multi family anyway (types 575, 903, 911, 511, 566).
- **No owner state field.** `own_citystate` is one padded string ("SEATTLE   WA"), and `own_country_code` is blank. `mail_state` is left unmapped, so there is no "out of state" flag; the state shows inside the mailing city on the card. About 4,786 single family owners have a non Utah mailing address (`own_citystate NOT LIKE '% UT%'`).
- **No sale data.** Utah is a non disclosure state. The layer has no sale date or price, so `buyers.json` is empty.
- No situs zip or city on the parcel layer, so `zip` and `muni` are empty.
- No verified owner occupied flag. `tax_class1` and `exempt_type` were not confirmed as a primary residence marker, so `occ_field` is not set.
- Use `maps.slc.gov`. `maps.slcgov.com` does not resolve.

## Dead ends

- `Hosted/Weeds_Enforcement_Last5Years/FeatureServer/0` on maps.slc.gov: 4,952 weed cases, same frozen 2024 snapshot, 4,918 Closed. The 167 still "In Progress" or "Insp Scheduled" are 2019 to 2023 cases. Too stale for a signal.
- `CivilEnforcement/vacant_boarded_insp/MapServer`: service not started.
- `Compliance/Compliance_layers/FeatureServer`: metadata times out. `Compliance/Compliance_Enforcement/MapServer`: zone polygons only.
- `Accela/Accela_Permits_v2` and `Accela/accelaMapService2021`: permits and inspection areas, no enforcement cases.
- `Hosted/SLCounty_Parcels/FeatureServer/0` on maps.slc.gov: 346 row copy of the county schema, not useful.
- No county delinquent tax, tax sale or trustee sale layer found on the county ArcGIS server or ArcGIS Hub.

## Next

- A dash stripping option for signal tags and a way to take the state from `own_citystate` (both need a shared code change) would add the owner occupied boarded houses and the out of state flag.
- Salt Lake County Treasurer delinquent list and the May tax sale list (published as PDF or web pages; not checked for automated use).
- A live Salt Lake City Civil Enforcement case feed (the public Accela portal needs a browser session).
- Add property types 119, 106, 103 and duplex to fourplex codes after checking each.
- West Valley City, West Jordan and Sandy code enforcement.
