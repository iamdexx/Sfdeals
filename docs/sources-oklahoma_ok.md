# Oklahoma City, OK sources (oklahoma_ok)

Status: parcels only. Oklahoma County is the only county. No public distress layer was found for Oklahoma City, so hot leads come from `derived` rules on the parcel record.

Test run: 84,247 parcels pulled in about 1 minute, 83,897 leads, 10,088 hot, median value of the top 2,500 is $133,000.

## Working source

### Oklahoma County Assessor tax parcels (public view)
`https://services8.arcgis.com/euhkr1dAJeQBIjV0/arcgis/rest/services/TaxParcelsPublics_view/FeatureServer/0`

- 338,938 parcels, 298,506 with `accttype='Residential'`. `objectIdField` is `OBJECTID`, `maxRecordCount` 2000.
- Whole county, not just Oklahoma City: Oklahoma City 185,158, Edmond 37,927, Midwest City 21,913, Del City 8,345, Bethany 6,564 and smaller towns (`locationcity`).
- Fields used: `accountno` (tag, text, like R142761345), `location` (situs with the city on the end), `locationcity`, `name1` (owner), `mailingaddress1`, `city`, `state`, `zipcode` (mailing), `currentmarket`, `landvalue`, `currentaccountadjustments`, `saledate`, `SalesValidity`, `SalePrice`, `RecordedDate`.
- `currentaccountadjustments` is the exemption amount taken off the assessed value. Zero or null means no homestead exemption. It is the `occ_field`. 187,953 residential parcels have zero.
- `saledate` is only the YEAR of the last sale (integer, like 1982). It cannot feed `sale_date`, so it is used in `derived` rules as a list of years.
- `RecordedDate` (text, YYYY-MM-DD) and `SalePrice` are filled only for the last few weeks of deeds (837 and 471 rows on the test day). They are mapped to `sale_date` and `sale_price`, so buyers.json works but is short (5 buyers), and large prices are multi parcel package deals.
- `SalesValidity`: Valid, Other Invalid, Unvalidated, Quit-Claim (4,025 residential), DEMP/Multi-Parcel.
- No situs zip, no year built, no living area, no land use code finer than `accttype`. `currentmarket>landvalue` in the `where` stands in for "has a building", and `location NOT LIKE '0 %'` / `'UNKNOWN%'` drops lots without a street number (about 12,500 residential rows start with `0 `).
- Absentee filter: no exemption AND (mailing state not OK OR situs does not start with the mailing street). `location NOT LIKE CONCAT(mailingaddress1,'%')` works on this server.

Derived signal counts in the pull:

| rule | count |
|---|---|
| same owner since before 1996 | 2,782 |
| same owner since 1996 to 2005 | 6,257 |
| last transfer was a quit claim | 1,715 |
| owner is "ESTATE OF" | 9 |
| owner is "LIFE ESTATE" | 7 |

Gotchas:
- The city is kept on the end of the address (`1001 LAPWING RD EDMOND`) and `ui.q` is just ` OK`, because the layer has no situs zip and 45% of the houses are outside Oklahoma City. Map and Zillow links then go to the right town, and unit numbers stay on the address. `addr_strip` only removes the non-town tails (UNINCORPORATED, OKLAHOMA COUNTY, UNKNOWN). Absentee comes from the exemption field, not from comparing addresses. A future signal layer matched by address would need the same city suffix.
- The quit claim rule has no date limit, because the layer has no full deed date. Weight is kept at 15.
- About 175 owners end in " EST" (estate), but a `contains` rule on that also matches "REAL ESTATE LLC" and "WEST", so it is not used.
- A few parcels are repeated in the layer (same `accountno` twice).

### Lookup links
- Treasurer taxes due by account: `https://docs.oklahomacounty.org/treasurer/AccountNumberResults.asp?PropertyID={accountno}`. Shows the amount due for every tax year, so it is the manual check for unpaid taxes.
- Assessor record: `https://docs.oklahomacounty.org/AssessorWP5/AN-R.asp?PROPERTYID={propertyid}` works with the integer `propertyid`, not the account number (`ACCOUNTNO=` returns a database error). The card links to the search page `DefaultSearch.asp` instead.

## Dead ends

- City of Oklahoma City GIS `https://gis.okc.gov/arcgis/rest/services`: returns an Incapsula script challenge, not JSON. Not scraped.
- `https://data.okc.gov` (DCAT feed `/api/feed/dcat-us/1.1.json`, 84 datasets): no code enforcement, nuisance, abandoned building, dilapidated structure or demolition dataset.
- ArcGIS Online search for Oklahoma City code enforcement, nuisance, condemnation, abandoned buildings, tax delinquent, tax resale: nothing usable.
- Oklahoma County ArcGIS org (`services8.arcgis.com/euhkr1dAJeQBIjV0`): `Citizen_Reporter_Public` is empty. `Annual_Deeds` and `Annual_Deed_2025` have the same fields as the parcel layer; `Annual_Deed_2025` has only 13 rows with `RecordedDate`, so no deed history. `InternalParcelData_view` was looked at and not used.
- Guessed county hosts (`gis.oklahomacounty.org` and similar) do not answer.
- Midwest City Cityworks "CE Cases - Public View" (`https://cityworks.midwestcityok.org/cityworks/gis/1/769/rest/services/cw/FeatureServer/5`): 0 rows without a login.
- Edmond ArcGIS: no code case layer.
- Oklahoma County Treasurer delinquent and June resale lists: no ArcGIS layer was found in the county org, and the engine only reads ArcGIS layers. Not checked further.

## Next

- Treasurer June resale list (tax sale) and the delinquent list, if a small loader for the treasurer pages is ever added. The per account page already gives taxes due.
- Oklahoma City abandoned building registry and dilapidated structure cases: ask the city for an open data feed or a records request export.
- Sheriff sale list (Oklahoma County Sheriff) and OSCN foreclosure filings: no API.
- Cleveland County (Norman, Moore), Canadian County (Yukon, Mustang) and Logan County are not added yet.
