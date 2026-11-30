# Memphis, TN (Shelby County) sources

Status: parcels only, plus two rules read off the owner name. No code enforcement, tax or foreclosure layer is wired: every one found is either on a server the pipeline cannot reach, needs a login, or has no parcel id. Cash buyer list is empty because the parcel layer has no sale date or price.

Test run: 80,106 parcels pulled in about 1 minute, 78,223 scored, 496 hot (273 estate, 224 life estate, 92 of them out of state). No value field, so no median value.

## Working source

### Shelby County certified tax parcels (on the City of Memphis server)
- `https://gis.memphistn.gov/server/rest/services/Parcel/CERT_TAX_PARCELS/FeatureServer/0` (also `/MapServer/0`, and proxied at `https://utility.arcgis.com/usrsvcs/servers/cc1241646f84404185571113c1233665/rest/services/Parcel/CERT_TAX_PARCELS/FeatureServer/0`).
- 352,614 parcels, whole county (Memphis 236,154, unincorporated 43,660, Bartlett 22,232, Collierville 18,979, Germantown 15,794, Arlington 6,024, Lakeland 5,503, Millington 4,266). `TAXYR` 2025/2026. Page size 2000, paging on `OBJECTID` works.
- Fields used: `PARID` (text, e.g. `068071 D00046`, same as `PARCELID`), `PAR_ADDR1` (full situs, trailing space), `PAR_ZIP`, `MUNI`, `OWNER`, `OWNER_EXT`, `OWN_ADRSTR`/`OWN_ADRSUF`/`OWN_ADRPREDIR`/`OWN_ADRPOSTDIR`, `OWN_CITY`, `OWN_STATE`, `OWN_ZIP`, `LANDUSE`, `LUC`, `LIVUNIT`.
- Single family is `LUC = '062'` (243,885). `LANDUSE = 'SINGLE-FAMILY'` is wider (276,843, includes other LUC codes). `CLASS = 'R'` is 308,217.
- Absentee filter: `OWN_STATE <> 'TN' OR OWN_ZIP <> PAR_ZIP OR OWN_ADRNO <> PAR_ADRNO OR OWN_ADRNO IS NULL` gives about 80k of the 243,885 houses. `OWN_ADRNO IS NULL` (9,557) is PO boxes and rural routes. Out of state alone is 32,158.
- No value, year built, living area, sale date, sale price or homestead field. So `min_value` is 0 (a floor would drop everything) and the "real house" test relies on the land use code and a non-zero house number.

Gotchas
- `OWN_ADRNO` and `PAR_ADRNO` are Double and come back as `10143.0`. `norm_addr` drops the dot and turns that into `101430`, so the mailing house number cannot go in `mail` without showing a wrong number. `mail` is the street only (`ARCTIC BLVD`); the raw number is kept in `x.OWN_ADRNO`. A one-line fix in `parcels.pick()` (print whole floats as ints) would let the number back in. Absentee is still right because the server filter already compares the numbers.
- Because `mail` never equals `addr`, a parcel fetched by id for a future signal would always read as absentee. Fix the float issue before adding signals.
- `OWN_ADDR1` is almost always empty (574 of 243,885); the mailing address lives in the split fields. `OWN_ADDR2` is a care-of name.
- PO boxes: usually `OWN_ADRSTR = 'PO BOX 284'`, but about 2,400 rows show only `PO BOX` with the number lost upstream.
- Estate owners are written `NAME (ESTATE OF)` (754 single family, 226 absentee). Do not match plain `ESTATE`: it hits `REAL ESTATE LLC`. Life estates are `(LE)` (1,121 single family). Both markers can sit in `OWNER_EXT` when the name overflows, so each rule is listed twice, once per field.

## Dead ends and parked
- `scgis.shelbycountytn.gov` (Shelby County ArcGIS, `serverlow` and `serverhigh`): public, no login, but the server only speaks legacy TLS renegotiation. Python (`urllib`, `requests`) refuses with `unsafe legacy renegotiation disabled`; only curl with a custom OpenSSL config gets through. Needs a shared-code change, so nothing here is wired. Layers worth having once it is reachable:
  - `serverlow/rest/services/Assessor/Foreclosures/MapServer/0`: 13,251 trustee deeds with `PARID` (same format as the parcel layer), `SALEDT` (ms epoch), `PRICE`, `INSTRTYP`, `OWNER`, `PAR_ADDR1`. Would give a foreclosure signal and feed cash buyers.
  - `serverhigh/rest/services/EnvironmentalCourt/HousingCases/MapServer/0`: 1,012 Environmental Court cases, `ADDRESS`, `CaseUType_Description`, `FlagActive`. Address only, and mixed with non-housing summonses (dog cases), filter by type.
  - `serverhigh/rest/services/EnvironmentalCourt/NPA_Cases/MapServer/1`: 637 Neighborhood Preservation Act (blight lawsuit) cases, address only. Layer 0: 56 properties eligible for receivership, parcel id buried in the `DEFENDANT` text.
  - `serverlow/rest/services/Accela/DPD_OCCECurrentProjects/MapServer/0`: 7,942 planning and code cases from Accela, address fields, no parcel id. Mostly planning cases, check `MapCaseType` first.
- `gis.shelbycountytn.gov`: Cloudflare challenge, HTTP 403. Not used.
- City of Memphis code enforcement: `CODE EGIS.CODECREATOR.PW Code ServiceRequests` (404,657 rows) and the `Survey123/Code_Survey123_PROD` services on `maps.memphistn.gov/mapping` answer `499 Token Required`. Login only.
- MLGW utility shutoff layers on `services2.arcgis.com/saWmpKJIUAjyyNVc` (`Utility_Shutoffs` 24,568, `City_Wide_Utility_Shutoffs` 57,281, `MLGW_Shutoff_Five_Years` 15,365): open, and a real vacancy hint, but they carry utility customer names and have no parcel id. Left out on purpose; looks like data that was not meant to be public.
- Memphis ArcGIS org (`saWmpKJIUAjyyNVc`, 244 services) and ArcGIS Hub searches: no public blight, condemnation, demolition, vacant registry or tax sale layer.
- `data.memphistn.gov`: redirects, no usable API found.
- Shelby County Assessor site (`assessormelvinburgess.com`): used only as the lookup link. The link pattern `propertyDetails?IR=true&parcelid={tag}` could not be opened from the build machine (TLS reset), so click one to confirm.
- Shelby County Trustee delinquent tax and tax sale lists: no ArcGIS layer found.

## Next
- Allow legacy TLS for `scgis.shelbycountytn.gov` in `util.fetch` (or find the same layers on another host), then add Foreclosures (weight 30-35, tag `PARID`) and the Environmental Court housing and NPA cases (25 and 40).
- Fix the float house number so `mail` is complete.
- Find value, year built and sale data: none of it is in this layer; look for a public assessor table keyed by `PARID`.
- DeSoto County, MS and Crittenden County, AR not started.
