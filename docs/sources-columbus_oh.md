# Columbus (Franklin County, OH) sources

Working, free, unattended (all ArcGIS REST, no login):
- Franklin County Auditor `gis.franklincountyohio.gov/hosting/rest/services/ParcelFeatures/Parcel_Features/MapServer/0` (495k parcels, max 3000 per page; owner, owner mailing address, class code, total value, year built, living area, last sale date and price, `OWNEROCCUPIED`, `HOMSTD`, `RENTAL`). Single family is `CLASSCD` 510 (platted, 292k) and 511 (unplatted, 11k). The pull is 510/511 that are not owner occupied (`OWNEROCCUPIED = 'N'`, 63k) plus every 510/511 in a Columbus tax district (`CVTTXDSCRP LIKE '%COLUMBUS%'`), 196k rows, about 2.5 minutes.
- Franklin County delinquent tax layer `.../RealEstate/Neighborhood_Detail/MapServer/2` (7.7k parcels; `CdqYear` first delinquent year, `TotalBalance`). Used with `TotalBalance >= 1000` (6.2k). `PARCELID` matches the parcel layer exactly (`010-056172`).
- City of Columbus code enforcement (Accela) `gis.columbus.gov/arcgis/rest/services/Schemas/BuildingZoning/MapServer/23` (323k cases, 16k open). Used: status Active, Court or PACE - Active, filed in the last 3 years. Housing Code Inspection (Structure, Interior, Exterior: 3.4k), Emergency Order (146), Vacant Structure Inspection (residential), Environmental Health (trash and weeds, 3.1k).
- City building orders `.../BuildingZoning/MapServer/24` (15k; Unsafe Building and Extreme Hazard with status Active: 690).
- City vacant house list `.../Development/MapServer/35` (8.9k addresses, 2.4k with status Vacant; has a condition grade and placard flag).

Gotchas:
- The city writes Franklin parcel ids without the dash (`010056172`), the county with it (`010-056172`), and the county layer has no dashless field (`LOWPARCELID` is 11 characters). City signals therefore match on address only, which is why the parcel pull takes every single family house in Columbus and not just the absentee ones. A city case on a house outside that pull is not matched.
- The mailing city, state and zip come as one field (`MAILNME2`, "COLUMBUS, OH 43207"). It is mapped to `mail_city`; `mail_state` and `mail_zip` are not mapped, so there is no "out of state" flag for this metro.
- `OWNEROCCUPIED` is 'N' or null, text, so `occ_field` (numeric only) cannot use it. Absentee is the owner mailing address differing from the situs address. The mailing address is hand typed: about a third of the absentee flags in the top 2500 have the same house number as the house with a different spelling, suffix or direction (2217 CURTIS ST vs 2217 CURTIS AVE) and are probably owner occupied.
- `RESFLRAREA` is empty on the parcel layer; living area is `RESFLRAREA_AG`. `COND` and `GRADE` are empty too.
- `PSTLADDRES` is the tax bill address (mortgage servicers such as CoreLogic), not the owner. Do not use it.
- `BuildingZoning/MapServer/23` and `24` also carry Delaware and Fairfield County parcels (14 digit ids) for the parts of Columbus outside Franklin.
- The delinquent tax layer has no property class field. Of its 6,244 rows over $1,000, 1,948 are not class 510/511 (1,215 other residential such as two family, condo and vacant lots, 645 commercial). They are pulled by id like any signal parcel. They are not marked hot unless they have a year built, but about 120 with a recent company purchase are counted by `cash_buyers()`, which has no land use check.
- Because city cases match by address only, a case whose address is typed differently from the auditor's is dropped, and a case can land on another parcel with the same street address in a different suburb. Fixing either needs dash-insensitive tag matching in the engine.
- `ui.law` cites ORC 5301.95 (wholesaler disclosure, read on codes.ohio.gov, effective 2026-03-02).
- Auditor record deep link: `https://audr-apps.franklincountyohio.gov/redir/Link/Parcel/{tag}`.

Not used:
- `RealEstate/Neighborhood_Detail/MapServer/3` and `Assessment_Information/MapServer/0` (587 sheriff deed sales): the sale is done and the buyer already owns the house.
- `Neighborhood_Detail/MapServer/1` rental registrations (105k, has the rental contact name and phone): not distress. Could feed the contact fields later.
- `Development/MapServer/41` eviction cases (150k, stops in 2023, tenant address only).
- `maps.columbus.gov/.../CityServices/KeyLayers/MapServer/3` Central Ohio Parcels (849k, Franklin plus neighbors, has a dashless `PARCEL_CD`): a copy of the auditor data with a 2024 upload date on the rows sampled.
- Ohio statewide parcels (`services2.arcgis.com/MlJ0G8iWUyC7jAmu/.../OhioStatewidePacels_full_view`): split mailing city, state and zip but no owner name.

Next:
- An engine change to read a text owner occupied flag and to split "CITY, ST ZIP" would fix the absentee and out of state gaps above.
- Franklin County sheriff foreclosure sales (franklin.sheriffsaleauction.ohio.gov, RealAuction, not checked for script access) and Clerk of Courts foreclosure filings.
- Delaware County and Fairfield County auditor parcels (second and third counties, not started).
- Code enforcement in the suburbs (Grove City, Reynoldsburg, Whitehall); Dublin has a `Code_Enforcement_Special_Projects` layer on ArcGIS Online.
