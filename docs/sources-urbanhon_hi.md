# Urban Honolulu (Honolulu County) sources

Status: blocked. No config shipped. The City publishes everything a lead needs, but split across tables that only a join by parcel id can
combine, and the metro engine reads one parcel layer per county with no join. All counts below are from live queries.

Host: City and County of Honolulu ArcGIS Online org, `https://services.arcgis.com/tNJpAOha4mODLkXz/arcgis/rest/services` (402 services, all scanned).
Parcel id: `parid` is 12 digits = 8 digit TMK + 4 digit suffix (`0000` = whole parcel, anything else = condo unit). `tmk` is the 8 digit text.

Working, free, no login (each one holds only part of a lead):
- `OWNINFO/FeatureServer/0` (table, 590,584 rows, taxyr 2027): `parid`, `tmk`, `suffix`, `taxbillown` (owner), `address1` or `address2` (mailing street,
  one of the two is filled), `address3` (mailing "CITY ST ZIP" in one string), `owntype_desc` (Fee Owner, Lessee, Condo Master), `ownseq`, `has_cpr`.
  Primary owner row is `ownseq = 0` (167,675 for suffix 0000). Out of state: `address3 NOT LIKE '% HI %'` gives 7,875 whole parcels.
  Same data in `CadastralTables/FeatureServer/5,6,7,8` (OWNALL, OWNDAT, OWNERTYPE, OWNMLT); OWNDAT splits mailing city, state and zip into fields.
  No situs address, land use or value on any owner table.
- `LEGDAT_ADDRESS/FeatureServer/1` (table, 320,771 rows, taxyr 2024): `parid`, `tmk`, `suffix`, `merged_address` (situs), `cityname`, `zip1`.
  172,070 rows with suffix 0000, 161,500 of them with a street number. No owner, land use or value.
- `CadastralTables/FeatureServer/10` ASMTPITT (table, 327,182): `parid`, `buildingvalue`, `landvalue`, `tnettaxval`, `taxratecode`, `ovrclass` (tax class).
  `Cadastral_Tables_by_TMK/FeatureServer/1` has land and building value summed per TMK (171,779).
- `Parcels_Zoning_Facilities/FeatureServer/0` (221,098, loaded 2019): `TMK`, zoning `Description`, `FACILITYCODE` ("01 - Single-Family Dwelling"),
  `YEARBUILT`, `DWELLCOUNT`, `Vacancy`. `CadastralTables/FeatureServer/13` FACILITIES has the same building facts keyed by `poi`.
- `STR_NOV_and_NOO/FeatureServer/212` (1,905; 1,087 Corrected, 817 NOO Issued, newest 2026-10): short term rental notices of violation and notices
  of order from the Department of Planning and Permitting. `Parcel` is the 8 digit TMK as an integer, `Job_Location` is a free text address.
  This is the only enforcement layer the City posts and it covers illegal vacation rentals only, not housing or nuisance cases.
- Parcel polygons: `All_Parcels/FeatureServer/0` (177,392) and the State's `geodata.hawaii.gov/arcgis/rest/services/ParcelsZoning/MapServer/11`.
  Geometry and TMK only, no owner.

Why it is blocked:
- A lead needs situs address plus owner plus mailing address from one layer. Here situs is in LEGDAT_ADDRESS and owner and mailing are in OWNINFO.
  ArcGIS hosted tables cannot be joined in a query and the City publishes no joined view.
- Tried within one config: LEGDAT_ADDRESS as the parcel layer gives addresses with no owner name, no mailing address (so no absentee test), no value
  and no sale data (no cash buyers). OWNINFO as the parcel layer gives owners with no property address, so nothing passes the real house test.
  Loading OWNINFO as a signal layer joins by TMK, but the card only shows a signal's label, so the owner name never reaches the lead.
- No sale date or price is published anywhere, so the cash buyer list would be empty either way.

What unblocks it: a `join` option on the parcel spec in `sfdeals/metro/parcels.py` that pulls extra tables and merges them by id. With that the config is
LEGDAT_ADDRESS (suffix 0000) + OWNINFO (`ownseq = 0`) + ASMTPITT, absentee by mailing street vs situs, STR notices as the one signal. About 170k
rows per table, 2000 per page.

Dead ends:
- `qpublic.schneidercorp.com` (the Real Property Assessment record site, AppID 1045): returns 403 to scripts. Fine as a lookup link by hand:
  `https://qpublic.schneidercorp.com/Application.aspx?AppID=1045&PageTypeID=4&KeyValue={parid}`.
- `gis.honolulu.gov` portal: no public parcel, owner or enforcement items; no open `/arcgis` or `/server` REST root.
- `Building_Footprint_Centerpoints` has `own` and `structureaddress` fields; `own` is empty on all 239,588 rows.
- `NOV_Parcels_12_11_2023`, `NOO_Parcels_12_11_2023_V2`, `NOV_Tax_and_Reg_03_22_2024`: older snapshots of the same short term rental notices.
- No ArcGIS layer for delinquent real property tax, tax sale, foreclosure, unsafe buildings or vacant buildings. Hawaii foreclosures are mostly
  judicial and filed in Circuit Court (eCourt Kokua), not posted as data.
- State open data (`opendata.hawaii.gov`, `geodata.hawaii.gov`): Oahu parcels carry TMK and acreage only.

Next: add the join to the engine, then check the DPP building permit and violation search (`dppweb.honolulu.gov`) and the Budget and Fiscal Services
delinquent tax sale notice for a scriptable list.
