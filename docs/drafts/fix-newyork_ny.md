# Fix spec: New York (`newyork_ny`)

Data Engineer (Product Scout) fix spec. Draft only, no code. Evidence from `data/status.json` / `data/<market>/sources.json` on `main` at heartbeat `585492c` (2026-12-12 10:43 PM CT) plus live probes from the research box on 2026-12-13, about 4:45–5:10 AM CT (1–3 light queries per layer). Code Engineer implements; a market is fixed only when a heartbeat after the commit shows it `ok` in `data/status.json` and QA confirms.

**Classification: config-only (service moved to a new host).** Stale since 2026-12-11 3:55 AM CT. Leads kept: 20,647 (4,349 hot).

## Failing layers
`parcels:Suffolk County` and `parcels:Westchester County`: `https://gisservices.its.ny.gov/arcgis/rest/services/NYS_Tax_Parcels_Public/MapServer/1/query`.
- Live 2026-12-13: every request, including the service directory and `/robots.txt`, fails with "Remote end closed connection without response". curl shows the TLS handshake completing and then an unexpected EOF after the GET.
- `gis.ny.gov` itself answers 200, so the old host is being retired, not suffering a network outage.
- Brookhaven parcels and condition (`gis.brookhavenny.gov`) are unaffected.

## Replacement (verified live)
`https://nysgeohub.ny.gov/arcgis/rest/services/Parcels/NYS_Tax_Parcels_Public/FeatureServer/1` "NYS Tax Parcels Public". Layer 0 is footprints only, so do not use it.
- All 19 mapped fields are present, including SWIS_SBL_ID, PARCEL_ADDR, PRIMARY_OWNER, MAIL_ADDR, MAIL_STATE, PROP_CLASS, YR_BLT, SQFT_LIVING, FULL_MARKET_VAL.
- maxRecordCount **2000**.
- Counts with the existing where clauses: Suffolk 91,266; Westchester 70,961.
- ArcGIS Online items from the NYS GIS Program Office point to this host (item modified 2026-12-03).

## Change needed (config)
For both county blocks: `url` becomes the nysgeohub layer 1 above, and `page` goes from 10000 to 2000. The engine already pages through short pages, but 2000 matches the server cap. Keep `map` and `where` unchanged.
