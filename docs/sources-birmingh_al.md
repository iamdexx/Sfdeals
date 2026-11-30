# Birmingham (Jefferson County, AL) sources

Working, free, unattended:
- Jefferson County `jccgis.jccal.org/server/rest/services/Basemap/Parcels/MapServer/0` (410k parcels; `PID` 16 digit parcel id, `ADDR_PSPR` situs, `OWNERNAME`, `PROP_MAIL`/`CITYMAIL`/`STATE_Mail`/`ZIP_MAIL`, `PrevParcelTotal` market value, `Cls` class, `BLDG_IND`, `TAX_CODE`, `Remarks`). Pull is `Cls = 'R' AND BLDG_IND = 'YES' AND Bldg_Number > 0` = 216k rows, about 4 minutes for the whole run.
- City of Birmingham `gisweb.birminghamal.gov/arcgis/rest/services`:
  - `Condemnation/Residential_Exception_Inspection/MapServer/0` (2.4k; 327 open after the status filter). `ParcelID` is `01` + county `PID` (18 digits against 16), so the id never matches and this signal also falls back to the address. `Address` carries a trailing zip, removed with `addr_strip`. Stripping the `01` would match 134 of the 327 open cases to pulled parcels; the address match gets 114.
  - `Condemnation/ComplaintInsp/MapServer/0` (4.5k; 1,183 with `InspStatus` Posted or Will Post). No parcel id, address match only.
  - `CommunityDevelopment/housing_inspections/MapServer/0` (65.7k). `INSPECTION_ACTION` codes: action0 immediate, action1-5 are 3/5/15/30/60 day notices, action6 call letter, action7 requested demolition, action8 closed, action9 abated, action10 no answer. Used: action7 since 2022 not abated (49) and action0-5 since 2023 not abated (6.9k rows, many per house). No parcel id, address match only.
- Derived: parcel `TAX_CODE = '3'` (12k countywide, 1.1k in the residential pull). `Remarks` on these rows read "STATE 2010", "STATE 2003" and so on, the assessor's note that the parcel was sold to the State at the tax sale that year. Code 2 looks like exempt owners (churches, cities), 0 is normal. No published code list was found, so this reading comes from the remarks, and many of the sale years are old. About 15% of a 300 parcel sample inside the city also sits on the city's tax delinquent layer; 0% of code 0 parcels do.

Gotchas:
- Every text field is space padded (`Cls` is `'R   '`). `Cls = 'R'` still works server side.
- The server sits behind Incapsula. Plain where clauses work; `CONCAT`, `CAST`, `SUBSTRING` or field to field comparisons get blocked or error out, so there is no server side absentee filter. Absentee is computed after the pull (71k of 216k have a mailing address that differs from the situs).
- The layer reports no `objectIdField`, but ordering by `OBJECTID` pages fine. The first rows are blank geometry only records.
- Address, owner and mailing fields are given as lists in the config. A first run with plain strings was still busy after 14 minutes of CPU and was stopped; the run with lists finished in under 4. The cause was not isolated.
- No sale date, sale price, year built, living area or homestead flag on the layer. So no cash buyer list, and the "real house" test is `BLDG_IND` plus a street number.
- `Property_City` is a postal style place name, not the city limits: many parcels in tax district `CITY = 'BIRMINGHAM-3x'` show Midfield, Tarrant or Forestdale. City signals on those are real.
- City signals without a parcel id match on address across the whole county. About 55% of signal rows match a parcel. 6 matched addresses also exist in Bessemer or Tarrant (same numbered streets), so a few cards can be wrong; check the zip.
- Housing inspections are one row per visit. A closure (action8) or abatement (action9) is a later row for the same address, and `INSPECTION_CASE_ABATED` on the earlier notice row stays empty. A config cannot drop notices that were closed later: 102 of 1,447 matched `housing_notice` addresses and 1 of 10 `demo_requested` addresses have a closure row dated after their latest notice.
- City folders `DataShares`, `Finance`, `OCA`, `LevelUpBham`, `GoBHM` need a token.

Not used / dead ends:
- City `accela/accela_base_map/MapServer/10` "Tax Delinquent Property" (13.7k, sold to State with `DateOfSaleState`). Its id is `PID_STATE` = `01` + county `PID` (plus padding) and it has no address, so it cannot be joined from a config alone. Best next step: a small tag transform in the signal loader (strip the leading `01`) would turn this into a dated tax sale signal, replace the `TAX_CODE` rule, and fix the `condemned` id match. A second loader change, dropping a signal row when a later closing row exists for the same address, would clean up the housing inspections.
- County property tax portal `eringcapture.jccal.org/caportal` is a search form with no parcel deep link; used only as the lookup link.
- Guessed hosts `gis.jccal.org`, `maps.jccal.org` and similar do not resolve.

Next: Shelby and St. Clair county parcels (not started), Jefferson County tax lien auction list, probate court foreclosure notices, code cases in Bessemer, Hoover and the other cities, a sale history source for cash buyers.
