# Fix spec: Birmingham (`birmingh_al`)

Data Engineer (Product Scout) fix spec. Draft only, no code. Evidence from `data/status.json` / `data/<market>/sources.json` on `main` at heartbeat `585492c` (2026-12-12 10:43 PM CT) plus live probes from the research box on 2026-12-13, about 4:45–5:10 AM CT (1–3 light queries per layer). Code Engineer implements; a market is fixed only when a heartbeat after the commit shows it `ok` in `data/status.json` and QA confirms.

**Classification: config-only interim (city server outage); no permanent change yet.** Stale since 2026-12-12 8:56 AM CT. Leads kept: 70,205 (1,093 hot).

## Failing layers
All four are on `https://gisweb.birminghamal.gov/arcgis/rest/services/`:
- `condemn_posted`: `Condemnation/ComplaintInsp/MapServer/0`
- `condemned`: `Condemnation/Residential_Exception_Inspection/MapServer/0`
- `demo_requested` and `housing_notice`: `CommunityDevelopment/housing_inspections/MapServer/0`

## Evidence (live 2026-12-13)
- Every layer query, **and the services root** `/arcgis/rest/services?f=json`, returns `{"code":500,"message":"9017$SITE_NOT_INITIALIZED"}`. That is an ArcGIS Server site-level failure: the server's configuration store did not load. It is not a moved service and not a block.
- The last good rows were at 8:54 AM CT Dec 12 (1,183 / 327 / 49 / 6,901).
- Jefferson County parcels (`jccgis.jccal.org`) are fine: count 232,118.
- No public hosted copy of these city layers was found on ArcGIS Online.

## Change needed
1. Wait for the city to restore the site. Recheck each heartbeat.
2. If it is still down at the 6:00 PM CT check today (about 57 h out), mark the four signals `optional: true` (config-only) so Birmingham publishes on parcels and absentee. Revert when the site returns.
