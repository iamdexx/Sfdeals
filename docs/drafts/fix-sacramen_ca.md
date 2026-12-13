# Fix spec: Sacramento (`sacramen_ca`)

Data Engineer (Product Scout) fix spec. Draft only, no code. Evidence from `data/status.json` / `data/<market>/sources.json` on `main` at heartbeat `585492c` (2026-12-12 10:43 PM CT) plus live probes from the research box on 2026-12-13, about 4:45–5:10 AM CT (1–3 light queries per layer). Code Engineer implements; a market is fixed only when a heartbeat after the commit shows it `ok` in `data/status.json` and QA confirms.

**Classification: paid/terms/legal → Deaven (no public replacement found). Keep `nonblocking`.**
Stale since 2026-12-01 09:05 AM CT. Leads kept: 82,488 (9,306 hot), now 12 days old.

## Failing layer
- `parcels:Sacramento County` — `https://mapservices.gis.saccounty.gov/arcgis/rest/services/PARCELS/MapServer/8/query` (POST, `where=1=1&returnCountOnly=true&f=json`)
- Live 2026-12-13: HTTP 200 with `{"code":400,"extendedCode":-2147220222,"message":"Requested operation is not supported by this service.","details":["The requested capability is not supported."]}`.
- Layer metadata (`?f=json`) still answers: name "Active GIS Parcel Base Map", 70 fields, but `capabilities` is empty. The county turned off Query on this map service. This is a deliberate service setting, not an outage.

## Signals (fine)
`housing_case`, `boardup`, `junk` (SalesForce311_View on services5.arcgis.com) returned 605 / 49 / 212 rows at 10:22 PM CT Dec 12.

## Moved or renamed?
No public replacement with owner/mailing fields found. An ArcGIS Online search for Sacramento County parcels with owner/mailing returned nothing usable. The config already notes that `services1.arcgis.com/5NARefyPVtAeuJPU` Parcels has APN, situs and land use only.

## Change needed
1. No config or code fix is possible from public sources today. Keep `nonblocking` with its current reason.
2. Optional (Code Engineer, config-only): add an `age` note so the UI states leads are from 2026-12-01.
3. **Deaven decides** whether to request the secured roll or an owner file from the Sacramento County Assessor (contact plus possible fee). I contacted no one.
