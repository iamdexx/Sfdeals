# Milwaukee (Milwaukee County) sources

Working, free, unattended:
- City of Milwaukee master property file (MPROP): `milwaukeemaps.milwaukee.gov/arcgis/rest/services/property/parcels_mprop/MapServer/2` (160k city parcels; `TAXKEY` 10 digits as text, situs as `HOUSE_NR_LO` + `SDIR` + `STREET` + `STTYPE`, `OWNER_NAME_1..3`, `OWNER_MAIL_ADDR`, `OWNER_CITY_STATE` as `MILWAUKEE, WI`, `OWNER_ZIP` 9 digits, `LAND_USE` and `LAND_USE_GP`, `OWN_OCPD` = `O` when owner occupied else null, `NR_UNITS`, `YR_BUILT`, `BLDG_AREA`, `C_A_TOTAL` current assessed total as text, `CONVEY_DATE` epoch ms, `CONVEY_TYPE` deed code, `CONVEY_FEE` transfer fee). Residential is `LAND_USE_GP IN (1,2)`: 8810 single family 89k, 8811 condo 11k, 8820 duplex 34k. Pull is residential and either not owner occupied or last conveyed by an estate deed (`OWN_OCPD IS NULL OR (CONVEY_TYPE = 'PR' AND CONVEY_DATE >= CURRENT_TIMESTAMP - 730)`, 40.6k; 327 owner occupied), so homes an heir moved into still reach the estate rule, plus every parcel with a signal fetched by id.
- Milwaukee County parcels, used for the 18 suburbs: `lio.milwaukeecountywi.gov/arcgis/rest/services/PropertyInfo/Parcels_EagleView/MapServer/0` (281k countywide; `TAXKEY` same format as the city, `ADDRESS`, `MUNINAME`, `OWNERNAME1`, `OWNERADDR`, `OwnerCtySt`, `OwnerZip`, `PAR_ZIP`, `DESCRIPTION` assessment class, `ASSESSEDVALUE`, `DWELLING_CNT`). No year built, living area or sale on this layer. Pull is `DESCRIPTION = 'RESIDENTIAL' AND MUNINAME <> 'Milwaukee' AND OwnerZip <> PAR_ZIP` (31.7k of 110k suburban residential).
- Milwaukee County Sheriff foreclosure sales: `services2.arcgis.com/s1wgJQKbKJihhhaT/arcgis/rest/services/Foreclosed_Parcels/FeatureServer/25` (400 rows, a rolling year including future sales, countywide; `MCLIO_TAXKEY` matches both parcel layers, `Sale_Date`, `Case_No`, `Plaintiff`, `Defendant`, `Purchaser`, `Sale_Price`, `Comment` with adjournments). `Purchaser = 'NULL'` (the text) is a sale not held yet or adjourned, but it also keeps cancelled sales (`Comment` says `CANCELLED`) and a few old dates, so the filter adds `Sale_Date >= CURRENT_TIMESTAMP - 1` and drops comments with `CANCEL`: 56 rows, 52 hot. An adjournment moves `Sale_Date` to the new date. Rows with a purchaser are already sold (136 back to the plaintiff) and are skipped.
- City of Milwaukee vacant building registry: `milwaukeemaps.milwaukee.gov/arcgis/rest/services/StrongNeighborhood/StrongNeighborhood/MapServer/0` (1,795 buildings, daily from Accela; `PARCELNBR` matches `TAXKEY`, `ADDRFULLLINE`, `DATEOPENED`, `LANDUSE`). Filtered to `LANDUSE IN (8810,8811,8820)`: 1,381 rows, 1,155 hot.
- Derived from MPROP: estate deed in the last 2 years (`CONVEY_TYPE = 'PR'`, personal representative deed, with `CONVEY_DATE` inside 730 days; 540 hot, 292 of them owner occupied).

Run on 2026-11-29: about a minute, 72.7k parcels, 1,719 hot of 50,798 leads, median value of hot leads $146,200.

Gotchas:
- MPROP `TAX_DELQ`, `BI_VIOL` and `RAZE_STATUS` look like signal fields but the public layer blanks them (every row is 99999 / XXXX / 9).
- `OWNER_CITY_STATE` is one field, so `mail_state` is blank and "out of state" never fires. The mail city shows as `Milwaukee, Wi`. The city's `Accela/AccelaApo/MapServer/1` parcel layer has `OwnerState` and a numeric `IsOwnerOccupied`, but no living area, its `SaleDate` is text so the estate rule cannot use it, and it pages at 1,000.
- `OWN_OCPD` is a letter, which `occ_field` cannot read, so absentee is mail address differs from situs. The scorer also ignores an owner occupied flag when the two addresses differ, so 33 owner occupied estate leads carry a wrong absentee tag (mostly condos where the mailing address adds the unit); fixing that needs a `score.py` change. About 29 other absentee hot leads are the owner's own house spelled differently (`81 ST` vs `81ST ST`, `LA` vs `LN`, `BL` vs `BLVD`).
- No sale price on any layer, so `buyers.json` is empty. `CONVEY_FEE` is the Wisconsin transfer fee ($3 per $1,000), so price is `CONVEY_FEE * 333.33`; the engine needs a multiplier for that, or a reader for the CKAN sales file below.
- The lead page shows the sheriff sale label but not the sale date: `index.html` only prints dates for the `foreclosure` and `trustee` signal names, and naming this one `foreclosure` would print the raw epoch and an empty judgment. The date, case and parties are in `leads.json`; showing them needs an `index.html` change.
- Sheriff sales cover every property type; a handful are commercial or apartment buildings.
- The lookup link opens the city assessor, which only knows city parcels. Suburban parcels are on the county land records portal `pp-milwaukee-co-wi-fb.app.landnav.com` (guest login page).

Dead ends:
- Code enforcement: the Department of Neighborhood Services publishes no open violation, order or raze layer. Cases sit in the Accela citizen portal (interactive search only) and the MPROP violation fields are blanked. The vacant building registry is the only city enforcement layer.
- `property/parcels_mprop/MapServer/13` and `/23` (city owned and bank owned foreclosed properties, 856 and 233): owners are the city or lenders, nothing to call.
- `StrongNeighborhood/MapServer/1` city real estate inventory: city owned.
- County hosted `Milwaukee_County_Parcels_Property_Information_view/FeatureServer/58`: same parcels as the county layer without values.

Next:
- City delinquent real estate tax accounts, monthly XLSX on the CKAN portal `data.milwaukee.gov/dataset/delinquent-real-estate-tax-accounts` (CC BY, keyed by tax account). Needs a CKAN or XLSX reader in `signals.py`; this is the biggest missing signal.
- `data.milwaukee.gov/dataset/property-sales-data` (CSV by year, with sale price) for the cash buyer list.
- Waukesha County parcels and sheriff sales; West Allis and Wauwatosa code enforcement.
