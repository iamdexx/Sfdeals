# Sources: Buffalo, NY (`buffalo_ny`)

Status: live for the City of Buffalo (Erie County). Rest of Erie County and Niagara County are parked.
Last run: 24,783 parcels pulled, 24,244 scored, 3,319 hot, about 17 seconds.

## Working sources

### Parcels: City of Buffalo tax parcel layer (current roll)
`https://gis.buffalony.gov/server/rest/services/Tax/Parcels_20262027/MapServer/0`

- 65,755 residential rows (`Property_Class_Code` 210 one family 38,007; 220 two family; 230 three family; 215 a handful). Page size 2000, `OBJECTID` paging works.
- Fields used: `Print_Key` (tag), `Address` (house number + street name, no suffix), `Zipcode`, `Owner1`, `Mail3` (mailing street), `Mail4` ("BUFFALO, NY"), `Mail_Zipcode`, `Total_Value`, `Year_Built`, `Total_Living_Area`, `Number_of_Units`, `Sale_Price`, `Overall_Condition` (1 poor, 2 fair, 3 normal, 4 good, 5 excellent), `Overall_Condition_Description`, `Deed_Type_Code`.
- Condition counts (residential): Normal 58,921, Good 3,751, Fair 2,785, Poor 265.
- `Deed_Date` is null on every row, so there is no sale date here and `buyers.json` is empty.
- `Homestead_Code` is "H" on every residential row, so it is no use as an owner-occupied flag.
- No mailing state field. `Mail4` is "CITY, ST" in one string, so `mail_state` is not mapped and "out of state" never fires.

Two parcel entries, both named Erie County, on the same layer:
1. Absentee: `Mail_Zipcode <> Zipcode OR Mail3 NOT LIKE CONCAT(House_Number, ' %')` (about 23,700 rows), real mailing address.
2. Owner at the property with condition poor or fair (about 1,000 rows). `mail` is mapped to `Address` here because the situs has no street suffix ("25 BOEHM") and the mailing line does ("25 BOEHM PL"), which `norm_addr` would read as absentee.

### Signals: recent deeds from the city permit system parcel layer
`https://gis.buffalony.gov/server/rest/services/PermitsInspections/INFOR_MapDrawer/MapServer/1`

- Same assessment data as the tax layer plus `DEEDDATE` and `DEEDTYPE` (E executor, F foreclosure, T tax sale, Q quit claim, W warranty). `PRINTKEY` matches the tax layer's `Print_Key` exactly (880 signal rows, 0 unmatched).
- Signals, each filtered to residential, absentee, and a rolling window with `DEEDDATE >= CURRENT_TIMESTAMP - 730` (365 for quit claim): executor deed 121 parcels, foreclosure or tax sale deed 82, quit claim 237.
- Gotchas:
  - It is an archive table: every parcel appears twice (`GDB_ARCHIVE_OID` below and above about 4,065,000), so signal rows come in pairs. Harmless for scoring.
  - Order by `GDB_ARCHIVE_OID`. Ordering by `OBJECTID` returns error 500.
  - Large pages fail at random (about 1 in 6 requests at 2000 rows, error 500 "Error performing query operation"). Small result sets (under about 600 rows) were 20 for 20. That is why it is used for small signal pulls and not as the parcel source.
  - 72 residential rows carry a year 9999 placeholder deed date, so the filter caps `DEEDDATE < DATE '2100-01-01'`.
  - This layer is newer than the tax roll. About 30 signaled parcels were sold after the roll was set, so the lead still shows the previous owner and mailing address from the tax layer. Check the lookup link before calling.
  - Signals are limited to absentee parcels on purpose. The pipeline fetches signaled parcels by id through the first parcel entry, which would mark owner-occupied houses absentee because of the missing street suffix.

### Derived
- `condition` (35): assessor condition Poor. `condition_fair` (15): Fair.

### Lookup
The server has the HTML services directory turned off, so the lookup link returns the raw parcel record as JSON (`f=pjson`). A second link goes to the city's assessment roll search (`buffalo.oarsystem.com`), which works in a browser but returns 403 to scripts.

## Dead ends

- Buffalo code violations: the live data is on Socrata only (`https://data.buffalony.gov/resource/ivrf-k9vm.json`, 261,056 rows, current to this month, has `sbl`, `address`, `status`, `case_type`). The pipeline only reads ArcGIS layers, so it cannot be used from a config file. The only ArcGIS copies are a Cornell student upload (`services1.arcgis.com/SR1muQK0r6SVF2nb/.../Buffalo_Code_Violations`, 184,246 rows, last edited January 2025, mixed `sbl` formats). Too stale to ship.
- `gis.buffalony.gov` folders CitizenServices, COBAPPS and Mayor need a token. No vacant registry, demolition or tax foreclosure layer in the open folders.
- `PermitsInspections/HANSEN_MapDrawer/MapServer/1`: stable and has deed dates, but frozen at the end of 2024 (owners differ from the current roll on 5,355 of 65,760 rows).
- `Tax/Property_Information/MapServer/0`: can filter on `DEEDDATE` and `TOTALVAL` but will not return them.
- State parcel layer `gisservices.its.ny.gov/.../NYS_Tax_Parcels_Public/MapServer/1`: returned "service not started" during this work.
- No public layer found for Erie County tax delinquency or the city's in rem tax foreclosure list.

## What to look for next

- Code violations: add a Socrata reader (or a small proxy that returns ArcGIS-style JSON) for `ivrf-k9vm`. Join on `sbl` (16 digits, matches the tax layer's `SBL`, not `Print_Key`) or on address. Suggested filter: `status = 'ACTIVE'`, last 2 years, weight 25. Socrata also has the rental registry and permits.
- Rest of Erie County: `https://gis.erie.gov/server/rest/services/OGIS/Parcels/MapServer/0` is open (360,170 rows; classes 210/215/220/230 are 280,081; `ZIP <> LOCALZIP` is 89,570). It has owner, mailing street, city, ZIP, `TOTAV`, `YEARBLT`, `SFLA`, `CONDITION`, `DEEDATE`, but no sale price, and the situs `ADDRESS` drops street suffixes, so it needs the same two-entry trick. It also covers Buffalo, so exclude city SWIS 1402.
- Niagara County: not searched yet.
- Cash buyers: need a sale date on the parcel source. If the INFOR layer becomes stable, moving parcels to it would fill `buyers.json` (it has `DEEDDATE` and `SALEPRICE`).
- The tax layer name carries the roll year (`Parcels_20262027`). It will need a bump when the city publishes `Parcels_20272028`.
