# Jacksonville (Duval County) sources

Working, free, unattended:
- City of Jacksonville parcel layer `maps.coj.net/coj/rest/services/CityBiz/Parcels/MapServer/0` (409,934 parcels, Property Appraiser data, max 2000 per page, `OBJECTID` paging). Fields: `RE` real estate number with a space (`004518 1060`), `RE_NOSPACE` the same without it (used as tag, it is what the Property Appraiser URL wants), `LONGNAME` situs street address, `ZIPCODE`, `ADDRCITY`, `LNAMEOWNER`, `MAILADDR1`-`MAILADDR3`/`MAILCITY`/`MAILSTATE`/`MAILZIP`, `PUSE` 4 digit use code with `DESCPU`, `CURREXEMPT` total exemption dollars (0 = no homestead), `TOT_BLD_VA` building value, `TOT_LND_VA` land value, `TOT_IMPR_V` building plus extra features, `CAMA_VAL` (last sale price, see gotchas), `SALESLYY`/`SALESLMM`/`SALESLDD` last sale year, month, day as three integers, `NBBLDGS`.
- Single family is `PUSE = '0100'` (300,429; no other 01xx codes exist). Pull is no exemption, mailing street differs from situs, not confidential: 75,628 rows, about 1 minute.
- Estate signal, same layer queried as a signal layer: `LNAMEOWNER` ends in `ESTATE`, `ESTATE ET AL` or has `ESTATE OF`, minus `LIFE` and `REAL ESTATE` (3,153 rows). Weight 25. It is a separate signal query and not a `derived` rule because `contains: "ESTATE"` would also catch 14,433 life estates (living owners, mostly homesteaded) and "REAL ESTATE LLC" names. Estate parcels that still carry the dead owner's homestead are fetched by id, so they are not lost to the absentee filter.

Result on first run: 75,628 parcels, 3,153 signal rows, 2,841 hot (all estate; 1,480 of the top 2,500 still have the house as mailing address, 1,020 are absentee, 39 out of state), 74,667 leads total, median hot building value 102k, 77 seconds.

Gotchas:
- `CAMA_VAL` is not a value. It is the last sale price (100 for nominal deeds, 4,320,000 on one house that sold in a bulk deal). Mapped to `sale_price`.
- There is no total just value field and `value` takes one field, so `value` is `TOT_BLD_VA`, the building alone. Land adds roughly 30-80k on a typical lot (`TOT_LND_VA` is in `extra`). `min_value` 40000 is on the building, which drops shells and lots.
- No year built and no living area in the layer, so neither is mapped (the scorer then does not require them for a "real house").
- No sale date is mapped: the layer only has year/month/day integers and `sale_date` needs one date field. So `buyers.json` is empty. Fix needs a small change in `parcels.py` (join three fields), parked because the playbook is config only.
- No `occ_field`: absentee is mailing street vs situs. The `where` already requires `CURREXEMPT = 0`. About 1,900 pulled rows (2.5%) are the same house written two ways (`1602 10TH ST E` situs, `1602 E 10TH ST` mailing) and read as absentee. They have no homestead, so they are still likely rentals or inherited, and none are hot unless they also carry the estate signal.
- `MAILADDR1` is a "C/O" line on 8,392 single family parcels; the street is then in `MAILADDR2` (kept in `extra`).
- 1,321 confidential owners are excluded by the `where`.

Links: Property Appraiser `paopropertysearch.coj.net/Basic/Detail.aspx?RE=<RE_NOSPACE>` (works as a deep link). Tax Collector search (`duval.county-taxes.com`, `county-taxes.net/fl-duval`) is behind a Cloudflare challenge, so the card links to the Tax Collector property tax page instead.

Dead ends:
- Jacksonville code enforcement (Municipal Code Compliance): no public layer. The city page says case history, status, fines and liens need a public records request at `records.coj.net`. Nothing current on `maps.coj.net/coj/rest/services` or ArcGIS Hub. The only unsafe structure services found are from 2017, dead data.
- `maps.coj.net` legacy folders `DuvalProperty`, `DuvalMaps`, `BaseLine`: token required (error 499).
- Florida statewide cadastral layer `services9.arcgis.com/Gh9awoU677aKree0/.../Florida_Statewide_Cadastral/FeatureServer/0` (Duval is `CO_NO = 26`, 403,777 parcels, 297,126 with `DOR_UC = '001'`). It has everything the city layer lacks: `JV` just value, `ACT_YR_BLT`, `TOT_LVG_AR`, `SALE_PRC1`, `SALE_YR1`/`SALE_MO1`, `QUAL_CD1` sale qualification code, `JV_HMSTD`, `IMP_QUAL`. Not usable: only `CO_NO`, `PARCEL_ID` and `OWN_NAME` are indexed, any other filter and any page past the first times out at 55 seconds with a 400.
- Duval Tax Collector delinquent parcel and county held certificate lists (`taxcollector.jacksonville.gov/taxes/data-requests`) are reports by request, not a layer. Tax certificate sale runs on `lienhub.com/duval`.

Next: Tax Collector delinquent list if it can be had as a recurring file; Duval Clerk lis pendens and tax deed sales; a three field sale date in `parcels.py` to turn on the buyer list; St. Johns County (`sjcpa`) and Clay County (`ccpao`) parcel services, not looked at yet.
