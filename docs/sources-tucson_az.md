# Tucson (Pima County) sources

Working, free, unattended:
- Parcels: `mapdata.tucsonaz.gov/arcgis/rest/services/IT/Parcels/MapServer/0` (449k, the whole county). This is the Pima County Assessor parcel table (PAREGION) republished nightly by the City of Tucson with the owner mailing address split into fields: `ADDRESSEE`, `ADDRESS`, `CITY`, `STATE_PROVINCE`, `POSTAL_CODE` (zip+4), `SITE_ADDRESS`, `SITE_ZIP`, `SITE_ZIPCITY`, `PARCEL_USE` (4 digit assessor use code), `FCV` (full cash value), `JURIS_OL`. Single family is `PARCEL_USE LIKE '01%'` (278.6k). The pull is every single family parcel inside the City of Tucson plus absentee ones anywhere in the county (147.7k rows, about 80 seconds). Absentee server side is `ADDRESS NOT LIKE CONCAT(SUBSTRING(SITE_ADDRESS,1,8),'%') OR STATE_PROVINCE <> 'AZ'` (52.7k county wide).
- City of Tucson code enforcement: `mapdata.tucsonaz.gov/arcgis/rest/services/PublicMaps/PermitsCode/MapServer/102` (ENGOV_CodeCases, 26.2k cases since 2023, updated daily, with `PARCEL`, `MainAddress`, `casetype`, `status`, `OPENEDDATE`, `DESCRIPTION`). Used: cases still open or opened in the last 730 days, not "Closed - Unfounded", no unit number. Rows pulled: property upkeep (`Property Maintenance`, plus the 3 `Lien Foreclosure Program` cases, which are weeds and encampments) 5.4k, housing or building (`Minimum  Housing` with two spaces, `Building`) 1.8k, vacant (`Vacant/Nuisance Buildings`, `VANS Program`) 213.

Gotchas:
- The vacant signal is named `vacant_case`, not `vacant`: the app renders `vacant` as a St. Louis style registry entry ("on the city list since ...") and these are code cases with no registry fields.
- Code cases are matched to parcels by address, not parcel id, on purpose. The signal `tag` is mapped to the case number so the engine does not fetch signal parcels by id: that fetch has no land use filter and brought in apartments and commercial buildings (44% of the hot list, a $29M complex in the top 10). `MainAddress` and `SITE_ADDRESS` share the county address format; 98.7% of single family cases match. The parcel id is still on each signal as `parcel`. Because of this the parcel pull must include every single family parcel in the city, not just absentee ones.
- False absentee flags: the situs address uses county suffixes (BL, WY, CI, LP, TR, TE, SV, VISTA) and the mailing address uses postal ones (BLVD, WAY, CIR, LOOP, TRL, TER, STRA, VIS). `util.norm_addr` does not fold these, so an owner occupied house on such a street is flagged absentee (185 of 1,371 absentee leads in the top 2,500; inflates the absentee only count too). Needs an engine fix, not a config one.
- No year built, living area, sale price or sale date field the engine can read. `RECORDDATE` is `YYYYMMDD` text, which `parcels.sale_date()` does not parse, and there is no price, so `buyers.json` is empty. The "real house" test uses the street number only.
- The same layer exists at `gisdata.pima.gov/arcgis1/rest/services/GISOpenData/LandRecords/MapServer/12` (county server) but with the mailing address only as free text lines `MAIL1`..`MAIL5`, so the city copy is used.
- `PDSD/pdsdMain_General5/MapServer/94` and `PublicMaps/PropertyHousing/MapServer/6` are the pre-2023 code violation archive (no parcel id on the first, last entries 2022). Not used.

Dead ends:
- Pima County Treasurer delinquent tax and tax lien sale list: the sale runs on `pima.arizonataxsale.com` (bidder login), the treasurer site has only a PDF booklet and a per parcel inquiry. No bulk layer.
- Notices of trustee sale (Pima County Recorder search) and Justice Court evictions: no bulk feed found.
- Pima County (unincorporated) code enforcement: no public layer on the county open data server.
- ArcGIS Hub search for Pima/Tucson tax lien, delinquent, foreclosure, vacant, demolition: nothing usable. `pdsdMain_General5/MapServer/58` demolition permits has 100 rows and no parcel id.

Next:
- Year built: `PublicMaps/PropertyHousing/MapServer/36` (YEAR_BUILT, 158k parcels, `PARCEL`, `YR_BUILD`) is a separate layer keyed by parcel id; the engine would need a join.
- Engine: fold county street suffixes in `norm_addr`, parse `YYYYMMDD` sale dates, and filter by-id signal parcels by land use so parcel id matching can be used again.
- Second ring: Marana, Oro Valley, Sahuarita and South Tucson code cases if they publish them (parcels are already county wide).

Interim (2026-12-13, outage of mapdata.tucsonaz.gov, which 307-redirects to maintenance.tucsonaz.gov): parcels now come from the City's ArcGIS Online copy `services3.arcgis.com/9coHY2fvuFjG9HQX/arcgis/rest/services/PAREGION_10272026/FeatureServer/0` (449,343 rows, 147,633 after the same where clause, data edited 2026-12-09). It is a dated snapshot (named 10/27/2026), a stopgap. The three PermitsCode code case signals are marked `optional: true` so the market publishes without them; leads lose code case evidence until the city server answers. To revert: when `mapdata.tucsonaz.gov/arcgis/rest/services/IT/Parcels/MapServer/0?f=json` returns JSON again, point `parcels.url` back at it and remove `optional` from the three signals. Do not follow the 307.
