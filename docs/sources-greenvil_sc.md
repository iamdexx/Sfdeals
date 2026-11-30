# Greenville, SC (Greenville County) sources

Working, free, unattended (county ArcGIS server `https://www.gcgis.org/arcgis3/rest/services`, the one behind the county's "Greenville County Maps" app; the old `/arcgis` root only has a geocoder):
- Parcels: `GreenvilleNJ/QueryLayers/MapServer/0` (244,931 parcels; PIN, owner, mailing street/city/state/zip, situs as STRNUM + STRPRE + LOCATE + STRTYP + STRSUF, LANDUSE, IMPROVED, SQFEET, FAIRMKTVAL, SLPRICE, DEEDDATE, RRETCD, GIS_ACRES). No situs city or zip and no year built on this layer.
  - Single family is `LANDUSE = '1100'` (180,604, all `IMPROVED = 'YES'`). 1180 is vacant residential land, 1170/1171 mobile homes.
  - `RRETCD` is the SC assessment ratio: `'2'` is the 4% owner-occupied legal residence (143k), `'9'` is 6%, everything else (102k). A house goes back to 6% after a sale until the new owner applies, so 6% alone is not absentee.
  - The pull is 6% single family where the mailing street is not the house (`NOT (STREET LIKE CONCAT(STRNUM, ' %') AND POSITION(LOCATE IN STREET) > 0)`) and the parcel is at least 0.06 acre: 26,517 rows, about 45 seconds for the whole run.
- Deed types: `GreenvilleNJ/Sales/MapServer/0` (348,580 residential sales since 2008; PIN, STREET (situs), SALETYPE, SALEDATE, SALEPRICE, PURNAME, SELLNAME). Used for `DEED OF DISTRIBUTION` (estate deed to heirs) and `QUITCLAIM` in the last 3 years (`SALEDATE > CURRENT_TIMESTAMP - 1095`).
- Owner name on the parcel layer: `(ESTATE)` / `ESTATE OF` and `(LIFE-ESTATE)`.

Gotchas:
- The county's situs street type is wrong on roughly 4% of parcels (parcel says `138 BUTLER LN`, the owner's mailing address and the county address point say `138 BUTLER DR`). An owner-occupied house then looks absentee because mail and situs differ. `occ_field` cannot fix it (it reads numbers only and RRETCD is '2'/'9'). To keep those houses out, the sales signals are keyed by situs address (`tag` = STREET, the sale's PIN is kept as `pin`), not by PIN, so they attach only to parcels already in the absentee pull and never fetch an owner-occupied parcel by id. With `tag` = PIN the run gave 2,209 hot leads but 216 of the 792 absentee flags were the same house.
- Cost of address keys: two parcels can share an address string (condo and townhome units with one street address, or the same street name in two towns). The 0.06 acre floor removes condo units (footprint parcels of 0.01 to 0.03 acre) and cut this from 27 to 8 of the hot leads; the 8 left (1.9%, one of them in the top 10, 1400 Thornblade Blvd) show a deed that belongs to a neighbouring parcel. The card's `pin` differs from the parcel number on those.
- The assessor labels deed types about 20 months late (newest labelled deeds are from spring 2025; newer ones are `UNKNOWN`), which is why the window is 3 years, and the labelled deed is often not the latest one: on 154 of the 405 correctly matched deed signals (93 of 156 estate deeds, 61 of 249 quit claims) the parcel has a later deed, so the house has changed hands again. Compare `deed_date` with the sale date on the card before calling.
- `MASTERS DEED AND ALL BANK FORCLOSURES` and `TAX SALE DEED` were tried and dropped: about 80% had already been resold.
- `PAIDDATE`/`PDDATE` is the current year's tax bill only (2026 bills, due January 15), so it is empty for almost every parcel in the fall and is not a delinquency signal. `HMSTCD`, `RESGRADE` and `CLASS1` are empty.
- Three-argument `CONCAT` is rejected; two arguments work. `SmartGov/SmartGov_ParcelConnector/MapServer/1` is the same roll with SITE_ADDRESS, SITE_CITY and SITE_ZIP but no RRETCD, and its situs has the same street type errors.

Dead ends:
- City of Greenville (`citygis.greenvillesc.gov/arcgis`, AGOL org `s8BzdTejnTIG3ix6`): no code enforcement, condemnation or vacant building layer. Its service request layers sit on internal hosts (`*.greenvillesc.ads`). `AddressSearch/Property/MapServer/3` is a 90,536 parcel copy of the county roll.
- City of Greer (AGOL org `bskBH6JV42oEWJvZ`): code case layers exist but are one-off uploads from 2022 and 2023 (last edit March 2024), not a feed.
- Greenville County code enforcement runs on SmartGov; only the inspector area map is published. Delinquent tax sale list and Master in Equity foreclosure sale lists are web pages and PDFs, not ArcGIS, so the current reader cannot use them.
- SCDOT statewide parcels (`smpesri.scdot.org`) needs a token.

Next: a reader for the county delinquent tax sale list (published each fall) and the Master in Equity monthly sale roster; `PAIDDATE IS NULL` as an unpaid tax signal between mid January and the fall tax sale; an engine option so a text field can mark owner-occupied (`RRETCD = '2'`), which would let the deed signals match by PIN again; Pickens County (second central county) is not started.
