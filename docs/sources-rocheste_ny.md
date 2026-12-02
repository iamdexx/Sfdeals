# Rochester, NY (rocheste_ny) sources

Coverage today: City of Rochester only (Monroe County's principal city, about 65k parcels). The Monroe County towns and Ontario County are parked, see below.

Measured on 2026-11-29: 23,984 parcels pulled, 22,905 leads, 6,040 hot, median value of the top 2,500 hot leads $90,700, run time about 40 seconds.

## Working sources

All on the city's ArcGIS server, `https://maps.cityofrochester.gov/arcgis/rest/services` (the same catalog is also at `/server/rest/services`). No login, no CAPTCHA.

### Parcels: INFOR/INFOR_Property_Services/MapServer/1 ("Tax Parcel")
`https://maps.cityofrochester.gov/arcgis/rest/services/INFOR/INFOR_Property_Services/MapServer/1`

- 65,302 rows, maxRecordCount 200000, object id `OBJECTID`.
- 51,960 rows in the residential classes we use: `CLASSCD` 210 (1 family), 215, 220 (2 family), 230 (3 family), 280, 281.
- `where` = residential AND `Owner_Occupied <> 'Yes'` AND `PSTLADDRESS <> SITEADDRESS`: about 23,000 rows.
- Fields: `PARCELID` (20 digit SBL, the join key), `SITEADDRESS`, `ZIP5`, `CITY`, `OWNERNME1`, `PSTLADDRESS` (mailing street), `OWNER_MAIL_ADDR_CITYSTATE` ("Floral City FL"), `OWNER_MAIL_ADDR_ZIPCODE`, `CLASSCD`/`CLASSDSCRP`, `NORESUNITS`, `YEAR_BUILT`, `CURRENT_TOTAL_VALUE`, `SALE_DATE` (MM/DD/YYYY text), `SALE_PRICE`.
- Signal fields on the parcel (used as `derived` rules), residential counts: `NBD_VacantStructure` = 'Y' 1,074; `NBD_Dangerous` = 'Yes' 43; `NBD_FireDamage` = 'Yes' 31. Also `RFD_Vacant_CurrentStatus` (fire department placard colour, not used), `NBD_VacancyDate`, `DEED_TYPE`.
- `Owner_Occupied` is text: No 35,348, Yes 28,243, N/A 1,092, null 619 (all classes).

Gotchas:
- `Owner_Occupied` is 'Yes'/'No' text, so it cannot be used as `occ_field` (the engine reads that field as a number). It is used in `where` instead and absentee is decided by mailing vs situs address.
- There is no separate mailing state field. `mail_state` is left unmapped, so the "out of state" tag never fires in this metro. `mail_city` holds city plus state ("Tampa Fl"). 2,754 residential parcels have an out of state mailing address (`OWNER_MAIL_ADDR_CITYSTATE NOT LIKE '% NY'`).
- 1,663 parcels have a mailing street with a zero-padded house number ("0170 River St" for "170 River St"), and a few differ by spelling ("Mc Call" vs "McCall", "Pk" vs "Park"). The `where` filter keeps owner occupants out of the main pull, but owner-occupied parcels that are fetched because they carry a signal can still be tagged absentee: 172 of 1,662 in the first test run. Fixing this needs a mailing-address strip in shared code.
- No living area field; `year` is the only building field, so `YEAR_BUILT` decides "real house".

### Code enforcement: NBD/Building_Blocks_Code_Enforcement/MapServer/0 ("Code Enforcement Cases")
`https://maps.cityofrochester.gov/arcgis/rest/services/NBD/Building_Blocks_Code_Enforcement/MapServer/0`

- 15,438 rows, `ExtractDate` 11/28/2026 when read on 11/29, so it looks like a daily extract. Key `SBLNumber` = parcel `PARCELID` (20 digits, matched 100% of demolition rows and all but 4 code cases).
- `Status`: Open - Default 4,632, Closed 3,978, Open - Ticketing 3,665, Open 2,888, plus small court and work schedule statuses.
- `CaseType`: CodeEnf 8,350, CO 6,463 (certificate of occupancy renewals, not distress), TS CO 625.
- `CaseGroup` includes Demolition (121), Get Tough, Survey, Complaint, Interior, Exterior, Referral.
- `TotalOpenViolations` and `TotalViolations` are text. `UseCode` is the property class. `VacantFlag` = 'YES' on 2,087 rows.
- Signals used (both limited to residential `UseCode`):
  - `demolish`: `Status LIKE 'Open%' AND CaseGroup = 'Demolition'`, 102 rows.
  - `code_case`: open CodeEnf case, not demolition, with at least one open violation, 2,828 rows.
- The address is split across `StreetNumber` and `StreetName`, so the join is by tag only.

### Current tax bill: NBD/Building_Blocks_Code_Enforcement/MapServer/8 ("Parcel Tax Bill")
`https://maps.cityofrochester.gov/arcgis/rest/services/NBD/Building_Blocks_Code_Enforcement/MapServer/8`

- 64,707 rows, one per parcel, `RunDate` 2026/11/29 when read that day. Key `SBL20` = `PARCELID`.
- `InterestDue`, `PrincipalDue`, `TotalDue`, four installments with pay dates.
- Signal `tax_late`: `InterestDue > 100 AND PrincipalDue > 0`, 4,647 rows.
- Gotcha: this layer has no property class, so about 650 non-residential parcels with a build year (auto shops, storage, row buildings) come in through this signal and can show as hot. 197 of the top 2,500 (8%).

### Other layers in the same service, checked and not used yet
- Layer 1 Code Violations (one row per violation), layer 4 Munis Charges (26,668 rows: high grass, board up, trash removal and demolition invoices with `unpaid_bal`; `bill_parcel` has stray tab and quote characters and 19 digits, so it needs cleaning before it can join), layer 6 Vacant Status Red (97 rows, fire department red placards), layer 5 Owner Occupied Properties, layer 3 C of O.
- `NBD/Lis_Pendens/MapServer/0`: 9,085 rows, 2008 to 2025, only 68 in 2025. Too thin and too old to weight, worth a look with a date filter.
- `AGOL/Tax_Liens/MapServer/0`: 5,836 rows, tax year 2016. Stale.
- `AGOL/Recent_Sales/MapServer/0`: recent sales, not needed since the parcel layer has sale date and price.
- `App_PropertyInformation/App_Tax_Parcel_Viewer/MapServer/0` and `/11` (on `/server/`): older copy of parcels (64,707) and a summary table with `TAX_FORECLOSURE`, `DEMO_CASE`, `CODE_ENFORCEMENT` flags. The INFOR layer is newer.

## Results (2026-11-29)
- Signals pulled: tax_late 4,647, code_case 2,828, demolish 102.
- Signal counts in the top 2,500 hot leads: tax_late 1,760, code_case 1,222, vacant 708, demolish 40, dangerous 25, fire 9.
- Cash buyers: 107 entities with 2 or more purchases in 18 months (for example MCS1 Flash LLC 29 buys, QZZ2025 LLC 14, The Paul Property Group LLC 10). A few apartment buyers with multi-million prices are in the list.

## Parked: rest of Monroe County
- `https://services1.arcgis.com/yisUfwZZ4fyubK3R/arcgis/rest/services/Monroe_County_Parcels/FeatureServer/0` (Monroe County Planning, AGOL): 265,902 parcels countywide with owner, mailing street, `OWNERADDRESSCITY/STATE/ZIPCODE`, `PROPERTYCLASS`, `YEARBUILT`, `SQUAREFEETLIVINGAREA`, `TOTALASSESSEDVALUE`. But `ROLLYEAR` is 2020 on every row, last edited January 2024, and there is no sale date or price. `COUNTYSBL` is 26 digits (6 digit SWIS + the 20 digit SBL). Owners are six years old, so it was left out; it is the fallback if nothing newer turns up.
- `https://services.arcgis.com/04HiymDgLlsbhaV4/arcgis/rest/services/MONROE_COUNTY_PARCELS_2025/FeatureServer/0`: a different Monroe County (16,869 rows, not New York).
- County hosts tried with no public REST catalog: `gis.monroecounty.gov`, `maps.monroecounty.gov`, `mcgis.monroecounty.gov`, `gisportal.monroecounty.gov` (no answer); `www.monroecounty.gov/arcgis` redirects to a web page. `mgrcmaps.org` timed out.
- No town code enforcement layers were searched (Greece, Irondequoit, Brighton, Henrietta are the big ones).

## Dead ends
- NYS statewide parcels `https://gisservices.its.ny.gov/arcgis/rest/services/NYS_Tax_Parcels_Public/MapServer/1`: returned "Service NYS_Tax_Parcels_Public/MapServer not started" on 2026-11-29.
- Hosted copy `https://services6.arcgis.com/EbVsqZ18sv1kVJ3k/arcgis/rest/services/NYS_Tax_Parcels_Public/FeatureServer/1`: works, 0 rows for `COUNTY_NAME = 'Monroe'`.

## Next
- Ontario County: the hosted NYS copy above has 51,318 rows for `COUNTY_NAME = 'Ontario'` with owner, mailing address, `PROP_CLASS`, `FULL_MARKET_VAL`, `YR_BLT`, `SQFT_LIVING`. Not added: not yet checked for freshness or sampled, and no distress layer was searched.
- A current Monroe County parcel roll for the towns (ask the county Real Property office or look for a newer AGOL item from `PlanningDesign`).
- County tax foreclosure list (Monroe County Treasury auction) and city tax foreclosure list as PDFs.
- Munis Charges unpaid balances as a nuisance signal once `bill_parcel` can be cleaned.
