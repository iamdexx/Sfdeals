# Cleveland, OH sources (Cuyahoga County)

Key `clevelan_oh`. Status: live. Cuyahoga County only; Lake, Medina and Geauga are parked.
Last run: 11,580 hot leads out of 84,670 scored, 150 cash buyers, about 1m40s end to end.

## Working sources

All ArcGIS REST, no login, no CAPTCHA, POST paging on `OBJECTID` works.

### Parcels, City of Cleveland (config county entry 1)
`https://services3.arcgis.com/dty2kHktVXHrqO8i/arcgis/rest/services/Parcel_Analytics_(PUBLIC_DRAFT_)/FeatureServer/0`
- City of Cleveland "Property Insights" layer: county parcel and tax bill data joined by the city. 162,816 parcels, Cleveland city only.
- 102,253 are land use `5100` (1-family) or `5200` (2-family). The config filter pulls 42,709 of them.
- Id `parcelpin` is 8 digits with no dashes (`00631080`). The city signal layers carry the same value in `DW_Parcel`. 12,602 of 12,603 signal rows matched.
- Situs is split: `parcel_addr` (house number), `parcel_predir`, `parcel_street`, `parcel_suffix`. Mailing street is `mail_addr_street`.
- Value is `gross_certified_total` (county market value). Year built `max_age`, living area `total_res_liv_area`, sale `last_transfer_date` (epoch ms) and `last_sales_amount`.
- Tax bill fields used as derived signals: `total_net_delq_balance` (9,660 pulled parcels), `foreclosure_flag` (2,673), `cert_sold_flag` (491).
- Other fields not used yet: `homestead_flag`, `payment_plan_flag`, `cert_pend_flag`, `activeRentalRegistrationFlag`, `Survey2022_Category` (vacant structure survey), `Survey2022_Grade`, `isCityLandBank`, `isCountyLandBank`, `myPlaceLink`.

### Parcels, Cuyahoga County suburbs (config county entry 2)
`https://gis.cuyahogacounty.gov/server/rest/services/Open_Data_Parcels/MapServer/1`
- 358,344 parcels, 272,264 are `5100`. It holds no Cleveland city 1-family rows, so it does not overlap entry 1. The filter pulls 40,127.
- Same `parcelpin` format. Fields `par_addr`, `par_predir`, `par_street`, `par_suffix`, `par_city`, `deeded_owner`, `transfer_date`, `sales_amount`.
- No year built and no tax balance or foreclosure fields here, so suburbs get absentee, out of state and cash buyers only.

### Signals, City of Cleveland Building and Housing
Base `https://services3.arcgis.com/dty2kHktVXHrqO8i/arcgis/rest/services/`

| signal | layer | layer rows | rows used | filter |
|---|---|---|---|---|
| condemned (45) | `Current_Condemnations/FeatureServer/0` | 2,645 | 2,562 | none |
| fire (35) | `Complaint_Violation_Notices/FeatureServer/0` | 62,242 | 568 | active, type Fire Damage |
| housing_case (25) | same | | 6,362 | active, maintenance, hazardous, vacate types |
| vacant_viol (20) | same | | 986 | active, Failure to Register, citation starts with VACANT |
| boardup (20) | `Boardup_Permits/FeatureServer/0` | 20,652 | 2,125 | filed in the last 730 days |

- Violations: `DW_Parcel`, `ADDRESS`, `V_PERMIT_ID`, `TYPE_OF_VIOLATION`, `RECORD_STATUS`, `ISSUE_DATE`, `ACTIVE_VIOLATION`, `VIOLATION_CITATIONS`.
- Condemnations: `DW_Parcel`, `Address`, `Condemnation_Date`. Board ups: `DW_Parcel`, `PRIMARY_ADDRESS`, `PERMIT_ID`, `FILE_DATE`.
- Derived from the parcel layer: tax_lien (45), tax_foreclosure (35), tax_delq (30). The names `vacant` and `foreclosure` are avoided because `index.html` renders those two as a vacant registry entry and a sheriff sale card.

Signal counts in the top 2,500 leads: tax_delq 2,009, tax_foreclosure 1,574, housing_case 620, condemned 602, boardup 393, vacant_viol 277, tax_lien 131, fire 81. Median value of those leads is $63,200.

## Gotchas
- The key is spelled `clevelan_oh` on purpose (it matches the metro list).
- Signal addresses end in `, CLEVELAND, OH, 44102`. `addr_strip` removes that. Matching is by parcel id anyway.
- The absentee filter compares the house number only: `mail_addr_street NOT LIKE CONCAT(parcel_addr, ' %')`. A full street compare is not possible server side because situs is split into four fields.
- Known flaw: about 2,300 pulled Cleveland parcels have the same house number in mail and situs but a different spelling, and they get the absentee tag. About 1,900 of them differ only by the ordinal (`2022 W 93 ST` vs mail `2022 W 93RD ST`); the rest are typos or a different suffix. These only enter the pull because they carry a signal or a tax flag, so they are still real distress leads, but the absentee tag and its 20 points are wrong for owner occupants. The fix is in shared code (`norm_addr` should drop ST/ND/RD/TH after a number), which a metro PR may not touch. `std_property_address` and `std_tax_mailing_address` do not help: they disagree on ZIP+4 and suffix.
- `Parcel_Analytics_(PUBLIC_DRAFT_)` is labelled a draft. If the name changes, look for the Property Insights parcel layer on `data.clevelandohio.gov`.
- `foreclosure_flag` is a tax bill flag. It does not say whether the case is a tax or a mortgage foreclosure, or how far along it is.
- A few buyers show a huge typical price (multi-parcel sales record the full price on each parcel).
- `parcel_zip` is stored as `44106.0`; the pipeline keeps the first five characters.

## Dead ends
- ArcGIS Hub search API (`hub.arcgis.com/api/v3/datasets`) returned empty or non-JSON for these queries. Direct REST endpoints worked.
- `gis.cuyahogacounty.gov/server/rest/services/CCGIS/Parcel_RP_CAMA_Table/MapServer`: root is not queryable, child layers `/1` and `/2` add nothing over the two layers above.
- Cleveland property maintenance investigations layer: inspected, overlaps the violation notices, left out.
- Sheriff sale list and court foreclosure docket (`cpdocket.cp.cuyahogacounty.gov`): web forms behind a terms click-through, not scraped. Linked in the UI for manual lookup.
- No public county layer for the delinquent tax list outside Cleveland was found.

## Parked, look next
- Lake, Medina and Geauga counties. Not added: the first county took the session.
- Suburb distress: county-wide delinquent tax or foreclosure data, and code enforcement for Euclid, Parma, Maple Heights, Garfield Heights, Cleveland Heights, East Cleveland.
- 3-family (`5300`) and condos are excluded.
- `Survey2022_Category = 'Vacant Structure'` and `homestead_flag` as extra derived signals.
- Ohio law copy cites Revised Code 5301.95 (wholesaler disclosure, effective March 2, 2026): https://codes.ohio.gov/ohio-revised-code/section-5301.95
