# Fix spec: Tucson (`tucson_az`)

Data Engineer (Product Scout) fix spec. Draft only, no code. Evidence from `data/status.json` / `data/<market>/sources.json` on `main` at heartbeat `585492c` (2026-12-12 10:43 PM CT) plus live probes from the research box on 2026-12-13, about 4:45–5:10 AM CT (1–3 light queries per layer). Code Engineer implements; a market is fixed only when a heartbeat after the commit shows it `ok` in `data/status.json` and QA confirms.

**Classification: config-only (city-side outage; parcel swap available).** Stale since 2026-12-10 7:47 AM CT. Leads kept: 63,906 (3,629 hot).

## Failing layers
All four are on `mapdata.tucsonaz.gov`:
- `parcels:Pima County`: `https://mapdata.tucsonaz.gov/arcgis/rest/services/IT/Parcels/MapServer/0`
- `vacant_case`, `housing_case`, `nuisance_case`: `https://mapdata.tucsonaz.gov/arcgis/rest/services/PublicMaps/PermitsCode/MapServer/102`

## Evidence
- Live 2026-12-13: every request, including `?f=json` metadata, returns **HTTP 307** with `Location: https://maintenance.tucsonaz.gov`. That page reads "City of Tucson - IT Maintenance. Down for Maintenance. This application is currently down for maintenance."
- `mapdata.tucsonaz.gov/public/rest/...` paths redirect the same way.
- The engine POSTs queries, and Python urllib will not follow a 307 for a POST, so it surfaces "HTTP Error 307". Following the redirect would only land on the maintenance page. **Do not add redirect-following.**

## Replacement
- **Parcels:** the City of Tucson's own ArcGIS Online copy, `https://services3.arcgis.com/9coHY2fvuFjG9HQX/arcgis/rest/services/PAREGION_10272026/FeatureServer/0` (owner `tucsondata_cotgis`, title "Parcels - HFL (Recent)").
  - It has every field the config maps: PARCEL, SITE_ADDRESS, SITE_ZIP, SITE_ZIPCITY, ADDRESSEE, ADDRESS, CITY, STATE_PROVINCE, POSTAL_CODE, PARCEL_USE, FCV, JURIS_OL.
  - `where=1=1` count is 449,343; maxRecordCount 2000; data last edited 2026-12-10 00:08 UTC (2026-12-09 6:08 PM CT).
  - It is a dated snapshot (name says 10/27/2026), so treat it as a stopgap.
- **Code cases (layer 102):** no public hosted copy found on ArcGIS Online.

## Change needed (config)
1. Swap `parcels.url` to the PAREGION_10272026 layer above. Keep the same `map` and `where`, set `page` 2000, and note in `docs/sources-tucson_az.md` that this is a snapshot.
2. Mark the three PermitsCode signals `optional: true` while the city maintenance lasts, so the market publishes. Leads lose code-case evidence until mapdata.tucsonaz.gov returns.
3. When mapdata.tucsonaz.gov answers again (recheck each heartbeat), revert both changes.
