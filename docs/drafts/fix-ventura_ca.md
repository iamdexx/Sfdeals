# Fix spec: Ventura (`ventura_ca`)

Data Engineer (Product Scout) fix spec. Draft only, no code. Evidence from `data/status.json` / `data/<market>/sources.json` on `main` at heartbeat `585492c` (2026-12-12 10:43 PM CT) plus live probes from the research box on 2026-12-13, about 4:45–5:10 AM CT (1–3 light queries per layer). Code Engineer implements; a market is fixed only when a heartbeat after the commit shows it `ok` in `data/status.json` and QA confirms.

**Classification: config-only (keyset paging); not reproducible from the research box.** Stale since 2026-12-12 8:53 AM CT. Leads kept: 77,516 (605 hot).

## Failing layer
`parcels:Ventura County`: `https://maps.venturacounty.gov/arcgis/rest/services/SDs/MyZoning/MapServer/1/query`, where `SITE_USE LIKE '1%' AND SITUS IS NOT NULL AND MAIL_ADDR <> SITUS AND I_V <> '0'`, page 1000.
- Heartbeat error: 400 "Invalid or missing input parameters." Last good pull was 138,767 rows at 8:53 AM CT Dec 12.

## Evidence (live 2026-12-13)
- Metadata: "Parcels", maxRecordCount 1000, supportsPagination true, server 11.3. All mapped fields are present.
- Engine-style queries returned 1,000 rows at resultOffset 0, 1,000, 50,000 and 120,000.
- A backfill-style `APN IN (...) AND SITE_USE LIKE '1%'` query returned cleanly (0 rows for non-residential sample ids).
- So, as in Jacksonville, the error is intermittent or runner-side. The same error text appeared on Cincinnati and Charlotte layers, which points to county ArcGIS Server instability.

## Change needed (config)
Set `"paging": "id"` and `"order": "OBJECTID"` on the parcel spec, and keep `page` 1000. The service has not moved or been renamed.
- If the next two heartbeats still fail, DevOps should pull the run log's failing request. A deep offset on a 138k-row pull is the most likely trigger.
