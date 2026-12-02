# San Jose (Santa Clara County) sources

Status: live, on code enforcement only. Every hot lead is a San Jose parcel with an open city code case or a weed abatement listing. Santa Clara County publishes no owner names, mailing addresses, land use, values or sales in any public layer, so there is no absentee flag, no value on the card and no buyer list. Test run: 3,397 hot of 3,551 parcels in 10 seconds (the app shows the top 2,500).

Working, free, unattended:
- City of San Jose open code cases: `geo.sanjoseca.gov/server/rest/services/PLN/PLN_PermitsAndComplaints/MapServer/1` ("Code Complaints (Open)", 8,057 rows, 2000 per page, order `OBJECTID`). Fields: `APN` (8 digits, no dashes, same format as the county layer; 198 rows have none), `LOCATION` ("3188 Moorpark Ave, San Jose CA 95117-2221", stripped at the comma), `CASENUMBER`, `PROGRAM`, `VIOLATIONTYPE`, `DESCRIPTION` (inspector free text), `DISPOSITION`, `CASESTATUS` (always OPEN), `OPENDATE`. All signals drop dispositions "In compliance", "No violations found", "Complaint Withdrawn", "Duplicate", "Insufficient Evidence". Signals pulled:
  - `vacant` (35), 219 rows: `PROGRAM = 'Vacant Building'`, description not containing COMMERCIAL (the inspector writes "VACANT - RESIDENTIAL" or "VACANT - COMMERCIAL").
  - `housing` (25), 1,101 rows: program General, CDBG or Special, violation type Housing or Health & Safety.
  - `blight` (20), 512 rows: violation type Blight, Nuisance, Lawn Parking, Living in Trailer, Solid Waste, minus the illegal dumping camera sites.
  - `building` (15), 1,755 rows: violation type Building (work without permits, garage conversions), minus descriptions that name a business, store, office, warehouse and the like.
  - Left out: program Multiple Family (2,813 routine apartment inspections), Tobacco, Shopping Carts, Massage Parlor, Zoning, tree and sign cases.
- City of San Jose weed abatement parcels: same service, layer 26 (475 rows, program years 2025 and 2026, `APN`). `weeds` (15) takes the 181 with a house number; the rest are bare lots.
- Santa Clara County Planning public parcels: `services2.arcgis.com/tcv2cMrq63AgvbHF/arcgis/rest/services/Parcels_Public_View/FeatureServer/0` (505,060 rows countywide, 2000 per page). Object id field is `OBJECTID_1`, so the config sets `order`. Fields: `APN`, `APNdashed` (shown where the owner would be), `Situs_Address_Full` ("836 N 17TH ST SAN JOSE CA 95112-1547", city tail removed with `addr_strip`), `Year_Built` (text, filled for every parcel type), `Document_Number` (last recorded document), `Sq_Ft_Rec` and `Acres_Rec` (lot size), `TRA`. The base `where` is `1=0`: with no owner or exemption data a parcel without a signal can never be a lead, so only the parcels behind signals are fetched, by APN. 3,551 of 3,578 signal APNs matched.

Gotchas:
- No land use code anywhere public, so commercial and apartment parcels cannot be filtered out exactly. Checked against the city address points (`Place_Type`): 81% of the top 2,500 leads are single family only (building 86%, blight 83%, housing 79%, vacant 68%), 7% are multifamily, the rest shops, offices and mixed parcels. Check the address before calling.
- `min_value` is 0 because there is no value field; any floor would drop every lead.
- No zip or city field on the parcel layer (both are only inside the situs string), so `zip` and `muni` are blank on the card.
- Code cases outside San Jose city limits are not covered (Sunnyvale, Santa Clara and the other cities have their own systems).
- The county Assessor and Tax Collector sites sit behind a Cloudflare challenge. `lookup` shows the APN and links to their home pages for a person to use; no deep link was verified.

Dead ends:
- County ArcGIS: `gis.sccgov.org`, `asr.santaclaracounty.gov`, `dtac.santaclaracounty.gov`, `payments.sccgov.org` all answer scripts with a Cloudflare block (403). `mapservices.sccgov.org/arcgis/rest/services/property/SCCProperty` returns an empty reply.
- County ArcGIS Online orgs (`services.arcgis.com/NkcnS0qk4w2wasOJ`, `services2.arcgis.com/tcv2cMrq63AgvbHF`): no layer with owner, value, use code or exemption. `Land12052022` and `SCC_PilotGIS_AddOn_Parcels` are partial geometry copies.
- City of San Jose parcels (`PLN_Geocortex_Public_PRD/MapServer/49`, `OPN_OpenDataService/MapServer/270`): APN and lot number only.
- City address points (`PLN_Geocortex_Public_PRD/MapServer/131`, 399,789 rows): has `Place_Type` (SF, MF, BU...), zip and a clean address, but `APN` is an integer field and the engine's quoted `APN IN ('...')` lookup gets a 400 there.
- City all-time code cases (`PLN_Geocortex_Public_PRD/MapServer/238`, 289,829 rows): mostly closed; the open layer is the useful part.
- `data.sanjoseca.gov` (CKAN): permits as CSV only, no code enforcement or vacant building dataset. `data.sccgov.org` (Socrata): no parcel, assessor or tax default dataset.
- Tax defaulted properties: the county posts auction lists on the Cloudflare-blocked tax collector site; no ArcGIS layer found.
- Milpitas (`services8.arcgis.com/OPmRdssd8jj0bT5H/.../Parcel_Owner_Public_Assessee`), Campbell (`services9.arcgis.com/mnor7LfdhlmgRtHt/.../Campbell_Parcels_Assessors`) and Los Gatos (`services3.arcgis.com/JAU7IM34hqT9y9ew/.../Parcels`) publish their own parcel layers on ArcGIS Online. Seen in search, not checked.

Next:
- Check the Milpitas, Campbell and Los Gatos parcel layers for owner and mailing address; that would give absentee leads for those cities.
- Notices of default and trustee sales (non-judicial state): County Recorder index has no free API found.
- Engine: an integer id option for fetch by id (would let the city address points supply zip and single family type), a prefix rule in `derived` (would let `Document_Number` flag long-time owners), and a land use filter applied to signal parcels.
- Code enforcement for Sunnyvale and Santa Clara city.
